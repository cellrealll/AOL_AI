from datetime import datetime, timezone, timedelta

def snapshot(now=None, scenario='normal'):
    now = now or datetime.now(timezone.utc)
    def stamp(minutes):
        return (now+timedelta(minutes=minutes)).isoformat()
    def record(risk, arrival=None, **extra):
        return dict(risk=risk, verified=True, closed=False, flooded=False,
                    accessible=True, source='SYNTHETIC DEMO ONLY', observed_at=stamp(-1),
                    valid_until=stamp(90), flood_arrival_at=stamp(arrival) if arrival is not None else None,
                    no_flood_expected_through_validity=arrival is None) | extra
    nodes = {'U':[45,120], 'A':[160,35], 'B':[160,105], 'C':[160,195],
             'D':[160,260], 'S1':[330,65], 'S2':[330,195], 'S3':[330,260]}
    def edge(id,u,v,t,risk,dist,arrival=None,**extra):
        return dict(id=id,u=u,v=v,travel_min=t,length_m=dist,modes=['walking','driving'],step_free_access=True) | record(risk,arrival,**extra)
    edges = [edge('e1','U','A',3,.45,200),edge('e2','A','S1',4,.50,300),
             edge('e3','U','B',5,.08,400),edge('e4','B','S1',7,.10,450),
             edge('e5','U','C',6,.04,380),edge('e6','C','S2',8,.06,520),
             edge('e7','U','D',4,.80,300),edge('e8','D','S2',4,.20,300),
             edge('e9','B','S2',7,.12,460,arrival=15),
             edge('e10','A','S2',8,.15,500,closed=True),edge('e11','C','S3',5,.05,330)]
    def shelter(node,name,risk,remaining,total,quality,**extra):
        return (dict(node=node,name=name,official=True,open=True,capacity_remaining=remaining,
                     capacity_total=total,structurally_assessed_safe=True,secondary_hazards_cleared=True,
                     entrance_verified=True,essential_services_available=True,flood_level_assessment_verified=True,
                     same_vertical_datum=True,drainage_assessed_adequate=True,refuge_floor_elevation_lower_m=9,
                     forecast_water_elevation_upper_m=6,required_clearance_m=1,
                     access_modes=['walking','driving'],step_free_access=True,
                     access_quality=quality,facility_quality=quality,inclusive_access=quality,
                     communications=quality)|record(risk)|extra)
    shelters = [shelter('S1','Demo Shelter 1',.08,30,100,.5,step_free_access=False),
                shelter('S2','Demo Shelter 2',.03,20,25,.95),
                # OSM-style candidate: intentionally NO verified evidence.
                dict(node='S3',name='Demo school (unverified POI)',official=None)]
    if scenario=='road_closure':
        edges[2]['closed']=True
    elif scenario=='all_blocked':
        for e in edges: e['flooded']=True
    elif scenario=='stale':
        for e in edges: e['observed_at']=stamp(-90)
    elif scenario=='shelter_full':
        shelters[0]['capacity_remaining']=0
    elif scenario=='early_flood':
        edges[3]['flood_arrival_at']=stamp(13)
    elif scenario=='structural_hazard':
        shelters[1]['structurally_assessed_safe']=False
    elif scenario=='low_elevation':
        shelters[1]['refuge_floor_elevation_lower_m']=6.5
    elif scenario=='shelter_flood_soon':
        shelters[1]['flood_arrival_at']=stamp(40)
    elif scenario=='secondary_hazard':
        shelters[1]['secondary_hazards_cleared']=False
    elif scenario=='far_shelter':
        # Only a 12.5 km shelter is open: it must never be offered as a fallback.
        for item in shelters[:2]: item['open']=False
        nodes['F']=[380,20]
        edges.append(edge('e12','U','F',25,.05,12500))
        shelters.append(shelter('F','Demo far shelter (12.5 km)',.02,200,200,.9))
    elif scenario=='flooded_access':
        edges[5]['flooded']=True; edges[7]['flooded']=True; edges[8]['flooded']=True
    elif scenario=='unverified_highrise':
        shelters[2]=dict(node='S3',name='High-rise apartment (not designated)',official=None,
                         structurally_assessed_safe=None,open=None)
    elif scenario=='unavailable_before_arrival':
        shelters[1]['available_until']=stamp(20)
    elif scenario!='normal':
        raise ValueError('Unknown scenario')
    return dict(demo=True,nodes=nodes,edges=edges,shelters=shelters)
