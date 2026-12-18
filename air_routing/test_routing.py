import unittest
from datetime import datetime,timezone,timedelta
from routing import plan,Config
from demo_data import snapshot

class RoutingTests(unittest.TestCase):
    def setUp(self): self.now=datetime.now(timezone.utc)
    def run_case(self,scenario='normal',**kw):
        return plan(snapshot(self.now,scenario),'U',now=self.now,**kw)
    def test_objectives(self):
        result=self.run_case(); routes=result['routes']
        self.assertEqual(routes[0]['edge_ids'],['e5','e6'])
        self.assertIn('joint',routes[0]['categories'])
        self.assertEqual(next(r for r in routes if 'balanced' in r['categories'])['edge_ids'],['e3','e4'])
        self.assertEqual(next(r for r in routes if 'fastest' in r['categories'])['edge_ids'],['e1','e2'])
        self.assertEqual(next(r for r in routes if 'lowest_risk' in r['categories'])['edge_ids'],['e5','e6'])
        self.assertTrue(all('e9' not in r['edge_ids'] for r in routes))
    def test_threshold(self):
        result=self.run_case(cfg=Config(risk_threshold=.1)); self.assertEqual(result['routes'][0]['shelter_id'],'S2')
    def test_no_route(self):
        for scenario in ['all_blocked','stale']:
            self.assertEqual(self.run_case(scenario)['status'],'NO_ELIGIBLE_ROUTE')
    def test_closed(self):
        self.assertTrue(all('e3' not in r['edge_ids'] for r in self.run_case('road_closure')['routes']))
    def test_early_flood(self):
        self.assertTrue(all('e4' not in r['edge_ids'] for r in self.run_case('early_flood')['routes']))
    def test_shelter_full(self):
        self.assertTrue(all(r['shelter_id']=='S2' for r in self.run_case('shelter_full')['routes']))
    def test_emergency(self):
        self.assertEqual(self.run_case(user={'immediate_danger':True})['routes'],[])
    def test_upper_floor_not_enough(self):
        self.assertEqual(self.run_case(user={'floor':'upper'})['assessment'],'ASSESSMENT_REQUIRED')
    def test_official_stay(self):
        self.assertEqual(self.run_case(user=dict(floor='upper',building_unsafe=False,immediate_danger=False,official_evacuation=False,official_shelter_in_place=True))['status'],'FOLLOW_OFFICIAL_SHELTER_IN_PLACE')
    def test_live_official_routes_only(self):
        data=snapshot(self.now);data['demo']=False
        self.assertEqual(plan(data,'U',now=self.now)['status'],'VERIFIED_ROUTE_CANDIDATES')
        data['official_routes_only']=True
        result=plan(data,'U',now=self.now,user={'official_evacuation':True})
        self.assertEqual(result['status'],'NO_ELIGIBLE_ROUTE')
        self.assertIn('NO_VERIFIED_ROAD_SEGMENTS',result['explanation'])
    def test_limit(self):
        self.assertEqual(self.run_case(cfg=Config(max_expansions=1))['status'],'SEARCH_LIMIT_REACHED')
    def test_unknown_timing(self):
        data=snapshot(self.now);data['edges'][2]['no_flood_expected_through_validity']=False
        self.assertTrue(all('e3' not in r['edge_ids'] for r in plan(data,'U',now=self.now)['routes']))
    def test_parallel_edges(self):
        data=snapshot(self.now);edge=dict(data['edges'][2],id='parallel',travel_min=4);data['edges'].append(edge)
        self.assertEqual(next(r for r in plan(data,'U',now=self.now)['routes'] if 'balanced' in r['categories'])['edge_ids'][0],'parallel')
    def test_shelter_deadline(self):
        data=snapshot(self.now);data['shelters'][0]['valid_until']=(self.now+timedelta(minutes=10)).isoformat()
        self.assertTrue(all(r['shelter_id']=='S2' for r in plan(data,'U',now=self.now)['routes']))

    def test_unverified_candidate_excluded(self):
        result=self.run_case()
        assessment=next(a for a in result['shelter_assessments'] if a['shelter_id']=='S3')
        self.assertEqual(assessment['classification'],'UNVERIFIED_POTENTIAL_REFUGE')
        self.assertIsNone(assessment['suitability_score'])
        self.assertTrue(all(r['shelter_id']!='S3' for r in result['routes']))
    def test_mandatory_shelter_fields(self):
        for scenario,reason in [('structural_hazard','STRUCTURE_NOT_VERIFIED_SAFE'),
                                ('low_elevation','INSUFFICIENT_CLEARANCE'),
                                ('secondary_hazard','SECONDARY_HAZARDS_NOT_CLEARED')]:
            result=self.run_case(scenario)
            a=next(a for a in result['shelter_assessments'] if a['shelter_id']=='S2')
            self.assertIn(reason,a['reasons'])
            self.assertTrue(all(r['shelter_id']!='S2' for r in result['routes']))
    def test_future_shelter_deadline(self):
        routes=self.run_case('shelter_flood_soon')['routes']
        self.assertTrue(routes)
        self.assertTrue(all(r['shelter_id']=='S1' for r in routes))
    def test_party_capacity(self):
        result=self.run_case(user={'party_size':25})
        self.assertTrue(result['routes'])
        self.assertTrue(all(r['shelter_id']=='S1' for r in result['routes']))
    def test_step_free_access(self):
        result=self.run_case(user={'step_free_required':True})
        self.assertTrue(result['routes'])
        self.assertTrue(all(r['shelter_id']=='S2' for r in result['routes']))
    def test_step_free_roads(self):
        data=snapshot(self.now)
        data['edges'][4]['step_free_access']=None
        result=plan(data,'U',now=self.now,user={'step_free_required':True})
        self.assertEqual(result['routes'],[])
    def test_unknown_structure(self):
        data=snapshot(self.now)
        del data['shelters'][1]['structurally_assessed_safe']
        self.assertTrue(all(r['shelter_id']=='S1' for r in plan(data,'U',now=self.now)['routes']))
    def test_unknown_elevation_datum(self):
        data=snapshot(self.now)
        data['shelters'][1]['same_vertical_datum']=False
        self.assertTrue(all(r['shelter_id']=='S1' for r in plan(data,'U',now=self.now)['routes']))
    def test_zero_shelter_penalty_recovers_balanced(self):
        result=self.run_case(cfg=Config(shelter_penalty_min=0))
        self.assertEqual(result['routes'][0]['edge_ids'],['e3','e4'])
    def test_weights_sum_and_missing_conservative(self):
        from shelter import WEIGHTS
        self.assertEqual(sum(WEIGHTS.values()),100)
        data=snapshot(self.now)
        del data['shelters'][1]['facility_quality']
        a=next(a for a in plan(data,'U',now=self.now)['shelter_assessments'] if a['shelter_id']=='S2')
        self.assertIn('facility_quality',a['missing_score_factors'])
        self.assertEqual(a['score_breakdown']['facility_quality'],0)
    def test_osm_candidate_tags(self):
        from shelter_discovery import classify_tags
        self.assertEqual(classify_tags({'amenity':'school'}),['amenity=school'])
        self.assertEqual(classify_tags({'building':'yes','amenity':float('nan')}),[])
    def test_horizon_too_short(self):
        result=self.run_case(cfg=Config(shelter_stay_min=100))
        self.assertEqual(result['status'],'NO_ELIGIBLE_ROUTE')


