import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronRight, Clock3, Compass, ExternalLink, MapPin, Navigation, Phone, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { fetchEvacuationDestination } from './api.js';
import 'leaflet/dist/leaflet.css';
import './evacuation-navigation.css';

const distance = meters => meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;

function EvacuationMap({ coordinates, places, route, onLocate, onSelect, isIndonesian }) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef(null);
  const boundsRef = useRef(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const [tileError, setTileError] = useState(false);
  const lat = coordinates?.latitude;
  const lon = coordinates?.longitude;
  const t = (id, en) => isIndonesian ? id : en;

  useEffect(() => {
    if (lat == null || lon == null) return;
    const map = L.map(container.current, { zoomControl: false, scrollWheelZoom: false }).setView([lat, lon], 15);
    mapRef.current = map;
    L.control.zoom({ position: 'topleft' }).addTo(map);
    L.control.scale({ imperial: false, maxWidth: 90 }).addTo(map);
    const tiles = L.tileLayer(import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19,
    }).addTo(map);
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => { observer.disconnect(); map.remove(); mapRef.current = null; };
  }, [lat, lon]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = L.featureGroup().addTo(map);
    layersRef.current = layers;
    L.circleMarker([lat, lon], { radius: 17, weight: 0, fillColor: '#438bff', fillOpacity: .16 }).addTo(layers);
    const label = document.createElement('span');
    label.textContent = t('Lokasimu', 'Your location');
    L.circleMarker([lat, lon], { radius: 7, color: '#fff', weight: 3, fillColor: '#438bff', fillOpacity: 1 }).bindTooltip(label).addTo(layers);
    if (route) {
      L.geoJSON(route.geometry, { style: { color: '#fff', weight: 9, opacity: .95 } }).addTo(layers);
      // Dashed: directions to an unverified place the user chose; solid: verified recommendation.
      L.geoJSON(route.geometry, { style: { color: '#5b9b85', weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round', dashArray: route.verified ? null : '2 10' } }).addTo(layers);
    }
    places.filter((place, index) => index < 5 || route?.destination.id === place.id).forEach((place, index) => {
      const selected = route?.destination.id === place.id;
      const name = document.createElement('span'); name.textContent = place.name;
      L.marker([place.latitude, place.longitude], {
        title: place.name,
        icon: L.divIcon({ className: `evac-pin${selected ? ' selected' : ''}`, html: `<span>${selected ? '✓' : String.fromCharCode(65 + index)}</span>`, iconSize: [38, 44], iconAnchor: [19, 44] }),
      }).bindTooltip(name).on('click', () => selectRef.current(place.id)).addTo(layers);
    });
    const bounds = route ? L.geoJSON(route.geometry).getBounds().extend([lat, lon]) : L.latLngBounds([[lat - .008, lon - .008], [lat + .008, lon + .008]]);
    boundsRef.current = bounds;
    map.fitBounds(bounds.pad(.22), { maxZoom: 16, animate: false });
    return () => { map.removeLayer(layers); };
  }, [lat, lon, places, route, isIndonesian]);

  return <div className="evac-map-shell">
    <div ref={container} className="evac-map" aria-label={t('Peta rute ke tempat evakuasi', 'Route map to evacuation destination')}/>
    {lat == null && <div className="evac-map-waiting"><span><MapPin size={30}/></span><strong>{t('Mulai dari lokasimu', 'Start where you are')}</strong><p>{t('Aktifkan lokasi untuk mencari tempat evakuasi di sekitarmu.', 'Enable location to find evacuation destinations nearby.')}</p></div>}
    <div className="evac-map-badge"><span/>{t('Lokasimu', 'Your location')}</div>
    <div className="evac-map-tools"><button type="button" aria-label={t('Tampilkan seluruh rute', 'Show entire route')} onClick={() => { if (boundsRef.current) mapRef.current?.fitBounds(boundsRef.current.pad(.22)); }}><Compass size={21}/></button><button type="button" aria-label={t('Perbarui lokasi', 'Update location')} onClick={onLocate}><Navigation size={20}/></button></div>
    {tileError && <p className="evac-tile-error" role="status">{t('Peta belum termuat. Detail tujuan tetap tersedia.', 'Map unavailable. Destination details are still available.')}</p>}
  </div>;
}

function instruction(step, id) {
  if (!id) return step.instruction;
  const action = step.maneuver_type;
  const side = step.modifier || '';
  const direction = side.includes('left') ? 'kiri' : side.includes('right') ? 'kanan' : '';
  const road = step.road_name ? ` di ${step.road_name}` : '';
  if (action === 'arrive') return 'Tiba di tujuan';
  if (action === 'depart') return `Mulai perjalanan${road}`;
  if (action === 'roundabout' || action === 'rotary') return `Lewati bundaran${road}`;
  if (side === 'uturn') return `Putar balik${road}`;
  if (direction) return `${action === 'fork' ? 'Ambil arah' : 'Belok'} ${direction}${road}`;
  return `Lanjutkan${road}`;
}

const REFRESH_MS = 2 * 60 * 1000;   // recalculate: closures, shelter status and flood timing change

const MODES = { walking: ['Jalan kaki', 'Walking'], limited_mobility: ['Mobilitas terbatas', 'Limited mobility'], driving: ['Kendaraan', 'Driving'] };

// Why no shelter qualified. Codes come from the backend; unknown codes are shown as-is.
const REASONS = {
  NO_LISTED_SHELTERS_IN_RANGE: ['Tidak ada lokasi evakuasi terdaftar dalam batas jarak.', 'No listed evacuation location within the distance limit.'],
  NO_VERIFIED_SHELTER: ['Belum ada tempat yang terverifikasi buka, aman, dan berkapasitas.', 'No place is verified as open, safe and with capacity.'],
  SHELTER_STATUS_UNAVAILABLE: ['Data status shelter terkini belum tersedia.', 'Live shelter status data is not available.'],
  SHELTERS_INELIGIBLE: ['Beberapa tempat tidak memenuhi syarat (mis. penuh, tergenang, atau tidak aman).', 'Some places fail a requirement (e.g. full, flooded or unsafe).'],
  CANDIDATES_EXCEED_LIMITS: ['Beberapa tempat melebihi batas jarak atau waktu tempuh.', 'Some places exceed the distance or travel-time limit.'],
  ROAD_CONDITIONS_UNAVAILABLE: ['Kondisi jalan dan perkiraan waktu banjir per ruas belum tersedia.', 'Road conditions and per-road flood timing are not available.'],
  NO_VERIFIED_ROAD_SEGMENTS: ['Tidak ada ruas jalan yang terverifikasi aman.', 'No road segment is verified as passable.'],
  EXCEEDS_MAX_DISTANCE: ['Rute yang tersedia melebihi batas jarak.', 'Available routes exceed the distance limit.'],
  EXCEEDS_MAX_TIME: ['Rute yang tersedia melebihi batas waktu tempuh.', 'Available routes exceed the travel-time limit.'],
  FLOOD_ARRIVES_BEFORE_SEGMENT_EXIT: ['Banjir diperkirakan tiba sebelum ruas jalan bisa dilewati.', 'Flooding is expected before a road can be cleared.'],
  SHELTER_UNAVAILABLE_BEFORE_ARRIVAL_AND_STAY: ['Shelter tidak tersedia cukup lama setelah kamu tiba.', 'The shelter is not available long enough after arrival.'],
  NO_CONNECTED_ROUTE: ['Tidak ada rute yang terhubung.', 'No connected route.'],
  ROUTING_SERVICE_UNAVAILABLE: ['Layanan rute sedang bermasalah.', 'The routing service is unavailable.'],
  NO_ROUTE_WITHIN_CONSTRAINTS: ['Tidak ada rute aman dalam batas yang ditentukan.', 'No safe route within the limits.'],
  ONLY_MAP_CANDIDATES: ['Tempat di sekitarmu berasal dari peta (sekolah, masjid, balai, kantor kelurahan) dan bukan shelter resmi.', 'Nearby places come from the map (schools, mosques, halls, offices) and are not designated shelters.'],
  MAP_CANDIDATES_UNAVAILABLE: ['Pencarian tempat di peta sedang tidak tersedia. Coba muat ulang sebentar lagi.', 'Map search for nearby places is unavailable right now. Try refreshing shortly.'],
};
const CLASS_LABEL = {
  VERIFIED_CANDIDATE: ['Terverifikasi', 'Verified'],
  UNVERIFIED_POTENTIAL_REFUGE: ['Belum terverifikasi', 'Unverified'],
  INELIGIBLE: ['Tidak memenuhi syarat', 'Not eligible'],
};
const PLACE_TYPE = {
  bpbd_listing: ['BPBD Jakarta', 'BPBD Jakarta'], assembly_point: ['Titik kumpul', 'Assembly point'], emergency_shelter: ['Shelter (peta)', 'Shelter (map)'],
  school: ['Sekolah/kampus', 'School/campus'], place_of_worship: ['Tempat ibadah', 'Place of worship'], community_centre: ['Balai warga', 'Community hall'],
  government: ['Kantor pemerintah', 'Government office'], sports_centre: ['Gedung olahraga', 'Sports centre'],
};
const CATEGORY = { joint: ['Terbaik (rute + shelter)', 'Best overall'], fastest: ['Tercepat', 'Fastest'], lowest_risk: ['Risiko terendah', 'Lowest risk'], balanced: ['Seimbang', 'Balanced'] };

export default function EvacuationNavigation({ coordinates, placeName, onLocate, locating, locationError, isIndonesian = false, floodRisk }) {
  const t = (id, en) => isIndonesian ? id : en;
  const pick = pair => pair ? t(pair[0], pair[1]) : '';
  const [destination, setDestination] = useState('');
  const [reload, setReload] = useState(0);
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const [alternatives, setAlternatives] = useState(false);
  const [directions, setDirections] = useState(false);
  const [routeIndex, setRouteIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [options, setOptions] = useState({ mode: 'walking', party_size: 1, max_distance_m: '', location: '', floor: '', immediate_danger: '', building_unsafe: '', official_evacuation: '', official_shelter_in_place: '' });
  const lat = coordinates?.latitude;
  const lon = coordinates?.longitude;
  const request = { ...options, max_distance_m: options.mode === 'limited_mobility' ? options.max_distance_m : '', area_risk: floodRisk || '' };
  const key = `${lat},${lon}:${destination}:${reload}:${JSON.stringify(request)}`;
  const data = state.key === key ? state.data : null;
  const error = state.key === key ? state.error : '';
  const loading = lat != null && !data && !error;
  // Never show a recommendation past its expiry: recalculate instead.
  const expired = Boolean(data?.expires_at && now > Date.parse(data.expires_at));
  const routes = data?.routes?.length && !destination ? data.routes : data?.route ? [data.route] : [];
  const route = expired ? null : routes[Math.min(routeIndex, routes.length - 1)] || null;
  const places = data?.places || [];
  const selectedPlace = route?.destination;
  const status = data?.status;

  useEffect(() => {
    if (lat == null || lon == null) return;
    const controller = new AbortController();
    let active = true;
    fetchEvacuationDestination({ latitude: lat, longitude: lon }, destination, request, controller.signal)
      .then(data => { if (active) { setState({ key, data, error: '' }); setRouteIndex(0); } })
      .catch(error => { if (active && error.name !== 'AbortError') setState({ key, data: null, error: error.message }); });
    return () => { active = false; controller.abort(); };
  }, [key]);

  useEffect(() => {
    const refresh = window.setInterval(() => setReload(value => value + 1), REFRESH_MS);
    const tick = window.setInterval(() => setNow(Date.now()), 15000);
    return () => { window.clearInterval(refresh); window.clearInterval(tick); };
  }, []);
  useEffect(() => { if (expired) setReload(value => value + 1); }, [expired]);

  const select = id => { setDestination(id); setAlternatives(false); setDirections(false); };
  const update = (name, value) => { setOptions(current => ({ ...current, [name]: value })); setDestination(''); setDirections(false); };
  const modeLabel = pick(MODES[route?.mode || options.mode]);
  const reasons = data?.explanation || [];
  const emergency = status === 'EMERGENCY_ASSISTANCE';
  const stayPut = status === 'FOLLOW_OFFICIAL_SHELTER_IN_PLACE';
  const placeNote = place => {
    const road = place.road_distance_m != null ? distance(place.road_distance_m) : `${distance(place.distance_m)} ${t('garis lurus', 'straight line')}`;
    const limit = place.within_limits === false ? ` · ${t('melebihi batas', 'beyond limit')}` : '';
    return `${pick(CLASS_LABEL[place.classification])} · ${road}${limit}`;
  };
  const placeType = place => pick(PLACE_TYPE[place.category] || (place.official_listing ? PLACE_TYPE.bpbd_listing : PLACE_TYPE.assembly_point));
  const placeLabel = place => place.name || placeType(place);
  const choosable = place => place.classification !== 'INELIGIBLE' && place.within_limits !== false;
  const yesNo = (name, id, en) => <label><input type="checkbox" checked={options[name] === true} onChange={event => update(name, event.target.checked ? true : '')}/>{t(id, en)}</label>;

  return <div className="evacuation-screen">
    <div className="evac-heading"><div><span className="evac-eyebrow">{t('SATU LANGKAH LEBIH SIAP', 'A LITTLE MORE PREPARED')}</span><h2>{t('Temukan tempat berlindung.', 'Find your way to shelter.')}</h2><p><MapPin size={13}/>{placeName}</p></div><button type="button" className="evac-refresh" aria-label={t('Cari ulang tujuan', 'Refresh destinations')} disabled={loading || !coordinates} onClick={() => { setDestination(''); setReload(value => value + 1); }}><RefreshCw size={18} className={loading ? 'evac-spin' : ''}/></button></div>
    <EvacuationMap coordinates={coordinates} places={places} route={route} onLocate={onLocate} onSelect={select} isIndonesian={isIndonesian}/>
    <section className="evac-destination-sheet" aria-live="polite">
      <span className="evac-sheet-handle"/>
      {!coordinates ? <><h3>{t('Tempat terdekat, dari posisimu.', 'Nearby destinations, from your location.')}</h3><p className="evac-secondary">{t('Kami bantu carikan tujuan dan petunjuk jalannya.', 'We’ll find a destination and show you the way.')}</p><button type="button" className="evac-primary" disabled={locating} onClick={onLocate}><Navigation size={18}/>{locating ? t('Mencari lokasi…', 'Finding your location…') : t('Gunakan lokasi saya', 'Use my location')}</button></>
      : loading || expired ? <div className="evac-loading" role="status"><span className="evac-loading-dot"/><h3>{expired ? t('Memperbarui rute…', 'Updating your route…') : t('Mencari tempat di sekitarmu…', 'Finding destinations nearby…')}</h3><p>{t('Memeriksa kelayakan tempat, jarak, dan kondisi jalan.', 'Checking eligibility, distance and road conditions.')}</p></div>
      : error ? <><h3>{t('Belum bisa memuat tujuan', 'Couldn’t load destinations')}</h3><p className="evac-secondary" role="alert">{t('Koneksi ke layanan tujuan bermasalah. Coba lagi sebentar.', 'The destination service is unavailable. Please try again shortly.')}</p><button type="button" className="evac-primary" onClick={() => setReload(value => value + 1)}>{t('Coba lagi', 'Try again')}</button></>
      : emergency ? <><h3>{t('Minta bantuan sekarang', 'Get help now')}</h3><p className="evac-secondary">{t('Kamu dalam bahaya langsung. Hubungi layanan darurat dan ikuti arahan petugas. Jangan melewati genangan.', 'You are in immediate danger. Call emergency services and follow responders. Do not enter floodwater.')}</p><a className="evac-primary" href="tel:112"><Phone size={18}/>{t('Telepon 112', 'Call 112')}</a></>
      : stayPut ? <><h3>{t('Ikuti instruksi resmi untuk bertahan', 'Follow the official instruction to stay')}</h3><p className="evac-secondary">{t('Petugas meminta warga bertahan di tempat. Pantau informasi resmi dan minta bantuan jika kondisi memburuk.', 'Officials advise sheltering in place. Keep monitoring official updates and call for help if conditions worsen.')}</p><a className="evac-change" href="tel:112"><Phone size={15}/>{t('Darurat: 112', 'Emergency: 112')}</a></>
      : selectedPlace ? <>
        <div className="evac-destination-label"><span>{route.verified ? <ShieldCheck size={14}/> : <TriangleAlert size={14}/>}{route.verified ? t('Shelter terverifikasi', 'Verified evacuation shelter') : t('Pilihanmu · belum terverifikasi', 'Your choice · unverified')}</span><small>{modeLabel}</small></div>
        <h3>{placeLabel(selectedPlace)}</h3>
        <p className="evac-address">{selectedPlace.address || selectedPlace.village || t('Lihat lokasi pada peta', 'See location on map')}</p>
        <div className="evac-trip-stats"><span><Clock3 size={17}/><strong>{Math.max(1, Math.round(route.duration_s / 60))}</strong> {t('menit', 'min')}</span><i/><span><strong>{distance(route.distance_m)}</strong></span><small>{t('dari lokasimu', 'from your location')}</small></div>
        <p className="evac-condition"><TriangleAlert size={15}/>{route.verified ? t('Status shelter dan jalan terverifikasi saat ini, tetapi bisa berubah. Rute dihitung ulang otomatis; ikuti arahan petugas.', 'Shelter and road status are verified for now but can change. The route updates automatically; follow officials.') : t('Bukan rekomendasi: status buka, kapasitas, keamanan gedung, dan akses bebas banjir belum dikonfirmasi.', 'Not a recommendation: opening, capacity, building safety and flood-free access are not confirmed.')}</p>
        <button type="button" className="evac-primary" aria-expanded={directions} onClick={() => setDirections(value => !value)}><Navigation size={18}/>{directions ? t('Tutup petunjuk', 'Hide directions') : t('Lihat petunjuk', 'Show directions')}<ChevronRight size={18}/></button>
        <button type="button" className="evac-change" aria-expanded={alternatives} onClick={() => setAlternatives(value => !value)}>{routes.length > 1 ? t('Pilihan rute & tujuan lain', 'Route options & other places') : t('Cari tujuan lain', 'Choose another destination')}<ChevronDown size={15}/></button>
      </> : <>
        <h3>{t('Tidak ada shelter evakuasi yang memenuhi syarat', 'No eligible evacuation shelter found')}</h3>
        <p className="evac-secondary">{t(`Dalam batas ${distance(data?.limits?.max_distance_m || 0)} / ${data?.limits?.max_trip_min} menit (${modeLabel.toLowerCase()}), tidak ada tempat dan rute yang lolos pemeriksaan keamanan:`, `Within ${distance(data?.limits?.max_distance_m || 0)} / ${data?.limits?.max_trip_min} min (${modeLabel.toLowerCase()}), no place and route passed the safety checks:`)}</p>
        {reasons.length > 0 && <ul className="evac-reasons">{reasons.map(code => <li key={code}>{REASONS[code] ? pick(REASONS[code]) : code}</li>)}</ul>}
        <p className="evac-condition"><TriangleAlert size={15}/>{t('Ini tidak berarti tetap di tempat pasti aman. Ikuti instruksi resmi BPBD/petugas, pindah ke tempat lebih tinggi jika aman, dan hubungi 112 bila butuh bantuan.', 'This does not mean staying put is safe. Follow official BPBD/responder instructions, move to higher ground if it is safe, and call 112 if you need help.')}</p>
        {places.some(choosable) && <button type="button" className="evac-primary" onClick={() => setAlternatives(value => !value)}>{t('Lihat tempat yang belum terverifikasi', 'View unverified places nearby')}</button>}
        <a className="evac-change" href="tel:112"><Phone size={15}/>{t('Darurat: 112', 'Emergency: 112')}</a>
      </>}
      {locationError && <p className="evac-condition" role="alert">{locationError}</p>}
    </section>
    {coordinates && <details className="evac-about evac-situation"><summary>{t(`Situasimu · ${pick(MODES[options.mode])}`, `Your situation · ${pick(MODES[options.mode])}`)}</summary>
      <label>{t('Cara bepergian', 'Travel mode')}<select value={options.mode} onChange={event => update('mode', event.target.value)}>{Object.entries(MODES).map(([value, pair]) => <option key={value} value={value}>{pick(pair)}</option>)}</select></label>
      {options.mode === 'limited_mobility' && <label>{t('Jarak maksimum', 'Maximum distance')}: {distance(Number(options.max_distance_m) || 500)}<input type="range" min="100" max="2000" step="100" value={Number(options.max_distance_m) || 500} onChange={event => update('max_distance_m', event.target.value)}/></label>}
      <label>{t('Jumlah orang', 'People in your group')}<input type="number" min="1" max="1000" value={options.party_size} onChange={event => update('party_size', Math.min(1000, Math.max(1, Number(event.target.value) || 1)))}/></label>
      <label>{t('Posisimu', 'Where are you')}<select value={options.location} onChange={event => update('location', event.target.value)}><option value="">{t('Tidak disebut', 'Not specified')}</option><option value="indoors">{t('Di dalam gedung', 'Indoors')}</option><option value="outdoors">{t('Di luar ruangan', 'Outdoors')}</option></select></label>
      <label>{t('Lantai', 'Floor')}<select value={options.floor} onChange={event => update('floor', event.target.value)}><option value="">{t('Tidak disebut', 'Not specified')}</option><option value="ground">{t('Lantai dasar', 'Ground floor')}</option><option value="upper">{t('Lantai atas', 'Upper floor')}</option></select></label>
      {yesNo('immediate_danger', 'Saya dalam bahaya langsung', 'I am in immediate danger')}
      {yesNo('building_unsafe', 'Gedung saya rusak / tidak aman', 'My building is damaged or unsafe')}
      {yesNo('official_evacuation', 'Ada perintah evakuasi resmi', 'Officials ordered evacuation')}
      {yesNo('official_shelter_in_place', 'Ada instruksi resmi untuk bertahan', 'Officials said to shelter in place')}
      {options.floor === 'upper' && <p>{t('Lantai atas belum tentu aman: perhatikan kondisi gedung, listrik, dan akses keluar.', 'An upper floor is not automatically safe: consider the building, power and ways out.')}</p>}
      <p>{t('Batas jarak dan waktu adalah nilai awal prototipe, bukan standar keselamatan resmi.', 'Distance and time limits are prototype defaults, not official safety standards.')}</p>
    </details>}
    {directions && route && <section className="evac-directions"><h3>{t('Petunjuk perjalanan', 'Your directions')}</h3><p>{t(`Rute ${modeLabel.toLowerCase()}. Hindari genangan dan patuhi penutupan jalan.`, `${modeLabel} route. Avoid floodwater and obey road closures.`)}</p><ol>{route.steps.map((step, index) => <li key={index}><span className="evac-turn-icon">{step.modifier?.includes('left') ? <ArrowLeft size={18}/> : step.modifier?.includes('right') ? <ArrowRight size={18}/> : <ArrowUp size={18}/>}</span><span>{instruction(step, isIndonesian)}<small>{distance(step.distance_m)}</small></span></li>)}</ol></section>}
    {alternatives && routes.length > 1 && <section className="evac-alternatives"><h3>{t('Pilihan rute', 'Route options')}</h3><p>{t('Semua rute memenuhi batas jarak, waktu, dan waktu kedatangan banjir.', 'Every option meets the distance, time and flood-arrival limits.')}</p>{routes.map((item, index) => <button type="button" key={index} onClick={() => { setRouteIndex(index); setAlternatives(false); }} aria-pressed={route === item}><span className="evac-place-icon"><Navigation size={19}/></span><span><strong>{item.categories.filter(c => CATEGORY[c]).map(c => pick(CATEGORY[c])).join(' · ') || t('Alternatif', 'Alternative')} → {item.destination.name}</strong><small>{Math.max(1, Math.round(item.duration_s / 60))} {t('menit', 'min')} · {distance(item.distance_m)} · {t('risiko maks.', 'max risk')} {Math.round(item.max_segment_or_shelter_risk * 100)}% · {t('skor shelter', 'shelter score')} {Math.round(item.shelter_score)}</small></span><ChevronRight size={17}/></button>)}</section>}
    {alternatives && places.length > 0 && <section className="evac-alternatives"><h3>{t('Tempat di sekitarmu', 'Places near you')}</h3><p>{t('Hanya tempat terverifikasi yang direkomendasikan. Tempat lain bisa kamu pilih sendiri; kondisinya belum dikonfirmasi.', 'Only verified places are recommended. You can choose others yourself; their conditions are not confirmed.')}</p>{places.map(place => <button type="button" key={place.id} disabled={!choosable(place)} onClick={() => select(place.id)} aria-pressed={route?.destination.id === place.id}><span className="evac-place-icon"><MapPin size={19}/></span><span><strong>{placeLabel(place)}</strong><small>{placeType(place)} · {placeNote(place)}</small></span><ChevronRight size={17}/></button>)}</section>}
    {data && <details className="evac-about"><summary>{t('Tentang tujuan dan rute ini', 'About this destination and route')}</summary><p>{t('Tempat hanya direkomendasikan jika terverifikasi resmi, buka, aman secara struktur, cukup tinggi dari perkiraan air, berkapasitas untuk rombonganmu, dan datanya masih baru. Data yang tidak diketahui tidak pernah dianggap aman.', 'A place is recommended only if it is verified as officially designated, open, structurally safe, high enough above forecast water, has room for your group, and its data is fresh. Unknown information is never treated as safe.')}</p><p>{t('Rute memakai jarak jalan sebenarnya, menghindari ruas yang tergenang, ditutup, atau belum terverifikasi, dan harus selesai sebelum perkiraan banjir tiba. Pilihan terbaik menggabungkan risiko rute dan skor shelter. Prediksi banjir AIR bersifat per wilayah dan tidak dipakai sebagai waktu banjir per jalan.', 'Routes use actual road distance, avoid flooded, closed or unverified roads, and must finish before flooding is expected. The best option combines route risk and shelter score. AIR’s flood forecast is area-level and is not used as street-level flood timing.')}</p><a href={data.source_url} target="_blank" rel="noreferrer">{t('Lihat sumber lokasi', 'View destination source')}<ExternalLink size={12}/></a></details>}
  </div>;
}
