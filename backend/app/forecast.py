"""Builds the flood forecast for a location by running the AI models on live data.

Pipeline for one request:
1. Fetch live weather (Open-Meteo) and GloFAS river discharge (Open-Meteo Flood API).
2. Build the same daily features the discharge models were trained on.
3. Scale discharge into the training river's range, predict tomorrow's discharge
   with the selected XGBoost model (and the Random Forest baseline), then roll the
   model forward day by day with forecast rainfall for a 7-day outlook.
4. Classify flood risk against thresholds taken from the location's own
   discharge history, combined with BMKG rainfall-intensity categories.
5. Backtest the model at this location over the past year to report confidence.
"""
from __future__ import annotations

import datetime as dt
import logging
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd

from . import config, risk, sources
from .features import build_discharge_features, scale_flow_features
from .model_registry import DischargeModel, ModelRegistry

log = logging.getLogger(__name__)
INDONESIAN_TIMEZONES = {"Asia/Jakarta", "Asia/Pontianak", "Asia/Makassar", "Asia/Jayapura"}


class OutsideCoverage(ValueError):
    """The coordinates are not in Indonesia."""


def _round(value, digits: int = 2):
    if value is None:
        return None
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    return round(f, digits) if np.isfinite(f) else None


def _daily_discharge_frame(payload: dict) -> pd.DataFrame:
    daily = payload.get("daily") or {}
    frame = pd.DataFrame({"date": pd.to_datetime(daily.get("time", [])).date,
                          "q": pd.to_numeric(pd.Series(daily.get("river_discharge", []), dtype="float64"), errors="coerce")})
    return frame.sort_values("date").reset_index(drop=True)


def _predict_next(model: DischargeModel, series: pd.DataFrame, factor: float) -> tuple[float, dict]:
    """Predict the discharge for the day after the last row of ``series``."""
    features = build_discharge_features(series).iloc[[-1]]
    if features[model.features].isna().any(axis=None):
        raise ValueError("Not enough history to build model features")
    prediction = float(model.predict(scale_flow_features(features, factor))[0]) / factor
    used = {k: _round(v, 3) for k, v in features[model.features].iloc[0].items()}
    return prediction, used


def _r2(y: np.ndarray, p: np.ndarray) -> float:
    sst = float(np.sum((y - y.mean()) ** 2))
    return 1.0 - float(np.sum((y - p) ** 2)) / sst if sst > 0 else float("nan")


def _backtest(model: DischargeModel, history: pd.DataFrame, precipitation: pd.DataFrame, factor: float,
              thresholds: risk.RiverThresholds | None) -> dict | None:
    """Score the model on the past year at this location against persistence (tomorrow = today)."""
    data = history.merge(precipitation, on="date", how="inner").sort_values("date").reset_index(drop=True)
    if len(data) < 60:
        return None
    feats = build_discharge_features(data)
    feats["target"] = feats["q"].shift(-1)
    consecutive = pd.to_datetime(feats["date"]).diff(-1).dt.days.eq(-1)
    window = feats[consecutive].dropna(subset=model.features + ["target"]).tail(config.BACKTEST_DAYS)
    if len(window) < 60:
        return None
    y = window["target"].to_numpy(float)
    pred = model.predict(scale_flow_features(window, factor)) / factor
    persistence = window["q"].to_numpy(float)
    mae_model = float(np.mean(np.abs(y - pred)))
    mae_persist = float(np.mean(np.abs(y - persistence)))
    r2_model = _r2(y, pred)
    skill = 1.0 - mae_model / mae_persist if mae_persist > 0 else 0.0
    agreement = None
    if thresholds is not None:
        actual_levels = [risk.river_risk(v, thresholds) for v in y]
        predicted_levels = [risk.river_risk(v, thresholds) for v in pred]
        agreement = float(np.mean([a == b for a, b in zip(actual_levels, predicted_levels)]))
    if r2_model >= 0.6 and skill >= 0:
        confidence = "High"
    elif r2_model >= 0.3 and skill >= -0.5:
        confidence = "Medium"
    else:
        confidence = "Low"
    return {
        "days": int(len(window)),
        "period": [str(window["date"].iloc[0]), str(window["date"].iloc[-1])],
        "model_mae": _round(mae_model, 3),
        "persistence_mae": _round(mae_persist, 3),
        "model_r2": _round(r2_model, 3),
        "persistence_r2": _round(_r2(y, persistence), 3),
        "skill_vs_persistence": _round(skill, 3),
        "risk_level_agreement": _round(agreement, 3),
        "confidence": confidence,
    }


def _safe(future, label: str, notes: list[str]):
    try:
        return future.result()
    except sources.UpstreamError as exc:
        log.warning("%s unavailable: %s", label, exc)
        notes.append(f"{label} unavailable ({exc}); results use less context.")
        return None


