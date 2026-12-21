"""Adapter for a directed OSMnx MultiDiGraph. Does NOT infer safety from OSM.
Evidence must come from a separately validated provider, keyed by (u,v,key).
Graph must be unprojected WGS84 (EPSG:4326)."""

def from_osm_graph(G, edge_evidence, shelter_records, *, mode='walking'):
    if not G.is_directed() or not G.is_multigraph():
        raise ValueError('Expected directed OSMnx MultiDiGraph')
    if str(G.graph.get('crs','')).upper() not in ('EPSG:4326','WGS84'):
        raise ValueError('Unproject graph to EPSG:4326 before adapting')
    if mode not in ('walking','driving'):
        raise ValueError('Unsupported travel mode')
    nodes = {str(n): [float(d['x']),float(d['y'])] for n,d in G.nodes(data=True)}
    edges = []
    for u,v,k,d in G.edges(keys=True,data=True):
        e = dict(edge_evidence.get((u,v,k),{}))
        # Explicit evidence of mode, time, and official access is required.
        geom=d.get('geometry')
        coords=[list(p)[:2] for p in geom.coords] if geom is not None and geom.geom_type=='LineString' else [nodes[str(u)],nodes[str(v)]]
        e.update(id=f'{u}:{v}:{k}',u=str(u),v=str(v),length_m=d.get('length'),geometry=coords)
        if mode not in e.get('modes',[]):
            e['accessible']=False
        edges.append(e)
    shelters=[dict(s,node=str(s['node'])) for s in shelter_records]
    return dict(demo=False,nodes=nodes,edges=edges,shelters=shelters)
