import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, MapPin, Navigation, Pause, Play, RefreshCw, RotateCcw, Route, TriangleAlert } from 'lucide-react';
import { fetchDrivingDirections, fetchNearbyShelters, fetchRouteSimulation, fetchShelterRoute } from './api.js';
import 'leaflet/dist/leaflet.css';
import './shelter-map.css';
import EvacuationPlanner from './EvacuationPlanner.jsx';

const distance = meters => meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
const palette = { standard_dijkstra: '#e2a03c', closure_only_dijkstra: '#956bd5', risk_aware_dijkstra: '#3ca786' };
const radiusOptions = [1000, 5000, 10000, 15000, 20000];

function pointAlongRoute(geometry, progress) {
  const points = geometry?.coordinates;
  if (!points?.length) return null;
  if (points.length === 1) return [points[0][1], points[0][0]];
  const lengths = points.slice(1).map((point, index) => {
    const previous = points[index];
    const meanLat = (point[1] + previous[1]) / 2 * Math.PI / 180;
    return Math.hypot((point[1] - previous[1]) * 111320, (point[0] - previous[0]) * 111320 * Math.cos(meanLat));
  });
  const total = lengths.reduce((sum, value) => sum + value, 0);
  let target = total * progress;
  for (let index = 0; index < lengths.length; index++) {
    const segment = lengths[index];
    if (target <= segment || index === lengths.length - 1) {
      const fraction = segment ? Math.max(0, Math.min(1, target / segment)) : 0;
      return [points[index][1] + (points[index + 1][1] - points[index][1]) * fraction,
        points[index][0] + (points[index + 1][0] - points[index][0]) * fraction];
    }
    target -= segment;
  }
  return [points.at(-1)[1], points.at(-1)[0]];
}

