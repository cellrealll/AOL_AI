def test_health(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert all(body["models"].values())


def test_models_endpoint(client):
    body = client.get("/api/models").json()
    assert body["discharge"]["type"] == "XGBRegressor"
    assert body["water_level"]["data_mode"] == "synthetic_demo"


def test_forecast_upstream_failure_returns_actionable_error(client, monkeypatch):
    from app import sources

    def unavailable(*args):
        raise sources.UpstreamError("Weather provider is offline")

    monkeypatch.setattr(sources, "fetch_weather", unavailable)
    monkeypatch.setattr(sources, "fetch_discharge_recent", unavailable)
    monkeypatch.setattr(sources, "fetch_discharge_history", unavailable)
    monkeypatch.setattr(sources, "fetch_precipitation_archive", unavailable)
    response = client.get("/api/forecast", params={"lat": -6.2264, "lon": 106.8584})
    assert response.status_code == 503
    assert "Live data service unavailable" in response.json()["detail"]


def test_forecast_shape(client, fake_sources):
    res = client.get("/api/forecast", params={"lat": -6.2264, "lon": 106.8584})
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body["daily"]) == 8
    assert body["daily"][0]["discharge_source"].startswith("GloFAS")
    assert all(day["discharge"] is not None for day in body["daily"])
    assert body["river"]["thresholds"]["moderate"] < body["river"]["thresholds"]["high"]
    assert body["river"]["reliability"]["days"] > 300
    assert body["flood_risk"]["now"] in {"Low", "Moderate", "High"}
    assert len(body["history"]["daily"]) == 42


def test_reverse_geocode_preserves_gps_and_names_area(client, monkeypatch):
    from app import sources
    sources.cache.clear()
    calls = []

    def reverse(url, params):
        calls.append(params)
        return {"display_name": "Tebet, Jakarta Selatan, Indonesia", "address": {
            "city_district": "Tebet", "city": "Jakarta Selatan", "country_code": "id"}}

    monkeypatch.setattr(sources, "_nominatim_json", reverse)
    query = {"lat": -6.2264, "lon": 106.8584}
    first = client.get("/api/reverse-geocode", params=query)
    assert first.status_code == 200
    assert first.json()["short_label"] == "Tebet, Jakarta Selatan"
    assert first.json()["latitude"] == query["lat"]
    assert first.json()["longitude"] == query["lon"]
    assert client.get("/api/reverse-geocode", params=query).status_code == 200
    assert len(calls) == 1
    sources.cache.clear()


def test_reverse_geocode_missing_name_does_not_block_forecast(client, fake_sources, monkeypatch):
    from app import sources
    monkeypatch.setattr(sources, "reverse_geocode", lambda *args: None)
    query = {"lat": -6.2264, "lon": 106.8584}
    assert client.get("/api/reverse-geocode", params=query).status_code == 404
    assert client.get("/api/forecast", params=query).status_code == 200


def test_reverse_geocode_uses_jakarta_city_instead_of_province(monkeypatch):
    from app import sources
    sources.cache.clear()
    monkeypatch.setattr(sources, "_nominatim_json", lambda *args: {"address": {
        "suburb": "Tebet", "city_district": "Jakarta Selatan",
        "city": "Daerah Khusus Ibukota Jakarta", "ISO3166-2-lvl4": "ID-JK", "country_code": "id"}})
    assert sources.reverse_geocode(-6.2264, 106.8584)["short_label"] == "Tebet, Jakarta Selatan"
    nearby = sources.reverse_geocode(-6.226401, 106.858401)
    assert nearby["latitude"] == -6.226401
    assert nearby["longitude"] == 106.858401
    sources.cache.clear()


def test_reverse_geocode_rejects_non_indonesian_location(client, monkeypatch):
    from app import sources
    monkeypatch.setattr(sources, "reverse_geocode", lambda *args: {"country_code": "sg"})
    assert client.get("/api/reverse-geocode", params={"lat": 1.35, "lon": 103.8}).status_code == 422
    assert client.get("/api/reverse-geocode", params={"lat": 51.5, "lon": -0.12}).status_code == 422


def test_heavy_rain_raises_risk(client, fake_sources):
    fake_sources.update(daily_rain=120.0, hourly_rain=25.0)
    body = client.get("/api/forecast", params={"lat": -6.2264, "lon": 106.8584}).json()
    assert body["flood_risk"]["now"] == "High"
    assert body["current"]["is_raining"] and body["current"]["rain_category"] == "Very heavy"


def test_high_river_flow_is_high_risk(client, fake_sources):
    fake_sources.update(recent_constant=40.0)  # far above the 11-year history (max ~9.5)
    body = client.get("/api/forecast", params={"lat": -6.2264, "lon": 106.8584}).json()
    assert body["river"]["risk_today"] == "High"
    assert body["flood_risk"]["now"] == "High"


def test_forecast_rejects_outside_indonesia(client):
    assert client.get("/api/forecast", params={"lat": 51.5, "lon": -0.12}).status_code == 422


def test_water_level_endpoint(client):
    res = client.post("/api/water-level/predict", json={"readings_cm": [100, 110, 120, 130, 140, 150, 160]})
    assert res.status_code == 200
    assert [p["hour"] for p in res.json()["predictions"]] == [1, 2, 3, 4, 5, 6]
    assert client.post("/api/water-level/predict", json={"readings_cm": [100] * 6}).status_code == 422
    assert client.post("/api/water-level/predict", json={"readings_cm": [100] * 6 + [-5]}).status_code == 422


def test_forecast_rejects_neighbouring_country_inside_bounding_box(client, fake_sources, monkeypatch):
    from app import sources
    original = sources.fetch_weather
    monkeypatch.setattr(sources, "fetch_weather", lambda lat, lon: {**original(lat, lon), "timezone": "Asia/Kuala_Lumpur"})
    assert client.get("/api/forecast", params={"lat": 1.35, "lon": 103.6}).status_code == 422
