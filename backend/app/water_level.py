"""Six-hour water level prediction with the hourly Random Forest model."""
from __future__ import annotations

from .features import build_water_level_features
from .model_registry import WaterLevelModel


def predict_water_level(model: WaterLevelModel, readings_cm: list[float], threshold_cm: float | None = None) -> dict:
    threshold = float(threshold_cm if threshold_cm is not None else model.threshold_cm)
    frame = build_water_level_features(readings_cm, model.features)
    trajectory = [max(0.0, float(v)) for v in model.predict(frame)[0]]
    current = float(readings_cm[-1])
    peak = max(trajectory)
    peak_hour = trajectory.index(peak) + 1
    first_cross = next((i + 1 for i, v in enumerate(trajectory) if v >= threshold), None)
    if current >= threshold or peak >= threshold:
        level = "High"
    elif peak >= 0.8 * threshold:
        level = "Moderate"
    else:
        level = "Low"
    low, high = model.training_target_range()
    window = readings_cm[-7:]
    out_of_range = [v for v in window if v < low or v > high]
    notes = []
    if model.data_mode != "real":
        notes.append(f"This model was trained on '{model.data_mode}' data; use its output as guidance, not an official warning.")
    if out_of_range:
        notes.append(f"Some readings are outside the training range ({low:.0f}-{high:.0f} cm); predictions there are less reliable.")
    return {
        "model": model.name,
        "current_cm": round(current, 1),
        "threshold_cm": threshold,
        "predictions": [{"hour": i + 1, "level_cm": round(v, 1)} for i, v in enumerate(trajectory)],
        "peak_cm": round(peak, 1),
        "peak_hour": peak_hour,
        "trend": "Rising" if trajectory[-1] - current > 2 else "Falling" if current - trajectory[-1] > 2 else "Stable",
        "hours_until_threshold": 0 if current >= threshold else first_cross,
        "risk": level,
        "notes": notes,
    }
