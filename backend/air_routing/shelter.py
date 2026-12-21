"""Shelter assessment for AIR. Scores never override mandatory checks.

Every mandatory check ends in one of three states:
  passed   - trusted evidence says the requirement is met
  failed   - trusted evidence says it is NOT met            -> INELIGIBLE
  unknown  - evidence missing, unverified or out of date     -> UNVERIFIED_POTENTIAL_REFUGE
Unknown is never treated as safe. Only a shelter with every check passed is a
VERIFIED_CANDIDATE and may enter routing.
"""
from math import isfinite

VERIFIED = 'VERIFIED_CANDIDATE'
UNVERIFIED = 'UNVERIFIED_POTENTIAL_REFUGE'
INELIGIBLE = 'INELIGIBLE'

# Default suitability weights (percent). Configurable through routing.Config.score_weights.
WEIGHTS = {'flood_resilience': 30, 'access_quality': 25, 'capacity': 15,
           'facility_quality': 15, 'inclusive_access': 10, 'communications': 5}

# Boolean evidence that must be explicitly True.
HARD_FIELDS = {
    'structurally_assessed_safe': 'STRUCTURE_NOT_VERIFIED_SAFE',
    'secondary_hazards_cleared': 'SECONDARY_HAZARDS_NOT_CLEARED',   # landslide, damage, electrical...
    'entrance_verified': 'ENTRANCE_NOT_VERIFIED',
    'essential_services_available': 'ESSENTIAL_SERVICES_NOT_VERIFIED',
    'flood_level_assessment_verified': 'FLOOD_LEVEL_NOT_VERIFIED',
    'same_vertical_datum': 'ELEVATION_DATUM_NOT_VERIFIED',
    'drainage_assessed_adequate': 'DRAINAGE_NOT_VERIFIED',
}

# Reasons from routing.check_record that mean "not known" rather than "known bad".
UNKNOWN_RECORD_REASONS = {'UNVERIFIED_STATUS', 'UNKNOWN_RISK', 'STALE_OR_FUTURE_DATA',
                          'UNKNOWN_FLOOD_TIMING', 'INVALID_TIMESTAMP'}


def finite(v):
    return type(v) in (int, float) and isfinite(v)


def classify(failed, unknown):
    return INELIGIBLE if failed else UNVERIFIED if unknown else VERIFIED


def evaluate_shelter(s, cfg, user, mode):
    """Mandatory checks (split into failed / unknown) and a 0-100 suitability score.

    Risk, time horizon and data freshness are checked separately by
    routing.check_record. The refuge floor and the forecast water level must
    share a verified vertical datum; the required clearance comes from
    qualified local assessors and is NOT inferred by AIR.
    """
    failed, unknown = [], []

    def require(value, reason):
        if value is True:
            return
        (failed if value is False else unknown).append(reason)

    require(s.get('official'), 'NOT_OFFICIALLY_DESIGNATED')
    require(s.get('open'), 'SHELTER_NOT_CONFIRMED_OPEN')
    for field, reason in HARD_FIELDS.items():
        require(s.get(field), reason)
    modes = s.get('access_modes')
    if not isinstance(modes, list):
        unknown.append('SHELTER_MODE_UNVERIFIED')
    elif mode not in modes:
        failed.append('SHELTER_MODE_NOT_SUPPORTED')
    if user.get('step_free_required') is True:
        require(s.get('step_free_access'), 'STEP_FREE_ACCESS_UNVERIFIED')

    group = user.get('party_size', 1)
    if type(group) is not int or not 1 <= group <= 1000:
        raise ValueError('party_size must be an integer from 1 to 1000')
    remaining, total = s.get('capacity_remaining'), s.get('capacity_total')
    valid_capacity = (type(remaining) is int and type(total) is int and 0 <= remaining <= total and total > 0)
    if not valid_capacity:
        unknown.append('CAPACITY_UNKNOWN')
    elif remaining < group:
        failed.append('INSUFFICIENT_CAPACITY')

    floor = s.get('refuge_floor_elevation_lower_m')
    water = s.get('forecast_water_elevation_upper_m')
    margin = s.get('required_clearance_m')
    clearance = None
    if (all(finite(v) for v in (floor, water, margin)) and margin >= 0 and
            s.get('same_vertical_datum') is True and s.get('flood_level_assessment_verified') is True):
        clearance = floor - water
        if clearance <= margin:
            failed.append('INSUFFICIENT_CLEARANCE')
    else:
        unknown.append('CLEARANCE_UNVERIFIED')

    score, parts, missing = suitability(s, dict(getattr(cfg, 'score_weights', WEIGHTS.items())),
                                        remaining / total if valid_capacity else None)
    return dict(reasons=failed + unknown, failed_checks=failed, unverified_checks=unknown,
                classification=classify(failed, unknown),
                suitability_score=score, score_breakdown=parts, missing_score_factors=missing,
                clearance_m=clearance, required_clearance_m=margin if finite(margin) else None,
                party_size=group)


def suitability(s, weights, capacity_ratio):
    """Weighted score normalised to 0-100. Missing factors count as zero (never
    inflate the score) and are listed in `missing`."""
    values = {'flood_resilience': 1 - s['risk'] if finite(s.get('risk')) and 0 <= s['risk'] <= 1 else None,
              'access_quality': s.get('access_quality'),
              'capacity': capacity_ratio,
              'facility_quality': s.get('facility_quality'),
              'inclusive_access': s.get('inclusive_access'),
              'communications': s.get('communications')}
    total = sum(weights.values())
    parts, missing = {}, []
    for key, weight in weights.items():
        value = values.get(key)
        if not finite(value) or not 0 <= value <= 1:
            missing.append(key)
            value = 0
        parts[key] = round(100 * weight / total * value, 2)
    return round(sum(parts.values()), 2), parts, missing
