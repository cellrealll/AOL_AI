"""Real OSM meeting points and road routing, plus the supplied synthetic scenario."""
from __future__ import annotations

import json
import math
import time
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


# Map candidates for places without published shelter data. These are NOT
# shelters: every one is an unverified potential refuge until an authority
# confirms it. Hospitals (not to be used without authorisation) and political
# party offices are deliberately excluded.
CANDIDATE_CATEGORIES = {
    ("emergency", "assembly_point"): "assembly_point", ("emergency", "shelter"): "emergency_shelter",
    ("amenity", "community_centre"): "community_centre", ("amenity", "townhall"): "government",
    ("office", "government"): "government", ("building", "government"): "government",
    ("building", "civic"): "government", ("leisure", "sports_centre"): "sports_centre",
    ("amenity", "school"): "school", ("amenity", "college"): "school", ("amenity", "university"): "school",
    ("amenity", "place_of_worship"): "place_of_worship",
}


CANDIDATE_SEARCH_RADIUS_M = 3000   # fetched once per area, filtered per travel mode


def _candidate_query(lat: float, lon: float) -> list[dict]:
    around = f"(around:{CANDIDATE_SEARCH_RADIUS_M},{lat},{lon})"
    # Exact tag filters only: regex filters made public Overpass time out.
    selectors = "".join(f'{"way" if key == "building" else "nw"}["{key}"="{value}"]{around};'
                        for key, value in CANDIDATE_CATEGORIES)
    query = f"[out:json][timeout:60];({selectors});out center tags qt;"
    for url in dict.fromkeys(config.OVERPASS_MIRRORS):
        try:
            response = requests.post(url, data={"data": query}, timeout=(5, 45),
                headers={"User-Agent": config.HTTP_USER_AGENT, "Accept": "application/json"})
            response.raise_for_status()
            body = response.json()
            if isinstance(body, dict) and isinstance(body.get("elements"), list) and not body.get("remark"):
                return body["elements"]
        except (requests.RequestException, ValueError):
            continue
    raise sources.UpstreamError("Map search for nearby places is temporarily unavailable.")


def _candidates_around(lat: float, lon: float) -> list[dict]:
    """All map candidates within 3 km of a ~110 m cell, cached in memory and on disk."""
    cell = (round(lat, 3), round(lon, 3))
    path = config.CACHE_DIR / "map_candidates" / f"{cell[0]:.3f}_{cell[1]:.3f}.json"

    def lookup():
        try:
            saved = json.loads(path.read_text(encoding="utf-8"))
            if time.time() - saved["fetched_at"] < config.MAP_CANDIDATE_TTL_S:
                return saved["elements"]
        except (OSError, ValueError, KeyError, TypeError):
            pass
        elements = _candidate_query(*cell)
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps({"fetched_at": time.time(), "elements": elements}), encoding="utf-8")
        except OSError:
            pass
        return elements

    return sources.cache.get_or_set(("candidate-places", cell), config.MAP_CANDIDATE_TTL_S, lookup)


def candidate_places(lat: float, lon: float, radius: int) -> list[dict]:
    """OpenStreetMap places that might serve as refuges, nearest first (unverified)."""
    places = {}
    for element in _candidates_around(lat, lon):
        tags = element.get("tags", {})
        if tags.get("access") in {"private", "no"}:
            continue
        category = next((value for (key, match), value in CANDIDATE_CATEGORIES.items() if tags.get(key) == match), None)
        point = element.get("center") or element
        y, x = point.get("lat"), point.get("lon")
        if category is None or y is None or x is None:
            continue
        distance = distance_m(lat, lon, y, x)
        if distance > radius:
            continue
        osm_id = f"{element['type']}/{element['id']}"
        places[osm_id] = {"id": osm_id, "name": tags.get("name") or tags.get("name:id") or "",
            "category": category, "latitude": y, "longitude": x,
            "distance_m": round(distance), "distance_type": "straight_line",
            "address": ", ".join(str(tags[k]) for k in ("addr:street", "addr:city") if tags.get(k)),
            "kind": "Map candidate, not a designated shelter", "official_listing": False,
            "verified": False, "source": "OpenStreetMap",
            "source_url": f"https://www.openstreetmap.org/{osm_id}"}
    return sorted(places.values(), key=lambda p: (p["distance_m"], p["id"]))


