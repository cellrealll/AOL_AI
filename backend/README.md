# AIR backend

A FastAPI service that runs the trained models in `models/` on live Indonesian weather and river data, and serves the results to the AIR app.

## Run

From this `backend/` folder (Windows PowerShell):

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

- API docs: http://127.0.0.1:8000/docs
- If `frontend/dist` exists (`npm run build` in `frontend/`), the whole app is served at http://127.0.0.1:8000.
- For frontend development, run `npm run dev` in `frontend/` as well. Vite proxies `/api` to port 8000.

Tests (offline, using synthetic data):

```powershell
.venv\Scripts\python -m pytest
```

## Models used

| File | Model | Predicts | Used for |
|---|---|---|---|
| `comparison_best_ml.joblib` | XGBoost (selected over baseline) | GloFAS river discharge **tomorrow** (m³/s) | Main flood forecast and 7-day outlook |
| `model_debit_eksperimen.joblib` | Random Forest | same | Baseline comparison (`river.baseline_tomorrow`) |
| `model.joblib` | Random Forest (multi-output) | Water level for each of the **next 6 hours** (cm) | `POST /api/water-level/predict` |

`scikit-learn` is pinned to 1.6.1, the version the models were saved with.

XGBoost cannot restore the booster in `comparison_best_ml.joblib` through pickle ("input stream corrupted"), even though the data inside is intact. `app/model_registry.py` then decodes the booster's UBJSON (`app/ubjson.py`) and reloads it through XGBoost's JSON loader. A test checks that the predictions match the saved trees exactly.

## How a forecast is made (`GET /api/forecast?lat=&lon=`)

1. **Live data:** current, hourly and daily weather from Open-Meteo, plus GloFAS daily river discharge (past 42 days and the next 7) from the Open-Meteo Flood API. No API keys are needed.
2. **Features:** the same 9 daily features used in training: `q`, `q_mean3`, `q_mean7`, `q_change1`, `precipitation_sum`, `rain_last3`, `rain_last7`, `month_sin`, `month_cos`. A backtest on 2023 data at the training location reproduces the expected accuracy (R² 0.79 vs 0.63 for persistence), which confirms the feature definitions match.
3. **Scale normalisation:** the models were trained on one small Jakarta river cell (mean ~1 m³/s), and tree models cannot predict above their training range. Discharge features are therefore multiplied by `reference_mean / local_mean` (both 11-year means) and the prediction is divided by the same factor. Without this, R² on larger rivers is negative; with it, it is 0.66–0.84.
4. **Prediction:** XGBoost predicts tomorrow's discharge. For days 2–7 the model is rolled forward on its own predictions plus forecast rainfall. GloFAS's own forecast is returned alongside for comparison (`glofas_discharge`).
5. **Flood risk:**
   - River risk compares discharge with thresholds from the location's own 11-year history: 90th percentile = Moderate, 2-year flow (median annual maximum) = High.
   - Rain risk uses BMKG intensity categories: ≥10 / ≥20 mm per hour, ≥50 / ≥100 mm per day.
   - The overall risk is the higher of the two.
6. **Confidence:** each location gets a backtest over the past 365 days, comparing the model with persistence ("tomorrow = today"). The response includes MAE, R², skill and risk-level agreement, plus a High/Medium/Low confidence label.

Results are cached: live data for 30 minutes, history for 24 hours. The first request for a new place takes a few seconds; repeat requests take well under a second.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Model load status |
| GET | `/api/models` | Model metadata (features, training location, horizon…) |
| GET | `/api/geocode?q=` | Indonesian address → coordinates (OpenStreetMap Nominatim, Open-Meteo fallback) |
| GET | `/api/reverse-geocode?lat=&lon=` | GPS coordinates → area/city name (OpenStreetMap Nominatim); forecasts keep using the GPS coordinates |
| GET | `/api/forecast?lat=&lon=` | Current conditions, flood risk now / 3 h / tomorrow, 7-day outlook, river forecast, history |
| POST | `/api/water-level/predict` | `{"readings_cm": [7+ hourly levels, oldest first]}` → 6-hour trajectory, threshold crossing, risk |

