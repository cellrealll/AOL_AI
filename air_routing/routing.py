"""AIR research prototype. Not a certified emergency navigation system.

Risk-aware, resource-constrained evacuation routing:
  * fail-closed eligibility for road segments and shelters (unknown != safe),
  * labels carry cumulative travel time, distance, risk and cost, so the
    distance AND time limits are enforced together (one ordinary Dijkstra
    label cannot capture both),
  * every segment must be exited (time + buffer) before its predicted flood
    arrival, and the shelter's horizon must cover arrival + buffer + stay,
  * joint ranking: risk-weighted route cost + penalty x (1 - shelter score/100).
"""
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from heapq import heappush, heappop, heapify
from itertools import count
from math import inf, isfinite

try:  # imported as the air_routing package (AIR backend)
    from .shelter import (INELIGIBLE, UNVERIFIED, VERIFIED, WEIGHTS, UNKNOWN_RECORD_REASONS, classify, evaluate_shelter)
except ImportError:  # run as a script from inside air_routing/ (demo server, unit tests)
    from shelter import (INELIGIBLE, UNVERIFIED, VERIFIED, WEIGHTS, UNKNOWN_RECORD_REASONS, classify, evaluate_shelter)

TRAVEL_MODES = ('walking', 'limited_mobility', 'driving')
# Limited mobility uses the walking network and always requires step-free access.
NETWORK_MODE = {'walking': 'walking', 'limited_mobility': 'walking', 'driving': 'driving'}


@dataclass(frozen=True)
class Config:
    risk_threshold: float = .70
    buffer_min: float = 5           # uncertainty buffer before predicted flood arrival
    max_age_min: float = 15         # evidence older than this is treated as unknown
    max_trip_min: float = 30        # walking default; see policy.MODE_LIMITS
    max_distance_m: float = 2000    # walking default; road-network distance
    max_expansions: int = 30000     # per search objective
    alternatives: int = 3
    shelter_stay_min: float = 30    # illustrative planning horizon, not a safe duration
    shelter_penalty_min: float = 20  # equivalent cost, not travel time
    score_weights: tuple = tuple(WEIGHTS.items())

    def __post_init__(self):
        weights = dict(self.score_weights)
        if not (0 < self.risk_threshold <= 1 and 0 <= self.buffer_min <= 60
                and 0 < self.max_age_min <= 60 and 0 < self.max_trip_min <= 180
                and 0 < self.max_distance_m <= 20000
                and 1 <= self.max_expansions <= 100000 and 1 <= self.alternatives <= 5
                and 0 < self.shelter_stay_min <= 1440 and 0 <= self.shelter_penalty_min <= 120
                and set(weights) == set(WEIGHTS) and all(number(w) and w >= 0 for w in weights.values())
                and sum(weights.values()) > 0):
            raise ValueError('Invalid routing configuration')


def timestamp(value):
    if not isinstance(value, str):
        raise ValueError('Timestamp must be ISO 8601 with timezone')
    dt = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if dt.tzinfo is None:
        raise ValueError('Timezone required')
    return dt


def number(value):
    return type(value) in (int, float) and isfinite(value)


def multiplier(risk):
    return 1 if risk < .2 else 2 if risk < .4 else 5


def assess_user(user):
    """Official instructions first. Being on an upper floor is never assumed safe."""
    advisories = []
    if user.get('location') == 'outdoors':
        advisories.append('OUTDOORS_AVOID_FLOODWATER')
    if user.get('floor') == 'upper':
        advisories.append('UPPER_FLOOR_NOT_AUTOMATICALLY_SAFE')
    if user.get('mobility_limited') is True or user.get('step_free_required') is True:
        advisories.append('MOBILITY_ASSISTANCE_MAY_BE_NEEDED')
    if user.get('immediate_danger') is True:
        status = 'EMERGENCY_ASSISTANCE'
    elif user.get('building_unsafe') is True:
        status = 'LEAVE_UNSAFE_BUILDING'   # routes are computed; also seek help
    elif user.get('official_shelter_in_place') is True:
        status = 'FOLLOW_OFFICIAL_SHELTER_IN_PLACE'
    elif user.get('official_evacuation') is True:
        status = 'FOLLOW_OFFICIAL_EVACUATION'
    else:
        status = 'ASSESSMENT_REQUIRED'
    return status, advisories


