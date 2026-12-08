import numpy as np
import pandas as pd
import pytest

from app import ubjson
from app.features import build_discharge_features, build_water_level_features, scale_flow_features
from app.water_level import predict_water_level


def test_all_models_load(registry):
    assert registry.errors == {}
    assert registry.discharge.name == "XGBoost"
    assert registry.discharge_baseline.name == "Random Forest"
    assert registry.water_level.horizon == 6


def test_xgboost_predictions_match_saved_booster(registry):
    """Locks in that the recovered XGBoost booster is the trained one (values from the raw model JSON)."""
    X = pd.DataFrame([[1.0, 1.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0],
                      [3.0, 2.5, 2.0, 0.5, 50, 90, 150, 0.5, 0.86]], columns=registry.discharge.features)
    np.testing.assert_allclose(registry.discharge.predict(X), [0.7712764, 2.5703151], rtol=1e-5)


def test_discharge_features_follow_training_definitions():
    frame = pd.DataFrame({"date": pd.date_range("2024-01-01", periods=8).date,
                          "q": [1, 2, 3, 4, 5, 6, 7, 8.0], "precipitation_sum": [0, 10, 0, 5, 0, 0, 20, 1.0]})
    out = build_discharge_features(frame).iloc[-1]
    assert out["q_mean3"] == pytest.approx(7.0)
    assert out["q_mean7"] == pytest.approx(5.0)
    assert out["q_change1"] == pytest.approx(1.0)
    assert out["rain_last3"] == pytest.approx(21.0)
    assert out["rain_last7"] == pytest.approx(36.0)
    assert out["month_sin"] == pytest.approx(np.sin(2 * np.pi / 12))
    scaled = scale_flow_features(build_discharge_features(frame), 0.5).iloc[-1]
    assert scaled["q"] == pytest.approx(4.0) and scaled["rain_last3"] == pytest.approx(21.0)


def test_water_level_features_order(registry):
    row = build_water_level_features([100, 110, 120, 130, 140, 150, 160], registry.water_level.features).iloc[0]
    assert row["level_cm"] == 160 and row["lag_1"] == 150 and row["lag_6"] == 100
    assert row["change_1h"] == 10 and row["change_3h"] == 30 and row["change_6h"] == 60
    assert row["mean_3h"] == pytest.approx(150) and row["max_6h"] == 160


def test_water_level_prediction_rising_crosses_threshold(registry):
    result = predict_water_level(registry.water_level, [180, 182, 185, 189, 194, 200, 207])
    assert len(result["predictions"]) == 6
    assert result["risk"] == "High" and result["hours_until_threshold"] == 0
    falling = predict_water_level(registry.water_level, [160, 150, 140, 130, 120, 110, 100])
    assert falling["trend"] == "Falling" and falling["risk"] == "Low"


def test_ubjson_decoder():
    # {"a": [1, 2], "s": "hi"} with an optimised int8 array
    data = b"{" + b"U\x01a" + b"[$i#U\x02\x01\x02" + b"U\x01s" + b"SU\x02hi" + b"}"
    assert ubjson.decode(data) == {"a": [1, 2], "s": "hi"}
