"""Optional OSM candidate discovery. POIs are NOT verified shelters."""
from math import isfinite

TAGS = {'amenity':['school','college','university','place_of_worship','community_centre',
                   'hospital','shelter','social_facility'],
        'leisure':['sports_centre','stadium'],
        'emergency':['assembly_point'],
        'building':['government','civic']}

def classify_tags(tags):
    return [f'{key}={value}' for key,values in TAGS.items()
            for value in values if isinstance(tags.get(key),str) and tags[key]==value]

def discover_candidates(lat, lon, radius_m=3000):
    """Requires OSMnx 2.x + network. Use outside critical alert path.
    The returned point is approximate, not a verified entrance. Never merge
    these records into eligible shelters without independent corroboration.
    """
    if not (isfinite(lat) and -90<=lat<=90 and isfinite(lon) and -180<=lon<=180
            and isfinite(radius_m) and 0<radius_m<=10000):
        raise ValueError('Invalid coordinates or discovery radius')
    import osmnx as ox
    features = ox.features.features_from_point((lat,lon),tags=TAGS,dist=radius_m).to_crs('EPSG:4326')
    candidates=[]
    for osm_id,row in features.iterrows():
        tags=classify_tags(row)
        geom=row.geometry
        if not tags or geom is None or geom.is_empty:
            continue
        point=geom.representative_point()
        name=row.get('name')
        candidates.append(dict(osm_id=str(osm_id),name=name if isinstance(name,str) else 'Unnamed OSM candidate',
                               categories=tags,latitude=float(point.y),longitude=float(point.x),
                               official=None,verified=False,classification='UNVERIFIED_CANDIDATE',
                               source='OpenStreetMap POI; not a safety assessment'))
    return candidates
