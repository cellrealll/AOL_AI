"""Evacuation limits for AIR.

EXPERIMENTAL PROTOTYPE DEFAULTS - not official safety standards. Review them
with local emergency management before any real use.
"""
try:
    from .routing import Config
except ImportError:
    from routing import Config

# Road-network distance and travel time limits per travel mode.
MODE_LIMITS = {
    'walking': {'max_distance_m': 2000, 'max_trip_min': 30},
    # Starts low; the user may raise it up to LIMITED_MOBILITY_MAX_DISTANCE_M.
    'limited_mobility': {'max_distance_m': 500, 'max_trip_min': 30},
    # Only where verified road conditions permit driving (enforced per segment).
    'driving': {'max_distance_m': 5000, 'max_trip_min': 30},
}
LIMITED_MOBILITY_MAX_DISTANCE_M = 2000
# Walking-network travel time multiplier for limited mobility (~0.85 m/s vs ~1.4 m/s).
LIMITED_MOBILITY_TIME_FACTOR = 1.6

# Progressive discovery: expand only when no eligible route is found, and
# never beyond MAX_SEARCH_RADIUS_M or the mode's distance limit.
RADIUS_STAGES_M = (500, 1000, 2000, 3000)
MAX_SEARCH_RADIUS_M = 3000


def limits_for(mode, max_distance_m=None):
    if mode not in MODE_LIMITS:
        raise ValueError('Unsupported travel mode')
    limits = dict(MODE_LIMITS[mode])
    if max_distance_m is not None:
        if mode != 'limited_mobility':
            raise ValueError('Only the limited-mobility distance limit is user adjustable')
        if not 100 <= max_distance_m <= LIMITED_MOBILITY_MAX_DISTANCE_M:
            raise ValueError('Limited-mobility distance must be 100-2000 m')
        limits['max_distance_m'] = max_distance_m
    return limits


def radius_stages(max_distance_m):
    """Straight-line search radii. Road distance is always >= straight-line
    distance, so nothing beyond the road limit can qualify."""
    cap = min(max_distance_m, MAX_SEARCH_RADIUS_M)
    return [r for r in RADIUS_STAGES_M if r < cap] + [cap]


def config_for(mode, max_distance_m=None, **overrides):
    return Config(**limits_for(mode, max_distance_m), **overrides)
