import { useCallback, useEffect, useState } from 'react';

// In development Vite proxies /api to the backend (see vite.config.js).
// Set VITE_API_URL when the backend runs on another host.
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const REFRESH_MS = 30 * 60 * 1000;

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot reach the AIR server. Make sure the backend is running.');
  }
  let body = null;
  try { body = await response.json(); } catch { /* non-JSON error page */ }
  if (!response.ok) {
    const detail = body?.detail;
    const message = typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map(item => item.msg).join(', ') : `Request failed (${response.status})`;
    throw new Error(message);
  }
  if (!body || typeof body !== 'object') throw new Error('The AIR server returned an invalid response. Check the backend connection.');
  return body;
}

export const fetchForecast = (latitude, longitude, signal) =>
  request(`/api/forecast?lat=${latitude.toFixed(4)}&lon=${longitude.toFixed(4)}`, { signal });

export const fetchNearbyShelters = (coords, radius, signal) =>
  request(`/api/shelters/nearby?lat=${coords.latitude}&lon=${coords.longitude}&radius=${radius}`, { signal });
export const fetchShelterRoute = (coords, id, radius, signal) =>
  request(`/api/shelters/route?lat=${coords.latitude}&lon=${coords.longitude}&shelter_id=${encodeURIComponent(id)}&radius=${radius}`, { signal });
export const fetchDrivingDirections = (origin, destination, signal) => {
  const params = new URLSearchParams({
    lat: origin.latitude,
    lon: origin.longitude,
    dest_lat: destination.latitude,
    dest_lon: destination.longitude,
    destination_name: destination.name,
  });
  return request(`/api/navigation/directions?${params}`, { signal });
};
export const fetchRouteSimulation = signal => request('/api/navigation/demo', { signal });

export const fetchEvacuationDestination = (coords, destinationId, options = {}, signal) => {
  const params = new URLSearchParams({ lat: coords.latitude, lon: coords.longitude });
  if (destinationId) params.set('destination_id', destinationId);
  // mode, party_size, max_distance_m, area_risk and situation answers; empty values are omitted.
  Object.entries(options).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== '') params.set(key, String(value)); });
  return request(`/api/navigation/evacuate?${params}`, { signal });
};

export const fetchEvacuationRoutes = (settings, signal) => request('/api/evacuation/routes', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...settings, demo: true }),
  signal,
});

export function useAreaName(coordinates) {
  const latitude = coordinates?.latitude;
  const longitude = coordinates?.longitude;
  const key = latitude == null ? '' : `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const [state, setState] = useState({ key: '', data: null, error: '' });
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let active = true;
    request(`/api/reverse-geocode?lat=${latitude.toFixed(4)}&lon=${longitude.toFixed(4)}`, { signal: controller.signal })
      .then(data => { if (active) setState({ key, data, error: '' }); })
      .catch(error => { if (active && error.name !== 'AbortError') setState({ key, data: null, error: error.message }); });
    return () => { active = false; controller.abort(); };
  }, [key]);
  return state.key === key ? state : { key, data: null, error: '' };
}

export const predictWaterLevel = readingsCm =>
  request('/api/water-level/predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ readings_cm: readingsCm }) });

/** Live forecast for the current device coordinates; refreshes every 30 minutes. */
export function useLocationForecast(deviceCoordinates) {
  const [state, setState] = useState({ status: 'idle', data: null, error: '', coords: null, placeKey: '' });
  const [reloadToken, setReloadToken] = useState(0);
  const reload = useCallback(() => setReloadToken(token => token + 1), []);
  const placeKey = `current:${deviceCoordinates?.latitude},${deviceCoordinates?.longitude}`;
  const deviceLat = deviceCoordinates?.latitude;
  const deviceLon = deviceCoordinates?.longitude;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState(current => current.placeKey === placeKey
      ? { ...current, status: 'loading', error: '' }
      : { status: 'loading', data: null, error: '', coords: null, placeKey });
    (async () => {
      const coords = deviceLat == null || deviceLon == null ? null : { latitude: deviceLat, longitude: deviceLon };
      if (!active) return;
      if (!coords) {
        setState({ status: 'waiting', data: null, error: '', coords: null, placeKey });
        return;
      }
      setState(current => ({ ...current, coords }));
      const data = await fetchForecast(coords.latitude, coords.longitude, controller.signal);
      if (active) setState({ status: 'ready', data, error: '', coords, placeKey });
    })().catch(error => {
      if (active && error.name !== 'AbortError') setState(current => ({ ...current, status: 'error', error: error.message, placeKey }));
    });
    const timer = window.setInterval(() => setReloadToken(token => token + 1), REFRESH_MS);
    return () => { active = false; controller.abort(); window.clearInterval(timer); };
  }, [placeKey, deviceLat, deviceLon, reloadToken]);

  // Never show the previous location's risk while a new location is resolving.
  return state.placeKey === placeKey ? { ...state, reload } : { status: 'loading', data: null, error: '', coords: null, placeKey, reload };
}