class SafetyScenarioTests(unittest.TestCase):
    """Scenarios required by the AIR evacuation specification."""
    def setUp(self): self.now=datetime.now(timezone.utc)
    def run_case(self,scenario='normal',**kw):
        return plan(snapshot(self.now,scenario),'U',now=self.now,**kw)
    def assessment(self,result,sid):
        return next(a for a in result['shelter_assessments'] if a['shelter_id']==sid)

    def test_far_shelter_is_not_a_fallback(self):
        result=self.run_case('far_shelter')
        self.assertEqual(result['routes'],[])
        self.assertIn('EXCEEDS_MAX_DISTANCE',result['explanation'])
        self.assertEqual(self.assessment(result,'F')['classification'],'VERIFIED_CANDIDATE')
        self.assertEqual(self.assessment(result,'S1')['classification'],'INELIGIBLE')

    def test_flooded_access_road(self):
        result=self.run_case('flooded_access')
        self.assertTrue(result['routes'])
        self.assertTrue(all(r['shelter_id']=='S1' for r in result['routes']))
        self.assertGreaterEqual(result['rejected']['CLOSED_OR_FLOODED'],3)

    def test_insufficient_capacity_is_ineligible(self):
        result=self.run_case('shelter_full')
        a=self.assessment(result,'S1')
        self.assertEqual(a['classification'],'INELIGIBLE')
        self.assertIn('INSUFFICIENT_CAPACITY',a['failed_checks'])
        result=self.run_case(user={'party_size':21})
        self.assertIn('INSUFFICIENT_CAPACITY',self.assessment(result,'S2')['failed_checks'])

    def test_unverified_highrise_never_routed(self):
        result=self.run_case('unverified_highrise')
        a=self.assessment(result,'S3')
        self.assertEqual(a['classification'],'UNVERIFIED_POTENTIAL_REFUGE')
        self.assertIn('STRUCTURE_NOT_VERIFIED_SAFE',a['unverified_checks'])
        self.assertIsNone(a['suitability_score'])
        self.assertTrue(all(r['shelter_id']!='S3' for r in result['routes']))

    def test_shelter_unavailable_before_arrival(self):
        result=self.run_case('unavailable_before_arrival')
        self.assertTrue(result['routes'])
        self.assertTrue(all(r['shelter_id']=='S1' for r in result['routes']))

    def test_limited_mobility(self):
        result=self.run_case(mode='limited_mobility')
        self.assertTrue(result['routes'])
        self.assertTrue(all(r['shelter_id']=='S2' for r in result['routes']))  # S1 is not step-free
        self.assertIn('STEP_FREE_ACCESS_UNVERIFIED',self.assessment(result,'S1')['failed_checks'])

    def test_short_risky_vs_longer_safer(self):
        routes=self.run_case()['routes']
        fastest=next(r for r in routes if 'fastest' in r['categories'])
        safest=next(r for r in routes if 'lowest_risk' in r['categories'])
        self.assertLess(fastest['eta_min'],safest['eta_min'])
        self.assertGreater(fastest['max_segment_or_shelter_risk'],safest['max_segment_or_shelter_risk'])
        self.assertEqual(routes[0]['edge_ids'],safest['edge_ids'])   # best joint option = lower risk here

    def test_route_exceeding_max_distance(self):
        result=self.run_case(cfg=Config(max_distance_m=850))
        self.assertTrue(all(r['distance_m']<=850 for r in result['routes']))
        self.assertTrue(result['routes'])
        self.assertEqual(self.run_case(cfg=Config(max_distance_m=400))['routes'],[])
        self.assertEqual(self.run_case(cfg=Config(max_trip_min=6))['explanation'],['EXCEEDS_MAX_TIME'])

    def test_missing_or_outdated_hazard_information(self):
        result=self.run_case('stale')
        self.assertEqual(result['routes'],[])
        data=snapshot(self.now)
        for e in data['edges']: e['risk']=None
        self.assertEqual(plan(data,'U',now=self.now)['rejected']['UNKNOWN_RISK'],len(data['edges'])-1)  # e10 is already closed
        data=snapshot(self.now); data['shelters'][1]['observed_at']=None
        a=self.assessment(plan(data,'U',now=self.now),'S2')
        self.assertEqual(a['classification'],'UNVERIFIED_POTENTIAL_REFUGE')

    def test_no_eligible_shelter(self):
        result=self.run_case('all_blocked')
        self.assertEqual(result['status'],'NO_ELIGIBLE_ROUTE')
        self.assertIn('NO_VERIFIED_ROAD_SEGMENTS',result['explanation'])
        data=snapshot(self.now)
        for s in data['shelters'][:2]: s['open']=None
        result=plan(data,'U',now=self.now)
        self.assertEqual(result['explanation'][0],'NO_VERIFIED_SHELTER')

    def test_user_situation(self):
        self.assertEqual(self.run_case(user={'immediate_danger':True})['status'],'EMERGENCY_ASSISTANCE')
        r=self.run_case(user={'floor':'upper','location':'indoors'})
        self.assertIn('UPPER_FLOOR_NOT_AUTOMATICALLY_SAFE',r['advisories'])
        self.assertTrue(r['routes'])
        r=self.run_case(user={'building_unsafe':True,'official_shelter_in_place':True})
        self.assertEqual(r['assessment'],'LEAVE_UNSAFE_BUILDING'); self.assertTrue(r['routes'])

    def test_configurable_weights_normalised(self):
        weights=dict(flood_resilience=3,access_quality=0,capacity=0,facility_quality=0,inclusive_access=0,communications=0)
        result=self.run_case(cfg=Config(score_weights=tuple(weights.items())))
        self.assertAlmostEqual(self.assessment(result,'S2')['suitability_score'],97.0)
        with self.assertRaises(ValueError): Config(score_weights=(('flood_resilience',1),))

    def test_policy_limits_and_radius(self):
        from policy import config_for, radius_stages, limits_for
        self.assertEqual(config_for('walking').max_distance_m,2000)
        self.assertEqual(config_for('driving').max_distance_m,5000)
        self.assertEqual(config_for('limited_mobility').max_distance_m,500)
        self.assertEqual(config_for('limited_mobility',800).max_distance_m,800)
        self.assertEqual(radius_stages(500),[500])
        self.assertEqual(radius_stages(2000),[500,1000,2000])
        self.assertEqual(radius_stages(5000),[500,1000,2000,3000])
        with self.assertRaises(ValueError): limits_for('driving',9000)

if __name__=='__main__': unittest.main()
