"""Live evacuation pipeline: classification, limits, verified routing, empty states.

Network services (OSRM, elevation) are replaced with deterministic fakes; the
evidence feeds are written to temporary files exactly as an operator would.
"""
import json
from datetime import datetime, timedelta, timezone

import pytest

from app import config, evacuation_locations as locations, navigation, sources

ORIGIN = (-6.2, 106.8)


def stamp(minutes):
    return (datetime.now(timezone.utc) + timedelta(minutes=minutes)).isoformat()


def place(index, lon, name=None, lat=-6.2):
    distance = navigation.distance_m(*ORIGIN, lat, lon)
    return dict(id=f'bpbd/{index}', name=name or f'Shelter {index}', latitude=lat, longitude=lon,
                distance_m=round(distance), official_listing=True, verified=False)


def verified(**extra):
    """A shelter-status record with every mandatory check evidenced."""
    return dict(official=True, open=True, verified=True, closed=False, flooded=False, accessible=True,
                risk=.05, source='TEST BPBD FEED', observed_at=stamp(-1), valid_until=stamp(120),
                no_flood_expected_through_validity=True, capacity_total=100, capacity_remaining=60,
                structurally_assessed_safe=True, secondary_hazards_cleared=True, entrance_verified=True,
                essential_services_available=True, flood_level_assessment_verified=True,
                same_vertical_datum=True, drainage_assessed_adequate=True,
                refuge_floor_elevation_lower_m=9, forecast_water_elevation_upper_m=6, required_clearance_m=1,
                access_modes=['walking', 'driving'], step_free_access=True, access_quality=.8,
                facility_quality=.8, inclusive_access=.8, communications=.8) | extra


def zone(lat, lon, radius, **extra):
    return dict(center=[lat, lon], radius_m=radius, closed=False, flooded=False, accessible=True,
                verified=True, risk=.05, source='TEST ROAD FEED', observed_at=stamp(-1),
                valid_until=stamp(120), no_flood_expected_through_validity=True,
                modes=['walking', 'driving'], step_free_access=True) | extra


CLEAR = zone(*ORIGIN, 20000)


def route(dest, via, seconds=(120, 120), metres=(200, 200)):
    o, m, e = [ORIGIN[1], ORIGIN[0]], [via[1], via[0]], [dest['longitude'], dest['latitude']]
    step = lambda geometry, d, t, kind: dict(distance_m=d, duration_s=t, geometry=geometry, maneuver_type=kind,
                                             modifier='', road_name='Jalan Test', instruction=kind)
    return dict(destination=dest, origin={'latitude': ORIGIN[0], 'longitude': ORIGIN[1]},
                geometry={'type': 'LineString', 'coordinates': [o, m, e]}, distance_m=sum(metres),
                duration_s=sum(seconds), tunnel_segments=0, mode='walking',
                steps=[step([o, m], metres[0], seconds[0], 'depart'), step([m, e], metres[1], seconds[1], 'turn'),
                       step([e, e], 0, 0, 'arrive')])


@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    sources.cache.clear()
    monkeypatch.setattr(config, 'SHELTER_STATUS_FILE', tmp_path / 'shelter_status.json')
    monkeypatch.setattr(config, 'ROAD_CONDITIONS_FILE', tmp_path / 'road_conditions.json')
    monkeypatch.setattr(locations, 'elevations', lambda points: {})
    monkeypatch.setattr(config, 'DEMO_SHELTERS', False)
    yield
    sources.cache.clear()


class World:
    """Places, road distances, routes and feeds for one scenario."""
    def __init__(self, monkeypatch, tmp_path):
        self.places, self.table, self.routes = [], {}, {}
        self.tmp = tmp_path
        monkeypatch.setattr(locations, 'nearby', self.nearby)
        monkeypatch.setattr(locations, '_road_table', lambda lat, lon, places, mode:
                            ([self.table[p['id']][0] for p in places], [self.table[p['id']][1] for p in places]))
        monkeypatch.setattr(locations, '_route', lambda lat, lon, p, mode='walking': self.routes.get(p['id'], []))

    def nearby(self, lat, lon, radius, limit=25):
        found = sorted((p for p in self.places if p['distance_m'] <= radius), key=lambda p: p['distance_m'])
        return {'places': found[:limit], 'source': 'BPBD DKI Jakarta', 'source_url': 'https://example.test'}

    def add(self, p, road_m, road_s, routes=()):
        self.places.append(p)
        self.table[p['id']] = (road_m, road_s)
        self.routes[p['id']] = list(routes)
        return p

    def feeds(self, shelters=None, zones=None):
        if shelters is not None:
            (self.tmp / 'shelter_status.json').write_text(json.dumps({'source': 'TEST BPBD FEED', 'shelters': shelters}))
        if zones is not None:
            (self.tmp / 'road_conditions.json').write_text(json.dumps({'source': 'TEST ROAD FEED', 'zones': zones}))


