import React, { useId, useState } from 'react';
<<<<<<< HEAD
import { ChevronDown, Droplets, TrendingUp, TrendingDown, Minus } from 'lucide-react';
=======
import { ChevronDown, ChevronUp, Droplets, TrendingUp, TrendingDown, Minus } from 'lucide-react';
>>>>>>> 5e1a142 (Initial AIR project commit)
import { predictWaterLevel } from './api.js';
import { EXAMPLE_LEVELS, validWaterLevels, waterLevelPlot } from './water-level-chart.js';
import './water-level.css';

export default function WaterLevelPredictor({ isIndonesian = false }) {
  const t = (id, en) => isIndonesian ? id : en;
  const chartId = useId();
  const [readings, setReadings] = useState(() => EXAMPLE_LEVELS.map(String));
  const [isExample, setIsExample] = useState(true);
  const [result, setResult] = useState(null);
  const [selectedHour, setSelectedHour] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = validWaterLevels(readings);
  const plot = valid ? waterLevelPlot(readings, result) : null;
  const points = plot ? [...plot.history, ...plot.forecast] : [];
  const selected = points.find(point => point.hour === selectedHour) || points.find(point => point.hour === 0);
  const hourLabel = hour => hour === 0 ? t('Terakhir', 'Latest') : hour < 0 ? t(`${-hour} jam lalu`, `${-hour} h ago`) : t(`+${hour} jam`, `+${hour} h`);
  const TrendIcon = result?.trend === 'Rising' ? TrendingUp : result?.trend === 'Falling' ? TrendingDown : Minus;
  const trendLabel = result?.trend === 'Rising' ? t('Air diperkirakan naik', 'Water is expected to rise') : result?.trend === 'Falling' ? t('Air diperkirakan turun', 'Water is expected to fall') : t('Air diperkirakan stabil', 'Water is expected to stay steady');
  const changeReading = (index, value) => {
    setReadings(current => current.map((reading, i) => i === index ? value : reading));
    setIsExample(false); setResult(null); setError(''); setSelectedHour(0);
  };
<<<<<<< HEAD
=======
  const stepReading = (index, amount) => {
    const current = Number(readings[index]);
    const base = Number.isFinite(current) ? current : 0;
    changeReading(index, String(Math.min(2000, Math.max(0, base + amount))));
  };
>>>>>>> 5e1a142 (Initial AIR project commit)
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    if (!valid) { setError(t('Isi ketujuh pengukuran dengan angka 0–2000 cm.', 'Enter all seven measurements between 0 and 2000 cm.')); return; }
    setBusy(true); setError('');
    try { setResult(await predictWaterLevel(readings.map(Number))); setSelectedHour(0); }
    catch (err) { setResult(null); setError(err.message); }
    finally { setBusy(false); }
  };
  const selectOnChart = event => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const hour = Math.max(-6, Math.min(result ? 6 : 0, Math.round(((event.clientX - bounds.left) / bounds.width * 400 - 42) / 336 * 12 - 6)));
    setSelectedHour(hour);
  };
  const selectWithKeyboard = event => {
    const index = points.findIndex(point => point.hour === selected.hour);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1 : ['ArrowRight', 'ArrowUp'].includes(event.key) ? Math.min(points.length - 1, index + 1) : ['ArrowLeft', 'ArrowDown'].includes(event.key) ? Math.max(0, index - 1) : null;
    if (next == null) return;
    event.preventDefault(); setSelectedHour(points[next].hour);
  };

  return <section className="card water-level-card" aria-busy={busy}>
    <div className="water-level-heading"><span className="water-level-heading-icon"><Droplets size={20}/></span><div><h2>{t('Perubahan tinggi air', 'Water level outlook')}</h2><p>{t('Lihat perubahan air hingga 6 jam ke depan.', 'See how water may change over the next 6 hours.')}</p></div></div>
    <span className="water-level-source">{isExample ? t('Data contoh · bukan data langsung', 'Example readings · not live data') : t('Pengukuran yang kamu masukkan', 'Manually entered readings')}</span>
    {result && <div className="water-level-summary" data-risk={result.risk.toLowerCase()} role="status"><TrendIcon size={18}/><div><strong>{trendLabel}</strong><p>{result.hours_until_threshold === 0 ? t('Pengukuran terakhir sudah mencapai batas acuan model.', 'The latest reading is already at or above the model reference level.') : result.hours_until_threshold != null ? t(`Diperkirakan mencapai batas acuan dalam ${result.hours_until_threshold} jam.`, `May reach the reference level in ${result.hours_until_threshold} hours.`) : t('Prediksi tetap di bawah batas acuan selama 6 jam ke depan.', 'The forecast stays below the reference level for the next 6 hours.')}</p></div></div>}
    <div className="water-level-metrics"><div><span>{t('Pengukuran terakhir', 'Latest reading')}</span><strong>{valid ? Number(readings[6]) : '—'} <small>cm</small></strong></div><div><span>{t('Puncak prediksi', 'Predicted peak')}</span><strong>{result ? result.peak_cm : '—'} <small>cm</small></strong><small>{result ? t(`dalam ${result.peak_hour} jam`, `in ${result.peak_hour} h`) : t('Belum dihitung', 'Not calculated yet')}</small></div></div>
    {plot ? <>
      <div className="water-level-chart-header"><span>{t('Tinggi air (cm)', 'Water level (cm)')}</span><output aria-live="polite">{hourLabel(selected.hour)} · {selected.level} cm</output></div>
      <svg className="water-level-chart" viewBox="0 0 400 210" role="slider" tabIndex={0} aria-label={t('Grafik tinggi air. Gunakan panah untuk memilih jam.', 'Water level chart. Use arrow keys to select an hour.')} aria-describedby={`${chartId}-description`} aria-valuemin={-6} aria-valuemax={result ? 6 : 0} aria-valuenow={selected.hour} aria-valuetext={`${hourLabel(selected.hour)}: ${selected.level} cm`} onKeyDown={selectWithKeyboard} onPointerDown={event => { selectOnChart(event); event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={event => { if (event.buttons === 1) selectOnChart(event); }}>
        <defs><linearGradient id={`${chartId}-fill`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#5798ef" stopOpacity=".18"/><stop offset="1" stopColor="#5798ef" stopOpacity="0"/></linearGradient></defs>
        <rect className="water-level-future" x={plot.x(0)} y="16" width="168" height="158" rx="6"/>
        {plot.threshold != null && <rect className="water-level-threshold-zone" x="42" y="16" width="336" height={plot.y(plot.threshold) - 16}/>}
        {plot.ticks.map(tick => <g key={tick}><path className="water-level-grid" d={`M42 ${plot.y(tick)}H378`}/><text x="34" y={plot.y(tick) + 4} textAnchor="end">{tick}</text></g>)}
        <path d={`${plot.historyPath}L${plot.x(0)} 174H42Z`} fill={`url(#${chartId}-fill)`}/>
        {plot.threshold != null && <path className="water-level-threshold-line" d={`M42 ${plot.y(plot.threshold)}H378`}/>}
        <path className="water-level-history-line" d={plot.historyPath}/>
        {plot.forecastPath && <path className="water-level-forecast-line" d={plot.forecastPath}/>}
        <path className="water-level-latest-line" d={`M${plot.x(0)} 16V174`}/>
        {points.map(point => <circle key={point.hour} cx={plot.x(point.hour)} cy={plot.y(point.level)} r={point.hour === selected.hour ? 4 : 2.5} className={point.hour > 0 ? 'water-level-forecast-point' : 'water-level-history-point'}/>)}
        <path className="water-level-selection" d={`M${plot.x(selected.hour)} ${plot.y(selected.level)}V174`}/>
        {[-6, -3, 0, 3, 6].map(hour => <text key={hour} x={plot.x(hour)} y="196" textAnchor="middle">{hourLabel(hour)}</text>)}
        {!result && <text className="water-level-awaiting" x="296" y="96" textAnchor="middle">{busy ? t('Menghitung…', 'Calculating…') : t('Prediksi di sini', 'Forecast appears here')}</text>}
      </svg>
      <div className="water-level-legend"><span><i className="water-level-history-key"/>{t('Pengukuran', 'Readings')}</span><span><i className="water-level-forecast-key"/>{t('Prediksi', 'Forecast')}</span>{result && <span><i className="water-level-threshold-key"/>{t('Batas acuan', 'Reference level')}: {result.threshold_cm} cm</span>}</div>
      <p className="water-level-help" id={`${chartId}-description`}>{t('Ketuk grafik untuk melihat tinggi air pada tiap jam. Garis putus-putus menunjukkan perkiraan, bukan pengukuran.', 'Tap the chart to see each hour. The dashed line shows a prediction, not a measurement.')}</p>
    </> : <p className="water-level-help">{t('Lengkapi tujuh pengukuran untuk menampilkan grafik.', 'Complete all seven measurements to display the chart.')}</p>}
    <form onSubmit={submit}>
<<<<<<< HEAD
      <details className="water-level-editor"><summary>{t('Ubah pengukuran tinggi air', 'Edit water level readings')}<ChevronDown size={16}/></summary><p>{t('Masukkan satu pengukuran per jam dari pos duga air atau pintu air. Urutkan dari yang paling lama ke paling baru, dalam cm.', 'Enter one measurement per hour from a river gauge, oldest to newest, in cm.')}</p><fieldset disabled={busy}><legend className="water-level-visually-hidden">{t('Tujuh pengukuran per jam', 'Seven hourly measurements')}</legend>{readings.map((value, index) => <label key={index}>{hourLabel(index - 6)}<div><input type="number" min="0" max="2000" step="any" value={value} onChange={event => changeReading(index, event.target.value)} inputMode="decimal" required aria-label={`${hourLabel(index - 6)} (cm)`}/><span>cm</span></div></label>)}</fieldset></details>
=======
      <details className="water-level-editor"><summary>{t('Ubah pengukuran tinggi air', 'Edit water level readings')}<ChevronDown size={16}/></summary><p>{t('Masukkan satu pengukuran per jam dari pos duga air atau pintu air. Urutkan dari yang paling lama ke paling baru, dalam cm.', 'Enter one measurement per hour from a river gauge, oldest to newest, in cm.')}</p><fieldset disabled={busy}><legend className="water-level-visually-hidden">{t('Tujuh pengukuran per jam', 'Seven hourly measurements')}</legend>{readings.map((value, index) => <label key={index}>{hourLabel(index - 6)}<div><input type="number" min="0" max="2000" step="1" value={value} onChange={event => changeReading(index, event.target.value)} inputMode="decimal" required aria-label={`${hourLabel(index - 6)} (cm)`}/><span>cm</span><span className="water-level-stepper" aria-label={t('Atur pengukuran', 'Adjust measurement')}><button type="button" onClick={() => stepReading(index, 1)} aria-label={t('Naikkan 1 cm', 'Increase 1 cm')} disabled={Number(value) >= 2000}><ChevronUp size={13}/></button><button type="button" onClick={() => stepReading(index, -1)} aria-label={t('Turunkan 1 cm', 'Decrease 1 cm')} disabled={Number(value) <= 0}><ChevronDown size={13}/></button></span></div></label>)}</fieldset></details>
>>>>>>> 5e1a142 (Initial AIR project commit)
      {error && <p className="water-level-error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? t('Menghitung prediksi…', 'Calculating forecast…') : result ? t('Hitung ulang prediksi', 'Update forecast') : isExample ? t('Lihat prediksi dari contoh', 'Preview example forecast') : t('Lihat prediksi 6 jam', 'Show 6-hour forecast')}</button>
    </form>
    {result && <p className="water-level-help">{t('Batas acuan berasal dari model, bukan ambang resmi untuk sungai di lokasimu.', 'The reference level comes from the model, not an official threshold for your local river.')}</p>}
    {result?.notes?.length > 0 && <details className="water-level-notes"><summary>{t('Tentang hasil prediksi', 'About this forecast')}</summary>{result.notes.map(note => <p key={note}>{note}</p>)}</details>}
  </section>;
}