function RoutePlayback({ route, progress, playing, onToggle, onReset, isIndonesian }) {
  if (progress == null) return <button type="button" className="route-playback-start" onClick={onToggle}><Play size={15}/>{isIndonesian ? 'Simulasikan perjalanan' : 'Simulate trip'}</button>;
  const traveled = route.distance_m * progress;
  let stepDistance = traveled;
  const step = route.steps.find(item => { stepDistance -= item.distance_m; return stepDistance < 0; });
  return <div className="route-playback">
    <div className="route-playback-top"><strong>{progress >= 1 ? (isIndonesian ? 'Tiba di tujuan' : 'Arrived at destination') : isIndonesian ? 'Simulasi perjalanan' : 'Trip simulation'}</strong><span>{Math.round(progress * 100)}%</span></div>
    <div className="route-playback-track" role="progressbar" aria-label={isIndonesian ? 'Progres simulasi rute' : 'Route simulation progress'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><span style={{ width: `${progress * 100}%` }}/></div>
    {step && progress < 1 && <p>{isIndonesian ? 'Berikutnya:' : 'Next:'} {step.instruction}</p>}
    <div className="route-playback-actions"><button type="button" onClick={onToggle}>{playing ? <Pause size={14}/> : <Play size={14}/>}{playing ? (isIndonesian ? 'Jeda' : 'Pause') : progress >= 1 ? (isIndonesian ? 'Ulangi' : 'Replay') : (isIndonesian ? 'Lanjutkan' : 'Resume')}</button><button type="button" onClick={onReset}><RotateCcw size={14}/>{isIndonesian ? 'Atur ulang' : 'Reset'}</button></div>
  </div>;
}

function ShelterMap({ origin, places, routes, floods, selectedId, onSelect, onNavigate, simulation, radius, isIndonesian, directionGeometry, simulationProgress }) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const boundsRef = useRef(null);
  const driveMarkerRef = useRef(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    const map = L.map(container.current, { scrollWheelZoom: false }).setView([origin.latitude, origin.longitude], 14);
    mapRef.current = map;
    L.control.scale({ position: 'bottomleft', maxWidth: 110, metric: true, imperial: false }).addTo(map);
    const tiles = L.tileLayer(import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(container.current);
    return () => { resize.disconnect(); map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = L.featureGroup().addTo(map);
    const popup = text => { const element = document.createElement('span'); element.textContent = text; return element; };
    const coverageCircle = !simulation && radius ? L.circle([origin.latitude, origin.longitude], { radius, color: '#83baff', weight: 2, opacity: .95, fillColor: '#83baff', fillOpacity: .08 }).addTo(layers) : null;
    L.circleMarker([origin.latitude, origin.longitude], { radius: 8, color: '#fff', weight: 3, fillColor: '#438cff', fillOpacity: 1 })
      .bindPopup(popup(simulation ? 'Fixed simulation origin' : 'Current device location')).addTo(layers);
    if (floods) L.geoJSON(floods, {
      style: feature => ({ color: feature.properties.blocked ? '#bd506b' : '#ec9676', weight: 1.5, fillOpacity: .2, dashArray: feature.properties.blocked ? '5 4' : undefined }),
      onEachFeature: (feature, layer) => layer.bindPopup(popup(`Simulation: ${feature.properties.name}`)),
    }).addTo(layers);
    for (const route of routes) {
      const selected = route.id === selectedId || (simulation && route.id === 'driving-directions');
      const color = route.id === 'driving-directions' ? '#287df0' : simulation ? palette[route.id] : '#428fff';
      L.geoJSON(route.geometry, { style: { color, weight: selected ? 6 : 3, opacity: selected ? 1 : .4 } })
        .on('click', () => selectRef.current(route.id)).addTo(layers);
    }
    places.forEach((place, index) => {
      L.marker([place.latitude, place.longitude], {
        title: place.name,
        icon: L.divIcon({ className: `shelter-marker${place.id === selectedId ? ' selected' : ''}`, html: `<span>${simulation ? place.code : index + 1}</span>`, iconSize: [30, 35], iconAnchor: [15, 35] }),
      }).bindPopup(popup(place.name)).on('click', () => selectRef.current(place.id)).addTo(layers);
    });
    const bounds = coverageCircle ? coverageCircle.getBounds() : layers.getBounds();
    boundsRef.current = bounds;
    if (bounds.isValid()) map.fitBounds(bounds.pad(.1), { maxZoom: 16, animate: false });
    return () => { map.removeLayer(layers); };
  }, [origin.latitude, origin.longitude, places, routes, floods, selectedId, simulation, radius]);

  useEffect(() => {
    const map = mapRef.current;
    const point = simulationProgress == null ? null : pointAlongRoute(directionGeometry, simulationProgress);
    if (!map || !point) {
      if (driveMarkerRef.current && map) map.removeLayer(driveMarkerRef.current);
      driveMarkerRef.current = null;
      return;
    }
    if (!driveMarkerRef.current) {
      driveMarkerRef.current = L.circleMarker(point, { radius: 8, color: '#fff', weight: 3, fillColor: '#267df0', fillOpacity: 1, className: 'simulated-driver-marker' })
        .bindTooltip(isIndonesian ? 'Posisi simulasi' : 'Simulated position').addTo(map);
    } else driveMarkerRef.current.setLatLng(point);
  }, [directionGeometry, simulationProgress, isIndonesian]);

  return <div className="shelter-map-wrap"><div className="shelter-real-map" ref={container} aria-label={simulation ? 'OpenStreetMap with simulated routes and flood zones' : 'Map of nearby meeting points and the selected road route'}/><button className="shelter-recenter" type="button" aria-label={isIndonesian ? 'Tampilkan rute jalan' : 'Show driving directions'} title={isIndonesian ? 'Tampilkan rute jalan' : 'Show driving directions'} disabled={!places.length} onClick={onNavigate}><Route size={16}/></button>{tileError && <div className="shelter-tile-error" role="status">Map tiles unavailable. Place and route details are still listed below.</div>}</div>;
}

export default function ShelterNavigation({ coordinates, placeName, onLocate, locating, locationError, isIndonesian = false }) {
  const [mode, setMode] = useState('nearby');
  const [radius, setRadius] = useState(5000);
  const shiftRadius = amount => setRadius(value => radiusOptions[Math.max(0, Math.min(radiusOptions.length - 1, radiusOptions.indexOf(value) + amount))]);
  const [reload, setReload] = useState(0);
  const [nearby, setNearby] = useState({ data: null, error: '', loading: false });
  const [demo, setDemo] = useState({ data: null, error: '', loading: false });
  const [selectedId, setSelectedId] = useState('');
  const [method, setMethod] = useState('risk_aware_dijkstra');
  const [expandedRoute, setExpandedRoute] = useState('');
  const [routing, setRouting] = useState({ data: null, error: '', loading: false });
  const [demoRouting, setDemoRouting] = useState({ data: null, error: '', loading: false });
  const [playback, setPlayback] = useState({ progress: null, playing: false });
  const [routeReload, setRouteReload] = useState(0);
  const routeDetailsRef = useRef(null);
  const demoRouteDetailsRef = useRef(null);
  const directionsController = useRef(null);
  const lat = coordinates?.latitude;
  const lon = coordinates?.longitude;

  useEffect(() => {
    if (!playback.playing) return;
    const timer = window.setInterval(() => setPlayback(current => {
      const progress = Math.min(1, (current.progress ?? 0) + .01);
      return { progress, playing: progress < 1 };
    }), 350);
    return () => window.clearInterval(timer);
  }, [playback.playing]);

  useEffect(() => {
    if (mode !== 'nearby' || lat == null || lon == null) return;
    const controller = new AbortController();
    let active = true;
    setNearby({ data: null, error: '', loading: true });
    setSelectedId('');
    setRouting({ data: null, error: '', loading: false });
    setPlayback({ progress: null, playing: false });
    fetchNearbyShelters({ latitude: lat, longitude: lon }, radius, controller.signal)
      .then(data => { if (active) setNearby({ data, error: '', loading: false }); })
      .catch(error => { if (active && error.name !== 'AbortError') setNearby({ data: null, error: error.message, loading: false }); });
    return () => { active = false; controller.abort(); };
  }, [mode, lat, lon, radius, reload]);

  useEffect(() => {
    if (mode !== 'simulation') return;
    const controller = new AbortController();
    let active = true;
    setDemo({ data: null, error: '', loading: true });
    fetchRouteSimulation(controller.signal)
      .then(data => { if (active) setDemo({ data, error: '', loading: false }); })
      .catch(error => { if (active && error.name !== 'AbortError') setDemo({ data: null, error: error.message, loading: false }); });
    return () => { active = false; controller.abort(); };
  }, [mode, reload]);

  useEffect(() => {
    if (mode !== 'nearby' || !selectedId || lat == null || lon == null) return;
    const controller = new AbortController();
    let active = true;
    setRouting({ data: null, error: '', loading: true });
    setPlayback({ progress: null, playing: false });
    fetchShelterRoute({ latitude: lat, longitude: lon }, selectedId, radius, controller.signal)
      .then(data => { if (active) setRouting({ data, error: '', loading: false }); })
      .catch(error => { if (active && error.name !== 'AbortError') setRouting({ data: null, error: error.message, loading: false }); });
    return () => { active = false; controller.abort(); };
  }, [mode, selectedId, lat, lon, radius, routeReload]);

  useEffect(() => {
    if (routing.data) routeDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [routing.data]);
  useEffect(() => {
    if (demoRouting.data) demoRouteDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [demoRouting.data]);
  useEffect(() => () => directionsController.current?.abort(), []);

  const simulation = mode === 'simulation';
  const data = simulation ? demo : nearby;
  const origin = simulation ? demo.data?.origin : coordinates;
  const routes = useMemo(() => simulation ? (demoRouting.data ? [{ id: 'driving-directions', geometry: demoRouting.data.geometry }] : demo.data?.routes || []) : routing.data ? [{ id: selectedId, geometry: routing.data.geometry }] : [], [simulation, demoRouting.data, demo.data, routing.data, selectedId]);
  const places = useMemo(() => simulation ? (demo.data?.routes || []).map(route => {
    const [longitude, latitude] = route.geometry.coordinates.at(-1);
    return { id: route.id, code: route.shelter_id, name: route.shelter_name, latitude, longitude };
  }).filter((place, index, all) => all.findIndex(other => other.code === place.code) === index) : nearby.data?.places || [], [simulation, demo.data, nearby.data]);
  const drivingRoute = simulation ? demoRouting.data : routing.data;
  const selectedDemo = demo.data?.routes.find(route => route.id === method);
  const selectDemo = id => {
    directionsController.current?.abort();
    setDemoRouting({ data: null, error: '', loading: false });
    setPlayback({ progress: null, playing: false });
    setMethod(demo.data.routes.some(route => route.id === id) ? id : 'risk_aware_dijkstra');
  };
  const selectRouteMethod = id => {
    directionsController.current?.abort();
    setDemoRouting({ data: null, error: '', loading: false });
    setPlayback({ progress: null, playing: false });
    setMethod(id);
    setExpandedRoute(open => open === id ? '' : id);
  };
  const changeMode = nextMode => {
    directionsController.current?.abort();
    setDemoRouting({ data: null, error: '', loading: false });
    setPlayback({ progress: null, playing: false });
    setMode(nextMode);
  };
  const loadDemoDirections = route => {
    const coordinates = route?.geometry.coordinates;
    if (!origin || !coordinates?.length) return;
    const [destinationLon, destinationLat] = coordinates.at(-1);
    directionsController.current?.abort();
    const controller = new AbortController();
    directionsController.current = controller;
    setPlayback({ progress: null, playing: false });
    setMethod(route.id);
    setDemoRouting({ data: null, error: '', loading: true });
    fetchDrivingDirections(origin, { latitude: destinationLat, longitude: destinationLon, name: route.shelter_name }, controller.signal)
      .then(data => setDemoRouting({ data, error: '', loading: false }))
      .catch(error => { if (error.name !== 'AbortError') setDemoRouting({ data: null, error: error.message, loading: false }); });
  };
  const showDirections = () => {
    if (simulation) {
      loadDemoDirections(selectedDemo);
      return;
    }
    const destinationId = selectedId || places[0]?.id;
    if (!destinationId) return;
    if (destinationId !== selectedId) setSelectedId(destinationId);
    else if (!routing.data && !routing.loading) setRouteReload(value => value + 1);
  };
  const togglePlayback = () => setPlayback(current => current.progress == null || current.progress >= 1
    ? { progress: 0, playing: true }
    : { ...current, playing: !current.playing });
  const resetPlayback = () => setPlayback({ progress: null, playing: false });
  const refresh = () => setReload(value => value + 1);

  return <div className="shelter-navigation">
    <div className="segmented shelter-tabs" aria-label="Map mode">{[['nearby', 'Nearby places'], ['evacuation', isIndonesian ? 'Routing evakuasi' : 'Evacuation routing'], ['simulation', 'Route simulation']].map(([id, label]) => <button key={id} aria-pressed={mode === id} className={mode === id ? 'selected' : ''} onClick={() => changeMode(id)}>{label}</button>)}</div>
    {mode === 'evacuation' ? <EvacuationPlanner isIndonesian={isIndonesian}/> : <>
    <section className="card shelter-map-card"><div className="shelter-map-heading"><div><h2>{simulation ? 'Dijkstra route comparison' : 'Find a place nearby'}</h2><p>{simulation ? 'Fixed scenario in Jakarta · simulation only' : placeName}</p></div><button className="icon-button" aria-label="Refresh map data" onClick={refresh}><RefreshCw size={16}/></button></div>
      {!simulation && <div className="shelter-search-controls"><button type="button" onClick={onLocate} disabled={locating}><Navigation size={14}/>{locating ? 'Finding location…' : 'Use my location'}</button><label className="shelter-radius-control"><span>Within</span><span className="shelter-radius-input"><span className="shelter-radius-stepper"><button type="button" aria-label={isIndonesian ? 'Kurangi radius pencarian' : 'Decrease search radius'} disabled={radius <= radiusOptions[0]} onClick={() => shiftRadius(-1)}><ChevronLeft size={13}/></button><span className="shelter-radius-value" aria-label={isIndonesian ? 'Radius pencarian' : 'Search radius'}>{radius / 1000}</span><button type="button" aria-label={isIndonesian ? 'Tambah radius pencarian' : 'Increase search radius'} disabled={radius >= radiusOptions.at(-1)} onClick={() => shiftRadius(1)}><ChevronRight size={13}/></button></span><small>km</small></span></label></div>}
      {!simulation && locationError && <p className="shelter-error" role="alert">{locationError}</p>}
      {origin ? <ShelterMap origin={origin} places={places} routes={routes} floods={simulation ? demo.data?.floods : null} selectedId={simulation ? method : selectedId} onSelect={simulation ? selectDemo : setSelectedId} onNavigate={showDirections} simulation={simulation} radius={radius} isIndonesian={isIndonesian} directionGeometry={drivingRoute?.geometry} simulationProgress={playback.progress}/> : <div className="shelter-map-placeholder"><MapPin size={29}/><p>{simulation ? 'Loading the route scenario…' : 'Allow device location access to load your map and find nearby meeting points.'}</p></div>}
      <div className="shelter-map-legend"><span><i className="legend-origin"/>{simulation ? 'Scenario origin' : 'Your current location'}</span><span><i className="legend-destination"/>{simulation ? 'Demo shelter' : 'Mapped meeting point'}</span>{simulation && <span><i className="legend-flood"/>Synthetic flood area</span>}</div>
      <p className="shelter-notice"><TriangleAlert size={14}/>{simulation ? 'Synthetic roads and shelters on a real basemap. Not evacuation directions.' : 'OSM meeting points are not confirmed flood shelters. Check access and follow local officials.'}</p>
    </section>
    {data.loading && <p className="shelter-message" role="status">{simulation ? 'Loading your three scenario files…' : 'Searching OpenStreetMap around this location…'}</p>}
    {data.error && <div className="shelter-error" role="alert"><p>{data.error}</p><button className="text-button" onClick={refresh}>Try again</button></div>}
    {!simulation && nearby.data && <>
      <div className="shelter-list-heading"><h3>Nearest mapped places</h3><small>Sorted by straight-line distance</small></div>
      {!places.length && <div className="card shelter-empty"><MapPin size={25}/><h3>No mapped meeting points found</h3><p>Try a larger search radius. No confirmed shelter data is available here.</p>{radius < 20000 && <button className="secondary-button" onClick={() => setRadius(20000)}>Search within 20 km</button>}</div>}
      {places.map((place, index) => <article className={`card nearby-shelter${selectedId === place.id ? ' is-selected' : ''}`} key={place.id}><div className="nearby-shelter-heading"><span>{index + 1}</span><div><small>{place.kind} · availability unverified</small><h3>{place.name}</h3></div><strong>{distance(place.distance_m)}</strong></div>{place.address && <p>{place.address}</p>}<div className="nearby-shelter-actions"><button className="primary-button" disabled={selectedId === place.id && routing.loading} onClick={() => { if (selectedId === place.id) setRouteReload(value => value + 1); else setSelectedId(place.id); }}><Route size={15}/>{selectedId === place.id && routing.loading ? 'Finding road route…' : selectedId === place.id && routing.data ? 'Refresh route' : 'Show route'}<span className="arrow-cue"><ChevronRight size={14}/></span></button><a href={place.osm_url} target="_blank" rel="noreferrer" aria-label={isIndonesian ? `Lihat peta ${place.name}` : `Open map for ${place.name}`}>{isIndonesian ? 'Lihat peta' : 'Open map'} <ExternalLink size={12}/></a></div></article>)}
      {routing.error && <p className="shelter-error" role="alert">{routing.error}</p>}
      {routing.data && <section ref={routeDetailsRef} className="card shelter-road-route" aria-label="Road directions"><span className="status-pill blue-pill">Driving route · OSRM</span><h3>To {routing.data.destination.name}</h3><div className="shelter-route-stats"><strong>{distance(routing.data.distance_m)}</strong><strong>~{Math.max(1, Math.round(routing.data.duration_s / 60))} min</strong></div><RoutePlayback route={routing.data} progress={playback.progress} playing={playback.playing} onToggle={togglePlayback} onReset={resetPlayback} isIndonesian={isIndonesian}/><p className="shelter-notice">{routing.data.notice}</p><ol>{routing.data.steps.map((step, index) => <li key={index}><span>{step.instruction}</span><small>{distance(step.distance_m)}</small></li>)}</ol></section>}
    </>}
    {simulation && selectedDemo && <section className="card simulation-routes">
      <h3>Compare routing methods</h3>
      <p>The uploaded files use the same fixed origin. They do not recalculate from your GPS.</p>
      {demo.data.routes.map(route => <React.Fragment key={route.id}>
        <button type="button" aria-pressed={method === route.id} aria-expanded={expandedRoute === route.id} className={method === route.id ? 'is-selected' : ''} onClick={() => selectRouteMethod(route.id)}>
          <i style={{ background: palette[route.id] }}/><span><strong>{route.label}</strong><small>{route.shelter_name} · {distance(route.distance_m)}</small></span>
          <span className="arrow-cue">{expandedRoute === route.id ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}</span>
        </button>
        {expandedRoute === route.id && <div className="simulation-route-details">
          <div className="simulation-summary">
            <div><small>Distance</small><strong>{distance(route.distance_m)}</strong></div>
            <div><small>Risk-weighted exposure</small><strong>{Math.round(route.risk_exposure_m)} m</strong></div>
            <div><small>Mean risk score</small><strong>{route.mean_risk.toFixed(2)}</strong></div>
            <div><small>Weighted cost · α={demo.data.alpha}</small><strong>{Math.round(route.weighted_cost)}</strong></div>
          </div>
          <p>Risk scores come from the synthetic scenario; they are not probabilities or live flood observations.</p>
          <button type="button" className="simulation-directions-button" onClick={() => loadDemoDirections(route)}><Route size={15}/>{isIndonesian ? `Tunjukkan jalan ke ${route.shelter_name}` : `Show directions to ${route.shelter_name}`}</button>
        </div>}
      </React.Fragment>)}
    </section>}
    {simulation && demoRouting.loading && <p className="shelter-message" role="status">Calculating street directions…</p>}
    {simulation && demoRouting.error && <p className="shelter-error" role="alert">{demoRouting.error}</p>}
    {simulation && demoRouting.data && <section ref={demoRouteDetailsRef} className="card shelter-road-route" aria-label="Driving directions"><span className="status-pill blue-pill">Driving route · OpenStreetMap</span><h3>To {demoRouting.data.destination.name}</h3><div className="shelter-route-stats"><strong>{distance(demoRouting.data.distance_m)}</strong><strong>~{Math.max(1, Math.round(demoRouting.data.duration_s / 60))} min</strong></div><RoutePlayback route={demoRouting.data} progress={playback.progress} playing={playback.playing} onToggle={togglePlayback} onReset={resetPlayback} isIndonesian={isIndonesian}/><p className="shelter-notice">{demoRouting.data.notice} This road route is separate from the synthetic risk comparison above.</p><ol>{demoRouting.data.steps.map((step, index) => <li key={index}><span>{step.instruction}</span><small>{distance(step.distance_m)} · ~{Math.max(1, Math.round(step.duration_s / 60))} min</small></li>)}</ol></section>}
    </>}
  </div>;
}
