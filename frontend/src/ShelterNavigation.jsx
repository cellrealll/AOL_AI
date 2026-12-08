import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { ChevronLeft, ChevronRight, ExternalLink, MapPin, Navigation, RefreshCw, Route, TriangleAlert } from 'lucide-react';
import { fetchNearbyShelters, fetchRouteSimulation, fetchShelterRoute } from './api.js';
import 'leaflet/dist/leaflet.css';
import './shelter-map.css';

const distance = meters => meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
const palette = { standard_dijkstra: '#e2a03c', closure_only_dijkstra: '#956bd5', risk_aware_dijkstra: '#3ca786' };

function ShelterMap({ origin, places, routes, floods, selectedId, onSelect, simulation, radius }) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const boundsRef = useRef(null);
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
      const selected = route.id === selectedId;
      L.geoJSON(route.geometry, { style: { color: simulation ? palette[route.id] : '#428fff', weight: selected ? 6 : 3, opacity: selected ? 1 : .4 } })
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

  return <div className="shelter-map-wrap"><div className="shelter-real-map" ref={container} aria-label={simulation ? 'OpenStreetMap with simulated routes and flood zones' : 'Map of nearby meeting points and the selected road route'}/><button className="shelter-recenter" aria-label="Fit map to locations" onClick={() => boundsRef.current?.isValid() && mapRef.current.fitBounds(boundsRef.current.pad(.18), { maxZoom: 16 })}><Navigation size={16}/></button>{tileError && <div className="shelter-tile-error" role="status">Map tiles unavailable. Place and route details are still listed below.</div>}</div>;
}

