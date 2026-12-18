"""Bridge to the repository's shared evacuation engine (no second server)."""
from datetime import datetime, timezone
import sys

from . import config

# Uvicorn is launched from backend/, while air_routing is a sibling package.
if str(config.PROJECT_DIR) not in sys.path:
    sys.path.insert(0, str(config.PROJECT_DIR))

from air_routing import policy, routing  # noqa: F401  (re-exported for the live pipeline)
from air_routing.demo_data import snapshot
from air_routing.routing import Config, plan


def demo_routes(scenario: str, risk_threshold: float, buffer_min: float, mode: str) -> dict:
    now = datetime.now(timezone.utc)
    data = snapshot(now, scenario)
    result = plan(data, "U", cfg=Config(risk_threshold=risk_threshold, buffer_min=buffer_min),
                  now=now, mode=mode)
    return result | {
        "scenario": scenario,
        "generated_at": now.isoformat(),
        "coordinate_system": "schematic",
        "graph": {key: data[key] for key in ("nodes", "edges", "shelters")},
    }