def check_record(record, now, cfg, *, shelter=False):
    """Fail closed. Validity must cover arrival + buffer; times are absolute."""
    if record.get('closed') is True or record.get('flooded') is True:
        return 'CLOSED_OR_FLOODED', None
    if record.get('accessible') is False:
        return 'INACCESSIBLE', None
    if not (record.get('verified') is True and record.get('closed') is False
            and record.get('flooded') is False and record.get('accessible') is True
            and isinstance(record.get('source'), str) and record['source'].strip()):
        return 'UNVERIFIED_STATUS', None
    risk = record.get('risk')
    if not number(risk) or not 0 <= risk <= 1:
        return 'UNKNOWN_RISK', None
    if risk >= cfg.risk_threshold:
        return 'RISK_THRESHOLD', None
    try:
        observed = timestamp(record.get('observed_at'))
        valid = timestamp(record.get('valid_until'))
        age = (now - observed).total_seconds() / 60
        if not 0 <= age <= cfg.max_age_min:
            return 'STALE_OR_FUTURE_DATA', None
        deadline = (valid - now).total_seconds() / 60
        if record.get('flood_arrival_at') is not None:
            deadline = min(deadline, (timestamp(record['flood_arrival_at']) - now).total_seconds() / 60)
        elif record.get('no_flood_expected_through_validity') is not True:
            return 'UNKNOWN_FLOOD_TIMING', None
        if shelter and record.get('available_until') is not None:
            deadline = min(deadline, (timestamp(record['available_until']) - now).total_seconds() / 60)
        if deadline <= cfg.buffer_min:
            return 'INSUFFICIENT_TIME', None
    except (ValueError, TypeError, OverflowError):
        return 'INVALID_TIMESTAMP', None
    if not shelter and (not number(record.get('travel_min')) or record['travel_min'] <= 0
                        or not number(record.get('length_m')) or record['length_m'] <= 0):
        return 'INVALID_TRAVEL_DATA', None
    return None, deadline


def assess_shelter(s, now, cfg, user, network_mode):
    """Full mandatory assessment of one shelter record; returns (assessment, deadline)."""
    assessment = evaluate_shelter(s, cfg, user, network_mode)
    reason, deadline = check_record(s, now, cfg, shelter=True)
    if reason:
        (assessment['unverified_checks'] if reason in UNKNOWN_RECORD_REASONS
         else assessment['failed_checks']).append(reason)
    if deadline is not None and deadline <= cfg.buffer_min + cfg.shelter_stay_min:
        assessment['failed_checks'].append('INSUFFICIENT_SHELTER_FORECAST_HORIZON')
    assessment['reasons'] = assessment['failed_checks'] + assessment['unverified_checks']
    assessment['classification'] = classify(assessment['failed_checks'], assessment['unverified_checks'])
    if assessment['classification'] != VERIFIED:
        assessment['suitability_score'] = None   # a score never rescues a failed/unknown check
        assessment['score_breakdown'] = {}
    return assessment, deadline


def _lower_bounds(adj, targets, weight):
    """Reverse multi-source Dijkstra from all eligible shelters."""
    rev = defaultdict(list)
    for u, edges in adj.items():
        for e, _ in edges:
            rev[e['v']].append((u, e[weight]))
    lower = {s: 0.0 for s in targets}
    queue = [(0.0, s) for s in targets]
    heapify(queue)
    while queue:
        d, v = heappop(queue)
        if d != lower[v]:
            continue
        for u, w in rev[v]:
            if d + w < lower.get(u, inf):
                lower[u] = d + w
                heappush(queue, (d + w, u))
    return lower