def build_forecast(lat: float, lon: float, registry: ModelRegistry) -> dict:
    model = registry.primary_discharge
    if model is None:
        raise RuntimeError("No discharge model is loaded")
    baseline = registry.discharge_baseline if registry.discharge is not None else None
    ref = model.training_location
    ref_lat, ref_lon = float(ref.get("latitude", -6.28528)), float(ref.get("longitude", 106.8436))
    notes: list[str] = []

    utc_today = dt.datetime.now(dt.timezone.utc).date()
    archive_end = utc_today - dt.timedelta(days=6)  # reanalysis rainfall lags real time by ~5 days
    archive_start = archive_end - dt.timedelta(days=config.BACKTEST_DAYS + 20)
    with ThreadPoolExecutor(max_workers=5) as pool:
        f_weather = pool.submit(sources.fetch_weather, lat, lon)
        f_recent = pool.submit(sources.fetch_discharge_recent, lat, lon)
        f_history = pool.submit(sources.fetch_discharge_history, lat, lon, utc_today)
        f_ref_history = pool.submit(sources.fetch_discharge_history, ref_lat, ref_lon, utc_today)
        f_archive = pool.submit(sources.fetch_precipitation_archive, lat, lon, archive_start, archive_end)
        weather = f_weather.result()      # required: raises UpstreamError
        recent_payload = f_recent.result()  # required
        history_payload = _safe(f_history, "Discharge history", notes)
        ref_history_payload = _safe(f_ref_history, "Training-location history", notes)
        archive_payload = _safe(f_archive, "Rainfall archive", notes)

    if weather.get("timezone") not in INDONESIAN_TIMEZONES:
        raise OutsideCoverage("AIR covers locations in Indonesia only.")

    # --- Weather -----------------------------------------------------------------
    current = weather["current"]
    now_local = pd.Timestamp(current["time"])
    today = now_local.date()
    daily = pd.DataFrame(weather["daily"])
    daily["date"] = pd.to_datetime(daily["time"]).dt.date
    daily["precipitation_sum"] = pd.to_numeric(daily["precipitation_sum"], errors="coerce").fillna(0.0)
    hourly = pd.DataFrame(weather["hourly"])
    hourly["time"] = pd.to_datetime(hourly["time"])
    hourly["precipitation"] = pd.to_numeric(hourly["precipitation"], errors="coerce").fillna(0.0)
    this_hour = now_local.floor("h")

    past_24h = hourly[(hourly["time"] > this_hour - pd.Timedelta(hours=24)) & (hourly["time"] <= this_hour)]
    next_3h = hourly[(hourly["time"] > this_hour) & (hourly["time"] <= this_hour + pd.Timedelta(hours=3))]
    next_24h = hourly[(hourly["time"] > this_hour) & (hourly["time"] <= this_hour + pd.Timedelta(hours=24))]
    current_hour_rain = float(hourly.loc[hourly["time"] == this_hour, "precipitation"].sum())
    rain_now = max(current_hour_rain, float(current.get("precipitation") or 0.0))
    rain_hours = 0
    if rain_now >= 0.1:
        for value in hourly[hourly["time"] <= this_hour].sort_values("time", ascending=False)["precipitation"]:
            if value < 0.1:
                break
            rain_hours += 1
    weather_now = risk.describe_weather(current.get("weather_code"))
    if rain_now >= 0.1 and weather_now["group"] in {"clear", "cloudy"}:
        weather_now = {**risk.describe_weather(61), "code": weather_now["code"]}

    # --- River discharge ------------------------------------------------------------
    recent = _daily_discharge_frame(recent_payload)
    recent["q"] = recent["q"].interpolate(limit=2, limit_direction="both")
    has_river = bool(recent["q"].notna().any())
    history = _daily_discharge_frame(history_payload) if history_payload else pd.DataFrame(columns=["date", "q"])
    thresholds = risk.compute_thresholds(history) if len(history) else None
    if thresholds is None and has_river:
        notes.append("Not enough discharge history for local flood thresholds; river risk is unavailable.")

    loc_mean = thresholds.mean if thresholds else float(recent["q"].mean()) if has_river else float("nan")
    ref_history = _daily_discharge_frame(ref_history_payload) if ref_history_payload else None
    ref_mean = float(ref_history["q"].mean()) if ref_history is not None and ref_history["q"].notna().any() else 1.0093
    factor = ref_mean / max(loc_mean, 1e-3) if np.isfinite(loc_mean) else 1.0

    frame = daily[["date", "precipitation_sum"]].merge(recent, on="date", how="left")
    observed = frame[frame["date"] <= today].reset_index(drop=True)
    q_today = float(observed["q"].iloc[-1]) if has_river and len(observed) else None

    river = None
    daily_predictions: dict[dt.date, float] = {}
    if has_river and q_today is not None and np.isfinite(q_today):
        series = observed[["date", "q", "precipitation_sum"]].copy()
        tomorrow_q, used_features = _predict_next(model, series, factor)
        baseline_q = _predict_next(baseline, series, factor)[0] if baseline else None
        daily_predictions[today + dt.timedelta(days=1)] = tomorrow_q
        # Roll forward: each predicted day becomes history for the next one.
        rolled = series
        for step in range(1, config.FORECAST_DAYS):
            day = today + dt.timedelta(days=step)
            prev_q = daily_predictions[day]
            rain = frame.loc[frame["date"] == day, "precipitation_sum"]
            rolled = pd.concat([rolled, pd.DataFrame([{"date": day, "q": prev_q, "precipitation_sum": float(rain.iloc[0]) if len(rain) else 0.0}])], ignore_index=True)
            if step + 1 < config.FORECAST_DAYS:
                daily_predictions[day + dt.timedelta(days=1)] = _predict_next(model, rolled, factor)[0]

        reliability = None
        if archive_payload and len(history):
            precipitation = pd.DataFrame({"date": pd.to_datetime(archive_payload["daily"]["time"]).date,
                                          "precipitation_sum": pd.to_numeric(pd.Series(archive_payload["daily"]["precipitation_sum"], dtype="float64"), errors="coerce")})
            try:
                reliability = _backtest(model, history, precipitation, factor, thresholds)
            except Exception:
                log.exception("Backtest failed")
        if reliability and reliability["confidence"] == "Low":
            notes.append("The AI model has low skill at this river (it was trained on a small Jakarta river); treat river forecasts with caution.")

        change_pct = (tomorrow_q - q_today) / q_today * 100 if q_today > 0 else None
        trend = "Stable" if change_pct is None or abs(change_pct) < 5 else ("Rising" if change_pct > 0 else "Falling")
        glofas_tomorrow = recent.loc[recent["date"] == today + dt.timedelta(days=1), "q"]
        river = {
            "unit": "m3/s",
            "grid_cell": {"latitude": recent_payload.get("latitude"), "longitude": recent_payload.get("longitude")},
            "discharge_today": _round(q_today, 3),
            "predicted_tomorrow": _round(tomorrow_q, 3),
            "baseline_tomorrow": _round(baseline_q, 3),
            "glofas_tomorrow": _round(glofas_tomorrow.iloc[0], 3) if len(glofas_tomorrow) else None,
            "change_pct": _round(change_pct, 1),
            "trend": trend,
            "thresholds": thresholds.as_dict() if thresholds else None,
            "risk_today": risk.river_risk(q_today, thresholds),
            "risk_tomorrow": risk.river_risk(tomorrow_q, thresholds),
            "reliability": reliability,
            "model": {"name": model.name, "baseline": baseline.name if baseline else None,
                      "scale_factor": _round(factor, 6), "features_today": used_features},
        }
    else:
        notes.append("No GloFAS river cell with data at this location; flood risk uses rainfall only.")

    # --- Risk --------------------------------------------------------------------------
    rain_24h = float(past_24h["precipitation"].sum())
    rain_next_3h_total = float(next_3h["precipitation"].sum())
    rain_next_24h = float(next_24h["precipitation"].sum())
    rolling_24h_at_3h = float(hourly[(hourly["time"] > this_hour + pd.Timedelta(hours=3) - pd.Timedelta(hours=24)) &
                                     (hourly["time"] <= this_hour + pd.Timedelta(hours=3))]["precipitation"].sum())
    river_today = river["risk_today"] if river else None
    river_tomorrow = river["risk_tomorrow"] if river else None
    tomorrow_date = today + dt.timedelta(days=1)
    tomorrow_rain = float(daily.loc[daily["date"] == tomorrow_date, "precipitation_sum"].sum())

    risk_now = risk.max_level(river_today, risk.hourly_rain_risk(rain_now), risk.daily_rain_risk(rain_24h))
    risk_3h = risk.max_level(river_today, risk.hourly_rain_risk(float(next_3h["precipitation"].max()) if len(next_3h) else 0.0),
                             risk.daily_rain_risk(rolling_24h_at_3h))
    risk_tomorrow = risk.max_level(river_tomorrow, risk.daily_rain_risk(tomorrow_rain))

    drivers = []
    if river:
        line = f"AI model ({model.name}) predicts {river['predicted_tomorrow']} m³/s river flow tomorrow"
        if river["change_pct"] is not None:
            line += f" ({river['change_pct']:+.0f}% vs today's {river['discharge_today']} m³/s)"
        if thresholds:
            line += f"; local flood threshold (2-year flow) is {thresholds.high:.2f} m³/s"
        drivers.append(line + ".")
    drivers.append(f"{rain_24h:.1f} mm rain in the past 24 h ({risk.daily_rain_category(rain_24h).lower()}); "
                   f"{rain_next_24h:.1f} mm expected in the next 24 h ({risk.daily_rain_category(rain_next_24h).lower()}).")

    # --- 7-day outlook ----------------------------------------------------------------
    outlook = []
    for _, row in daily[daily["date"] >= today].head(config.FORECAST_DAYS).iterrows():
        day = row["date"]
        q_day = q_today if day == today else daily_predictions.get(day)
        glofas = recent.loc[recent["date"] == day, "q"]
        r_level = risk.river_risk(q_day, thresholds) if river else None
        rain_level = risk.daily_rain_risk(row["precipitation_sum"])
        outlook.append({
            "date": day.isoformat(),
            "weather": risk.describe_weather(row.get("weather_code")),
            "temp_max": _round(row.get("temperature_2m_max"), 1),
            "temp_min": _round(row.get("temperature_2m_min"), 1),
            "precipitation_sum": _round(row["precipitation_sum"], 1),
            "precipitation_probability": _round(row.get("precipitation_probability_max"), 0),
            "precipitation_hours": _round(row.get("precipitation_hours"), 0),
            "rain_category": risk.daily_rain_category(row["precipitation_sum"]),
            "discharge": _round(q_day, 3),
            "discharge_source": "GloFAS (today)" if day == today else "AI model",
            "glofas_discharge": _round(glofas.iloc[0], 3) if len(glofas) else None,
            "river_risk": r_level,
            "rain_risk": rain_level,
            "flood_risk": risk.max_level(r_level, rain_level),
            "risk_index": _round(max(risk.river_index(q_day, thresholds), risk.rain_index(row["precipitation_sum"])), 0),
        })

    # --- History for reports -----------------------------------------------------------
    past = frame[(frame["date"] <= today)].tail(config.RECENT_PAST_DAYS)
    history_rows = []
    for _, row in past.iterrows():
        q_val = row["q"] if pd.notna(row["q"]) else None
        r_level = risk.river_risk(q_val, thresholds) if river else None
        history_rows.append({
            "date": row["date"].isoformat(),
            "precipitation_sum": _round(row["precipitation_sum"], 1),
            "discharge": _round(q_val, 3),
            "flood_risk": risk.max_level(r_level, risk.daily_rain_risk(row["precipitation_sum"])),
            "risk_index": _round(max(risk.river_index(q_val, thresholds), risk.rain_index(row["precipitation_sum"])), 0),
        })
    hourly_window = hourly[(hourly["time"] > this_hour - pd.Timedelta(hours=24)) & (hourly["time"] <= this_hour + pd.Timedelta(hours=12))]
    hourly_rows = [{
        "time": t.isoformat(timespec="minutes"),
        "precipitation": _round(p, 1),
        "precipitation_probability": _round(pp, 0),
        "temperature": _round(temp, 1),
        "rain_category": risk.hourly_rain_category(p),
        "is_forecast": bool(t > this_hour),
    } for t, p, pp, temp in zip(hourly_window["time"], hourly_window["precipitation"],
                                hourly_window.get("precipitation_probability", pd.Series([None] * len(hourly_window))),
                                hourly_window["temperature_2m"])]

    return {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "location": {"latitude": _round(lat, 5), "longitude": _round(lon, 5), "timezone": weather.get("timezone"),
                     "utc_offset_seconds": weather.get("utc_offset_seconds"), "local_time": current["time"]},
        "current": {
            "time": current["time"],
            "weather": weather_now,
            "temperature": _round(current.get("temperature_2m"), 1),
            "apparent_temperature": _round(current.get("apparent_temperature"), 1),
            "humidity": _round(current.get("relative_humidity_2m"), 0),
            "wind_speed": _round(current.get("wind_speed_10m"), 1),
            "is_day": bool(current.get("is_day", 1)),
            "precipitation": _round(rain_now, 1),
            "rain_category": risk.hourly_rain_category(rain_now),
            "is_raining": rain_now >= 0.1,
            "rain_duration_hours": rain_hours,
            "rain_last_24h": _round(rain_24h, 1),
            "rain_next_3h": _round(rain_next_3h_total, 1),
            "rain_next_24h": _round(rain_next_24h, 1),
        },
        "flood_risk": {"now": risk_now, "next_3h": risk_3h, "tomorrow": risk_tomorrow, "drivers": drivers},
        "river": river,
        "daily": outlook,
        "history": {"daily": history_rows, "hourly": hourly_rows},
        "notes": notes,
        "sources": [
            "Weather: Open-Meteo forecast API",
            "River discharge: GloFAS v4 via Open-Meteo Flood API",
            "Rainfall categories: BMKG intensity scale",
            "Prediction: AIR XGBoost discharge model (AI/comparison_best_ml.joblib)",
        ],
    }