@pytest.fixture
def world(monkeypatch, tmp_path):
    return World(monkeypatch, tmp_path)


def test_catalog_has_published_coordinates_without_invented_live_status():
    data = locations.catalog()
    assert len(data['places']) == 120
    assert len({p['id'] for p in data['places']}) == 120
    result = locations.nearby(-6.211314, 106.813643, 1000)
    assert result['places'][0]['name'] == 'Apartment Batavia'
    assert all(p['official_listing'] is True and p['verified'] is False for p in result['places'])


def test_verified_shelter_is_routed_with_joint_ranking(world):
    a = world.add(place(1, 106.803), 420, 300)
    world.routes['bpbd/1'] = [route(a, (-6.2, 106.8015))]
    world.feeds({'bpbd/1': verified()}, [CLEAR])
    result = locations.recommend(*ORIGIN)
    assert result['status'] == 'ROUTE_FOUND'
    chosen = result['route']
    assert chosen['destination']['id'] == 'bpbd/1' and chosen['verified'] and chosen['recommended']
    assert chosen['distance_m'] == 400 and chosen['duration_s'] == 240
    assert {'joint', 'fastest', 'lowest_risk'} <= set(chosen['categories'])
    assert 0 < chosen['shelter_score'] <= 100
    assert chosen['steps'][-1]['maneuver_type'] == 'arrive'
    assert all('geometry' not in s for s in chosen['steps'])
    assert result['data_status']['road_conditions'] == 'verified_feed'
    assert result['search_stages'][0] == {'radius_m': 500, 'candidates': 1, 'verified': 1, 'routes': 1}


def test_shelter_12_5_km_away_is_never_a_fallback(world):
    world.add(place(1, 106.913), 12500, 9000)   # ~12.5 km
    world.feeds({'bpbd/1': verified()}, [CLEAR])
    for mode in ('walking', 'driving', 'limited_mobility'):
        result = locations.recommend(*ORIGIN, mode=mode)
        assert result['status'] == 'NO_ELIGIBLE_SHELTER' and result['route'] is None
        assert result['places'] == []
        assert 'NO_LISTED_SHELTERS_IN_RANGE' in result['explanation']
    assert locations.recommend(*ORIGIN, mode='driving')['radius_m'] == 3000


def test_nearby_shelter_with_flooded_access_road(world):
    near = world.add(place(1, 106.802), 260, 200, [route(place(1, 106.802), (-6.2, 106.801))])
    far = world.add(place(2, 106.8, lat=-6.207), 900, 700, [route(place(2, 106.8, lat=-6.207), (-6.204, 106.8))])
    world.feeds({'bpbd/1': verified(), 'bpbd/2': verified()},
                [CLEAR, zone(-6.2, 106.801, 60, flooded=True)])
    result = locations.recommend(*ORIGIN)
    assert result['route']['destination']['id'] == far['id']
    assert all(r['destination']['id'] != near['id'] for r in result['routes'])
    # Picking the flooded one by hand never falls back to plain directions.
    picked = locations.recommend(*ORIGIN, destination_id=near['id'])
    assert picked['status'] == 'DESTINATION_NO_ELIGIBLE_ROUTE' and picked['route'] is None


