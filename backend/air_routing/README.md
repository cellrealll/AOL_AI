# AIR v2 — Risk-aware evacuation routing & shelter assessment

**Research prototype / demo, not a certified emergency navigation system.** Do not use this demo to make real emergency decisions. The demo graph, forecast, shelter locations, and route data are synthetic. A route candidate is never a guarantee of safety. Follow BPBD / local authorities and never enter floodwater.

## 1. Run the demo (Windows / VS Code)

Extract this folder, open it in VS Code, and run in PowerShell:

```powershell
cd backend/air_routing
python server.py
```

If you opened the extracted `air_routing` folder directly, skip `cd backend/air_routing`. Open http://127.0.0.1:8765 in your browser. No pip installs are needed for the demo; Python 3.10+ is recommended. The server binds only to localhost. Stop it with Ctrl+C.

Try ten scenarios, threshold and buffer sliders, group size, step-free access, planning stay duration, shelter weighting, user-condition options, individual alternative paths, and the shelter assessment panel. Click Recalculate routes each time. The graph is schematic; red lines show known closures/flooding or threshold violations, not every possible reason for rejection. Full diagnostics appear below.

Run tests: `python -m unittest -v`.

## 2. Files

- `routing.py`: hard constraints, timing, multi-objective search, assessment, failure handling.
- `shelter.py`: mandatory shelter eligibility checks, flood clearance, group accessibility and suitability score.
- `shelter_discovery.py`: optional OSM POI candidate discovery (not verified evacuation sites).
- `demo_data.py`: synthetic test graph and scenarios.
- `server.py`: local demo HTTP endpoint, not a production/live server.
- `index.html`: standalone demo UI served by server.py.
- `osm_adapter.py`: converts an OSMnx directed graph + independent road evidence into normalized routing inputs.
- `test_routing.py`: unit tests.
- `README.md`: instructions and integration contract.

## 3. Algorithm

1. Assess immediate danger and official evacuation/stay instructions before computing routes.
2. Exclude closed, flooded, inaccessible, unverified, stale, high-risk, or insufficiently forecasted segments; exclude unverified/unavailable/unsafe shelters using shelter.py, including group size, entrance accessibility and flood clearance.
3. Build a directed eligible graph, preserving distinct parallel edges.
4. Run reverse multi-source Dijkstra from all eligible shelter nodes to obtain lower bounds on travel time.
5. Best-first constrained simple-path search on the graph, separately for each objective. Each label tracks the exact path, travel time, maximum risk, weighted cost, and distance. A goal is evaluated using its shelter risk and deadline. No waiting is allowed. The search avoids cycles.
6. Before passing each segment, check cumulative exit time + buffer < flood-arrival deadline and data-validity deadline. Check the shelter deadline at arrival + buffer + configured planning stay duration.
7. Return up to three joint path/shelter options, one balanced (path-only), one fastest, and one lowest maximum risk. Deduplicate identical routes; a single route may have multiple category labels.

Default illustrative settings: risk threshold 0.70 (exclusive), 5-minute buffer, 15-minute evidence age, 30-minute trip limit, 30,000 expansions per objective. Risk multipliers: 1 (<20%), 2 (20–<40%), 5 (40%+). These are experimental parameters, not validated safety cutoffs.

Balanced cost = sum(travel minutes × risk multiplier). Fastest ranks by elapsed time. Lowest risk ranks by maximum segment or shelter risk, then travel time; this is NOT the probability of encountering a flood along the entire route. The balanced cost is not physical travel time. The joint objective adds a nonnegative shelter penalty (see section 8). Risk is assumed a conservative fixed estimate covering the forecast validity window; the time-dependent constraint uses absolute flood arrival deadlines, not a full hydraulic or changing travel-time model.

The search considers all reachable simple paths in the eligible graph implicitly, not an exhaustive list of city-wide paths. The heuristic is a lower bound and goal candidates are returned in objective order. Search is bounded; `search_limited` indicates an incomplete search. Large graphs need spatial bounds, profiling, and potentially a more scalable resource-constrained routing engine. A missing path does not prove all real roads are impassable.

