"""Flood risk classification, flood thresholds and weather-code helpers."""
from __future__ import annotations

from dataclasses import asdict, dataclass

import numpy as np
import pandas as pd

LEVELS = ["Low", "Moderate", "High"]


def max_level(*levels: str | None) -> str:
    valid = [lvl for lvl in levels if lvl in LEVELS]
    return max(valid, key=LEVELS.index) if valid else "Low"


@dataclass
class RiverThresholds:
    """Discharge thresholds derived from the location's own history.

    moderate: 90th percentile of daily discharge (unusually high flow)
    high:     2-year return level (median of annual maxima), the lowest
              flood-warning threshold used by GloFAS
    severe:   ~5-year return level (80th percentile of annual maxima)
    """

    moderate: float
    high: float
    severe: float
    mean: float
    years: int

    def as_dict(self) -> dict:
        return {k: round(v, 3) if isinstance(v, float) else v for k, v in asdict(self).items()}


def compute_thresholds(history: pd.DataFrame) -> RiverThresholds | None:
    """History needs ``date`` and ``q`` columns of daily discharge."""
    data = history.dropna(subset=["q"])
    if len(data) < 365:
        return None
    q = data["q"].astype(float)
    by_year = data.assign(year=pd.to_datetime(data["date"]).dt.year).groupby("year")["q"]
    counts = by_year.size()
    annual_max = by_year.max()[counts >= 300]  # only (nearly) complete years
    moderate = float(np.percentile(q, 90))
    if len(annual_max) >= 3:
        high = float(np.median(annual_max))
        severe = float(np.percentile(annual_max, 80))
    else:
        high = float(np.percentile(q, 99))
        severe = float(np.percentile(q, 99.8))
    # Keep the thresholds strictly ordered, even on very flat rivers.
    high = max(high, moderate * 1.05 + 1e-6)
    severe = max(severe, high * 1.05 + 1e-6)
    return RiverThresholds(moderate=moderate, high=high, severe=severe, mean=float(q.mean()), years=int(len(annual_max)))


def river_risk(discharge: float | None, thr: RiverThresholds | None) -> str | None:
    if discharge is None or thr is None or not np.isfinite(discharge):
        return None
    if discharge >= thr.high:
        return "High"
    if discharge >= thr.moderate:
        return "Moderate"
    return "Low"


def river_index(discharge: float | None, thr: RiverThresholds | None) -> float:
    """0-100 index: 40 at the moderate threshold, 70 at 2-year, 100 at 5-year."""
    if discharge is None or thr is None or not np.isfinite(discharge):
        return 0.0
    return float(np.interp(discharge, [0.0, thr.moderate, thr.high, thr.severe], [0.0, 40.0, 70.0, 100.0]))


# --- Rainfall (BMKG intensity categories) -----------------------------------

def daily_rain_category(mm: float | None) -> str:
    """BMKG daily categories."""
    mm = mm or 0.0
    if mm < 0.5:
        return "None"
    if mm < 20:
        return "Light"
    if mm < 50:
        return "Moderate"
    if mm < 100:
        return "Heavy"
    if mm < 150:
        return "Very heavy"
    return "Extreme"


def hourly_rain_category(mm: float | None) -> str:
    """BMKG hourly categories."""
    mm = mm or 0.0
    if mm < 0.1:
        return "None"
    if mm < 5:
        return "Light"
    if mm < 10:
        return "Moderate"
    if mm < 20:
        return "Heavy"
    return "Very heavy"


def daily_rain_risk(mm: float | None) -> str:
    """Local (urban/drainage) flood risk from a day's rainfall."""
    mm = mm or 0.0
    if mm >= 100:
        return "High"
    if mm >= 50:
        return "Moderate"
    return "Low"


def hourly_rain_risk(mm: float | None) -> str:
    mm = mm or 0.0
    if mm >= 20:
        return "High"
    if mm >= 10:
        return "Moderate"
    return "Low"


def rain_index(mm_day: float | None) -> float:
    return float(np.interp(mm_day or 0.0, [0.0, 50.0, 100.0, 150.0], [0.0, 40.0, 70.0, 100.0]))


# --- WMO weather codes --------------------------------------------------------

_WMO = {
    0: ("Clear sky", "clear"), 1: ("Mainly clear", "clear"), 2: ("Partly cloudy", "cloudy"), 3: ("Overcast", "cloudy"),
    45: ("Fog", "cloudy"), 48: ("Rime fog", "cloudy"),
    51: ("Light drizzle", "light_rain"), 53: ("Drizzle", "light_rain"), 55: ("Dense drizzle", "light_rain"),
    56: ("Freezing drizzle", "light_rain"), 57: ("Freezing drizzle", "light_rain"),
    61: ("Light rain", "light_rain"), 63: ("Moderate rain", "rain"), 65: ("Heavy rain", "heavy_rain"),
    66: ("Freezing rain", "rain"), 67: ("Freezing rain", "heavy_rain"),
    71: ("Light snow", "light_rain"), 73: ("Snow", "rain"), 75: ("Heavy snow", "heavy_rain"), 77: ("Snow grains", "light_rain"),
    80: ("Light showers", "light_rain"), 81: ("Rain showers", "rain"), 82: ("Violent showers", "heavy_rain"),
    85: ("Snow showers", "rain"), 86: ("Heavy snow showers", "heavy_rain"),
    95: ("Thunderstorm", "thunderstorm"), 96: ("Thunderstorm with hail", "thunderstorm"), 99: ("Severe thunderstorm", "thunderstorm"),
}


def describe_weather(code: int | float | None) -> dict:
    """Map a WMO code to a label, a coarse group and an icon name for the UI."""
    try:
        code_int = int(code)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return {"code": None, "label": "Unknown", "group": "cloudy", "icon": "cloud"}
    label, group = _WMO.get(code_int, ("Unknown", "cloudy"))
    icon = {"clear": "sun", "cloudy": "cloud", "light_rain": "rain", "rain": "rain", "heavy_rain": "rain", "thunderstorm": "storm"}[group]
    return {"code": code_int, "label": label, "group": group, "icon": icon}