def test_insufficient_capacity_for_group(world):
    a = world.add(place(1, 106.803), 420, 300)
    world.routes['bpbd/1'] = [route(a, (-6.2, 106.8015))]
    world.feeds({'bpbd/1': verified(capacity_remaining=3)}, [CLEAR])
    result = locations.recommend(*ORIGIN, party_size=5)
    assert result['status'] == 'NO_ELIGIBLE_SHELTER'
    assert result['places'][0]['classification'] == 'INELIGIBLE'
    assert 'INSUFFICIENT_CAPACITY' in result['places'][0]['failed_checks']
    assert 'SHELTERS_INELIGIBLE' in result['explanation']
    assert locations.recommend(*ORIGIN, party_size=3)['status'] == 'ROUTE_FOUND'


def test_unverified_high_rise_is_listed_but_never_recommended(world):
    tower = world.add(place(1, 106.802, 'Apartment Tower'), 250, 200)
    world.routes['bpbd/1'] = [route(tower, (-6.2, 106.801))]
    world.feeds({}, [CLEAR])   # no status record for the tower
    result = locations.recommend(*ORIGIN)
    assert result['status'] == 'NO_ELIGIBLE_SHELTER' and result['route'] is None
    listed = result['places'][0]
    assert listed['classification'] == 'UNVERIFIED_POTENTIAL_REFUGE'
    assert listed['suitability_score'] is None
    assert 'STRUCTURE_NOT_VERIFIED_SAFE' in listed['unverified_checks']
    # Directions on explicit request only, clearly not a recommendation.
    picked = locations.recommend(*ORIGIN, destination_id=tower['id'])
    assert picked['status'] == 'USER_SELECTED_UNVERIFIED'
    assert picked['route']['recommended'] is False and picked['route']['verified'] is False


def test_shelter_unavailable_before_arrival(world):
    a = world.add(place(1, 106.803), 420, 300, [route(place(1, 106.803), (-6.2, 106.8015))])
    world.feeds({'bpbd/1': verified(available_until=stamp(20))}, [CLEAR])
    result = locations.recommend(*ORIGIN)
    assert result['status'] == 'NO_ELIGIBLE_SHELTER'
    assert 'INSUFFICIENT_SHELTER_FORECAST_HORIZON' in result['places'][0]['failed_checks']
    # Horizon covers arrival + buffer but not the stay: rejected during the search.
    world.feeds({'bpbd/1': verified(available_until=stamp(38))})
    result = locations.recommend(*ORIGIN)
    assert result['route'] is None
    assert 'SHELTER_UNAVAILABLE_BEFORE_ARRIVAL_AND_STAY' in result['explanation']
    assert a['id'] == 'bpbd/1'


def test_limited_mobility_limits_and_step_free_access(world):
    near = world.add(place(1, 106.803), 420, 300, [route(place(1, 106.803), (-6.2, 106.8015))])
    world.add(place(2, 106.806), 700, 520, [route(place(2, 106.806), (-6.2, 106.803))])
    world.feeds({'bpbd/1': verified(step_free_access=False), 'bpbd/2': verified()}, [CLEAR])
    result = locations.recommend(*ORIGIN, mode='limited_mobility')
    assert result['limits']['max_distance_m'] == 500
    assert [p['id'] for p in result['places']] == ['bpbd/1']        # 2nd is beyond 500 m
    assert 'STEP_FREE_ACCESS_UNVERIFIED' in result['places'][0]['failed_checks']
    assert result['status'] == 'NO_ELIGIBLE_SHELTER'
    assert result['places'][0]['road_duration_s'] == 480             # 1.6x slower pace
    raised = locations.recommend(*ORIGIN, mode='limited_mobility', max_distance_m=1000)
    assert raised['route']['destination']['id'] == 'bpbd/2'
    assert near['id'] == 'bpbd/1'


def test_short_high_risk_vs_longer_low_risk_route(world):
    dest = place(1, 106.804)
    world.add(dest, 600, 600, [route(dest, (-6.2, 106.802), (90, 90), (200, 200)),
                               route(dest, (-6.203, 106.802), (240, 240), (350, 350))])
    world.feeds({'bpbd/1': verified()}, [CLEAR, zone(-6.2, 106.802, 40, risk=.5)])
    result = locations.recommend(*ORIGIN)
    fastest = next(r for r in result['routes'] if 'fastest' in r['categories'])
    safest = next(r for r in result['routes'] if 'lowest_risk' in r['categories'])
    assert fastest['duration_s'] < safest['duration_s']
    assert fastest['max_segment_or_shelter_risk'] > safest['max_segment_or_shelter_risk']
    assert result['route'] is safest or result['route']['geometry'] == safest['geometry']  # joint best = lower risk