Locations outside Indonesia are rejected with HTTP 422.

## Shelter navigation

- `GET /api/navigation/evacuate?lat=&lon=`: user-facing automatic destination selection. Reads 120 published locations from `data/jakarta_evacuation_locations.json` (BPBD GIS; source URL and retrieval time preserved). Searches in stages up to the travel mode's distance limit, checks up to 25 candidates by OSRM road distance and time, and recommends a route only to shelters with verified evidence. `destination_id=bpbd/51` selects a listed alternative; `radius` is deprecated. An official listing is distinct from live safety verification. Open state, capacity and flood/access status remain unknown. Outside catalog coverage, the explicit OSM emergency-point search is used; no generic buildings are inferred safe. Directions use a bounded provider request and 60-second cache. No route/service failure states never return synthetic directions. The published dataset's KK/JIWA fields are not interpreted as remaining capacity. Include `backend/data/` in deployments.

- `POST /api/evacuation/routes`: runs the shared `backend/air_routing/routing.py` engine in the main FastAPI process. JSON settings: `{"demo": true, "scenario": "normal", "risk_threshold": 0.7, "buffer_min": 5, "mode": "walking"}`. Scenarios: `normal`, `road_closure`, `early_flood`, `shelter_full`, `stale`, `all_blocked`. Returns route alternatives with exact edge IDs, a schematic graph, rejection diagnostics and search status. Responses are not cached. Live mode, client-supplied graphs and verification flags are not accepted. `air_routing/` is part of the backend folder, so it deploys with it.

- `GET /api/shelters/nearby?lat=&lon=&radius=5000`: up to 10 mapped emergency shelters / assembly points, sorted by straight-line distance. Radius accepts 500–20000 metres.
- `GET /api/shelters/route?lat=&lon=&shelter_id=node/123&radius=5000`: driving road geometry, distance, duration and steps from OSRM to one of the returned nearby places.
- `GET /api/navigation/demo`: the three uploaded simulation files, fixed origin, routing metrics and synthetic flood polygons.

The live map uses Leaflet and OpenStreetMap tiles. Nearby places come from Overpass emergency assembly-point / emergency-shelter tags; generic schools, bus shelters and private-access locations are not substituted. Empty search results remain empty. These places are not confirmed operational flood shelters. Distances in the list are straight-line distances; selecting a place requests a driving route with road distance and estimated duration. OSRM does not include current flooding or road closures. The main UI uses the automatic evacuation endpoint above.

`models/routes.json`, `models/routes.geojson`, and `models/flood_scenario.geojson` are explicitly marked synthetic. The development demo endpoint loads all three for precomputed standard, closure-only and risk-aware Dijkstra comparison; the main navigation UI does not expose these controls. It keeps the original scenario origin and never repositions the artificial graph to the user's GPS or presents demo shelters as real destinations. This data is not a trained routing model or a road graph from which arbitrary GPS routes can be recalculated.

Public providers can be unavailable. Set `AIR_OVERPASS_URL`, `AIR_OVERPASS_FALLBACK_URL`, or `AIR_OSRM_URL` for your own compatible services. Nearby data and routes are cached for 30 minutes. Tile errors, no nearby places, no road route, and service errors are shown separately. `VITE_MAP_TILE_URL` can override the frontend tile URL for an OSM-compatible provider; retain the appropriate attribution.

## Known limitations

- **Accuracy varies by river.** The discharge model learned from a small, fast-reacting Jakarta river. It beats persistence on similar rivers (Jakarta, Bekasi, Tangerang). On large, slow rivers (Musi, Kapuas) persistence is more accurate; the API reports Low confidence there and adds a warning note.
- **GloFAS is a simulation** on a ~5 km grid, not a gauge reading. Urban drainage flooding (genangan) is covered only through the rainfall rules.
- **The water-level model was trained on synthetic data** (`data_mode: synthetic_demo`). No free live hourly gauge feed exists, so readings are entered by the user. Responses say so in `notes`.
