"""Loads the trained models from the AI folder and exposes typed predictors."""
from __future__ import annotations

import json
import logging
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from . import config, ubjson

log = logging.getLogger(__name__)
_xgb_restore_lock = threading.Lock()


def _load_with_xgboost_recovery(path: Path) -> Any:
    """``joblib.load`` that survives XGBoost refusing its own pickled booster.

    XGBoost restores a pickled booster through ``Booster.__setstate__``. If that
    step fails, the raw booster bytes are captured instead, decoded from UBJSON,
    and loaded again through XGBoost's JSON model loader.
    """
    try:
        return joblib.load(path)
    except Exception as exc:  # xgboost.core.XGBoostError and friends
        try:
            import xgboost as xgb
            from xgboost import core as xgb_core
        except ImportError:
            raise exc
        if not isinstance(exc, xgb_core.XGBoostError):
            raise
        log.warning("Standard XGBoost restore failed for %s (%s); rebuilding booster from its model JSON", path.name, exc)

    captured: list[bytes] = []
    original_setstate = xgb_core.Booster.__setstate__

    def capture_state(self, state):  # noqa: ANN001 - signature fixed by pickle
        raw = state.get("handle")
        captured.append(bytes(raw) if raw is not None else b"")
        rest = {k: v for k, v in state.items() if k != "handle"}
        self.__dict__.update(rest)
        self.handle = None

    with _xgb_restore_lock:
        xgb_core.Booster.__setstate__ = capture_state
        try:
            obj = joblib.load(path)
        finally:
            xgb_core.Booster.__setstate__ = original_setstate

    if not captured or not captured[0]:
        raise RuntimeError(f"{path.name}: no XGBoost booster data found")
    document = ubjson.decode(captured[0])
    booster = xgb.Booster()
    booster.load_model(bytearray(json.dumps(document["Model"]).encode("utf-8")))
    if "Config" in document:
        try:
            booster.load_config(json.dumps(document["Config"]))
        except Exception:  # config only tunes training/runtime params; prediction does not need it
            log.debug("Could not apply saved XGBoost config", exc_info=True)

    estimator = obj["model"] if isinstance(obj, dict) else obj
    estimator._Booster = booster
    return obj


@dataclass
class DischargeModel:
    """Predicts tomorrow's GloFAS river discharge (m3/s) from daily features."""

    name: str
    estimator: Any
    features: list[str]
    target: str
    training_location: dict
    training_years: list[int]
    file: str
    meta: dict = field(default_factory=dict)

    def predict(self, frame: pd.DataFrame) -> np.ndarray:
        values = self.estimator.predict(frame[self.features])
        return np.clip(np.asarray(values, dtype=float), 0.0, None)

    def describe(self) -> dict:
        return {
            "name": self.name,
            "file": self.file,
            "type": type(self.estimator).__name__,
            "features": self.features,
            "target": self.target,
            "training_location": self.training_location,
            "training_years": self.training_years,
            **self.meta,
        }


@dataclass
class WaterLevelModel:
    """Predicts water level (cm) for each of the next ``horizon`` hours."""

    estimator: Any
    features: list[str]
    horizon: int
    threshold_cm: float
    data_mode: str
    file: str
    name: str

    def predict(self, frame: pd.DataFrame) -> np.ndarray:
        values = np.asarray(self.estimator.predict(frame[self.features]), dtype=float)
        return values.reshape(len(frame), -1)

    def training_target_range(self) -> tuple[float, float]:
        lows, highs = [], []
        for tree in getattr(self.estimator, "estimators_", []):
            leaf_values = tree.tree_.value
            lows.append(float(leaf_values.min()))
            highs.append(float(leaf_values.max()))
        return (min(lows), max(highs)) if lows else (float("nan"), float("nan"))

    def describe(self) -> dict:
        low, high = self.training_target_range()
        return {
            "name": self.name,
            "file": self.file,
            "type": type(self.estimator).__name__,
            "features": self.features,
            "horizon_hours": self.horizon,
            "threshold_cm": self.threshold_cm,
            "data_mode": self.data_mode,
            "training_level_range_cm": [round(low, 1), round(high, 1)],
        }


class ModelRegistry:
    def __init__(self) -> None:
        self.discharge: DischargeModel | None = None
        self.discharge_baseline: DischargeModel | None = None
        self.water_level: WaterLevelModel | None = None
        self.errors: dict[str, str] = {}

    def load(self) -> "ModelRegistry":
        self.discharge = self._load_discharge(config.DISCHARGE_MODEL_FILE, "discharge")
        self.discharge_baseline = self._load_discharge(config.DISCHARGE_BASELINE_FILE, "discharge_baseline")
        try:
            bundle = _load_with_xgboost_recovery(config.WATER_LEVEL_MODEL_FILE)
            self.water_level = WaterLevelModel(
                estimator=bundle["model"],
                features=list(bundle["features"]),
                horizon=int(bundle.get("horizon", 6)),
                threshold_cm=float(bundle.get("threshold_cm", 200.0)),
                data_mode=str(bundle.get("data_mode", "unknown")),
                file=config.WATER_LEVEL_MODEL_FILE.name,
                name=str(bundle.get("model_name", type(bundle["model"]).__name__)),
            )
        except Exception as exc:
            log.exception("Failed to load water level model")
            self.errors["water_level"] = f"{type(exc).__name__}: {exc}"
        return self

    def _load_discharge(self, path: Path, key: str) -> DischargeModel | None:
        try:
            bundle = _load_with_xgboost_recovery(path)
            estimator = bundle["model"]
            meta = {k: v for k, v in bundle.items() if k in {"selected_over_baseline"}}
            readable = {"RandomForestRegressor": "Random Forest", "XGBRegressor": "XGBoost"}
            default_name = readable.get(type(estimator).__name__, type(estimator).__name__)
            return DischargeModel(
                name=str(bundle.get("model_name", default_name)),
                estimator=estimator,
                features=list(bundle["features"]),
                target=str(bundle.get("target", "")),
                training_location=dict(bundle.get("location", {})),
                training_years=list(bundle.get("training_years", [])),
                file=path.name,
                meta=meta,
            )
        except Exception as exc:
            log.exception("Failed to load %s", path)
            self.errors[key] = f"{type(exc).__name__}: {exc}"
            return None

    @property
    def ready(self) -> bool:
        return self.discharge is not None or self.discharge_baseline is not None

    @property
    def primary_discharge(self) -> DischargeModel | None:
        return self.discharge or self.discharge_baseline