def test_route_exceeding_max_distance_is_rejected(world):
    dest = world.add(place(1, 106.812), 2600, 1500)          # 1.3 km straight, 2.6 km by road
    world.routes['bpbd/1'] = [route(dest, (-6.2, 106.806), metres=(1300, 1300))]
    world.feeds({'bpbd/1': verified()}, [CLEAR])
    result = locations.recommend(*ORIGIN)
    assert result['places'][0]['within_limits'] is False
    assert result['status'] == 'NO_ELIGIBLE_SHELTER'
    assert 'CANDIDATES_EXCEED_LIMITS' in result['explanation']
    assert locations.recommend(*ORIGIN, destination_id='bpbd/1')['route'] is None


def test_missing_or_outdated_hazard_information(world):
    a = world.add(place(1, 106.803), 420, 300, [route(place(1, 106.803), (-6.2, 106.8015))])
    world.feeds({'bpbd/1': verified()})                      # no road feed at all
    result = locations.recommend(*ORIGIN)
    assert result['status'] == 'NO_ELIGIBLE_SHELTER'
    assert 'ROAD_CONDITIONS_UNAVAILABLE' in result['explanation']
    assert result['data_status']['flood_arrival'] == 'unavailable'
    world.feeds(zones=[zone(*ORIGIN, 20000, observed_at=stamp(-90))])   # stale
    assert locations.recommend(*ORIGIN)['route'] is None
    world.feeds(zones=[zone(*ORIGIN, 20000, flood_arrival_at=stamp(6))])  # floods before exit + buffer
    result = locations.recommend(*ORIGIN)
    assert result['route'] is None
    world.feeds({'bpbd/1': verified(observed_at=stamp(-60))}, [CLEAR])   # outdated shelter status
    assert locations.recommend(*ORIGIN)['places'][0]['classification'] == 'UNVERIFIED_POTENTIAL_REFUGE'
    assert a['id'] == 'bpbd/1'


def test_no_eligible_shelter_gives_reasons_not_a_fallback(world):
    world.add(place(1, 106.803), 420, 300)
    result = locations.recommend(*ORIGIN)
    assert result['status'] == 'NO_ELIGIBLE_SHELTER'
    assert result['route'] is None and result['routes'] == []
    assert result['explanation'][:2] == ['NO_VERIFIED_SHELTER', 'SHELTER_STATUS_UNAVAILABLE']
    assert result['search_stages'][-1]['radius_m'] == 2000
    assert 'Emergency: 112' in result['notice']


def test_emergency_and_official_instructions_come_first(world):
    world.add(place(1, 106.803), 420, 300)
    danger = locations.recommend(*ORIGIN, situation={'immediate_danger': True})
    assert danger['status'] == 'EMERGENCY_ASSISTANCE' and danger['places'] == []
    stay = locations.recommend(*ORIGIN, situation={'official_shelter_in_place': True})
    assert stay['status'] == 'FOLLOW_OFFICIAL_SHELTER_IN_PLACE'
    upper = locations.recommend(*ORIGIN, situation={'floor': 'upper', 'location': 'indoors'})
    assert 'UPPER_FLOOR_NOT_AUTOMATICALLY_SAFE' in upper['advisories']


def test_area_model_risk_is_labelled_not_used_as_street_timing(world):
    world.add(place(1, 106.803), 420, 300)
    result = locations.recommend(*ORIGIN, area_risk='High')
    assert result['data_status']['area_flood_risk'] == {'value': 'High', 'kind': 'estimated_area_level_model',
                                                         'used_for_routing': False}
    assert result['expires_at'] > result['generated_at']


def test_api_parameters(client, world):
    world.add(place(1, 106.803), 420, 300)
    response = client.get('/api/navigation/evacuate', params={'lat': -6.2, 'lon': 106.8, 'mode': 'limited_mobility',
                                                              'max_distance_m': 800, 'floor': 'upper'})
    assert response.status_code == 200 and response.headers['cache-control'] == 'no-store'
    assert response.json()['limits']['max_distance_m'] == 800


