import datetime as dt
import math

import pytest
from fastapi.testclient import TestClient

from app import sources
from app.main import app
from app.model_registry import ModelRegistry


@pytest.fixture(scope="session")
def registry() -> ModelRegistry:
    return ModelRegistry().load()


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


def _weather_payload(today: dt.date, daily_rain: float, hourly_rain: float) -> dict:
    days = [today + dt.timedelta(days=i) for i in range(-42, 8)]
    hours = [dt.datetime.combine(d, dt.time(h)) for d in days for h in range(24)]
    return {
        "timezone": "Asia/Jakarta", "utc_offset_seconds": 25200,
        "current": {"time": f"{today.isoformat()}T14:30", "temperature_2m": 28.0, "relative_humidity_2m": 80,
                    "apparent_temperature": 31.0, "precipitation": hourly_rain, "weather_code": 63 if hourly_rain else 2,
                    "is_day": 1, "wind_speed_10m": 5.0},
        "hourly": {"time": [h.isoformat(timespec="minutes") for h in hours],
                   "temperature_2m": [27.0] * len(hours), "relative_humidity_2m": [80] * len(hours),
                   "precipitation": [hourly_rain] * len(hours), "precipitation_probability": [50] * len(hours),
                   "weather_code": [63] * len(hours)},
        "daily": {"time": [d.isoformat() for d in days], "weather_code": [63] * len(days),
                  "temperature_2m_max": [31.0] * len(days), "temperature_2m_min": [24.0] * len(days),
                  "precipitation_sum": [daily_rain] * len(days), "precipitation_probability_max": [60] * len(days),
                  "precipitation_hours": [4] * len(days)},
    }


def _discharge(dates, scale: float) -> dict:
    values = [round(scale * (1.0 + 0.6 * math.sin(i / 9.0) + 0.3 * math.sin(i / 2.3)), 3) for i in range(len(dates))]
    return {"latitude": -6.225, "longitude": 106.875, "daily": {"time": [d.isoformat() for d in dates], "river_discharge": values}}


@pytest.fixture()
def fake_sources(monkeypatch):
    """Replace all network calls with deterministic synthetic data."""
    state = {"daily_rain": 5.0, "hourly_rain": 0.0, "scale": 5.0, "recent_constant": None}
    sources.cache.clear()

    def weather(lat, lon):
        return _weather_payload(dt.date.today(), state["daily_rain"], state["hourly_rain"])

    def recent(lat, lon):
        days = [dt.date.today() + dt.timedelta(days=i) for i in range(-42, 8)]
        payload = _discharge(days, state["scale"])
        if state["recent_constant"] is not None:
            payload["daily"]["river_discharge"] = [state["recent_constant"]] * len(days)
        return payload

    def history(lat, lon, today):
        start = today.replace(year=today.year - 11, month=1, day=1)
        days = [start + dt.timedelta(days=i) for i in range((today - start).days)]
        return _discharge(days, state["scale"])

    def archive(lat, lon, start, end):
        days = [start + dt.timedelta(days=i) for i in range((end - start).days + 1)]
        return {"daily": {"time": [d.isoformat() for d in days], "precipitation_sum": [state["daily_rain"]] * len(days)}}

    monkeypatch.setattr(sources, "fetch_weather", weather)
    monkeypatch.setattr(sources, "fetch_discharge_recent", recent)
    monkeypatch.setattr(sources, "fetch_discharge_history", history)
    monkeypatch.setattr(sources, "fetch_precipitation_archive", archive)
    return state
