"""Clients for the external data services, with retries and in-memory caching."""
from __future__ import annotations

import datetime as dt
import logging
import threading
import time
from typing import Any, Callable

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from . import config

log = logging.getLogger(__name__)


class UpstreamError(RuntimeError):
    """An external data service failed or returned unusable data."""


class TTLCache:
    def __init__(self) -> None:
        self._data: dict[Any, tuple[float, Any]] = {}
        self._lock = threading.Lock()
        self._key_locks: dict[Any, threading.Lock] = {}

    def get_or_set(self, key: Any, ttl_s: float, factory: Callable[[], Any]) -> Any:
        now = time.monotonic()
        with self._lock:
            hit = self._data.get(key)
            if hit and hit[0] > now:
                return hit[1]
            key_lock = self._key_locks.setdefault(key, threading.Lock())
        with key_lock:  # one fetch per key at a time; concurrent callers wait for it
            with self._lock:
                hit = self._data.get(key)
                if hit and hit[0] > time.monotonic():
                    return hit[1]
            value = factory()
            with self._lock:
                self._data[key] = (time.monotonic() + ttl_s, value)
            return value

    def clear(self) -> None:
        with self._lock:
            self._data.clear()


cache = TTLCache()
_session_local = threading.local()


def _session() -> requests.Session:
    session = getattr(_session_local, "session", None)
    if session is None:
        session = requests.Session()
        retry = Retry(total=4, backoff_factor=0.8, status_forcelist=[429, 500, 502, 503, 504], allowed_methods=["GET"])
        session.mount("https://", HTTPAdapter(max_retries=retry))
        session.headers["User-Agent"] = config.HTTP_USER_AGENT
        _session_local.session = session
    return session


def _get_json(url: str, params: dict) -> Any:
    try:
        response = _session().get(url, params=params, timeout=config.HTTP_TIMEOUT_S)
    except requests.RequestException as exc:
        raise UpstreamError(f"Could not reach {url.split('/')[2]}: {type(exc).__name__}") from exc
    if response.status_code != 200:
        reason = ""
        try:
            reason = response.json().get("reason", "")
        except ValueError:
            pass
        raise UpstreamError(f"{url.split('/')[2]} returned HTTP {response.status_code} {reason}".strip())
    try:
        return response.json()
    except ValueError as exc:
        raise UpstreamError(f"{url.split('/')[2]} returned invalid JSON") from exc


def _key(lat: float, lon: float, digits: int = 3) -> tuple[float, float]:
    return round(lat, digits), round(lon, digits)


# --- Open-Meteo ----------------------------------------------------------------

def fetch_weather(lat: float, lon: float) -> dict:
    """Current conditions plus hourly/daily weather for the recent past and the next week."""
    params = {
        "latitude": lat, "longitude": lon, "timezone": "auto",
        "past_days": config.RECENT_PAST_DAYS, "forecast_days": config.FORECAST_DAYS,
        "current": "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,is_day,wind_speed_10m",
        "hourly": "temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,weather_code",
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,precipitation_hours",
    }
    return cache.get_or_set(("weather", *_key(lat, lon)), config.LIVE_TTL_S, lambda: _get_json(config.OPEN_METEO_FORECAST_URL, params))


def fetch_discharge_recent(lat: float, lon: float) -> dict:
    """GloFAS daily discharge for the recent past and the GloFAS forecast for the next week."""
    params = {"latitude": lat, "longitude": lon, "daily": "river_discharge",
              "past_days": config.RECENT_PAST_DAYS, "forecast_days": config.FORECAST_DAYS}
    return cache.get_or_set(("flood-recent", *_key(lat, lon)), config.LIVE_TTL_S, lambda: _get_json(config.OPEN_METEO_FLOOD_URL, params))


def fetch_discharge_history(lat: float, lon: float, today: dt.date) -> dict:
    """Long GloFAS discharge history, used for flood thresholds, scale and backtests."""
    start = today.replace(year=today.year - config.CLIMATOLOGY_YEARS, month=1, day=1)
    end = today - dt.timedelta(days=1)
    params = {"latitude": lat, "longitude": lon, "daily": "river_discharge",
              "start_date": start.isoformat(), "end_date": end.isoformat()}
    return cache.get_or_set(("flood-history", *_key(lat, lon, 2), today.isoformat()), config.CLIMATOLOGY_TTL_S,
                            lambda: _get_json(config.OPEN_METEO_FLOOD_URL, params))