export default function ShelterNavigation({ coordinates, placeName, onLocate, locating, locationError, isIndonesian = false }) {
  const [mode, setMode] = useState('nearby');
  const [radiusValue, setRadius] = useState(2000);
  const radius = Math.min(20000, Math.max(2000, radiusValue));
  useEffect(() => { setRadius(value => Math.min(20000, Math.max(2000, value))); }, []);
  const [reload, setReload] = useState(0);
  const [nearby, setNearby] = useState({ data: null, error: '', loading: false });
  const [demo, setDemo] = useState({ data: null, error: '', loading: false });
  const [selectedId, setSelectedId] = useState('');
  const [method, setMethod] = useState('risk_aware_dijkstra');
  const [routing, setRouting] = useState({ data: null, error: '', loading: false });
  const [routeReload, setRouteReload] = useState(0);
  const lat = coordinates?.latitude;
  const lon = coordinates?.longitude;

  useEffect(() => {
    if (mode !== 'nearby' || lat == null || lon == null) return;
    const controller = new AbortController();
    let active = true;
    setNearby({ data: null, error: '', loading: true });
    setSelectedId('');
    setRouting({ data: null, error: '', loading: false });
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
    fetchShelterRoute({ latitude: lat, longitude: lon }, selectedId, radius, controller.signal)
      .then(data => { if (active) setRouting({ data, error: '', loading: false }); })
      .catch(error => { if (active && error.name !== 'AbortError') setRouting({ data: null, error: error.message, loading: false }); });
    return () => { active = false; controller.abort(); };
  }, [mode, selectedId, lat, lon, radius, routeReload]);

  const simulation = mode === 'simulation';
  const data = simulation ? demo : nearby;
  const origin = simulation ? demo.data?.origin : coordinates;
  const routes = simulation ? demo.data?.routes || [] : routing.data ? [{ id: selectedId, geometry: routing.data.geometry }] : [];
  const places = simulation ? routes.map(route => {
    const [longitude, latitude] = route.geometry.coordinates.at(-1);
    return { id: route.id, code: route.shelter_id, name: route.shelter_name, latitude, longitude };
  }).filter((place, index, all) => all.findIndex(other => other.code === place.code) === index) : nearby.data?.places || [];
  const selectedDemo = demo.data?.routes.find(route => route.id === method);
  const selectDemo = id => setMethod(demo.data.routes.some(route => route.id === id) ? id : 'risk_aware_dijkstra');
  const refresh = () => setReload(value => value + 1);

  return <div className="shelter-navigation">
    <div className="segmented shelter-tabs" aria-label="Map mode">{[['nearby', 'Nearby places'], ['simulation', 'Route simulation']].map(([id, label]) => <button key={id} aria-pressed={mode === id} className={mode === id ? 'selected' : ''} onClick={() => setMode(id)}>{label}</button>)}</div>
    <section className="card shelter-map-card"><div className="shelter-map-heading"><div><h2>{simulation ? 'Dijkstra route comparison' : 'Find a place nearby'}</h2><p>{simulation ? 'Fixed scenario in Jakarta · simulation only' : placeName}</p></div><button className="icon-button" aria-label="Refresh map data" onClick={refresh}><RefreshCw size={16}/></button></div>
      {!simulation && <div className="shelter-search-controls"><button type="button" onClick={onLocate} disabled={locating}><Navigation size={14}/>{locating ? 'Finding location…' : 'Use my location'}</button><label className="shelter-radius-control"><span>Within</span><span className="shelter-radius-input"><span className="shelter-radius-stepper"><button type="button" aria-label={isIndonesian ? 'Kurangi radius' : 'Decrease radius'} disabled={radius <= 2000} onClick={() => setRadius(value => Math.max(2000, Math.min(20000, value) - 2000))}><ChevronLeft size={13}/></button><span className="shelter-radius-value" aria-label={isIndonesian ? 'Radius pencarian' : 'Search radius'}>{radius / 1000}</span><button type="button" aria-label={isIndonesian ? 'Tambah radius' : 'Increase radius'} disabled={radius >= 20000} onClick={() => setRadius(value => Math.min(20000, Math.max(2000, value) + 2000))}><ChevronRight size={13}/></button></span><small>km</small></span></label></div>}
      {!simulation && locationError && <p className="shelter-error" role="alert">{locationError}</p>}
      {origin ? <ShelterMap origin={origin} places={places} routes={routes} floods={simulation ? demo.data?.floods : null} selectedId={simulation ? method : selectedId} onSelect={simulation ? selectDemo : setSelectedId} simulation={simulation} radius={radius}/> : <div className="shelter-map-placeholder"><MapPin size={29}/><p>{simulation ? 'Loading the route scenario…' : 'Allow device location access to load your map and find nearby meeting points.'}</p></div>}
      <div className="shelter-map-legend"><span><i className="legend-origin"/>{simulation ? 'Scenario origin' : 'Your current location'}</span><span><i className="legend-destination"/>{simulation ? 'Demo shelter' : 'Mapped meeting point'}</span>{simulation && <span><i className="legend-flood"/>Synthetic flood area</span>}</div>
      <p className="shelter-notice"><TriangleAlert size={14}/>{simulation ? 'Synthetic roads and shelters on a real basemap. Not evacuation directions.' : 'OSM meeting points are not confirmed flood shelters. Check access and follow local officials.'}</p>
    </section>
    {data.loading && <p className="shelter-message" role="status">{simulation ? 'Loading your three scenario files…' : 'Searching OpenStreetMap around this location…'}</p>}
    {data.error && <div className="shelter-error" role="alert"><p>{data.error}</p><button className="text-button" onClick={refresh}>Try again</button></div>}
    {!simulation && nearby.data && <>
      <div className="shelter-list-heading"><h3>Nearest mapped places</h3><small>Sorted by straight-line distance</small></div>
      {!places.length && <div className="card shelter-empty"><MapPin size={25}/><h3>No mapped meeting points found</h3><p>Try a larger search radius. No confirmed shelter data is available here.</p>{radius < 20000 && <button className="secondary-button" onClick={() => setRadius(20000)}>Search within 20 km</button>}</div>}
      {places.map((place, index) => <article className={`card nearby-shelter${selectedId === place.id ? ' is-selected' : ''}`} key={place.id}><div className="nearby-shelter-heading"><span>{index + 1}</span><div><small>{place.kind} · availability unverified</small><h3>{place.name}</h3></div><strong>{distance(place.distance_m)}</strong></div>{place.address && <p>{place.address}</p>}<div className="nearby-shelter-actions"><button className="primary-button" disabled={selectedId === place.id && routing.loading} onClick={() => { if (selectedId === place.id) setRouteReload(value => value + 1); else setSelectedId(place.id); }}><Route size={15}/>{selectedId === place.id && routing.loading ? 'Finding road route…' : selectedId === place.id && routing.data ? 'Refresh route' : 'Show route'}<span className="arrow-cue"><ChevronRight size={14}/></span></button><a href={place.osm_url} target="_blank" rel="noreferrer">Place info <ExternalLink size={12}/></a></div></article>)}
      {routing.error && <p className="shelter-error" role="alert">{routing.error}</p>}
      {routing.data && <section className="card shelter-road-route" aria-label="Road directions"><span className="status-pill blue-pill">Driving route · OSRM</span><h3>To {routing.data.destination.name}</h3><div className="shelter-route-stats"><strong>{distance(routing.data.distance_m)}</strong><strong>~{Math.max(1, Math.round(routing.data.duration_s / 60))} min</strong></div><p className="shelter-notice">{routing.data.notice}</p><ol>{routing.data.steps.map((step, index) => <li key={index}><span>{step.instruction}</span><small>{distance(step.distance_m)}</small></li>)}</ol><a className="secondary-button" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${routing.data.destination.latitude},${routing.data.destination.longitude}&travelmode=driving`}>Open in Google Maps <ExternalLink size={14}/></a></section>}
    </>}
    {simulation && selectedDemo && <section className="card simulation-routes"><h3>Compare routing methods</h3><p>The uploaded files use the same fixed origin. They do not recalculate from your GPS.</p>{demo.data.routes.map(route => <button key={route.id} aria-pressed={method === route.id} className={method === route.id ? 'is-selected' : ''} onClick={() => setMethod(route.id)}><i style={{ background: palette[route.id] }}/><span><strong>{route.label}</strong><small>{route.shelter_name} · {distance(route.distance_m)}</small></span><span className="arrow-cue"><ChevronRight size={16}/></span></button>)}<div className="simulation-summary"><div><small>Distance</small><strong>{distance(selectedDemo.distance_m)}</strong></div><div><small>Risk-weighted exposure</small><strong>{Math.round(selectedDemo.risk_exposure_m)} m</strong></div><div><small>Mean risk score</small><strong>{selectedDemo.mean_risk.toFixed(2)}</strong></div><div><small>Weighted cost · α={demo.data.alpha}</small><strong>{Math.round(selectedDemo.weighted_cost)}</strong></div></div><p>Risk scores come from the synthetic scenario; they are not probabilities or live flood observations.</p></section>}
  </div>;
}
