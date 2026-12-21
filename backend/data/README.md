# Published evacuation destinations

`jakarta_evacuation_locations.json` is a normalized snapshot of 120 point features published in the BPBD DKI Jakarta GIS portal's **Lokasi Pengungsi Banjir** layer.

- Portal: https://gis-bpbd.jakarta.go.id/open-data-bpbd/
- Original GeoJSON: https://gis-bpbd.jakarta.go.id/open-data-bpbd/assets/geojson/TITIK%20LOKASI%20PENGUNGSIAN.geojson
- Retrieval timestamp is recorded in the JSON. The provider does not supply a current observation timestamp, opening state, current flood/access status, or remaining capacity. These remain unknown. The source's KK/JIWA fields are not treated as available capacity.

Coordinates are retained from the original GeoJSON. Names are title-cased for display. `bpbd/` IDs identify rows in this snapshot; preserve IDs when updating it. These are published evacuation locations, not verified live instructions. Do not infer that all schools, mosques, hospitals, halls or other buildings are safe merely because some appear in this list.

When refreshing the catalog, inspect the provider's schema, retain provenance, validate coordinates and match existing records before assigning IDs. The app reads this local catalog so discovery still works if the portal is temporarily unavailable. Map tiles and road directions require network access.

## Live evidence feeds (optional, server-side)

Evacuation routing is **fail closed**: a shelter is recommended only when every
mandatory check is evidenced, and a road segment is used only when verified
road evidence covers it. Two optional JSON files supply that evidence. They are
reloaded automatically when they change. Paths can be overridden with
`AIR_SHELTER_STATUS_FILE` and `AIR_ROAD_CONDITIONS_FILE`. **When a file is
absent, that evidence is reported as `unavailable` and nothing is assumed safe**,
so the app shows "No eligible evacuation shelter found" and lists published
locations only as *unverified potential refuges*.

Only fill these from a trusted operator (e.g. a BPBD integration). Never from the
browser, never invented, and never derived from AIR's area-level flood model.
All timestamps are ISO 8601 with a timezone.

`shelter_status.json`: keyed by catalog id:

```json
{"source": "BPBD DKI Jakarta operations feed",
 "shelters": {"bpbd/1": {
   "official": true, "open": true, "verified": true, "closed": false, "flooded": false, "accessible": true,
   "risk": 0.05, "observed_at": "2026-12-18T20:00:00+07:00", "valid_until": "2026-12-18T22:00:00+07:00",
   "flood_arrival_at": null, "no_flood_expected_through_validity": true, "available_until": null,
   "capacity_total": 200, "capacity_remaining": 80,
   "structurally_assessed_safe": true, "secondary_hazards_cleared": true, "entrance_verified": true,
   "essential_services_available": true, "drainage_assessed_adequate": true,
   "flood_level_assessment_verified": true, "same_vertical_datum": true,
   "refuge_floor_elevation_lower_m": 9.0, "forecast_water_elevation_upper_m": 6.0, "required_clearance_m": 1.0,
   "access_modes": ["walking", "driving"], "step_free_access": true,
   "access_quality": 0.8, "facility_quality": 0.7, "inclusive_access": 0.6, "communications": 0.9}}}
```

`road_conditions.json`: circular zones. A road segment (one OSRM step) is
usable only if its start, middle and end all fall inside zones. Overlapping
zones combine conservatively: any closure or flooding wins, the highest risk,
the oldest observation and the earliest expiry or flood arrival are used.

```json
{"source": "Jakarta road status feed",
 "zones": [{"center": [-6.2245, 106.8665], "radius_m": 300,
   "closed": false, "flooded": false, "accessible": true, "verified": true, "risk": 0.1,
   "observed_at": "2026-12-18T20:00:00+07:00", "valid_until": "2026-12-18T21:30:00+07:00",
   "flood_arrival_at": "2026-12-18T21:10:00+07:00", "no_flood_expected_through_validity": false,
   "modes": ["walking", "driving"], "step_free_access": true}]}
```

Evidence older than 15 minutes (`max_age_min`) is treated as unknown. Limits,
radius stages and score weights live in `backend/air_routing/policy.py` and
`backend/air_routing/routing.py` (`Config`).

## Demo shelters (simulated)

No real shelter has a live verified status feed yet, so `AIR_DEMO_SHELTERS`
(off by default; set `AIR_DEMO_SHELTERS=1` for demo mode) adds two **dummy**
shelters a few hundred metres from the user: *Gedung Serbaguna Siaga Banjir
(Demo)* and *GOR Evakuasi Terpadu (Demo)* (ids `demo/1`, `demo/2`). They come
with fresh, fully evidenced status and a dry road zone around the user, so the
verified routing pipeline runs end to end. They are fake, labelled as such, and
must be disabled before any real use. See `backend/app/demo_shelters.py`.