@pytest.mark.parametrize('params', [
    {'lat': 51, 'lon': 0}, {'lat': -6.2, 'lon': 106.8, 'destination_id': '../places'},
    {'lat': -6.2, 'lon': 106.8, 'radius': 99999}, {'lat': -6.2, 'lon': 106.8, 'mode': 'flying'},
    {'lat': -6.2, 'lon': 106.8, 'max_distance_m': 800}, {'lat': -6.2, 'lon': 106.8, 'party_size': 0},
    {'lat': -6.2, 'lon': 106.8, 'area_risk': 'Extreme'},
])
def test_destination_query_validation(client, params):
    assert client.get('/api/navigation/evacuate', params=params).status_code == 422


def test_map_candidates_fill_areas_without_published_sites(monkeypatch):
    """Outside DKI Jakarta: map places are listed, unverified, never recommended."""
    lat, lon = -6.2247, 106.6501   # Tangerang, ~8 km from the nearest BPBD Jakarta site
    candidate = dict(id='way/1', name='', category='school', latitude=lat, longitude=lon + .002,
                     distance_m=220, official_listing=False, verified=False, source='OpenStreetMap',
                     source_url='https://www.openstreetmap.org/way/1')
    monkeypatch.setattr(locations.navigation, 'candidate_places', lambda *args: [candidate])
    monkeypatch.setattr(locations, '_road_table', lambda lat, lon, places, mode: ([300] * len(places), [240] * len(places)))
    result = locations.recommend(lat, lon)
    assert result['status'] == 'NO_ELIGIBLE_SHELTER' and result['route'] is None
    assert result['places'][0]['classification'] == 'UNVERIFIED_POTENTIAL_REFUGE'
    assert 'NOT_OFFICIALLY_DESIGNATED' in result['places'][0]['unverified_checks']
    assert 'ONLY_MAP_CANDIDATES' in result['explanation']
    assert result['data_status']['map_candidates'] == 'included'

    def down(*args):
        raise sources.UpstreamError('overpass down')
    monkeypatch.setattr(locations.navigation, 'candidate_places', down)
    result = locations.recommend(lat, lon)
    assert result['places'] == [] and 'MAP_CANDIDATES_UNAVAILABLE' in result['explanation']


def test_dense_published_area_does_not_query_the_map(monkeypatch):
    def fail(*args):
        raise AssertionError('map search should not run where published sites are plentiful')
    monkeypatch.setattr(locations.navigation, 'candidate_places', fail)
    assert len(locations.nearby(-6.211314, 106.813643, 1000)['places']) >= 3


def test_demo_shelters_are_simulated_verified_and_routable(world, monkeypatch):
    """Demo mode adds two clearly labelled dummy shelters that pass the full verified pipeline,
    without real feeds, while the real feed status is still reported as unavailable."""
    from app import demo_shelters
    monkeypatch.setattr(config, 'DEMO_SHELTERS', True)
    demo = demo_shelters.places(*ORIGIN, navigation.distance_m)
    for p in demo:
        world.table[p['id']] = (p['distance_m'] * 1.3, p['distance_m'] * 1.3 / 1.4)
        world.routes[p['id']] = [route(p, (ORIGIN[0], p['longitude']), metres=(p['distance_m'] * .7,) * 2)]
    real = world.add(place(1, 106.803), 400, 300)   # published, no live status: stays unverified
    result = locations.recommend(*ORIGIN)
    assert result['status'] == 'ROUTE_FOUND' and result['demo_shelters'] is True
    assert {r['destination']['id'] for r in result['routes']} == {'demo/1', 'demo/2'}
    assert all(r['verified'] and '(Demo)' in r['destination']['name'] for r in result['routes'])
    by_id = {p['id']: p for p in result['places']}
    assert by_id['demo/1']['verified'] and by_id['demo/2']['verified']
    assert by_id[real['id']]['verified'] is False
    assert result['data_status']['shelter_status'] == 'unavailable'
    picked = locations.recommend(*ORIGIN, destination_id='demo/2')
    assert picked['status'] == 'ROUTE_FOUND' and picked['route']['destination']['id'] == 'demo/2'