## 4. Connect to existing AIR backend

Do NOT replace your existing backend or run it on the same port. The demo uses port 8765; your current backend can stay on its original port. Copy `routing.py` and `osm_adapter.py` to your backend package (adjust imports to package layout). In the existing backend handler, load a fresh trusted snapshot, verify the user's starting access, and call:

```python
from routing import plan, Config
from datetime import datetime, timezone

# `snapshot` and `assessment` must be built by your existing trusted backend.
# Never accept verified flags or official status solely from browser input.
def compute_evacuation(snapshot, start_node, assessment, mode='walking'):
    return plan(snapshot, str(start_node), user=assessment,
                cfg=Config(), now=datetime.now(timezone.utc), mode=mode)
```

The included demo server is intentionally synthetic only. Browser inputs in the demo are experiments; live threshold, planning horizon, shelter weighting and all verified status fields must be governed server-side. Keep its output separate from real app endpoints. In live integration, the host must authenticate/validate authoritative evidence, not simply trust input flags. `demo=False` requires explicit verified start access, official evacuation instructions and permitted route segments. No route is emitted for an emergency assistance state, shelter-in-place instruction or incomplete live assessment. Use local emergency contact and official instructions independently of this research prototype.

Example React / JavaScript request for the **demo** (serve via same origin, or configure a development proxy to localhost:8765):

```js
const res = await fetch('/api/evacuation/routes', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({start: 'U', scenario: 'normal', risk_threshold: 0.70,
                        buffer_min: 5, user: {}, mode: 'walking'})
});
if (!res.ok) throw new Error('Routing request failed');
const result = await res.json();
// result.routes: list of candidates; use edge_ids to retrieve geometries.
// result.status: drive UI; never label these as guaranteed safe routes.
```

Live API should accept user location/mode and assessment answers, but retrieve verified hazard/road/shelter/official-order data server-side. On every refresh or closure event, fetch a fresh snapshot and rerun with the current verified start node, replacing previous routes. If the network fails, hide old candidates or clearly expire them; do not silently reuse stale routes. For automatic refresh use an app-side timer/event subscription, not the demo's manual button.

## 5. Graph and data contract

A snapshot is a dict with `demo` (explicit boolean), `nodes` (node ID -> coordinate pair), `edges` (list), `shelters` (list). Live coordinate order is longitude, latitude; demo coordinates are screen coordinates only. Edge IDs and node IDs are strings. Each directed edge includes:

```python
edge = {
    'id': 'osm_u:osm_v:0', 'u': 'osm_u', 'v': 'osm_v',
    'travel_min': 3.5, 'length_m': 250, 'modes': ['walking'],
    'risk': None, 'verified': False, 'closed': None, 'flooded': None,
    'accessible': None, 'source': None, 'observed_at': None,
    'valid_until': None, 'flood_arrival_at': None,
    'no_flood_expected_through_validity': False,
    'official_route_allowed': False
}
```

This example is deliberately unknown and will be excluded. Fill fields only with justified evidence. `observed_at`, `valid_until`, `flood_arrival_at` are timezone-aware ISO 8601 timestamps, e.g. `2026-12-17T20:00:00+07:00`. `flood_arrival_at=None` is accepted only with explicit evidence of no flooding expected through forecast validity. Never assign False to `flooded` merely because no report exists. `source` should identify trusted provider and record; a nonempty string alone does not establish real trust, which is the host's responsibility.

Each shelter includes the same hazard and time fields plus the mandatory fields and suitability metrics documented below in section 8. Eligibility is evaluated through arrival + buffer + planning stay; this finite horizon is NOT a guarantee of safety after arrival. Sustained safety needs ongoing official shelter management.

The routing API output includes `status`, `demo`, `assessment`, `rejected`, `search`, `search_limited`, and `routes`, plus `shelter_assessments` for each evaluated shelter. Each route includes `node_path`, `edge_ids`, `shelter_id` (node ID), `shelter_name`, `categories`, `eta_min`, `distance_m`, `cost`, `max_segment_or_shelter_risk`, `shelter_score`, and `joint_cost`. Coordinates can be derived from exact `edge_ids` and `geometry`; preserve parallel edge identities instead of drawing straight lines between nodes on a real map.