def search(adj, shelters, start, cfg, objective, k, pruned=None):
    """Bounded best-first simple-path (label) search.

    Each label keeps the exact path, elapsed minutes, distance, max risk and
    risk-weighted cost. Reverse-Dijkstra lower bounds on BOTH time and
    distance prune labels that cannot meet max_trip_min / max_distance_m.
    Cost and constraints are monotone, so the first k goal pops are optimal
    for this objective unless the expansion budget is hit. No waiting, no cycles.
    """
    pruned = pruned if pruned is not None else Counter()
    lower_t = _lower_bounds(adj, shelters, 'travel_min')
    lower_d = _lower_bounds(adj, shelters, 'length_m')
    if start not in lower_t:
        pruned['NO_CONNECTED_ROUTE'] += 1
        return [], False, 0
    serial = count()

    def priority(elapsed, cost, risk, h, penalty=0):
        if objective == 'joint':
            return (cost + h + penalty, risk, elapsed)
        if objective == 'fastest':
            return (elapsed + h, risk, cost)
        if objective == 'lowest_risk':
            return (risk, elapsed + h, cost)
        return (cost + h, risk, elapsed)

    heap = [(priority(0, 0, 0, lower_t[start]), next(serial), (start, (start,), (), 0., 0., 0., 0.))]
    found, expansions = [], 0
    while heap and len(found) < k and expansions < cfg.max_expansions:
        _, _, (node, path, edges, elapsed, cost, risk, length) = heappop(heap)
        expansions += 1
        if node is None:  # goal label, shelter risk and penalty already included
            sid = path[-1]
            score = shelters[sid][0]['suitability_score']
            found.append(dict(shelter_id=sid, node_path=list(path), edge_ids=list(edges),
                              eta_min=round(elapsed, 3), cost=round(cost, 3),
                              max_segment_or_shelter_risk=round(risk, 4), distance_m=round(length, 2),
                              shelter_score=score,
                              joint_cost=round(cost + cfg.shelter_penalty_min * (1 - score / 100), 3)))
            continue
        if node in shelters:
            shelter, deadline = shelters[node]
            if elapsed + cfg.buffer_min + cfg.shelter_stay_min < deadline:
                goal_risk = max(risk, shelter['risk'])
                penalty = cfg.shelter_penalty_min * (1 - shelter['suitability_score'] / 100)
                heappush(heap, (priority(elapsed, cost, goal_risk, 0, penalty), next(serial),
                                (None, path, edges, elapsed, cost, goal_risk, length)))
            else:
                pruned['SHELTER_UNAVAILABLE_BEFORE_ARRIVAL_AND_STAY'] += 1
        for edge, deadline in adj.get(node, []):
            v = edge['v']
            t = elapsed + edge['travel_min']
            d = length + edge['length_m']
            if v in path or v not in lower_t:
                continue
            if t + lower_t[v] > cfg.max_trip_min:
                pruned['EXCEEDS_MAX_TIME'] += 1
                continue
            if d + lower_d[v] > cfg.max_distance_m:
                pruned['EXCEEDS_MAX_DISTANCE'] += 1
                continue
            if t + cfg.buffer_min >= deadline:   # must exit the segment before flood arrival
                pruned['FLOOD_ARRIVES_BEFORE_SEGMENT_EXIT'] += 1
                continue
            c = cost + edge['travel_min'] * multiplier(edge['risk'])
            r = max(risk, edge['risk'])
            heappush(heap, (priority(t, c, r, lower_t[v]), next(serial),
                            (v, path + (v,), edges + (edge['id'],), t, c, r, d)))
    return found, bool(heap and len(found) < k), expansions


