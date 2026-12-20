"""AIR flood prediction API.

Run from the backend folder:
    .venv\\Scripts\\python -m uvicorn app.main:app --reload --port 8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

<<<<<<< HEAD
from . import config, evacuation, evacuation_locations, navigation, provider_auth, sources
=======
from . import config, demo_accounts, evacuation, evacuation_locations, navigation, provider_auth, sources
>>>>>>> 5e1a142 (Initial AIR project commit)
from .forecast import OutsideCoverage, build_forecast
from .model_registry import ModelRegistry
from .water_level import predict_water_level

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("air")


class ProviderCredentialRequest(BaseModel):
    credential: str = Field(..., min_length=32, max_length=16384)
    nonce: str = Field(..., min_length=16, max_length=256)
    name: str | None = Field(None, max_length=120)


<<<<<<< HEAD
=======
class DemoAccountRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=254)
    phone: str = Field(..., min_length=10, max_length=20)
    salt: str = Field(..., min_length=32, max_length=32)
    passwordHash: str = Field(..., min_length=64, max_length=64)


class DemoIdentifierRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=254)


class DemoLoginRequest(DemoIdentifierRequest):
    passwordHash: str = Field(..., min_length=64, max_length=64)


class DemoPasswordUpdateRequest(DemoIdentifierRequest):
    salt: str = Field(..., min_length=32, max_length=32)
    passwordHash: str = Field(..., min_length=64, max_length=64)


>>>>>>> 5e1a142 (Initial AIR project commit)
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


@app.get("/api/auth/providers")
def auth_providers():
    return {
        "googleClientId": config.GOOGLE_CLIENT_ID,
        "appleClientId": config.APPLE_CLIENT_ID,
        "appleRedirectUri": config.APPLE_REDIRECT_URI,
    }


@app.post("/api/auth/nonce")
def auth_nonce():
    return {"nonce": provider_auth.issue_nonce()}


@app.post("/api/auth/{provider}")
def provider_sign_in(provider: Literal["google", "apple"], body: ProviderCredentialRequest):
    try:
        user = provider_auth.verify_provider_identity(provider, body.credential, body.nonce, body.name)
    except provider_auth.ProviderNotConfigured:
        key_name = "AIR_GOOGLE_CLIENT_ID" if provider == "google" else "AIR_APPLE_CLIENT_ID"
        raise HTTPException(status_code=503, detail=f"{provider.title()} sign-in is not configured. Set {key_name} on the backend.")
    except provider_auth.InvalidProviderCredential:
        raise HTTPException(status_code=401, detail="The provider could not verify this sign-in. Please try again.")
    return {"user": user}


<<<<<<< HEAD
=======
@app.post("/api/auth/demo/register")
def demo_register(body: DemoAccountRequest):
    demo_accounts.register(body.model_dump())
    return {"ok": True}


@app.post("/api/auth/demo/challenge")
def demo_challenge(body: DemoIdentifierRequest):
    account = demo_accounts.find(body.identifier)
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found.")
    return {"salt": account["salt"]}


@app.post("/api/auth/demo/login")
def demo_login(body: DemoLoginRequest):
    account = demo_accounts.find(body.identifier)
    if account is None or account["passwordHash"].lower() != body.passwordHash.lower():
        raise HTTPException(status_code=401, detail="Invalid identifier or password.")
    return {"ok": True, "user": {"name": account.get("name"), "email": account["email"], "phone": account["phone"]}}


@app.post("/api/auth/demo/password")
def demo_password_update(body: DemoPasswordUpdateRequest):
    demo_accounts.update_password(body.identifier, body.salt, body.passwordHash)
    return {"ok": True}


>>>>>>> 5e1a142 (Initial AIR project commit)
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


@app.get('/api/navigation/evacuate')
def evacuation_destination(lat: Annotated[float, Query(ge=-90, le=90)],
                           lon: Annotated[float, Query(ge=-180, le=180)],
                           mode: Literal['walking', 'limited_mobility', 'driving'] = 'walking',
                           party_size: Annotated[int, Query(ge=1, le=1000)] = 1,
                           max_distance_m: Annotated[int | None, Query(ge=100, le=2000, description='Limited mobility only')] = None,
                           radius: Annotated[int, Query(ge=500, le=20000, description='Deprecated; limits come from the travel mode')] = 3000,
                           destination_id: Annotated[str | None, Query(pattern=r'^(bpbd|demo|node|way|relation)/[0-9]+$')] = None,
                           area_risk: Annotated[str | None, Query(pattern=r'^(Low|Moderate|High)$')] = None,
                           location: Literal['indoors', 'outdoors'] | None = None,
                           floor: Literal['ground', 'upper'] | None = None,
                           immediate_danger: bool | None = None,
                           building_unsafe: bool | None = None,
                           official_evacuation: bool | None = None,
                           official_shelter_in_place: bool | None = None):
    _check_indonesia(lat, lon)
    if max_distance_m is not None and mode != 'limited_mobility':
        raise HTTPException(status_code=422, detail='max_distance_m can only be adjusted for limited mobility.')
    situation = dict(location=location, floor=floor, immediate_danger=immediate_danger, building_unsafe=building_unsafe,
                     official_evacuation=official_evacuation, official_shelter_in_place=official_shelter_in_place)
    result = evacuation_locations.recommend(lat, lon, mode=mode, party_size=party_size, situation=situation,
                                            destination_id=destination_id, max_distance_m=max_distance_m,
                                            area_risk=area_risk)
    if result is None:
        raise HTTPException(status_code=404, detail='Destination is not available near your location.')
    return JSONResponse(content=result, headers={'Cache-Control': 'no-store'})


class EvacuationRouteRequest(BaseModel):
    model_config = {"extra": "forbid"}
    demo: Literal[True] = True
    scenario: Literal["normal", "road_closure", "all_blocked", "stale", "shelter_full", "early_flood", "far_shelter",
                      "flooded_access", "unverified_highrise", "unavailable_before_arrival", "structural_hazard",
                      "low_elevation", "shelter_flood_soon", "secondary_hazard"] = "normal"
    risk_threshold: float = Field(0.70, gt=0, le=1, allow_inf_nan=False)
    buffer_min: float = Field(5, ge=0, le=60, allow_inf_nan=False)
    mode: Literal["walking", "limited_mobility", "driving"] = "walking"


@app.post("/api/evacuation/routes")
def evacuation_routes(body: EvacuationRouteRequest):
    return JSONResponse(
        content=evacuation.demo_routes(body.scenario, body.risk_threshold, body.buffer_min, body.mode),
        headers={"Cache-Control": "no-store"},
    )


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


@app.get("/api/navigation/directions")
def navigation_directions(lat: Annotated[float, Query(ge=-90, le=90)],
                          lon: Annotated[float, Query(ge=-180, le=180)],
                          dest_lat: Annotated[float, Query(ge=-90, le=90)],
                          dest_lon: Annotated[float, Query(ge=-180, le=180)],
                          destination_name: Annotated[str, Query(min_length=1, max_length=120)] = "Selected destination"):
    _check_indonesia(lat, lon)
    _check_indonesia(dest_lat, dest_lon)
    result = navigation.road_route_between(lat, lon, dest_lat, dest_lon, destination_name)
    if result is None:
        raise HTTPException(status_code=404, detail="No driving route is available for this destination.")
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