## 6. Connect OSM and Random Forest

Optional integration, not required to run this demo. In your backend environment with OSMnx installed, load your existing graph (e.g. `jakarta_roads.graphml`):

```python
import osmnx as ox
from osm_adapter import from_osm_graph
G = ox.load_graphml('jakarta_roads.graphml')
# Or download a graph centered at a supplied GPS location:
# G = ox.graph_from_point((latitude, longitude), dist=3000, network_type='walk')
# Use appropriate directed graph for the travel mode. OSM data is not live hazard data.
# edge_evidence: trusted dictionary keyed by exact (u, v, key).
# shelter_records: authoritative list, matched to verified entrance nodes.
# data = from_osm_graph(G, edge_evidence, shelter_records, mode='walking')
```

OSMnx can help find a nearest node (`ox.distance.nearest_nodes` with X=longitude and Y=latitude on WGS84), but do not mark the connection from GPS to that node as verified without independent checks. Verify building exits, accessibility and connector segment hazard. A graph's radius can omit routes; expand the area if appropriate and report coverage. An OSM map does not tell you a road is clear.

For your current AIR model, join the edge geometry with risk-grid or area predictions using spatial intersection (GeoPandas), ideally taking the conservative maximum across intersecting zones and appropriate forecast windows. Label this as an **area-level proxy**, not a validated road-level probability. Use for simulations only until calibrated against road-level flood observations. A monthly/daily area classifier cannot produce street-level flood ETA by itself. Need trusted flood timing model/feed, recent observed road status, road closures, official route restrictions and verified shelter availability; the current prototype cannot manufacture these fields. If evidence is unavailable, show unavailable/unverified, not green or safe. OSM coverage alone does not make the system work everywhere.

## 7. Tests and next steps

Unit tests cover ranking, threshold boundary, blocked and stale roads, early flood timing, shelter capacity and forecast horizon, unverified POIs, structure, secondary hazards, flood clearance and datum, group capacity, accessibility, scoring, unknown flood timing, high-floor assessment, official stay instruction, live start checks, parallel edges and search budget. Synthetic unit tests do not validate real evacuation effectiveness. Before any public use: calibrate thresholds, evaluate forecast error and false negatives, validate coverage and timestamps, audit route accessibility, consult local emergency management, test on independent historical floods and conduct operational review.

Reference: https://www.weather.gov/safety/flood-during — avoid floodwater and follow official guidance.


## 8. Shelter eligibility and scoring

All mandatory checks must pass; a soft score cannot compensate for a failed check.

| Check | Required evidence |
| --- | --- |
| Official designation and status | official=True, open=True, verified=True, source, fresh timestamps |
| Hazard | flooded=False, closed=False, risk below threshold, known forecast horizon |
| Structure | structurally_assessed_safe=True, assessment by qualified authority |
| Secondary hazards | secondary_hazards_cleared=True, verified by appropriate assessors |
| Drainage and basic services | drainage_assessed_adequate=True, essential_services_available=True (water, sanitation, required support) |
| Accessibility | entrance_verified=True, accessible=True, access_modes includes selected mode; step_free_access=True for step-free users, also on each route edge |
| Capacity | integer capacity_total > 0 and 0 <= capacity_remaining <= capacity_total, remaining >= party_size |
| Flood clearance | flood_level_assessment_verified=True, same_vertical_datum=True, numeric conservative floor/water elevations and locally established required clearance |
| Future eligibility | predicted flood arrival and data validity cover arrival + buffer + requested planning stay |

Clearance = conservative lower estimate of the *refuge floor* elevation minus conservative upper estimate of expected water surface elevation (all in metres on the same verified vertical datum). The result must exceed the locally assessed required clearance. Ground elevation above sea level, a floor count, and an OSM building category alone are NOT clearance or structural safety evidence. For dry sites this conservative model still needs trustworthy site-specific clearance evidence; do not fabricate it. The 1 m clearance in demo data is fictional, not a real standard.

