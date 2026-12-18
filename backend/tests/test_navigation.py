import json

import pytest

from app import config, navigation, sources


@pytest.fixture(autouse=True)
def clear_navigation_cache():
    sources.cache.clear()
    yield
    sources.cache.clear()


@pytest.fixture
def mapped_places(monkeypatch):
    monkeypatch.setattr(navigation, "_overpass_query", lambda query: {"elements": [
        {"type": "way", "id": 2, "center": {"lat": -6.23, "lon": 106.86},
         "tags": {"emergency": "assembly_point", "name": "Farther point"}},
        {"type": "node", "id": 1, "lat": -6.2265, "lon": 106.8585,
         "tags": {"emergency": "assembly_point", "name": "Nearby point"}},
        {"type": "node", "id": 3, "lat": -6.2264, "lon": 106.8584,
         "tags": {"emergency": "assembly_point", "access": "private"}},
    ]})


def test_nearby_places_sorted_and_private_places_excluded(client, mapped_places):
    response = client.get("/api/shelters/nearby", params={"lat": -6.2264, "lon": 106.8584})
    assert response.status_code == 200
    places = response.json()["places"]
    assert [p["id"] for p in places] == ["node/1", "way/2"]
    assert places[0]["distance_m"] < places[1]["distance_m"]
    assert all(not p["verified"] and p["distance_type"] == "straight_line" for p in places)


def test_road_route_uses_actual_origin_and_destination(client, mapped_places, monkeypatch):
    calls = []

    def osrm(url, params):
        calls.append((url, params))
        return {"code": "Ok", "routes": [{"distance": 650, "duration": 120,
            "geometry": {"type": "LineString", "coordinates": [[106.8584, -6.2264], [106.8585, -6.2265]]},
            "legs": [{"steps": [{"name": "Jalan Tebet", "distance": 650, "duration": 120,
                                  "maneuver": {"type": "turn", "modifier": "left"}}]}]}]}

    monkeypatch.setattr(sources, "_get_json", osrm)
    response = client.get("/api/shelters/route", params={"lat": -6.2264, "lon": 106.8584, "shelter_id": "node/1"})
    assert response.status_code == 200
    body = response.json()
    assert body["distance_m"] == 650 and body["duration_s"] == 120
    assert body["steps"][0]["instruction"] == "Turn left onto Jalan Tebet"
    assert body["flood_aware"] is False
    assert "106.8584,-6.2264;106.8585,-6.2265" in calls[0][0]
    assert calls[0][1]["geometries"] == "geojson"


def test_unknown_destination_is_not_routed(client, mapped_places, monkeypatch):
    def unexpected(*args):
        pytest.fail("Should not call routing service for an unknown destination")
    monkeypatch.setattr(sources, "_get_json", unexpected)
    assert client.get("/api/shelters/route", params={"lat": -6.2264, "lon": 106.8584, "shelter_id": "node/999"}).status_code == 404


def test_no_driving_route_is_not_replaced_with_straight_line(client, mapped_places, monkeypatch):
    monkeypatch.setattr(sources, "_get_json", lambda *args: {"code": "NoRoute"})
    assert client.get("/api/shelters/route", params={"lat": -6.2264, "lon": 106.8584, "shelter_id": "node/1"}).status_code == 404


def test_demo_loads_all_three_files_without_relocating_origin(client):
    body = client.get("/api/navigation/demo").json()
    original = json.loads((config.AI_DIR / "routes.json").read_text())
    assert body["demo_only"] is True
    assert len(body["routes"]) == 3 and len(body["floods"]["features"]) == 3
    for route in body["routes"]:
        assert route["geometry"]["coordinates"] == original[route["id"]]["coordinates_lon_lat"]
    assert body["routes"][0]["distance_m"] == 900
    assert body["routes"][2]["risk_exposure_m"] == 0


def test_missing_scenario_files_report_service_error(client, monkeypatch, tmp_path):
    monkeypatch.setattr(config, "AI_DIR", tmp_path)
    assert client.get("/api/navigation/demo").status_code == 503


def test_empty_place_search_is_empty_not_demo_data(client, monkeypatch):
    monkeypatch.setattr(navigation, "_overpass_query", lambda query: {"elements": []})
    body = client.get("/api/shelters/nearby", params={"lat": -6.2264, "lon": 106.8584}).json()
    assert body["places"] == []


def test_navigation_query_validation(client):
    assert client.get("/api/shelters/nearby", params={"lat": 51.5, "lon": -0.12}).status_code == 422
    assert client.get("/api/shelters/nearby", params={"lat": -6.2, "lon": 106.8, "radius": 100000}).status_code == 422
    assert client.get("/api/shelters/route", params={"lat": -6.2, "lon": 106.8, "shelter_id": "../demo"}).status_code == 422


def test_nearby_provider_falls_back_after_invalid_response(monkeypatch):
    calls = []

    class Response:
        def raise_for_status(self):
            pass

        def json(self):
            if len(calls) == 1:
                raise ValueError("HTML error page")
            return {"elements": []}

    def get(url, **kwargs):
        calls.append(url)
        return Response()

    monkeypatch.setattr(navigation.requests, "get", get)
    assert navigation._overpass_query("query") == {"elements": []}
    assert calls == [config.OVERPASS_URL, config.OVERPASS_FALLBACK_URL]


def test_both_nearby_providers_unavailable_returns_503(client, monkeypatch):
    def fail(*args, **kwargs):
        raise navigation.requests.ConnectionError("offline")
    monkeypatch.setattr(navigation.requests, "get", fail)
    response = client.get("/api/shelters/nearby", params={"lat": -6.2264, "lon": 106.8584})
    assert response.status_code == 503
    assert "temporarily unavailable" in response.json()["detail"]


def test_alternatives_and_underpasses_are_reported():
    def osrm(url, params):
        assert params["alternatives"] == "3"
        step = lambda name, classes=(): {"name": name, "distance": 100, "duration": 20,
            "maneuver": {"type": "continue"}, "intersections": [{"classes": list(classes)}]}
        route = lambda steps: {"distance": 500, "duration": 100, "geometry": {"type": "LineString", "coordinates": []},
                               "legs": [{"steps": steps}]}
        return {"code": "Ok", "routes": [route([step("Underpass Kartini")]), route([step("Jalan A", ["tunnel"])]),
                                         route([step("Jalan B")])]}

    routes = navigation.road_routes_between(-6.2, 106.8, -6.21, 106.81, "Shelter", fetch_json=osrm)
    assert [r["tunnel_segments"] for r in routes] == [1, 1, 0]
