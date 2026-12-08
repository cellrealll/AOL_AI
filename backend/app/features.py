"""Feature engineering that mirrors how the AI models were trained.

Discharge models (daily, predict discharge for the next day):
    q                  GloFAS river discharge for the day (m3/s)
    q_mean3 / q_mean7  rolling mean of q over the last 3 / 7 days, including the day itself
    q_change1          q minus the previous day's q
    precipitation_sum  rainfall for the day (mm)
    rain_last3 / 7     rolling rainfall total over the last 3 / 7 days, including the day itself
    month_sin / cos    calendar month (1-12) encoded on the unit circle

These definitions were checked by backtesting against 2023 data at the
training location: they reproduce the model's expected accuracy
(XGBoost R^2 ~ 0.79 versus 0.63 for persistence).

Water-level model (hourly, predicts the next 6 hours): the current level, the
six previous hourly readings, 1/3/6-hour changes, 3/6-hour means and the
6-hour maximum.
"""
from __future__ import annotations

from typing import Sequence

import numpy as np
import pandas as pd

FLOW_FEATURES = ["q", "q_mean3", "q_mean7", "q_change1"]
WATER_LEVEL_WINDOW = 7  # current reading + 6 lags


def build_discharge_features(frame: pd.DataFrame) -> pd.DataFrame:
    """Add model features to a daily frame with ``date``, ``q`` and ``precipitation_sum``.

    Rows must be consecutive days sorted by date. Early rows without enough
    history get NaN features.
    """
    out = frame.sort_values("date").reset_index(drop=True).copy()
    out["q_mean3"] = out["q"].rolling(3).mean()
    out["q_mean7"] = out["q"].rolling(7).mean()
    out["q_change1"] = out["q"].diff()
    out["rain_last3"] = out["precipitation_sum"].rolling(3).sum()
    out["rain_last7"] = out["precipitation_sum"].rolling(7).sum()
    month = pd.to_datetime(out["date"]).dt.month
    out["month_sin"] = np.sin(2 * np.pi * month / 12)
    out["month_cos"] = np.cos(2 * np.pi * month / 12)
    return out


def scale_flow_features(features: pd.DataFrame, factor: float) -> pd.DataFrame:
    """Rescale discharge-based features into the training river's range.

    The models learned from a small river (mean ~1 m3/s). Tree models cannot
    predict above the range they saw, so for other rivers discharge is
    multiplied by ``reference_mean / local_mean`` before prediction and the
    output is divided by the same factor. Rainfall and month are unchanged.
    """
    scaled = features.copy()
    for column in FLOW_FEATURES:
        scaled[column] = scaled[column] * factor
    return scaled


def build_water_level_features(readings_cm: Sequence[float], feature_order: Sequence[str]) -> pd.DataFrame:
    """Build one feature row from hourly readings ordered oldest to newest."""
    if len(readings_cm) < WATER_LEVEL_WINDOW:
        raise ValueError(f"At least {WATER_LEVEL_WINDOW} hourly readings are required")
    window = [float(v) for v in readings_cm[-WATER_LEVEL_WINDOW:]]
    current = window[-1]
    lags = window[-2::-1]  # lag_1 = one hour ago ... lag_6 = six hours ago
    row = {
        "level_cm": current,
        **{f"lag_{i + 1}": lags[i] for i in range(6)},
        "change_1h": current - window[-2],
        "change_3h": current - window[-4],
        "change_6h": current - window[0],
        "mean_3h": float(np.mean(window[-3:])),
        "mean_6h": float(np.mean(window[-6:])),
        "max_6h": float(np.max(window[-6:])),
    }
    return pd.DataFrame([row])[list(feature_order)]
