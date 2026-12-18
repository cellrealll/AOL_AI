"""Exercise the integrated API against the real shared routing engine."""
import pytest


def routes(client, **settings):
    return client.post('/api/evacuation/routes', json=settings)


def test_engine_returns_selectable_routes_and_schematic_graph(client):
    response = routes(client)
    assert response.status_code == 200
    assert response.headers['cache-control'] == 'no-store'
    data = response.json()
    assert data['demo'] is True
    assert data['coordinate_system'] == 'schematic'
    assert data['status'] == 'DEMO_CANDIDATES'
    assert data['routes']
    edges = {edge['id']: edge for edge in data['graph']['edges']}
    categories = set()
    for route in data['routes']:
        assert route['node_path'][0] == 'U'
        categories.update(route['categories'])
        for edge_id in route['edge_ids']:
            edge = edges[edge_id]
            assert not edge['closed'] and not edge['flooded']
            assert edge['risk'] < .7
    assert {'balanced', 'fastest', 'lowest_risk'} <= categories


@pytest.mark.parametrize('scenario', ['all_blocked', 'stale'])
def test_unusable_data_never_falls_back_to_ordinary_routes(client, scenario):
    data = routes(client, scenario=scenario).json()
    assert data['status'] == 'NO_ELIGIBLE_ROUTE'
    assert data['routes'] == []
    assert data['rejected']


def test_road_closure_changes_route_candidates(client):
    normal = routes(client).json()['routes']
    assert any('e3' in route['edge_ids'] for route in normal)
    closed = routes(client, scenario='road_closure').json()['routes']
    assert closed and all('e3' not in route['edge_ids'] for route in closed)


def test_full_shelter_is_excluded(client):
    data = routes(client, scenario='shelter_full').json()
    assert data['routes']
    assert all(route['shelter_id'] != 'S1' for route in data['routes'])


@pytest.mark.parametrize('settings', [
    {'scenario': 'unknown'}, {'risk_threshold': 0}, {'risk_threshold': 1.5},
    {'buffer_min': -1}, {'buffer_min': 61}, {'mode': 'boat'},
    {'demo': False}, {'graph': {}}, {'user': {'start_access_verified': True}},
])
def test_api_rejects_invalid_settings_and_client_supplied_evidence(client, settings):
    assert routes(client, **settings).status_code == 422