All fields must come from a trustworthy provider / qualified assessment. The host must ensure that the record timestamps cover all mandatory hazard, capacity, structure and operational evidence; the prototype does not authenticate sources or independently inspect buildings. An official shelter may become unusable at any time. Capacity checks are snapshots, not reservations; group size cannot be inferred.

Classification:
- UNVERIFIED_POTENTIAL_REFUGE: evidence is missing, unverified or out of date. Never route here.
- INELIGIBLE: trusted evidence shows a requirement is not met. Reasons are included.
- VERIFIED_CANDIDATE: passed preliminary checks. Route and destination deadline still have to be checked at estimated arrival. A lack of returned route is not proof that the site is unreachable, because search output is bounded and ranked.

The planning horizon defaults to 30 minutes in the demo ONLY. This is not a universal shelter stay recommendation; in live deployment configure an authority-approved horizon and refresh evidence as the situation changes. The same conservative hazard evidence has to cover that whole horizon. A live emergency system should integrate accessibility needs and official rescue arrangements independent of this prototype.

### Soft score (0–100, illustrative, not a safety probability)

| Factor | Weight | How computed |
| --- | ---: | --- |
| Flood resilience proxy | 30 | 1 minus validated risk score (risk model must be appropriate to the site) |
| Access quality | 25 | assessor-provided 0–1 |
| Capacity headroom | 15 | remaining divided by total |
| Facilities | 15 | assessor-provided 0–1 |
| Inclusive access quality | 10 | assessor-provided 0–1 |
| Communication/support | 5 | assessor-provided 0–1 |

Scores are calculated only for eligible sites in the API output. Unavailable soft factors contribute zero and are flagged. Mandatory accessibility/service checks are not replaced by these scores. The weights and the risk proxy require calibration and review. They are not official humanitarian standards.

Joint cost = sum(travel minutes × risk multiplier) + shelter_penalty_min × (1 - suitability_score / 100).

Default shelter_penalty_min = 20 demo cost units. Higher weight prioritizes a higher-scoring eligible destination; setting it to zero recovers path-only balanced cost. Hard exclusions always apply. The joint search uses a lower bound that ignores the nonnegative shelter penalty until evaluating a goal, so it does not simply rerank an arbitrary list of shortest paths. The other search objectives (lowest risk and fastest) remain separate alternatives. Risk multipliers and normalized risk proxy are experimental, not calibrated safety metrics.

On the normal synthetic scenario, S1 scores 59.6 and S2 scores 93.35. The lowest joint cost is S2 (14 min route cost + 1.33 penalty = 15.33), versus S1 (12 + 8.08 = 20.08). S3 is an unverified school POI: excluded despite having a route to its node.

### Optional POI discovery

Install OSMnx 2.x in your own environment only when connecting to real road data:

```powershell
python -m pip install "osmnx>=2,<3"
```

```python
from shelter_discovery import discover_candidates
pois = discover_candidates(latitude, longitude, radius_m=3000)
# For a review/map layer ONLY. Do not pass these directly as shelters.
# Cross-match with authoritative BPBD records and verify entry points,
# accessibility, current hazard conditions, operation and capacity.
```

POI discovery returns approximate map coordinates and candidate categories for schools, sports venues, worship sites, community centers, hospitals and assembly points. It never marks a candidate as safe or official. A real entrance must be separately verified and matched to the routing graph. Do not direct evacuees to hospitals or other facilities unless authorized to receive them. OSMnx live querying needs network access; the optional query was not exercised in the tests. The tag classification is tested locally.

Source guidance for validation: UNHCR flood resilient shelters (site exposure and elevation): https://www.unhcr.org/sites/default/files/2025-06/guidelines-for-flood-resilient-humanitarian-shelters.pdf
OSMnx documentation: https://osmnx.readthedocs.io/en/stable/user-reference.html
