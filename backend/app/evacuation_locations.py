"""Evacuation shelter recommendation for the AIR app (decision support only).

Pipeline - fail closed, unknown is never treated as safe:
 1. User situation: emergencies and official instructions win (air_routing.routing.assess_user).
 2. Progressive discovery 500 m -> 1 km -> 2 km -> 3 km, capped by the travel mode's
    distance limit (air_routing.policy). Every candidate in a stage is evaluated.
 3. Every candidate is classified (verified / unverified potential refuge / ineligible)
    from server-side evidence feeds (evacuation_feeds). Road-network distance and time
    (OSRM table) are checked against the mode's limits.
 4. Only VERIFIED candidates are routed: real OSRM routes become a segment graph with
    verified road evidence, searched by air_routing's resource-constrained risk-aware
    search (distance, time, flood arrival + buffer, shelter horizon), ranked by joint cost.
 5. No eligible shelter -> explicit empty state with reasons. No distant fallback.
A user may still ask for directions to an unverified refuge within the limits;
that is labelled unverified and never presented as a recommendation.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from functools import lru_cache
import json
import threading
import time
from pathlib import Path

import requests

from . import config, demo_shelters, evacuation_feeds as feeds, navigation, sources
from .evacuation import policy, routing

CATALOG_PATH = Path(__file__).resolve().parent.parent / 'data' / 'jakarta_evacuation_locations.json'


@lru_cache(maxsize=1)
def catalog():
    return json.loads(CATALOG_PATH.read_text(encoding='utf-8'))


MAX_CANDIDATES = 25  # bounded per request (one OSRM table call)


MIN_LISTED_BEFORE_MAP_SEARCH = 3  # fewer published sites than this -> also look at map candidates


def nearby(lat, lon, radius, limit=MAX_CANDIDATES):
    """Published BPBD sites within the radius, topped up with OpenStreetMap
    candidates where published data is sparse (e.g. outside DKI Jakarta).
    Map candidates are never official and stay unverified potential refuges."""
    data = catalog()
    places = []
    for record in data['places']:
        distance = navigation.distance_m(lat, lon, record['latitude'], record['longitude'])
        if distance <= radius:
            places.append(record | {
                'distance_m': round(distance), 'distance_type': 'straight_line',
                'kind': 'Published flood evacuation location', 'category': 'bpbd_listing',
                'source': data['source'], 'source_url': data['portal_url'],
                'official_listing': True, 'verified': False,
            })
    result = {'source': data['source'], 'source_url': data['portal_url'], 'retrieved_at': data['retrieved_at'],
              'observed_at': data['observed_at'], 'coverage': data['coverage'], 'map_candidates': 'not_needed'}
    if len(places) < MIN_LISTED_BEFORE_MAP_SEARCH:
        try:
            extra = navigation.candidate_places(lat, lon, radius)
            result['map_candidates'] = 'included'
        except sources.UpstreamError:
            extra = []
            result['map_candidates'] = 'unavailable'
        # Skip map points that are the same site as a published one.
        extra = [c for c in extra if all(navigation.distance_m(c['latitude'], c['longitude'], p['latitude'], p['longitude']) > 50
                                         for p in places)]
        places += extra
        if not any(p['official_listing'] for p in places):
            result |= {'source': 'OpenStreetMap', 'source_url': 'https://www.openstreetmap.org', 'coverage': 'OpenStreetMap'}
    places.sort(key=lambda item: (item['distance_m'], item['id']))
    return result | {'places': places[:limit]}


def _route_json(url, params, attempts=2):
    """Bound automatic comparisons so one provider cannot stall the screen.
    Public OSRM / Open-Meteo occasionally drop a connection: retry once, briefly."""
    for attempt in range(attempts):
        try:
            response = requests.get(url, params=params,
                headers={'User-Agent': config.HTTP_USER_AGENT}, timeout=(4, 12))
            response.raise_for_status()
            data = response.json()
            if not isinstance(data, dict):
                raise ValueError('Invalid route response')
            return data
        except (requests.RequestException, ValueError) as exc:
            if attempt + 1 == attempts:
                raise sources.UpstreamError('Directions are temporarily unavailable. Please try again.') from exc
            time.sleep(.6)


def _route(lat, lon, place, mode='driving'):
    return navigation.road_routes_between(lat, lon, place['latitude'], place['longitude'],
                                          place, fetch_json=_route_json, mode=mode)


def _road_table(lat, lon, places, mode):
    """Road-network distance (m) and duration (s) from the user to every candidate, one request."""
    coordinates = ';'.join([f'{lon},{lat}'] + [f"{p['longitude']},{p['latitude']}" for p in places])
    data = _route_json(f'{navigation.osrm_base(mode)}/table/v1/driving/{coordinates}',
                       {'sources': '0', 'annotations': 'distance,duration'})
    try:
        if data.get('code') != 'Ok':
            raise ValueError
        distances, durations = data['distances'][0][1:], data['durations'][0][1:]
        if len(distances) != len(places) or len(durations) != len(places):
            raise ValueError
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        raise sources.UpstreamError('Road distances are temporarily unavailable.') from exc
    return distances, durations


# --- Terrain ---------------------------------------------------------------
_elevation_cache = {}
_elevation_lock = threading.Lock()


def _elevation_key(lat, lon):
    # The DEM has ~90 m cells; ~110 m rounding loses nothing and dedupes overlapping routes.
    return round(lat, 3), round(lon, 3)


def elevations(points):
    """Ground elevation in metres for (lat, lon) points. Raises UpstreamError when unavailable."""
    keys = list(dict.fromkeys(_elevation_key(*point) for point in points))
    with _elevation_lock:
        missing = [key for key in keys if key not in _elevation_cache]
    batches = [missing[i:i + 100] for i in range(0, len(missing), 100)]  # API limit per request

    def fetch(batch):
        data = _route_json(config.OPEN_METEO_ELEVATION_URL, {
            'latitude': ','.join(f'{lat:.3f}' for lat, _ in batch),
            'longitude': ','.join(f'{lon:.3f}' for _, lon in batch)})
        values = data.get('elevation')
        if not isinstance(values, list) or len(values) != len(batch):
            raise sources.UpstreamError('Invalid elevation response')
        return dict(zip(batch, values))

    if batches:
        with ThreadPoolExecutor(max_workers=min(4, len(batches))) as executor:
            results = list(executor.map(fetch, batches))
        with _elevation_lock:
            if len(_elevation_cache) > 50000:  # static data; bound memory only
                _elevation_cache.clear()
            for result in results:
                _elevation_cache.update(result)
    with _elevation_lock:
        return {key: _elevation_cache.get(key) for key in keys}


def _sample(coordinates, count=20):
    """Evenly spaced points (by distance) along a GeoJSON [lon, lat] line, as (lat, lon)."""
    if len(coordinates) <= count:
        return [(lat, lon) for lon, lat in coordinates]
    cumulative = [0.0]
    for (lon1, lat1), (lon2, lat2) in zip(coordinates, coordinates[1:]):
        cumulative.append(cumulative[-1] + navigation.distance_m(lat1, lon1, lat2, lon2))
    total, points, index = cumulative[-1], [], 0
    for i in range(count):
        target = total * i / (count - 1)
        while index < len(cumulative) - 1 and cumulative[index] < target:
            index += 1
        lon, lat = coordinates[index]
        points.append((lat, lon))
    return points


# --- Terrain ranking for user-selected, unverified destinations -------------
# Used only to pick among OSRM alternatives when the user chooses an unverified
# place themselves. Penalties are in minutes of driving time, so "cost" reads as "how many minutes
# longer would I accept to avoid this". Illustrative, uncalibrated weights.
PROFILE_SAMPLES = 20
LOW_GROUND_M = 5.0          # Jakarta's flood-prone coastal / riverside plain
W_DESCENT = 2.0             # per metre the route drops below your starting ground
W_LOW_GROUND = 1.5          # per metre the route's lowest point is under LOW_GROUND_M
W_DEST_LOWER = 3.0          # per metre the destination is lower than where you are
W_DEST_HIGHER = 1.0         # reward per metre the destination is higher than you ...
DEST_HIGHER_CAP_M = 10.0    # ... capped, so far-away hills don't win by default
TUNNEL_PENALTY_MIN = 15.0   # each underpass / tunnel (first places to flood)
UNOFFICIAL_PENALTY_MIN = 10.0  # mapped assembly point vs published BPBD location


def assess(route, origin_elevation, profile, destination_elevation):
    """Safety cost (lower is better) and the facts behind it for one route."""
    minutes = route['duration_s'] / 60
    tunnels = route.get('tunnel_segments', 0)
    official = route['destination'].get('official_listing') is True
    cost = minutes + tunnels * TUNNEL_PENALTY_MIN + (0 if official else UNOFFICIAL_PENALTY_MIN)
    flags = (['underpass'] if tunnels else []) + ([] if official else ['unofficial_destination'])
    terrain = None not in (origin_elevation, destination_elevation) and profile and None not in profile
    safety = {'terrain_checked': bool(terrain), 'tunnel_segments': tunnels, 'official_listing': official}
    if terrain:
        lowest = min(profile + [destination_elevation])
        descent = max(0.0, origin_elevation - lowest)
        low_ground = max(0.0, LOW_GROUND_M - lowest)
        rise = destination_elevation - origin_elevation
        cost += W_DESCENT * descent + W_LOW_GROUND * low_ground
        cost += W_DEST_LOWER * -rise if rise < 0 else -W_DEST_HIGHER * min(rise, DEST_HIGHER_CAP_M)
        flags += (['drops_below_start'] if descent >= 2 else []) + (['low_ground'] if low_ground > 0 else [])
        flags += ['destination_lower'] if rise <= -1 else ['destination_higher'] if rise >= 1 else []
        safety |= {'origin_elevation_m': round(origin_elevation, 1),
                   'destination_elevation_m': round(destination_elevation, 1),
                   'lowest_point_m': round(lowest, 1), 'descent_m': round(descent, 1)}
    return round(cost, 2), safety | {'flags': flags, 'cost_min': round(cost, 2)}


NETWORK_SOURCE = {'walking': 'OSRM foot network (OpenStreetMap)', 'limited_mobility': 'OSRM foot network (OpenStreetMap), slower pace',
                  'driving': 'OSRM car network (OpenStreetMap)'}
SITUATION_FIELDS = ('location', 'floor', 'immediate_danger', 'building_unsafe', 'official_evacuation',
                    'official_shelter_in_place')


def _time_factor(mode):
    return policy.LIMITED_MOBILITY_TIME_FACTOR if mode == 'limited_mobility' else 1.0


def _strip(step):
    return {key: value for key, value in step.items() if key != 'geometry'}


def _route_out(route, mode):
    route = dict(route)
    route['steps'] = [_strip(step) for step in route.get('steps', [])]
    route['mode'] = mode
    return route


def recommend(lat, lon, mode='walking', party_size=1, situation=None, destination_id=None,
              max_distance_m=None, area_risk=None, now=None):
    now = now or datetime.now(timezone.utc)
    situation = {key: value for key, value in (situation or {}).items() if key in SITUATION_FIELDS and value is not None}
    user = situation | {'party_size': party_size}
    if mode == 'limited_mobility':
        user |= {'mobility_limited': True, 'step_free_required': True}
    limits = policy.limits_for(mode, max_distance_m)
    cfg = policy.config_for(mode, max_distance_m)
    stages = policy.radius_stages(limits['max_distance_m'])
    network = routing.NETWORK_MODE[mode]
    assessment, advisories = routing.assess_user(user)
    shelter_feed, road_feed = feeds.shelter_status(), feeds.road_conditions()
    zones = road_feed['zones'] if road_feed else []
    demo = config.DEMO_SHELTERS
    # Simulated shelters (demo only): evidence for them is merged in, real feed status is still reported as is.
    status_feed = shelter_feed
    if demo:
        status_feed = {'source': (shelter_feed or {}).get('source', demo_shelters.SOURCE),
                       'shelters': {**(shelter_feed or {}).get('shelters', {}), **demo_shelters.shelter_status(now)}}
        zones = zones + [demo_shelters.road_zone(lat, lon, now)]
    result = {
        'origin': {'latitude': lat, 'longitude': lon}, 'mode': mode, 'party_size': party_size,
        'limits': limits | {'buffer_min': cfg.buffer_min, 'shelter_stay_min': cfg.shelter_stay_min,
                            'risk_threshold': cfg.risk_threshold, 'experimental_defaults': True},
        'assessment': assessment, 'advisories': advisories, 'situation': situation,
        'search_stages': [], 'radius_m': stages[-1], 'places': [], 'route': None, 'routes': [],
        'explanation': [], 'generated_at': now.isoformat(timespec='seconds'),
        'expires_at': (now + timedelta(seconds=config.EVACUATION_ROUTE_TTL_S)).isoformat(timespec='seconds'),
        'data_status': {
            'shelter_status': 'verified_feed' if shelter_feed else 'unavailable',
            'road_conditions': 'verified_feed' if road_feed else 'unavailable',
            'flood_arrival': 'verified_feed' if road_feed else 'unavailable',
            'road_distance': 'estimated',
            'area_flood_risk': {'value': area_risk, 'kind': 'estimated_area_level_model',
                                'used_for_routing': False} if area_risk else 'unavailable',
        },
        'flood_aware': bool(road_feed),
        'demo_shelters': demo,
        'notice': 'Decision support only, not a guarantee of safety. Follow official instructions; '
                  'never walk or drive through floodwater. Emergency: 112.',
    }
    # Official instructions and emergencies come first: no route is produced.
    if assessment in ('EMERGENCY_ASSISTANCE', 'FOLLOW_OFFICIAL_SHELTER_IN_PLACE'):
        return result | {'status': assessment, 'source': None, 'source_url': None}

    listing = nearby(lat, lon, stages[-1])
    places = listing['places']
    if demo:
        places = sorted(demo_shelters.places(lat, lon, navigation.distance_m) + places,
                        key=lambda item: (item['distance_m'], item['id']))[:MAX_CANDIDATES]
    if destination_id and not any(place['id'] == destination_id for place in places):
        return None
    result |= {key: listing.get(key) for key in ('source', 'source_url', 'retrieved_at', 'coverage')}
    result['data_status']['map_candidates'] = listing.get('map_candidates', 'not_needed')

    # 1. Classify every candidate within the largest permitted radius.
    records, assessments = {}, {}
    for place in places:
        records[place['id']] = feeds.shelter_record(place, status_feed)
        assessments[place['id']], _ = routing.assess_shelter(records[place['id']], now, cfg, user, network)

    # 2. Actual road-network distance / time against the mode's limits.
    failures = []
    distances = durations = [None] * len(places)
    if places:
        try:
            distances, durations = sources.cache.get_or_set(
                ('evacuation-table', lat, lon, mode, tuple(p['id'] for p in places)), 60,
                lambda: _road_table(lat, lon, places, mode))
        except sources.UpstreamError as exc:
            failures.append(str(exc))
    enriched = []
    for place, distance, duration in zip(places, distances, durations):
        a = assessments[place['id']]
        seconds = duration * _time_factor(mode) if routing.number(duration) else None
        within = (None if not routing.number(distance) or seconds is None else
                  distance <= limits['max_distance_m'] and seconds / 60 <= limits['max_trip_min'])
        enriched.append(place | {
            'classification': a['classification'], 'failed_checks': a['failed_checks'],
            'unverified_checks': a['unverified_checks'], 'suitability_score': a['suitability_score'],
            'missing_score_factors': a['missing_score_factors'] if a['suitability_score'] is not None else [],
            'road_distance_m': round(distance) if routing.number(distance) else None,
            'road_duration_s': round(seconds) if seconds is not None else None,
            'within_limits': within, 'verified': a['classification'] == routing.VERIFIED})
    result['places'] = enriched

    # 3. Progressive stages: route verified candidates only, stop at the first stage with a route.
    plan_result = None
    for radius in stages:
        in_stage = [p for p in enriched if p['distance_m'] <= radius]
        verified = [p for p in in_stage if p['verified'] and p['within_limits'] is not False]
        log = {'radius_m': radius, 'candidates': len(in_stage), 'verified': len(verified), 'routes': 0}
        if verified:
            plan_result = _route_verified(lat, lon, verified, records, zones, cfg, user, mode, now, failures)
            log['routes'] = len(plan_result['routes'])
        result['search_stages'].append(log)
        if plan_result and plan_result['routes']:
            result['radius_m'] = radius
            break
    routes = plan_result['routes'] if plan_result else []
    result['routes'] = routes
    result['route'] = routes[0] if routes else None

    if destination_id:
        if destination_id not in {r['destination']['id'] for r in routes}:
            # A verified place outside the top-ranked options: search routes to it alone.
            chosen = next((p for p in enriched if p['id'] == destination_id and p['verified']
                           and p['within_limits'] is not False), None)
            if chosen:
                routes = _route_verified(lat, lon, [chosen], records, zones, cfg, user, mode, now, failures)['routes']
        return result | _selected(lat, lon, destination_id, enriched, routes, zones, limits, mode, network, failures)

    if routes:
        result['status'] = 'ROUTE_FOUND'
    else:
        result['status'] = 'NO_ELIGIBLE_SHELTER'
        result['explanation'] = _explain(enriched, plan_result, shelter_feed, road_feed, failures)
        if listing.get('map_candidates') == 'unavailable':
            result['explanation'].append('MAP_CANDIDATES_UNAVAILABLE')
    result['comparison_complete'] = not failures
    return result


def _route_verified(lat, lon, verified, records, zones, cfg, user, mode, now, failures):
    """Risk-aware constrained search over the real road segments to verified shelters."""
    def fetch(place):
        try:
            return place['id'], sources.cache.get_or_set(('evacuation-routes', lat, lon, mode, place['id']), 60,
                                                         lambda: _route(lat, lon, place, mode))
        except sources.UpstreamError as exc:
            failures.append(str(exc))
            return place['id'], []

    with ThreadPoolExecutor(max_workers=3) as executor:  # gentle on public OSRM
        fetched = dict(executor.map(fetch, verified))
    by_id = {p['id']: p for p in verified}
    routes_by_place = {pid: routes for pid, routes in fetched.items() if routes}
    snapshot, step_index = feeds.build_snapshot(lat, lon, routes_by_place, records, zones,
                                                routing.NETWORK_MODE[mode], _time_factor(mode))
    plan_result = routing.plan(snapshot, 'origin', user=user, cfg=cfg, now=now, mode=mode)
    out, seen = [], set()
    for r in plan_result['routes']:
        place = by_id[r['shelter_id'].removeprefix('shelter:')]
        steps = [step_index[edge_id] for edge_id in r['edge_ids']]
        coordinates = []
        for step in steps:
            coordinates += step['geometry'] if not coordinates else step['geometry'][1:]
        # Overlapping OSRM routes give parallel edges: the same road path can come back more than once.
        key = (place['id'], round(r['distance_m']), round(r['eta_min'], 1))
        if key in seen:
            continue
        seen.add(key)
        out.append({
            'destination': place, 'origin': {'latitude': lat, 'longitude': lon},
            'geometry': {'type': 'LineString', 'coordinates': coordinates},
            'distance_m': round(r['distance_m']), 'duration_s': round(r['eta_min'] * 60), 'mode': mode,
            'steps': [_strip(step) for step in steps] + [{'instruction': 'Arrive', 'maneuver_type': 'arrive',
                                                          'modifier': '', 'road_name': '', 'distance_m': 0, 'duration_s': 0}],
            'categories': r['categories'], 'risk_weighted_cost': r['cost'], 'joint_cost': r['joint_cost'],
            'max_segment_or_shelter_risk': r['max_segment_or_shelter_risk'], 'shelter_score': r['shelter_score'],
            'verified': True, 'recommended': True, 'source': 'OSRM / OpenStreetMap + verified evidence feeds'})
    return plan_result | {'routes': out}


def _selected(lat, lon, destination_id, places, routes, zones, limits, mode, network, failures):
    """The user picked a destination themselves."""
    place = next(p for p in places if p['id'] == destination_id)
    chosen = next((r for r in routes if r['destination']['id'] == destination_id), None)
    if chosen:
        return {'route': chosen, 'status': 'ROUTE_FOUND'}
    if place['classification'] == routing.INELIGIBLE:
        return {'route': None, 'status': 'DESTINATION_INELIGIBLE', 'explanation': place['failed_checks']}
    if place['verified']:
        # Verified site with no route meeting the constraints: never fall back to plain directions.
        return {'route': None, 'status': 'DESTINATION_NO_ELIGIBLE_ROUTE', 'explanation': ['NO_ROUTE_WITHIN_CONSTRAINTS']}
    if place['within_limits'] is False:
        return {'route': None, 'status': 'DESTINATION_EXCEEDS_LIMITS', 'explanation': ['CANDIDATES_EXCEED_LIMITS']}
    try:
        options = sources.cache.get_or_set(('evacuation-routes', lat, lon, mode, place['id']), 60,
                                           lambda: _route(lat, lon, place, mode))
    except sources.UpstreamError as exc:
        failures.append(str(exc))
        return {'route': None, 'status': 'DIRECTIONS_UNAVAILABLE', 'explanation': ['ROUTING_SERVICE_UNAVAILABLE']}
    factor = _time_factor(mode)
    usable = []
    for option in options or []:
        option = dict(option, duration_s=round(option['duration_s'] * factor))
        if option['distance_m'] > limits['max_distance_m'] or option['duration_s'] / 60 > limits['max_trip_min']:
            continue
        if feeds.known_blocked(option, zones, network):   # verified closure/flooding on the way
            continue
        usable.append(option)
    if not usable:
        return {'route': None, 'status': 'DESTINATION_EXCEEDS_LIMITS' if options else 'NO_ROUTE',
                'explanation': ['CANDIDATES_EXCEED_LIMITS' if options else 'NO_CONNECTED_ROUTE']}
    # Among unverified directions, prefer what we can estimate: terrain, underpasses, time.
    samples = [_sample(r.get('geometry', {}).get('coordinates', []), PROFILE_SAMPLES) for r in usable]
    points = [(lat, lon), (place['latitude'], place['longitude'])] + [pt for s in samples for pt in s]
    try:
        heights = elevations(points)
    except sources.UpstreamError:
        heights = {}
    height = lambda point: heights.get(_elevation_key(*point))
    for option, sample in zip(usable, samples):
        _, option['safety'] = assess(option, height((lat, lon)), [height(pt) for pt in sample],
                                     height((place['latitude'], place['longitude'])))
    usable.sort(key=lambda r: (r['safety']['cost_min'], r['duration_s']))
    return {'route': _route_out(usable[0], mode) | {'verified': False, 'recommended': False,
                                                    'categories': ['user_selected_unverified']},
            'status': 'USER_SELECTED_UNVERIFIED', 'explanation': place['unverified_checks']}


def _explain(places, plan_result, shelter_feed, road_feed, failures):
    """Why no eligible shelter was found. Missing routes never mean staying is safe."""
    why = []
    if not places:
        why.append('NO_LISTED_SHELTERS_IN_RANGE')
    elif not any(p['verified'] for p in places):
        why.append('NO_VERIFIED_SHELTER')
    if places and not any(p.get('official_listing') for p in places):
        why.append('ONLY_MAP_CANDIDATES')
    if not shelter_feed:
        why.append('SHELTER_STATUS_UNAVAILABLE')
    if any(p['classification'] == routing.INELIGIBLE for p in places):
        why.append('SHELTERS_INELIGIBLE')
    if any(p['within_limits'] is False for p in places):
        why.append('CANDIDATES_EXCEED_LIMITS')
    if not road_feed:
        why.append('ROAD_CONDITIONS_UNAVAILABLE')
    for reason in (plan_result or {}).get('explanation', []):
        if reason not in why and reason != 'NO_VERIFIED_SHELTER':
            why.append(reason)
    if failures:
        why.append('ROUTING_SERVICE_UNAVAILABLE')
    return why
