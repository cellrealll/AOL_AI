"""AIR flood prediction API.

Run from the backend folder:
    .venv\\Scripts\\python -m uvicorn app.main:app --reload --port 8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from . import config, navigation, sources
from .forecast import OutsideCoverage, build_forecast
from .model_registry import ModelRegistry
from .water_level import predict_water_level

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("air")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.models = ModelRegistry().load()
    if app.state.models.errors:
        log.error("Model loading errors: %s", app.state.models.errors)
    yield


app = FastAPI(title="AIR Flood Prediction API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["GET", "POST"], allow_headers=["*"])


def _models(request: Request) -> ModelRegistry:
    return request.app.state.models


def _check_indonesia(lat: float, lon: float) -> None:
    b = config.INDONESIA_BOUNDS
    if not (b["lat_min"] <= lat <= b["lat_max"] and b["lon_min"] <= lon <= b["lon_max"]):
        raise HTTPException(status_code=422, detail="AIR covers locations in Indonesia only.")


@app.exception_handler(sources.UpstreamError)
async def upstream_error(_: Request, exc: sources.UpstreamError):
    return JSONResponse(status_code=503, content={"detail": f"Live data service unavailable: {exc}"})


@app.exception_handler(OutsideCoverage)
async def outside_coverage(_: Request, exc: OutsideCoverage):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


@app.get("/api/health")
def health(request: Request):
    models = _models(request)
    return {
        "status": "ok" if models.ready else "degraded",
        "models": {
            "discharge": models.discharge is not None,
            "discharge_baseline": models.discharge_baseline is not None,
            "water_level": models.water_level is not None,
        },
        "errors": models.errors,
    }


@app.get("/api/models")
def list_models(request: Request):
    models = _models(request)
    return {
        "discharge": models.discharge.describe() if models.discharge else None,
        "discharge_baseline": models.discharge_baseline.describe() if models.discharge_baseline else None,
        "water_level": models.water_level.describe() if models.water_level else None,
    }


@app.get("/api/geocode")
def geocode(q: Annotated[str, Query(min_length=3, max_length=200, description="Address or place in Indonesia")]):
    hit = sources.geocode(q)
    if not hit:
        raise HTTPException(status_code=404, detail="Address not found. Try adding the district or city.")
    return hit


@app.get("/api/forecast")
def forecast(request: Request,
             lat: Annotated[float, Query(ge=-90, le=90)],
             lon: Annotated[float, Query(ge=-180, le=180)]):
    _check_indonesia(lat, lon)
    models = _models(request)
    if not models.ready:
        raise HTTPException(status_code=503, detail=f"Discharge models failed to load: {models.errors}")
    return build_forecast(lat, lon, models)


@app.get("/api/reverse-geocode")
def reverse_geocode(lat: Annotated[float, Query(ge=-90, le=90)],
                    lon: Annotated[float, Query(ge=-180, le=180)]):
    _check_indonesia(lat, lon)
    place = sources.reverse_geocode(lat, lon)
    if not place:
        raise HTTPException(status_code=404, detail="Area name unavailable. Your coordinates can still be used for the forecast.")
    if place["country_code"] != "id":
        raise HTTPException(status_code=422, detail="AIR covers locations in Indonesia only.")
    return place


class WaterLevelRequest(BaseModel):
    readings_cm: list[float] = Field(..., min_length=7, max_length=72,
                                     description="Hourly water level readings in cm, oldest first; the last 7 are used.")
    threshold_cm: float | None = Field(None, gt=0, le=2000)

    @field_validator("readings_cm")
    @classmethod
    def _valid_levels(cls, values: list[float]) -> list[float]:
        if any(v < 0 or v > 2000 for v in values):
            raise ValueError("Readings must be between 0 and 2000 cm")
        return values


@app.post("/api/water-level/predict")
def water_level(request: Request, body: WaterLevelRequest):
    model = _models(request).water_level
    if model is None:
        raise HTTPException(status_code=503, detail="Water level model failed to load")
    return predict_water_level(model, body.readings_cm, body.threshold_cm)


@app.get("/api/navigation/demo")
def navigation_demo():
    return navigation.demo_scenario()


@app.get("/api/shelters/nearby")
def nearby_shelters(lat: Annotated[float, Query(ge=-90, le=90)],
                    lon: Annotated[float, Query(ge=-180, le=180)],
                    radius: Annotated[int, Query(ge=500, le=20000)] = 5000):
    _check_indonesia(lat, lon)
    return navigation.nearby_places(lat, lon, radius)


@app.get("/api/shelters/route")
def shelter_route(lat: Annotated[float, Query(ge=-90, le=90)],
                  lon: Annotated[float, Query(ge=-180, le=180)],
                  shelter_id: Annotated[str, Query(pattern=r"^(node|way|relation)/[0-9]+$")],
                  radius: Annotated[int, Query(ge=500, le=20000)] = 5000):
    _check_indonesia(lat, lon)
    result = navigation.road_route(lat, lon, shelter_id, radius)
    if result is None:
        raise HTTPException(status_code=404, detail="No road route is available for this place. Choose another destination.")
    return result


# --- Serve the built frontend (optional, single-server deployment) ---------------
if config.FRONTEND_DIST.is_dir() and (config.FRONTEND_DIST / "index.html").is_file():
    if (config.FRONTEND_DIST / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=config.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (config.FRONTEND_DIST / path).resolve()
        if path and candidate.is_file() and config.FRONTEND_DIST.resolve() in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(config.FRONTEND_DIST / "index.html")
