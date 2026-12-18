"""Server-side evidence for evacuation routing, and the live road-segment graph.

Two optional JSON feeds (schemas in backend/data/README.md) supply verified,
timestamped evidence. They are read only on the server, never from the browser:

  * shelter status   - opening, capacity, structure, clearance, horizon ... per shelter id
  * road conditions  - zones (circle) stating closure / flooding / risk / flood arrival

A missing feed, a missing field, or a road segment not fully covered by a zone
stays *unknown*, and the routing engine treats unknown as not eligible.
Nothing here derives street-level flood timing from AIR's area-level model.
"""
from __future__ import annotations

import json
import threading
from pathlib import Path

from . import config, navigation
from .evacuation import routing

SHELTER_FIELDS = {
    'official', 'open', 'verified', 'closed', 'flooded', 'accessible', 'risk', 'source',
    'observed_at', 'valid_until', 'flood_arrival_at', 'no_flood_expected_through_validity',
    'available_until', 'capacity_total', 'capacity_remaining', 'structurally_assessed_safe',
    'secondary_hazards_cleared', 'entrance_verified', 'essential_services_available',
    'flood_level_assessment_verified', 'same_vertical_datum', 'drainage_assessed_adequate',
    'refuge_floor_elevation_lower_m', 'forecast_water_elevation_upper_m', 'required_clearance_m',
    'access_modes', 'step_free_access', 'access_quality', 'facility_quality', 'inclusive_access',
    'communications',
}

_cache: dict[Path, tuple[float, dict | None]] = {}
_lock = threading.Lock()


def _load(path: Path) -> dict | None:
    """Parsed feed, reloaded whenever the file changes. None when absent or invalid."""
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return None
    with _lock:
        hit = _cache.get(path)
        if hit and hit[0] == mtime:
            return hit[1]
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
        if not isinstance(data, dict) or not isinstance(data.get('source'), str):
            data = None
    except (OSError, ValueError):
        data = None
    with _lock:
        _cache[path] = (mtime, data)
    return data


def shelter_status() -> dict | None:
    data = _load(config.SHELTER_STATUS_FILE)
    return data if data and isinstance(data.get('shelters'), dict) else None


def road_conditions() -> dict | None:
    data = _load(config.ROAD_CONDITIONS_FILE)
    return data if data and isinstance(data.get('zones'), list) else None


def shelter_record(place: dict, feed: dict | None) -> dict:
    """Catalog place + verified status. A published BPBD listing counts as official
    designation; every operational fact must come from the status feed."""
    record = {'name': place['name'], 'latitude': place['latitude'], 'longitude': place['longitude'],
              'official': True if place.get('official_listing') is True else None}
    status = (feed or {}).get('shelters', {}).get(place['id'])
    if isinstance(status, dict):
        record |= {key: value for key, value in status.items() if key in SHELTER_FIELDS}
        record.setdefault('source', feed['source'])
    return record


def _ts(value):
    try:
        return routing.timestamp(value)
    except (ValueError, TypeError):
        return None


def segment_evidence(coordinates: list, zones: list, network: str) -> dict:
    """Most conservative combination of every zone touching a segment.
    Returns {} (unknown) unless start, middle and end are all covered."""
    if not coordinates:
        return {}
    points = [coordinates[0], coordinates[len(coordinates) // 2], coordinates[-1]]
    hits = {}
    for lon, lat in points:
        covering = [z for z in zones if isinstance(z.get('center'), list) and len(z['center']) == 2
                    and routing.number(z.get('radius_m'))
                    and navigation.distance_m(lat, lon, *z['center']) <= z['radius_m']]
        if not covering:
            return {}
        hits.update((id(z), z) for z in covering)
    zones = list(hits.values())

    def earliest(field):
        values = [(t, z[field]) for z in zones if (t := _ts(z.get(field))) is not None]
        return min(values)[1] if values else None

    observed = [(t, z['observed_at']) for z in zones if (t := _ts(z.get('observed_at'))) is not None]
    arrivals = [z for z in zones if z.get('flood_arrival_at') is not None]
    risks = [z.get('risk') for z in zones]
    return {
        'closed': True if any(z.get('closed') is True for z in zones) else (False if all(z.get('closed') is False for z in zones) else None),
        'flooded': True if any(z.get('flooded') is True for z in zones) else (False if all(z.get('flooded') is False for z in zones) else None),
        'accessible': False if any(z.get('accessible') is False for z in zones) else (True if all(z.get('accessible') is True for z in zones) else None),
        'verified': all(z.get('verified') is True for z in zones),
        'risk': max(risks) if all(routing.number(r) for r in risks) else None,
        'source': '; '.join(sorted({str(z.get('source') or '') for z in zones} - {''})) or None,
        # Oldest observation and earliest expiry/arrival: the conservative choice.
        'observed_at': min(observed)[1] if len(observed) == len(zones) else None,
        'valid_until': earliest('valid_until') if all(_ts(z.get('valid_until')) for z in zones) else None,
        'flood_arrival_at': earliest('flood_arrival_at') if arrivals else None,
        'no_flood_expected_through_validity': not arrivals and all(z.get('no_flood_expected_through_validity') is True for z in zones),
        'modes': [network] if all(network in (z.get('modes') or []) for z in zones) else [],
        'step_free_access': True if all(z.get('step_free_access') is True for z in zones) else None,
        'official_route_allowed': all(z.get('official_route_allowed') is True for z in zones),
    }


def known_blocked(route: dict, zones: list, network: str) -> bool:
    """True when verified evidence says a segment of this route is closed, flooded or inaccessible."""
    for step in route.get('steps', []):
        evidence = segment_evidence(step.get('geometry') or [], zones, network)
        if evidence.get('closed') is True or evidence.get('flooded') is True or evidence.get('accessible') is False:
            return True
    return False


def build_snapshot(lat: float, lon: float, routes_by_place: dict, records: dict, zones: list,
                   network: str, time_factor: float = 1.0) -> tuple[dict, dict]:
    """Union of real OSRM routes as a directed segment graph for air_routing.plan.
    One edge per OSRM step (actual road distance and time); shared junctions merge."""
    nodes = {'origin': [lon, lat]}
    edges, shelters, step_index = [], [], {}
    for place_id, routes in routes_by_place.items():
        shelter_node = f'shelter:{place_id}'
        record = records[place_id]
        nodes[shelter_node] = [record['longitude'], record['latitude']]
        shelters.append(record | {'node': shelter_node})
        for ri, route in enumerate(routes):
            steps = [s for s in route.get('steps', []) if s.get('distance_m', 0) > 0 and len(s.get('geometry') or []) >= 2]
            previous = 'origin'
            for si, step in enumerate(steps):
                end = step['geometry'][-1]
                node = shelter_node if si == len(steps) - 1 else f'{end[1]:.5f},{end[0]:.5f}'
                if node == previous:
                    continue
                nodes.setdefault(node, end)
                edge_id = f'{place_id}#{ri}.{si}'
                edges.append({'id': edge_id, 'u': previous, 'v': node, 'length_m': step['distance_m'],
                              'travel_min': max(step.get('duration_s', 0), 1) / 60 * time_factor}
                             | segment_evidence(step['geometry'], zones, network))
                step_index[edge_id] = step
                previous = node
    return {'demo': False, 'nodes': nodes, 'edges': edges, 'shelters': shelters,
            'official_routes_only': False}, step_index