def road_route(lat: float, lon: float, shelter_id: str, radius: int = 5000) -> dict | None:
    place = next((p for p in nearby_places(lat, lon, radius)["places"] if p["id"] == shelter_id), None)
    if place is None:
        return None

    def lookup():
        return road_route_between(lat, lon, place["latitude"], place["longitude"], place)

    return sources.cache.get_or_set(("road-route", lat, lon, shelter_id, radius), config.LIVE_TTL_S, lookup)


UNDERPASS_WORDS = ("underpass", "terowongan", "lintas bawah")


def road_route_between(lat: float, lon: float, dest_lat: float, dest_lon: float, destination_name: str, *, fetch_json=None) -> dict | None:
    """Build turn-by-turn driving directions between two known coordinates."""
    routes = road_routes_between(lat, lon, dest_lat, dest_lon, destination_name, fetch_json=fetch_json, alternatives=False)
    return routes[0] if routes else None


def osrm_base(mode: str = "driving") -> str:
    return config.OSRM_URL if mode == "driving" else config.OSRM_FOOT_URL


def road_routes_between(lat: float, lon: float, dest_lat: float, dest_lon: float, destination_name, *,
                        fetch_json=None, alternatives: bool = True, mode: str = "driving") -> list[dict]:
    """Road routes between two coordinates; OSRM alternatives when requested.
    mode 'walking' / 'limited_mobility' uses the foot network."""
    coordinates = f"{lon},{lat};{dest_lon},{dest_lat}"
    params = {"geometries": "geojson", "overview": "full", "steps": "true", "radiuses": "1000;1000"}
    if alternatives:
        params["alternatives"] = "3"
    payload = (fetch_json or sources._get_json)(f"{osrm_base(mode)}/route/v1/driving/{coordinates}", params)
    if payload.get("code") != "Ok" or not payload.get("routes"):
        return []
    network = "driving" if mode == "driving" else "walking"
    destination = destination_name if isinstance(destination_name, dict) else {
        "name": destination_name, "latitude": dest_lat, "longitude": dest_lon}
    return [_parse_route(route, lat, lon, destination, network) for route in payload["routes"]]


def _parse_route(route: dict, lat: float, lon: float, destination: dict, network: str = "driving") -> dict:
    steps = []
    tunnels = 0
    for leg in route.get("legs", []):
        for step in leg.get("steps", []):
            maneuver = step.get("maneuver", {})
            action = maneuver.get("type", "continue").replace("_", " ")
            modifier = maneuver.get("modifier", "")
            instruction = " ".join(part for part in (action.capitalize(), modifier, f"onto {step['name']}" if step.get("name") else "") if part)
            # Underpasses and tunnels are among the first places to flood.
            name = (step.get("name") or "").lower()
            classes = {c for i in step.get("intersections", []) for c in i.get("classes", [])}
            if "tunnel" in classes or any(word in name for word in UNDERPASS_WORDS):
                tunnels += 1
            steps.append({"instruction": instruction, "distance_m": round(step.get("distance", 0)),
                "duration_s": round(step.get("duration", 0)),
                "maneuver_type": maneuver.get("type"), "modifier": modifier,
                "road_name": step.get("name", ""),
                "geometry": (step.get("geometry") or {}).get("coordinates", [])})
    return {"destination": destination, "origin": {"latitude": lat, "longitude": lon},
        "tunnel_segments": tunnels,
        "geometry": route["geometry"], "distance_m": round(route["distance"]),
        "duration_s": round(route["duration"]), "mode": network, "steps": steps,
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