def fetch_precipitation_archive(lat: float, lon: float, start: dt.date, end: dt.date) -> dict:
    """Observed (reanalysis) daily rainfall, used for the per-location backtest."""
    params = {"latitude": lat, "longitude": lon, "daily": "precipitation_sum", "timezone": "auto",
              "start_date": start.isoformat(), "end_date": end.isoformat()}
    return cache.get_or_set(("precip-archive", *_key(lat, lon, 2), start.isoformat(), end.isoformat()), config.CLIMATOLOGY_TTL_S,
                            lambda: _get_json(config.OPEN_METEO_ARCHIVE_URL, params))


# --- Geocoding -------------------------------------------------------------------

_nominatim_lock = threading.Lock()
_nominatim_last = 0.0


def _nominatim_json(url: str, params: dict):
    global _nominatim_last
    with _nominatim_lock:  # Nominatim usage policy: at most one request per second
        wait = 1.0 - (time.monotonic() - _nominatim_last)
        if wait > 0:
            time.sleep(wait)
        try:
            return _get_json(url, params)
        finally:
            _nominatim_last = time.monotonic()


def _nominatim(query: str) -> dict | None:
    results = _nominatim_json(config.NOMINATIM_URL, {"q": query, "format": "jsonv2", "limit": 1, "countrycodes": "id", "addressdetails": 0})
    if not results:
        return None
    hit = results[0]
    return {"latitude": float(hit["lat"]), "longitude": float(hit["lon"]), "display_name": hit.get("display_name", query), "source": "OpenStreetMap Nominatim"}


def reverse_geocode(lat: float, lon: float) -> dict | None:
    """Name the user's area without replacing their actual GPS coordinates."""
    def lookup():
        hit = _nominatim_json(config.NOMINATIM_REVERSE_URL, {
            "lat": lat, "lon": lon, "format": "jsonv2", "zoom": 16,
            "addressdetails": 1, "accept-language": "id",
        })
        address = hit.get("address") or {}
        if not address:
            return None
        city = next((address[key] for key in ("city", "town", "municipality", "county") if address.get(key)), "")
        district = next((address[key] for key in ("city_district", "suburb", "village", "neighbourhood") if address.get(key)), "")
        # Jakarta's city field is the province; city_district holds the city.
        if address.get("ISO3166-2-lvl4") == "ID-JK" and address.get("city_district"):
            city = address["city_district"]
            district = address.get("suburb") or address.get("village") or ""
        parts = list(dict.fromkeys(part for part in (district, city) if part))
        label = ", ".join(parts) or address.get("state") or hit.get("name")
        if not label:
            return None
        return {"latitude": lat, "longitude": lon, "short_label": label,
                "city": city, "district": district, "display_name": hit.get("display_name") or label,
                "country_code": address.get("country_code", "").lower(), "source": "OpenStreetMap Nominatim"}

    result = cache.get_or_set(("reverse-geocode", *_key(lat, lon, 4)), config.GEOCODE_TTL_S, lookup)
    return {**result, "latitude": lat, "longitude": lon} if result else None


def _open_meteo_geocode(name: str) -> dict | None:
    data = _get_json(config.OPEN_METEO_GEOCODE_URL, {"name": name, "count": 10, "language": "id", "format": "json"})
    for hit in data.get("results", []) or []:
        if hit.get("country_code") == "ID":
            label = ", ".join(p for p in [hit.get("name"), hit.get("admin2"), hit.get("admin1")] if p)
            return {"latitude": hit["latitude"], "longitude": hit["longitude"], "display_name": label, "source": "Open-Meteo Geocoding"}
    return None


def geocode(query: str) -> dict | None:
    """Resolve an Indonesian address to coordinates.

    Full street addresses often fail, so leading comma-separated parts are
    dropped one at a time until a match is found (street -> district -> city).
    """
    query = " ".join(query.split())

    def lookup() -> dict | None:
        parts = [p.strip() for p in query.split(",") if p.strip()]
        candidates = [", ".join(parts[i:]) for i in range(len(parts))] or [query]
        for candidate in candidates[:6]:
            hit = _nominatim(candidate)
            if hit:
                hit["matched_query"] = candidate
                return hit
        for candidate in reversed(parts[-3:] if parts else [query]):
            name = candidate.rstrip("0123456789 ").strip()
            if name and (hit := _open_meteo_geocode(name)):
                hit["matched_query"] = name
                return hit
        return None

    return cache.get_or_set(("geocode", query.lower()), config.GEOCODE_TTL_S, lookup)
