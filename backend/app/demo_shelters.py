"""Two SIMULATED government-verified shelters for demos.

No real shelter currently has a live verified status feed, so the evacuation
screen would always end in "No eligible evacuation shelter found". With
AIR_DEMO_SHELTERS enabled (see config), two dummy shelters are placed near the
user, each with a fresh, fully evidenced status record and a road-condition zone
around the user, so the whole verified pipeline (classification, constrained
routing, ranking) runs end to end.

Everything here is fake and labelled as such (id prefix "demo/", "(Demo)" in
the name, category "demo_shelter", source "SIMULASI"). Demo mode is
off unless AIR_DEMO_SHELTERS=1 is set; never enable it for real use.
"""
from __future__ import annotations

from datetime import timedelta
from math import cos, radians

SOURCE = 'SIMULASI - data dummy AIR (bukan data resmi pemerintah)'

# (id, name, address, bearing offset north/east in metres, capacity, score inputs)
_SHELTERS = (
    dict(id='demo/1', name='Gedung Serbaguna Siaga Banjir (Demo)',
         address='Shelter simulasi · data dummy, bukan data resmi BPBD',
         north_m=260, east_m=180, capacity_total=250, capacity_remaining=140,
         risk=.04, access_quality=.9, facility_quality=.85, inclusive_access=.8, communications=.9),
    dict(id='demo/2', name='GOR Evakuasi Terpadu (Demo)',
         address='Shelter simulasi · data dummy, bukan data resmi BPBD',
         north_m=-320, east_m=-290, capacity_total=600, capacity_remaining=420,
         risk=.08, access_quality=.8, facility_quality=.9, inclusive_access=.7, communications=.8),
)
ZONE_RADIUS_M = 6000  # covers every road reachable within the driving limit


def _offset(lat, lon, north_m, east_m):
    return lat + north_m / 111_320, lon + east_m / (111_320 * cos(radians(lat)))


def places(lat, lon, distance_m):
    """Catalog-style place records for the two dummy shelters near (lat, lon)."""
    out = []
    for s in _SHELTERS:
        s_lat, s_lon = _offset(lat, lon, s['north_m'], s['east_m'])
        out.append({
            'id': s['id'], 'name': s['name'], 'address': s['address'],
            'latitude': round(s_lat, 6), 'longitude': round(s_lon, 6),
            'distance_m': round(distance_m(lat, lon, s_lat, s_lon)), 'distance_type': 'straight_line',
            'kind': 'Simulated verified shelter (demo)', 'category': 'demo_shelter',
            'source': SOURCE, 'official_listing': True, 'verified': False, 'demo': True,
            'osm_url': f'https://www.openstreetmap.org/?mlat={s_lat:.6f}&mlon={s_lon:.6f}#map=18/{s_lat:.6f}/{s_lon:.6f}',
        })
    return out


def shelter_status(now):
    """Fresh, fully evidenced status records keyed by demo id."""
    stamp = lambda minutes: (now + timedelta(minutes=minutes)).isoformat(timespec='seconds')
    return {s['id']: {
        'official': True, 'open': True, 'verified': True, 'closed': False, 'flooded': False, 'accessible': True,
        'risk': s['risk'], 'source': SOURCE, 'observed_at': stamp(-1), 'valid_until': stamp(6 * 60),
        'flood_arrival_at': None, 'no_flood_expected_through_validity': True, 'available_until': None,
        'capacity_total': s['capacity_total'], 'capacity_remaining': s['capacity_remaining'],
        'structurally_assessed_safe': True, 'secondary_hazards_cleared': True, 'entrance_verified': True,
        'essential_services_available': True, 'drainage_assessed_adequate': True,
        'flood_level_assessment_verified': True, 'same_vertical_datum': True,
        'refuge_floor_elevation_lower_m': 12.0, 'forecast_water_elevation_upper_m': 6.0, 'required_clearance_m': 1.0,
        'access_modes': ['walking', 'driving'], 'step_free_access': True,
        'access_quality': s['access_quality'], 'facility_quality': s['facility_quality'],
        'inclusive_access': s['inclusive_access'], 'communications': s['communications'],
    } for s in _SHELTERS}


def road_zone(lat, lon, now):
    """One verified, dry road-condition zone around the user."""
    stamp = lambda minutes: (now + timedelta(minutes=minutes)).isoformat(timespec='seconds')
    return {'center': [lat, lon], 'radius_m': ZONE_RADIUS_M, 'closed': False, 'flooded': False,
            'accessible': True, 'verified': True, 'risk': .1, 'source': SOURCE,
            'observed_at': stamp(-1), 'valid_until': stamp(6 * 60), 'flood_arrival_at': None,
            'no_flood_expected_through_validity': True, 'modes': ['walking', 'driving'], 'step_free_access': True}
