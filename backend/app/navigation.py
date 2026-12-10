"""Real OSM meeting points and road routing, plus the supplied synthetic scenario."""
from __future__ import annotations

import json
import math
from pathlib import Path

import requests

from . import config, sources


def _overpass_query(query: str) -> dict:
    # Public instances can be overloaded. Bound each attempt and try a second
    # global instance, rather than blocking the UI through four HTTP retries.
    for url in dict.fromkeys([config.OVERPASS_URL, config.OVERPASS_FALLBACK_URL]):
        try:
            response = requests.get(url, params={"data": query},
                headers={"User-Agent": config.HTTP_USER_AGENT}, timeout=(5, 25))
            response.raise_for_status()
            body = response.json()
            if isinstance(body, dict) and "elements" in body and not body.get("remark"):
                return body
        except (requests.RequestException, ValueError):
            continue
    raise sources.UpstreamError("OpenStreetMap nearby search is temporarily unavailable. Try again later; the route simulation remains available.")


def distance_m(lat1, lon1, lat2, lon2):
    a, b = math.radians(lat1), math.radians(lat2)
    h = math.sin((b - a) / 2) ** 2 + math.cos(a) * math.cos(b) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 6371000 * 2 * math.asin(min(1, math.sqrt(h)))


def nearby_places(lat: float, lon: float, radius: int = 5000) -> dict:
    def lookup():
        around = f"(around:{radius},{lat},{lon})"
        query = f'''[out:json][timeout:20];(
          nwr["emergency"~"^(assembly_point|shelter)$"]{around};
          nwr["amenity"="shelter"]["shelter_type"~"^(emergency|evacuation)$"]{around};
        );out center;'''
        payload = _overpass_query(query)
        if payload.get("remark"):
            raise sources.UpstreamError("The nearby-place search could not finish. Try again.")
        places = []
        for element in payload.get("elements", []):
            tags = element.get("tags", {})
            if tags.get("access") in {"private", "no"}:
                continue
            point = element.get("center") or element
            y, x = point.get("lat"), point.get("lon")
            if y is None or x is None:
                continue
            distance = distance_m(lat, lon, y, x)
            if distance > radius:
                continue
            kind = "Assembly point" if tags.get("emergency") == "assembly_point" else "Emergency shelter"
            places.append({"id": f"{element['type']}/{element['id']}",
                "name": tags.get("name") or tags.get("name:id") or kind,
                "kind": kind, "latitude": y, "longitude": x,
                "distance_m": round(distance), "distance_type": "straight_line",
                "address": ", ".join(str(tags[k]) for k in ("addr:street", "addr:city") if tags.get(k)),
                "operator": tags.get("operator"), "verified": False,
                "osm_url": f"https://www.openstreetmap.org/{element['type']}/{element['id']}"})
        places.sort(key=lambda place: (place["distance_m"], place["id"]))
        return {"origin": {"latitude": lat, "longitude": lon}, "radius_m": radius,
            "source": "OpenStreetMap", "places": places[:10],
            "notice": "Mapped meeting points, not confirmed flood shelters. Check access and follow local officials."}

    # Keep the exact origin: routing must not silently reuse another GPS position.
    return sources.cache.get_or_set(("nearby-places", lat, lon, radius), config.LIVE_TTL_S, lookup)


def road_route(lat: float, lon: float, shelter_id: str, radius: int = 5000) -> dict | None:
    place = next((p for p in nearby_places(lat, lon, radius)["places"] if p["id"] == shelter_id), None)
    if place is None:
        return None

    def lookup():
        return road_route_between(lat, lon, place["latitude"], place["longitude"], place)

    return sources.cache.get_or_set(("road-route", lat, lon, shelter_id, radius), config.LIVE_TTL_S, lookup)


def road_route_between(lat: float, lon: float, dest_lat: float, dest_lon: float, destination_name: str) -> dict | None:
    """Build turn-by-turn driving directions between two known coordinates."""
    coordinates = f"{lon},{lat};{dest_lon},{dest_lat}"
    payload = sources._get_json(f"{config.OSRM_URL}/route/v1/driving/{coordinates}",
        {"geometries": "geojson", "overview": "full", "steps": "true", "radiuses": "1000;1000"})
    if payload.get("code") != "Ok" or not payload.get("routes"):
        return None
    route = payload["routes"][0]
    steps = []
    for leg in route.get("legs", []):
        for step in leg.get("steps", []):
            maneuver = step.get("maneuver", {})
            action = maneuver.get("type", "continue").replace("_", " ")
            modifier = maneuver.get("modifier", "")
            instruction = " ".join(part for part in (action.capitalize(), modifier, f"onto {step['name']}" if step.get("name") else "") if part)
            steps.append({"instruction": instruction, "distance_m": round(step.get("distance", 0)),
                "duration_s": round(step.get("duration", 0))})
    destination = destination_name if isinstance(destination_name, dict) else {
        "name": destination_name, "latitude": dest_lat, "longitude": dest_lon}
    return {"destination": destination, "origin": {"latitude": lat, "longitude": lon},
        "geometry": route["geometry"], "distance_m": round(route["distance"]),
        "duration_s": round(route["duration"]), "mode": "driving", "steps": steps,
        "source": "OSRM / OpenStreetMap", "flood_aware": False,
        "notice": "Road route only; flooding and live closures are not included. Confirm conditions before travelling."}


def demo_scenario() -> dict:
    try:
        def read(name):
            return json.loads((Path(config.AI_DIR) / name).read_text(encoding="utf-8-sig"))
        summary = read("routes.json")
        geometries = read("routes.geojson")
        floods = read("flood_scenario.geojson")
        routes = []
        for method, label in (("standard_dijkstra", "Shortest distance"),
                              ("closure_only_dijkstra", "Avoid closed roads"),
                              ("risk_aware_dijkstra", "Risk-weighted route")):
            result = summary[method]
            geometry = next(f["geometry"] for f in geometries["features"] if f["properties"]["method"] == method)
            if result.get("status") != "ROUTE_FOUND":
                continue
            routes.append({"id": method, "label": label, "geometry": geometry,
                "shelter_id": result["shelter_id"], "shelter_name": result["shelter_name"],
                "distance_m": result["distance_m"], "risk_exposure_m": result["risk_exposure_m"],
                "mean_risk": result["mean_risk"], "weighted_cost": result["weighted_cost"],
                "execution_ms": result["execution_ms"]})
        if not routes:
            raise ValueError("No simulation routes")
        origin = routes[0]["geometry"]["coordinates"][0]
        return {"demo_only": True, "origin": {"latitude": origin[1], "longitude": origin[0]},
            "routes": routes, "floods": floods, "alpha": summary["alpha"],
            "notice": "Simulation only: synthetic roads, shelters and flood zones. These are not evacuation directions."}
    except (OSError, ValueError, KeyError, StopIteration, TypeError) as exc:
        raise sources.UpstreamError("The route simulation files are missing or invalid.") from exc
