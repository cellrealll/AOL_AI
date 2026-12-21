"""Central configuration for the AIR flood backend."""
from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = BACKEND_DIR.parent
AI_DIR = Path(os.environ.get("AIR_MODEL_DIR", BACKEND_DIR / "models"))
FRONTEND_DIST = Path(os.environ.get("AIR_FRONTEND_DIST", PROJECT_DIR / "frontend" / "dist"))

# Kept inside backend/ so they deploy with the service.
DISCHARGE_MODEL_FILE = AI_DIR / "comparison_best_ml.joblib"       # XGBoost, selected model
DISCHARGE_BASELINE_FILE = AI_DIR / "model_debit_eksperimen.joblib"  # Random Forest baseline
WATER_LEVEL_MODEL_FILE = AI_DIR / "model.joblib"                    # RF, 6-hour water level

# External data services (free, no API key).
OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
OPEN_METEO_FLOOD_URL = "https://flood-api.open-meteo.com/v1/flood"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse"
OPEN_METEO_GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
OPEN_METEO_ELEVATION_URL = "https://api.open-meteo.com/v1/elevation"  # Copernicus DEM, ~90 m
HTTP_USER_AGENT = os.environ.get("AIR_USER_AGENT", "AIR-FloodApp/1.0")
HTTP_TIMEOUT_S = float(os.environ.get("AIR_HTTP_TIMEOUT", "30"))
OVERPASS_URL = os.environ.get("AIR_OVERPASS_URL", "https://maps.mail.ru/osm/tools/overpass/api/interpreter")
OVERPASS_FALLBACK_URL = os.environ.get("AIR_OVERPASS_FALLBACK_URL", "https://overpass-api.de/api/interpreter")
# Map-candidate search tries these in order; public Overpass servers are often overloaded.
OVERPASS_MIRRORS = [u.strip() for u in os.environ.get("AIR_OVERPASS_MIRRORS", ",".join([
    OVERPASS_URL, OVERPASS_FALLBACK_URL, "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"])).split(",") if u.strip()]
CACHE_DIR = Path(os.environ.get("AIR_CACHE_DIR", BACKEND_DIR / ".cache"))
MAP_CANDIDATE_TTL_S = 24 * 60 * 60   # schools / halls rarely change
OSRM_URL = os.environ.get("AIR_OSRM_URL", "https://router.project-osrm.org").rstrip("/")
# Walking network (also used for limited mobility). Public FOSSGIS OSRM, foot profile.
OSRM_FOOT_URL = os.environ.get("AIR_OSRM_FOOT_URL", "https://routing.openstreetmap.de/routed-foot").rstrip("/")

# Server-side live evidence feeds for evacuation routing (see backend/data/README.md).
# When a feed is absent, that evidence is "unavailable" and is never assumed safe.
SHELTER_STATUS_FILE = Path(os.environ.get("AIR_SHELTER_STATUS_FILE", BACKEND_DIR / "data" / "shelter_status.json"))
ROAD_CONDITIONS_FILE = Path(os.environ.get("AIR_ROAD_CONDITIONS_FILE", BACKEND_DIR / "data" / "road_conditions.json"))
EVACUATION_ROUTE_TTL_S = 5 * 60   # recommendations expire; the app recalculates
# Two SIMULATED verified shelters near the user, for demos (backend/app/demo_shelters.py).
# Off by default so public deployments never show them; set AIR_DEMO_SHELTERS=1 for demo mode.
DEMO_SHELTERS = os.environ.get("AIR_DEMO_SHELTERS", "0").strip().lower() in ("1", "true", "yes", "on")

# Indonesia bounding box (with margin), used to validate coordinates.
INDONESIA_BOUNDS = {"lat_min": -11.5, "lat_max": 6.5, "lon_min": 94.0, "lon_max": 141.5}

# How much history feeds each part of the pipeline.
RECENT_PAST_DAYS = 42          # recent weather + discharge for features, charts and reports
FORECAST_DAYS = 8              # today + 7 days
CLIMATOLOGY_YEARS = 11         # discharge history used for flood thresholds and scale normalisation
BACKTEST_DAYS = 365            # per-location skill check of the AI model

# Cache lifetimes (seconds).
LIVE_TTL_S = 30 * 60
CLIMATOLOGY_TTL_S = 24 * 60 * 60
GEOCODE_TTL_S = 7 * 24 * 60 * 60

CORS_ORIGINS = [o.strip() for o in os.environ.get("AIR_CORS_ORIGINS", "*").split(",") if o.strip()]

# Optional OAuth identity providers. Set these on the backend deployment.
GOOGLE_CLIENT_ID = os.environ.get("AIR_GOOGLE_CLIENT_ID", "").strip()
APPLE_CLIENT_ID = os.environ.get("AIR_APPLE_CLIENT_ID", "").strip()
APPLE_REDIRECT_URI = os.environ.get("AIR_APPLE_REDIRECT_URI", "").strip()
