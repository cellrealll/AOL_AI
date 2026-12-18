import React, { useEffect, useState } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { fetchEvacuationRoutes } from './api.js';
import './evacuation.css';

const scenarios = [
  ['normal', 'Normal', 'Normal'],
  ['road_closure', 'Jalan ditutup', 'Road closure'],
  ['early_flood', 'Banjir datang lebih awal', 'Earlier flooding'],
  ['shelter_full', 'Shelter penuh', 'Shelter full'],
  ['stale', 'Data kedaluwarsa', 'Stale data'],
  ['all_blocked', 'Semua jalan banjir', 'All roads flooded'],
];

export default function EvacuationPlanner({ isIndonesian }) {
  const t = (id, en) => isIndonesian ? id : en;
  const [settings, setSettings] = useState({ scenario: 'normal', risk_threshold: .7, buffer_min: 5, mode: 'walking' });
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState(0);
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const key = JSON.stringify(settings) + reload;
  const data = state.key === key ? state.data : null;
  const error = state.key === key ? state.error : '';
  const loading = !data && !error;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setSelected(0);
    fetchEvacuationRoutes(settings, controller.signal)
      .then(data => { if (active) setState({ key, data, error: '' }); })
      .catch(error => { if (active && error.name !== 'AbortError') setState({ key, data: null, error: error.message }); });
    return () => { active = false; controller.abort(); };
  }, [key]);

  const update = (name, value) => setSettings(current => ({ ...current, [name]: value }));
  const route = data?.routes[selected];
  const category = name => ({
    balanced: t('Seimbang', 'Balanced'),
    fastest: t('Tercepat', 'Fastest'),
    lowest_risk: t('Risiko terendah', 'Lowest risk'),
  })[name] || t('Alternatif seimbang', 'Balanced alternative');

  return <div className="evacuation-planner">
    <section className="card evacuation-panel">
      <div className="shelter-map-heading"><div><h2>{t('Routing evakuasi banjir', 'Flood evacuation routing')}</h2><p>{t('Perhitungan langsung dengan mesin air_routing', 'Computed directly by the air_routing engine')}</p></div><button type="button" className="icon-button" disabled={loading} onClick={() => setReload(value => value + 1)} aria-label={t('Hitung ulang rute', 'Recalculate routes')}><RefreshCw size={16}/></button></div>
      <p className="shelter-notice"><TriangleAlert size={16}/>{t('Simulasi: lokasi, risiko, dan status jalan adalah data fiktif. Belum menggunakan GPS atau deteksi banjir live. Bukan petunjuk evakuasi nyata.', 'Simulation: locations, risks and road conditions are synthetic. GPS and live flood detection are not used here. These are not real evacuation directions.')}</p>
      <div className="evacuation-controls">
        <label>{t('Skenario', 'Scenario')}<select value={settings.scenario} onChange={event => update('scenario', event.target.value)}>{scenarios.map(([value, id, en]) => <option key={value} value={value}>{t(id, en)}</option>)}</select></label>
        <label>{t('Moda perjalanan', 'Travel mode')}<select value={settings.mode} onChange={event => update('mode', event.target.value)}><option value="walking">{t('Jalan kaki', 'Walking')}</option><option value="driving">{t('Kendaraan', 'Driving')}</option></select></label>
        <label>{t('Ambang risiko', 'Risk threshold')}: {Math.round(settings.risk_threshold * 100)}%<input type="range" min="10" max="90" step="5" value={Math.round(settings.risk_threshold * 100)} onChange={event => update('risk_threshold', Number(event.target.value) / 100)}/></label>
        <label>{t('Buffer waktu', 'Time buffer')}: {settings.buffer_min} {t('menit', 'min')}<input type="range" min="0" max="15" value={settings.buffer_min} onChange={event => update('buffer_min', Number(event.target.value))}/></label>
      </div>
      <p className="evacuation-caption">{t('Ambang dan buffer untuk eksperimen. Waktu tempuh mengikuti data skenario, belum disesuaikan dengan moda.', 'Threshold and buffer are experimental. Travel times follow the scenario data and are not mode calibrated.')}</p>
    </section>
    {loading && <p className="shelter-message" role="status">{t('Menghitung alternatif rute…', 'Calculating route alternatives…')}</p>}
    {error && <div className="card shelter-error" role="alert"><p>{error}</p><button type="button" className="secondary-button" onClick={() => setReload(value => value + 1)}>{t('Coba lagi', 'Try again')}</button></div>}
    {data && <>
      <section className="card evacuation-panel">
        <h3>{t('Jaringan jalan simulasi', 'Simulated road network')}</h3>
        <svg className="evacuation-graph" viewBox="0 0 390 305" role="img" aria-label={t('Graf jalan skematis dan rute terpilih', 'Schematic road graph and selected route')}>
          <title>{t('Skema simulasi, bukan peta geografis', 'Simulation diagram, not a geographic map')}</title>
          {data.graph.edges.map(edge => {
            const [x1, y1] = data.graph.nodes[edge.u];
            const [x2, y2] = data.graph.nodes[edge.v];
            const highlighted = route?.edge_ids.includes(edge.id);
            const blocked = edge.closed || edge.flooded || edge.risk >= settings.risk_threshold;
            return <g key={edge.id}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={highlighted ? '#287df0' : blocked ? '#c94f65' : '#a5b6c8'} strokeWidth={highlighted ? 6 : 2} strokeDasharray={blocked ? '5 4' : undefined}><title>{edge.id}: {Math.round(edge.risk * 100)}%</title></line><text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 7} textAnchor="middle">{Math.round(edge.risk * 100)}%</text></g>;
          })}
          {Object.entries(data.graph.nodes).map(([id, [x, y]]) => {
            const shelter = data.graph.shelters.find(item => item.node === id);
            return <g key={id}><circle cx={x} cy={y} r={shelter || id === 'U' ? 9 : 5} fill={id === 'U' ? '#287df0' : shelter ? '#338977' : '#74879d'} stroke="white" strokeWidth="2"/><text x={x} y={y + 23} textAnchor="middle">{id === 'U' ? t('Titik awal', 'Start') : shelter ? `Shelter ${id.slice(1)}${shelter.capacity_remaining <= 0 ? t(' (penuh)', ' (full)') : ''}` : id}</text></g>;
          })}
        </svg>
        <p className="evacuation-caption">{t('Biru: rute terpilih · Merah putus-putus: banjir, penutupan, atau ambang risiko. Waktu dan validitas data juga diperiksa oleh mesin routing.', 'Blue: selected route · Dashed red: flooding, closure or risk threshold. The engine also checks timing and data validity.')}</p>
      </section>
      <section className="card evacuation-panel" aria-live="polite">
        <h3>{t('Alternatif rute', 'Route alternatives')} ({data.routes.length})</h3>
        {data.search_limited && <p className="shelter-notice">{t('Batas pencarian tercapai; hasil belum lengkap.', 'Search limit reached; results are incomplete.')}</p>}
        {!data.routes.length && <p className="shelter-notice">{t('Tidak ada rute yang memenuhi syarat dalam skenario ini. Ini bukan kesimpulan tentang kondisi jalan nyata.', 'No eligible route in this scenario. This does not describe real road conditions.')}</p>}
        {data.routes.map((item, index) => <button type="button" className={`evacuation-route${selected === index ? ' is-selected' : ''}`} aria-pressed={selected === index} key={item.edge_ids.join(',')} onClick={() => setSelected(index)}>
          <strong>{item.categories.map(category).join(' · ')} → {item.shelter_name}</strong>
          <span>{item.eta_min} {t('menit', 'min')} · {Math.round(item.distance_m)} m · {t('Risiko maksimum', 'Maximum risk')} {Math.round(item.max_segment_or_shelter_risk * 100)}%</span>
          <small>{item.node_path.join(' → ')}</small>
        </button>)}
        <p className="evacuation-caption">{t('Skor risiko sintetis, bukan probabilitas banjir sepanjang perjalanan.', 'Synthetic risk scores, not trip-wide flood probabilities.')}</p>
        <details><summary>{t('Detail perhitungan', 'Calculation details')}</summary><pre>{JSON.stringify({ status: data.status, rejected: data.rejected, search: data.search }, null, 2)}</pre></details>
      </section>
    </>}
  </div>;
}