def plan(snapshot, start, user=None, cfg=None, now=None, mode='walking'):
    cfg = cfg or Config()
    now = now or datetime.now(timezone.utc)
    user = dict(user or {})
    assessment, advisories = assess_user(user)
    demo = snapshot.get('demo') is True
    result = dict(demo=demo, assessment=assessment, advisories=advisories, routes=[], rejected={},
                  pruned={}, explanation=[], status='ASSESSMENT_REQUIRED', search_limited=False,
                  shelter_assessments=[], mode=mode,
                  limits=dict(max_distance_m=cfg.max_distance_m, max_trip_min=cfg.max_trip_min,
                              buffer_min=cfg.buffer_min, shelter_stay_min=cfg.shelter_stay_min,
                              risk_threshold=cfg.risk_threshold),
                  notice='Decision support only; not certified safe. Follow local authorities; never enter floodwater.')
    # Explicit official guidance and emergencies win; no route is produced.
    if assessment in ('EMERGENCY_ASSISTANCE', 'FOLLOW_OFFICIAL_SHELTER_IN_PLACE'):
        result['status'] = assessment
        return result
    if not demo and snapshot.get('demo') is not False:
        result['status'] = 'UNVERIFIED_DATA_MODE'
        return result
    if mode not in TRAVEL_MODES:
        raise ValueError('Unsupported travel mode')
    network = NETWORK_MODE[mode]
    if mode == 'limited_mobility':
        user['step_free_required'] = True
    nodes = snapshot['nodes']
    if start not in nodes:
        result['status'] = 'UNKNOWN_START'
        return result
    # Where authorities publish official evacuation routes, only those segments may be used.
    official_only = snapshot.get('official_routes_only') is True
    adj, rejected, shelters, seen_ids = defaultdict(list), Counter(), {}, set()
    for e in snapshot['edges']:
        if e['id'] in seen_ids or e['u'] not in nodes or e['v'] not in nodes:
            raise ValueError('Duplicate edge ID or missing node')
        seen_ids.add(e['id'])
        reason, deadline = check_record(e, now, cfg)
        if reason is None and (network not in e.get('modes', []) or (official_only and e.get('official_route_allowed') is not True)):
            reason = 'MODE_OR_OFFICIAL_ROUTE_RESTRICTION'
        if reason is None and user.get('step_free_required') is True and e.get('step_free_access') is not True:
            reason = 'STEP_FREE_ROAD_UNVERIFIED'
        if reason:
            rejected[reason] += 1
        else:
            adj[e['u']].append((e, deadline))
    seen_shelter_nodes = set()
    for s in snapshot['shelters']:
        if s['node'] not in nodes or s['node'] in seen_shelter_nodes:
            raise ValueError('Invalid or duplicate shelter node')
        seen_shelter_nodes.add(s['node'])
        a, deadline = assess_shelter(s, now, cfg, user, network)
        a.update(shelter_id=s['node'], shelter_name=s['name'], route_candidate_returned=False)
        result['shelter_assessments'].append(a)
        if a['classification'] == VERIFIED:
            shelters[s['node']] = (dict(s, suitability_score=a['suitability_score']), deadline)
        else:
            rejected.update(a['reasons'])
    result['rejected'] = dict(rejected)
    combined, pruned = {}, Counter()
    result['search'] = {}
    if shelters:
        for objective, k in [('joint', cfg.alternatives), ('balanced', 1), ('fastest', 1), ('lowest_risk', 1)]:
            routes, limited, expanded = search(adj, shelters, start, cfg, objective, k, pruned)
            result['search'][objective] = {'limited': limited, 'expanded': expanded}
            result['search_limited'] |= limited
            for i, r in enumerate(routes):
                key = (r['shelter_id'], tuple(r['edge_ids']))
                if key not in combined:
                    r['categories'] = []
                    r['shelter_name'] = shelters[r['shelter_id']][0]['name']
                    combined[key] = r
                combined[key]['categories'].append(objective if i == 0 else f'{objective}_alternative_{i}')
    result['routes'] = sorted(combined.values(), key=lambda r: (r['joint_cost'], r['eta_min']))
    result['pruned'] = dict(pruned)
    returned = {r['shelter_id'] for r in result['routes']}
    for a in result['shelter_assessments']:
        a['route_candidate_returned'] = a['shelter_id'] in returned
    result['planning_horizon_min'] = cfg.shelter_stay_min
    result['shelter_penalty_min'] = cfg.shelter_penalty_min
    if result['routes']:
        result['status'] = 'DEMO_CANDIDATES' if demo else 'VERIFIED_ROUTE_CANDIDATES'
    else:
        result['status'] = 'SEARCH_LIMIT_REACHED' if result['search_limited'] else 'NO_ELIGIBLE_ROUTE'
        why = [] if shelters else ['NO_VERIFIED_SHELTER']
        if not adj:
            why.append('NO_VERIFIED_ROAD_SEGMENTS')
        why += [reason for reason in pruned if reason not in why]
        result['explanation'] = why or ['NO_CONNECTED_ROUTE']
    return result
