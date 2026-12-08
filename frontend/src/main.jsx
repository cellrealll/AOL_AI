import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BatteryFull, Signal, Activity, Bell, BookOpen, Check, CheckCheck, ChevronLeft, ChevronRight, Cloud, CloudLightning, CloudRain, Droplets, Home, House, LogOut, Map, MapPin, Navigation, RefreshCw, Settings, ShieldCheck, Sun, TriangleAlert, Umbrella, User, Waves, Wifi, X } from 'lucide-react';
import airLogo from './air-logo.svg';
import ShelterNavigation from './ShelterNavigation.jsx';
import { predictWaterLevel, useAreaName, useLocationForecast } from './api.js';
import './mobile.css';
import './pastel.css';
import './home.css';
import './discharge-chart.css';

const currentLocation = { id: 'current', name: 'Current Location', city: 'Device location', shortLabel: 'Current Location', address: '', primary: false, mapLabels: ['CURRENT AREA', 'GPS LOCATION', 'NEARBY AREA'] };
const demoPhoneNumber = '+62 812-0000-0000';
const defaultProfileDetails = { name: 'Jara Doe', email: 'jara.doe@gmail.com', phone: demoPhoneNumber };
const demoAccountStorageKey = 'air-demo-account';
const passwordHashIterations = 120000;
function bytesToHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
function hexToBytes(hex) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) throw new Error('Saved account data is invalid.');
  return Uint8Array.from(hex.match(/.{2}/g), byte => parseInt(byte, 16));
}
function getStoredDemoAccount() {
  const savedAccount = localStorage.getItem(demoAccountStorageKey);
  if (!savedAccount) return null;
  let account;
  try {
    account = JSON.parse(savedAccount);
  } catch {
    throw new Error('Saved account data is invalid.');
  }
  if (!account || account.version !== 1 || typeof account.email !== 'string' || typeof account.phone !== 'string' || !/^[0-9a-f]{32}$/i.test(account.salt) || !/^[0-9a-f]{64}$/i.test(account.passwordHash)) {
    throw new Error('Saved account data is invalid.');
  }
  return account;
}
async function deriveDemoPasswordHash(password, saltHex) {
  if (!globalThis.crypto?.subtle) throw new Error('Secure password storage is unavailable in this browser.');
  const key = await globalThis.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await globalThis.crypto.subtle.deriveBits({ name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: passwordHashIterations, hash: 'SHA-256' }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}
function createDemoPasswordSalt() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('Secure password storage is unavailable in this browser.');
  return bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(16)));
}
function demoIdentifierMatches(account, identifier) {
  const normalizedIdentifier = identifier.trim().toLowerCase();
  if (normalizedIdentifier.includes('@')) return normalizedIdentifier === account.email.toLowerCase();
  const identifierDigits = normalizedIdentifier.replace(/\D/g, '');
  const phoneDigits = account.phone.replace(/\D/g, '');
  return normalizedIdentifier === account.email.toLowerCase() || (identifierDigits.length > 0 && identifierDigits === phoneDigits);
}
function getStoredProfileDetails() {
  try {
    const stored = JSON.parse(localStorage.getItem('air-profile-details'));
    if (!stored || typeof stored !== 'object') return defaultProfileDetails;
    return {
      name: typeof stored.name === 'string' ? stored.name : defaultProfileDetails.name,
      email: typeof stored.email === 'string' ? stored.email : defaultProfileDetails.email,
      phone: typeof stored.phone === 'string' ? stored.phone : defaultProfileDetails.phone
    };
  } catch {
    return defaultProfileDetails;
  }
}
const weatherConditions = {
  heavyRain: { title: 'Stay safe during heavy rain', summary: 'Take precautions now and be ready to move if water levels rise.' },
  drizzle: { title: 'Stay safe during rain', summary: 'Stay aware of changing conditions and prepare before rain intensifies.' },
  partlyCloudy: { title: 'Stay aware of changing conditions', summary: 'No heavy rain right now. Keep checking local updates.' }
};
// Backend weather groups -> the guide/illustration set used by the UI.
function conditionKeyFor(group) {
  if (group === 'heavy_rain' || group === 'thunderstorm') return 'heavyRain';
  if (group === 'light_rain' || group === 'rain') return 'drizzle';
  return 'partlyCloudy';
}
function WeatherIcon({ icon, size = 22 }) {
  if (icon === 'sun') return <Sun size={size} className="sun-icon"/>;
  if (icon === 'cloud') return <Cloud size={size} className="rain-icon"/>;
  if (icon === 'storm') return <CloudLightning size={size} className="rain-icon"/>;
  return <CloudRain size={size} className="rain-icon"/>;
}
function formatFlow(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}
function parseLocalDate(isoDate) {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}
function formatShortDate(isoDate) { return parseLocalDate(isoDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
function formatWeekday(isoDate) { return parseLocalDate(isoDate).toLocaleDateString('en-US', { weekday: 'short' }); }
function formatLongDate(date) { return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); }
const riskAdvice = {
  Low: 'No flooding expected right now. Keep an eye on changing weather.',
  Moderate: 'Stay alert: prepare your emergency kit and avoid low-lying roads.',
  High: 'Take precautions now and be ready to move if water levels rise.'
};
function riskLevelFromIndex(index) { return index >= 70 ? 'High' : index >= 40 ? 'Moderate' : 'Low'; }
function greetingFor(hour) { return hour < 11 ? 'Good morning' : hour < 15 ? 'Good afternoon' : hour < 19 ? 'Good evening' : 'Good night'; }
const weatherGuideSteps = {
  heavyRain: [
    { id: 'alerts', text: 'Follow official weather alerts and monitor nearby water levels.' },
    { id: 'prepare-kit', text: 'Prepare an emergency kit.' },
    { id: 'move-valuables', text: 'Move documents, medicines, and valuables to a higher level.' },
    { id: 'charge-phone', text: 'Keep your phone charged and stay indoors; avoid nonessential trips.' },
    { id: 'protect-home', text: 'If water starts entering your home, move to higher ground and switch off electricity only if it is safe.' },
    { id: 'evacuate', text: 'Go to the nearest shelter if water rises quickly or officials advise evacuation. Never walk or drive through floodwater.' }
  ],
  drizzle: [
    { id: 'alerts', text: 'Check the forecast and local flood alerts.' },
    { id: 'prepare-kit', text: 'Prepare an emergency kit.' },
    { id: 'drains', text: 'Check drains and nearby water levels only from a safe, dry place.' },
    { id: 'charge-phone', text: 'Keep your phone charged and important items ready to move.' },
    { id: 'avoid-water', text: 'Avoid standing water and adjust travel plans if rainfall intensifies.' },
    { id: 'evacuate', text: 'If water rises or officials advise evacuation, move to higher ground or the nearest shelter. Never cross floodwater.' }
  ]
};
const emergencyKitItems = [
  { id: 'food-water', label: 'Drinking water & non-perishable food' },
  { id: 'first-aid', label: 'First-aid kit & personal medication' },
  { id: 'flashlight', label: 'Flashlight & spare batteries' },
  { id: 'power-bank', label: 'Power bank & charging cable' },
  { id: 'documents', label: 'Important documents in a waterproof pouch' },
  { id: 'clothing', label: 'Clothing & hygiene supplies' }
];
function Icon({ icon: I, size = 20, ...props }) { return <I size={size} strokeWidth={1.8} {...props} />; }
function GreetingWeatherIcon() { return <svg className="greeting-weather-icon" viewBox="0 0 48 40" aria-hidden="true">
  <g fill="none" stroke="#29264d" strokeWidth="2.5" strokeLinecap="round"><circle cx="38" cy="8" r="5" fill="#ffd978"/><path d="M38 1V0M45 3l2-2M46 10h2M31 2l-2-2"/></g>
  <path d="M11 33c-5 0-8-3-8-7s3-7 7-7c1-5 5-8 10-8 4 0 8 2 10 6 1-1 3-2 5-2 5 0 8 4 8 8 3 1 5 3 5 6 0 3-3 5-7 5H11Z" fill="#8fc5e8"/>
  <path d="M16 25c1 2 2 2 3 0m7 0c1 2 2 2 3 0m-8 4c2 2 4 2 6 0" fill="none" stroke="#29264d" strokeWidth="1.8" strokeLinecap="round"/>
</svg>; }
function WeatherArt({ small = false }) { return <div className={`weather-art ${small ? 'small' : ''}`} aria-hidden="true"><img className="cute-weather" src="/floodwise-weather-rain.png" alt=""/><svg viewBox="0 0 150 112">
  <path d="M31 77C19 77 10 69 10 58C10 47 18 39 29 39C30 23 42 11 57 11C68 11 77 17 81 26C85 18 93 13 103 13C117 13 128 25 128 39C139 40 146 48 146 59C146 69 138 77 127 77H31Z" fill="#F7FBFF" stroke="#B8CFE7" strokeWidth="2" strokeLinejoin="round"/>
  <g fill="#378FE0">
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(23 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(47 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(71 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(95 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(119 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(35 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(59 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(83 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(107 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(131 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(23 95)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(47 95)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(71 95)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(95 95)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z" transform="translate(119 95)"/>
  </g>
</svg></div>; }
function HouseArt() { return <svg className="house-art" viewBox="0 0 420 230" aria-hidden="true"><defs><linearGradient id="water" x2="0" y2="1"><stop stopColor="#79c8ff"/><stop offset="1" stopColor="#3e94f3"/></linearGradient><linearGradient id="sky" x2="0" y2="1"><stop stopColor="#d7edff"/><stop offset="1" stopColor="#edf8ff"/></linearGradient></defs><rect width="420" height="230" rx="18" fill="url(#sky)"/><circle cx="342" cy="50" r="26" fill="#fff0b0"/><path d="M0 143Q70 79 145 145Q240 90 420 140V230H0" fill="#a8dcd5"/><path d="M35 178V109M22 144Q0 112 23 93Q47 72 57 107Q78 121 55 145" fill="#73c8b4" stroke="#73c8b4" strokeWidth="7"/><path d="M353 178V117M339 141Q316 109 339 90Q363 69 376 110Q398 128 372 146" fill="#7ccab7" stroke="#7ccab7" strokeWidth="7"/><path d="M133 100L218 43L298 103V190H133Z" fill="#fff1d5"/><path d="M121 105L218 36L310 103L301 115L218 58L130 119Z" fill="#4a75b0"/><path d="M140 105L218 58L296 109" fill="#f1dcae"/><rect x="196" y="129" width="38" height="61" rx="4" fill="#6d93ba"/><rect x="151" y="121" width="27" height="30" rx="3" fill="#8ecdf0"/><path d="M164 121V151M151 135H178" stroke="#fff" strokeWidth="3"/><rect x="252" y="121" width="27" height="30" rx="3" fill="#8ecdf0"/><path d="M265 121V151M252 135H279" stroke="#fff" strokeWidth="3"/><path d="M0 190Q50 182 108 190T220 191T330 188T440 190V230H0Z" fill="url(#water)"/><path d="M0 202Q55 193 110 202T221 203T332 199T440 202M20 218Q65 208 110 218M258 218Q302 208 350 218" fill="none" stroke="#c4edff" strokeWidth="3" opacity=".8"/></svg>; }
function DischargeChart({ days, thresholds }) {
  const [selectedDate, setSelectedDate] = useState(null);
  const points = days.filter(day => Number.isFinite(day.discharge));
  if (points.length < 2) return <p className="muted">No river discharge data is available for this location, so flood risk is based on rainfall only.</p>;
  const values = points.map(day => day.discharge);
  const dataMax = Math.max(...values);
  // Show a threshold line only when it is close enough to the data to be readable.
  const lines = [['moderate', thresholds?.moderate, '#e3a63b'], ['high', thresholds?.high, '#d9605a']].filter(([, value]) => value && value <= dataMax * 1.6);
  const top = Math.max(dataMax, ...lines.map(([, value]) => value)) * 1.15 || 1;
  const x = index => (index / (points.length - 1)) * 600;
  const y = value => 150 - (value / top) * 140;
  const curve = points.map((day, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)} ${y(day.discharge).toFixed(1)}`).join(' ');
  const peakIndex = values.indexOf(dataMax);
  const chosenIndex = points.findIndex(day => day.date === selectedDate);
  const selectedIndex = chosenIndex < 0 ? peakIndex : chosenIndex;
  const selected = points[selectedIndex];
  const selectFromPointer = event => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    setSelectedDate(points[Math.round(fraction * (points.length - 1))].date);
  };
  const onKeyDown = event => {
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1
      : ['ArrowRight', 'ArrowUp'].includes(event.key) ? Math.min(points.length - 1, selectedIndex + 1)
      : ['ArrowLeft', 'ArrowDown'].includes(event.key) ? Math.max(0, selectedIndex - 1) : null;
    if (index == null) return;
    event.preventDefault();
    setSelectedDate(points[index].date);
  };
  const ticks = [1, 0.75, 0.5, 0.25].map(fraction => formatFlow(top * fraction));
  return <div className="chart discharge-chart"><div className="chart-scale" aria-hidden="true">{ticks.map((tick, index) => <span key={index}>{tick}</span>)}</div><div className="chart-plot"><div className="discharge-canvas"><svg viewBox="0 0 600 160" preserveAspectRatio="none" role="slider" tabIndex={0} aria-label="River flow forecast by day" aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={selectedIndex + 1} aria-valuetext={`${formatWeekday(selected.date)}, ${formatShortDate(selected.date)}: ${formatFlow(selected.discharge)} cubic metres per second${selectedIndex === peakIndex ? ', peak flow' : ''}`} onKeyDown={onKeyDown} onPointerDown={event => { selectFromPointer(event); event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={event => { if (event.pointerType === 'mouse' || event.buttons === 1) selectFromPointer(event); }}><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4799ff" stopOpacity=".35"/><stop offset="100%" stopColor="#4799ff" stopOpacity=".01"/></linearGradient></defs>
    <rect width="600" height="160" fill="transparent"/>
    {lines.map(([name, value, color]) => <path key={name} d={`M0 ${y(value)}H600`} stroke={color} strokeWidth="1.5" strokeDasharray="6 5"/>)}
    <path d={`${curve} L600 160 L0 160Z`} fill="url(#area)"/><path d={curve} fill="none" stroke="#428fff" strokeWidth="3"/>
    {points.map((day, index) => <circle key={day.date} cx={x(index)} cy={y(day.discharge)} r="3" fill="#fff" stroke="#6ca4ff" strokeWidth="1.5"/>)}
    <path d={`M${x(selectedIndex)} ${y(selected.discharge)}V160`} stroke="#70afff" strokeDasharray="5 5"/><circle cx={x(selectedIndex)} cy={y(selected.discharge)} r="5" fill="#428fff" stroke="white" strokeWidth="3"/></svg>
    <output className="discharge-tooltip" style={{ left: `clamp(0px, calc(${selectedIndex / (points.length - 1) * 100}% - 65px), calc(100% - 130px))`, top: `${y(selected.discharge) / 160 * 100}%` }}><strong>{selectedIndex === peakIndex ? 'Peak ' : ''}{formatFlow(selected.discharge)} m³/s</strong><span>{selectedIndex === 0 ? 'Today' : formatWeekday(selected.date)} · {formatShortDate(selected.date)}</span></output></div>
    <div className="chart-times" aria-label="Choose a forecast day">{points.map((day, index) => <button type="button" key={day.date} onClick={() => setSelectedDate(day.date)} aria-pressed={index === selectedIndex} aria-label={`${formatWeekday(day.date)}, ${formatShortDate(day.date)}: ${formatFlow(day.discharge)} cubic metres per second`} style={{ left: `${index / (points.length - 1) * 100}%`, transform: index === 0 ? 'none' : index === points.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>{index === 0 ? 'Today' : formatWeekday(day.date)}</button>)}</div></div></div>;
}
function WaterLevelPredictor() {
  const [input, setInput] = useState('150, 156, 163, 171, 179, 186, 194');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    const readings = input.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (readings.length < 7 || readings.some(value => !Number.isFinite(value) || value < 0)) {
      setError('Enter at least 7 hourly readings in cm, oldest first.');
      return;
    }
    setBusy(true); setError('');
    try { setResult(await predictWaterLevel(readings)); } catch (err) { setResult(null); setError(err.message); } finally { setBusy(false); }
  };
  return <Card><SectionHeading title="River gauge forecast" subtitle="AI model · next 6 hours"/>
    <form onSubmit={submit}><label>Last 7 hourly water levels (cm, oldest first)<input value={input} onChange={event => setInput(event.target.value)} inputMode="decimal" autoComplete="off"/></label><button className="primary-button" type="submit" disabled={busy}>{busy ? 'Predicting…' : 'Predict next 6 hours'}</button></form>
    {error && <p className="muted" role="alert">{error}</p>}
    {result && <>
      <div className="forecast-risk-cards"><section className="forecast-risk-card"><span>Gauge flood risk (threshold {result.threshold_cm} cm)</span><strong data-risk={result.risk.toLowerCase()}>{result.risk}</strong><p>Peak {result.peak_cm} cm in {result.peak_hour} h · {result.trend.toLowerCase()}{result.hours_until_threshold != null ? ` · reaches threshold ${result.hours_until_threshold === 0 ? 'now' : `in ~${result.hours_until_threshold} h`}` : ''}</p></section></div>
      {result.predictions.map(point => <div className="stat-row" key={point.hour}><span>+{point.hour} h</span><strong>{point.level_cm} cm</strong></div>)}
      {result.notes.map(note => <p className="muted" key={note}>{note}</p>)}
    </>}
    <p className="muted">Enter readings from a river gauge (for example a Pos Duga Air / pintu air post).</p>
  </Card>;
}
function Card({ children, className = '' }) { return <section className={`card ${className}`}>{children}</section>; }
function DemoPasswordForm({ defaultIdentifier, onSubmit, onCancel, onCancelLabel = 'Back to Login' }) {
  return <>
    <p className="muted">Enter the email address or phone number linked to your account.</p>
    <form onSubmit={onSubmit}>
      <label>Email or phone number<input type="text" name="reset-identifier" defaultValue={defaultIdentifier} placeholder="Enter email or phone number" required autoComplete="off"/></label>
      <label>New password<input type="password" name="new-password" placeholder="At least 8 characters" required minLength={8} autoComplete="new-password"/></label>
      <label>Confirm new password<input type="password" name="confirm-password" placeholder="Re-enter new password" required minLength={8} autoComplete="new-password"/></label>
      <button className="primary-button" type="submit">Change password</button>
    </form>
    <button className="text-button login-back-link" type="button" onClick={onCancel}>{onCancelLabel}</button>
    <p className="login-demo-note">Password changes apply to this device; no verification is sent.</p>
  </>;
}
function SectionHeading({ title, subtitle, children }) { return <div className="section-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{children}</div>; }
function Toggle({ on, onChange, label }) { return <button type="button" className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={onChange}><span/></button>; }
function HomeWeatherArt({ group }) {
  const rainy = ['rain', 'light_rain', 'heavy_rain', 'thunderstorm'].includes(group);
  return <svg className="home-weather-art" viewBox="0 0 160 135" aria-hidden="true">
    <defs><linearGradient id="home-cloud" x2=".3" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#d8ecff"/></linearGradient><linearGradient id="home-drop" x2="1" y2="1"><stop stopColor="#8be2ff"/><stop offset="1" stopColor="#3286e9"/></linearGradient></defs>
    {group === 'clear' && <g fill="#ffe391" stroke="#ffe391" strokeWidth="4" strokeLinecap="round"><circle cx="111" cy="39" r="23"/><path d="M111 6V0M139 16l5-5M145 39h8M85 15l-5-5M78 38h-7"/></g>}
    <path d="M35 91C10 91 9 56 32 53C35 20 77 17 91 43C109 29 135 43 134 61C157 66 149 94 129 94Z" fill="url(#home-cloud)" stroke="#ffffffa6" strokeWidth="2"/>
    <g fill="#375b8a"><ellipse cx="63" cy="66" rx="3" ry="4"/><ellipse cx="100" cy="66" rx="3" ry="4"/></g><path d="M75 75q7 7 14 0" fill="none" stroke="#375b8a" strokeWidth="2.5" strokeLinecap="round"/><g fill="#ffb3c3" opacity=".8"><ellipse cx="54" cy="75" rx="7" ry="4"/><ellipse cx="109" cy="75" rx="7" ry="4"/></g>
    {rainy && <g fill="url(#home-drop)"><path d="M44 100q-15 18-5 22q14 4 5-22"/><path d="M80 106q-15 18-5 22q14 4 5-22"/><path d="M117 100q-15 18-5 22q14 4 5-22"/></g>}
  </svg>;
}
function App() {
  const [page, setPage] = useState(() => {
    if (localStorage.getItem('air-onboarding-complete') !== 'true') return 'welcome';
    return localStorage.getItem(demoAccountStorageKey) && localStorage.getItem('air-demo-session') === 'true' ? 'dashboard' : 'auth-choice';
  });
  const [profileDetails, setProfileDetails] = useState(getStoredProfileDetails);
  const [loginMode, setLoginMode] = useState('signin');
  const [hasDemoAccount, setHasDemoAccount] = useState(() => localStorage.getItem(demoAccountStorageKey) !== null);
  const [loginMessage, setLoginMessage] = useState('');
  const [currentCoordinates, setCurrentCoordinates] = useState(null);
  const [currentLocationError, setCurrentLocationError] = useState('');
  const [locating, setLocating] = useState(false);
  const locationRequest = useRef(0);
  const autoLocationChecked = useRef(false);
  const detectCurrentLocation = useCallback(() => {
    const requestId = ++locationRequest.current;
    setCurrentLocationError('');
    if (!window.isSecureContext || !navigator.geolocation) {
      setCurrentLocationError(!window.isSecureContext ? 'Location needs a secure connection. Open AIR on localhost or HTTPS.' : 'This browser does not support location access. Open AIR in a browser that supports device location.');
      setLocating(false);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (requestId !== locationRequest.current) return;
      setCurrentCoordinates({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy });

      setLocating(false);
    }, error => {
      if (requestId !== locationRequest.current) return;
      setCurrentLocationError(error.code === 1
        ? 'Location access is blocked. Allow location in your browser settings, then try again.'
        : error.code === 3 ? 'Finding your location took too long. Turn on location services and try again.'
        : 'Your device could not find its location. Turn on location services and try again.');
      setLocating(false);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }, []);
  const isDashboard = page === 'dashboard';
  useEffect(() => {
    if (!isDashboard || autoLocationChecked.current) return;
    autoLocationChecked.current = true;
    detectCurrentLocation();
  }, [isDashboard, detectCurrentLocation]);
  const [heightCm, setHeightCm] = useState(() => { const stored = Number(localStorage.getItem('air-height-cm')); return Number.isInteger(stored) && stored >= 100 && stored <= 250 ? stored : 175; });
  const [completedGuideSteps, setCompletedGuideSteps] = useState({});
  const [checkedKitItems, setCheckedKitItems] = useState({});
  const [modal, setModal] = useState(null);
  const [readNotifications, setReadNotifications] = useState({});
  const [notifications, setNotifications] = useState(() => localStorage.getItem('air-notifications') !== 'false');
  const [period, setPeriod] = useState('Weekly');
  const [toast, setToast] = useState('');
  const displayName = profileDetails.name.trim() || defaultProfileDetails.name;
  const firstName = displayName.split(/\s+/)[0];
  const profileInitials = displayName.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const forecastPlace = {
    ...currentLocation,
    address: currentCoordinates
      ? currentCoordinates.latitude.toFixed(5) + ', ' + currentCoordinates.longitude.toFixed(5)
      : currentLocationError || 'Allow location access to find your position'
  };
  const forecast = useLocationForecast(currentCoordinates);
  const area = useAreaName(currentCoordinates);
  const areaLabel = area.data?.short_label;
  const activePlace = {
    ...forecastPlace,
    name: areaLabel || 'Current location',
    shortLabel: areaLabel || (currentCoordinates ? 'Current location' : 'Location not detected'),
    city: area.data?.city || '',
    address: area.data?.display_name || forecastPlace.address,
  };
  const live = forecast.data;
  const liveStatusLabel = live ? (forecast.status === 'loading' ? 'Updating…' : 'Live forecast') : forecast.status === 'error' ? 'Offline' : forecast.status === 'waiting' ? 'Waiting for location' : 'Loading…';
  const placeholderLabel = forecast.status === 'error' ? 'Unavailable' : forecast.status === 'waiting' ? 'Waiting for location' : 'Loading…';
  const conditionKey = conditionKeyFor(live?.current.weather.group);
  const activeWeather = { ...weatherConditions[conditionKey], label: live ? live.current.weather.label : placeholderLabel };
  const activeGuideSteps = weatherGuideSteps[conditionKey] || weatherGuideSteps.drizzle;
  const riskKnown = Boolean(live);
  const currentFloodRisk = live?.flood_risk.now ?? '—';
  const upcomingFloodRisk = live?.flood_risk.next_3h ?? '—';
  const tomorrowFloodRisk = live?.flood_risk.tomorrow ?? '—';
  const river = live?.river ?? null;
  const reliability = river?.reliability ?? null;
  const activeWeekForecast = (live?.daily ?? []).map(day => ({
    date: day.date,
    shortDay: formatWeekday(day.date),
    shortDate: formatShortDate(day.date),
    condition: day.weather.label,
    icon: day.weather.icon,
    high: Math.round(day.temp_max),
    low: Math.round(day.temp_min),
    rain: day.precipitation_sum,
    rainChance: day.precipitation_probability,
    discharge: day.discharge,
    floodRisk: day.flood_risk
  }));
  const nextRiskyDay = (live?.daily ?? []).slice(1).find(day => day.flood_risk !== 'Low');
  const reportData = (() => {
    if (!live) return null;
    const dailyHistory = live.history.daily;
    let bars, periodDays;
    if (period === 'Daily') {
      const pastHours = live.history.hourly.filter(hour => !hour.is_forecast).slice(-24);
      bars = [];
      for (let i = 0; i < pastHours.length; i += 3) {
        const chunk = pastHours.slice(i, i + 3);
        const rain = chunk.reduce((sum, hour) => sum + (hour.precipitation || 0), 0);
        bars.push({ label: chunk[0].time.slice(11, 16), value: Math.min(100, (rain / 30) * 100), title: `${rain.toFixed(1)} mm rain` });
      }
      periodDays = dailyHistory.slice(-1);
      return { bars, unit: 'Rain per 3 hours (100% = 30 mm)', rainTotal: pastHours.reduce((sum, hour) => sum + (hour.precipitation || 0), 0), rainNote: 'Past 24 hours', periodDays };
    }
    if (period === 'Weekly') {
      periodDays = dailyHistory.slice(-7);
      bars = periodDays.map(day => ({ label: formatWeekday(day.date), value: day.risk_index, title: `Risk index ${day.risk_index} · ${day.precipitation_sum} mm` }));
    } else {
      periodDays = dailyHistory.slice(-42);
      bars = [];
      for (let i = 0; i < periodDays.length; i += 7) {
        const week = periodDays.slice(i, i + 7);
        bars.push({ label: formatShortDate(week[0].date), value: Math.max(...week.map(day => day.risk_index)), title: `Highest risk index that week` });
      }
    }
    return { bars, unit: 'Daily flood risk index (0–100)', rainTotal: periodDays.reduce((sum, day) => sum + (day.precipitation_sum || 0), 0), rainNote: `Past ${periodDays.length} days`, periodDays };
  })();
  const reportPeak = reportData?.periodDays.filter(day => day.discharge != null).reduce((best, day) => (!best || day.discharge > best.discharge ? day : best), null);
  const reportAverageRisk = reportData?.periodDays.length ? riskLevelFromIndex(reportData.periodDays.reduce((sum, day) => sum + day.risk_index, 0) / reportData.periodDays.length) : '—';
  const localNow = live ? new Date(live.location.local_time) : new Date();
  const todayLabel = formatLongDate(localNow);
  const notificationItems = live ? [
    { id: 'flood-warning', title: `Flood risk · ${activePlace.name}`, text: `${activeWeather.label} at ${activePlace.name}. Flood risk is ${currentFloodRisk.toLowerCase()} now${upcomingFloodRisk !== currentFloodRisk ? ` and may become ${upcomingFloodRisk.toLowerCase()} within 3 hours` : ''}; tomorrow: ${tomorrowFloodRisk.toLowerCase()}.`, time: 'Live', icon: TriangleAlert, color: 'pale-red', destination: 'forecast' },
    { id: 'water-level', title: `River flow · ${activePlace.name}`, text: river ? `River flow is ${formatFlow(river.discharge_today)} m³/s today; the AI model expects ${formatFlow(river.predicted_tomorrow)} m³/s tomorrow (${river.trend.toLowerCase()}).` : 'No river data for this location; flood risk is based on rainfall.', time: 'Live', icon: Waves, color: 'blue', destination: 'forecast' },
    { id: 'home-status', title: `Rainfall · ${activePlace.name}`, text: `${live.current.rain_last_24h} mm of rain in the past 24 hours; ${live.current.rain_next_24h} mm expected in the next 24 hours.`, time: 'Live', icon: ShieldCheck, color: 'green', destination: 'monitor' }
  ] : [];
  const allNotificationsRead = notificationItems.every(item => readNotifications[item.id]);
  const completedKitItemCount = emergencyKitItems.filter(item => checkedKitItems[item.id]).length;
  const allKitItemsReady = completedKitItemCount === emergencyKitItems.length;
  const navigate = (id) => { setPage(id); document.querySelector('.main-shell')?.scrollTo({ top: 0, behavior: 'instant' }); };
  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(''), 3500); };
  const toggleNotifications = () => {
    const next = !notifications;
    setNotifications(next);
    localStorage.setItem('air-notifications', String(next));
    notify(next ? 'Notifications turned on' : 'Notifications turned off');
  };
  const saveProfile = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const next = {
      name: String(formData.get('profile-name')).trim(),
      email: String(formData.get('profile-email')).trim(),
      phone: String(formData.get('profile-phone')).trim()
    };
    const height = Number(formData.get('height'));
    if (Object.values(next).some(value => !value) || !Number.isInteger(height) || height < 100 || height > 250) {
      notify('Please complete every profile field.');
      return;
    }
    try {
      const account = getStoredDemoAccount();
      if (account) {
        account.email = next.email;
        account.phone = next.phone;
        localStorage.setItem(demoAccountStorageKey, JSON.stringify(account));
      }
      localStorage.setItem('air-profile-details', JSON.stringify(next));
      localStorage.setItem('air-height-cm', String(height));
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save profile changes.');
      return;
    }
    setProfileDetails(next);
    setHeightCm(height);
    setModal(null);
    notify('Profile updated');
  };
  const signOut = () => {
    setModal(null);
    ++locationRequest.current;
    setCurrentCoordinates(null);
    setCurrentLocationError('');
    setLocating(false);
    autoLocationChecked.current = false;
    localStorage.removeItem('air-demo-session');
    setLoginMode('signin');
    setLoginMessage('');
    setPage('auth-choice');
  };
  const handleDemoLogin = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const account = getStoredDemoAccount();
      if (!account) {
        notify('No account was found on this device. Choose Register to create one.');
        return;
      }
      if (!demoIdentifierMatches(account, String(formData.get('demo-identifier')))) {
        notify('Email or phone number was not found.');
        return;
      }
      const submittedHash = await deriveDemoPasswordHash(String(formData.get('demo-password')), account.salt);
      if (submittedHash !== account.passwordHash) {
        notify('Incorrect password.');
        return;
      }
      localStorage.setItem('air-demo-session', 'true');
      navigate('dashboard');
      notify('Login successful');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to verify this account.');
    }
  };
  const handleRegister = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const next = {
      name: String(formData.get('register-name')).trim(),
      email: String(formData.get('register-email')).trim(),
      phone: String(formData.get('register-phone')).trim()
    };
    const height = Number(formData.get('register-height'));
    if (Object.values(next).some(value => !value) || !Number.isInteger(height) || height < 100 || height > 250) {
      notify('Complete all profile fields with a valid height.');
      return;
    }
    const newPassword = String(formData.get('new-password'));
    if (newPassword.length < 8) {
      notify('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== formData.get('confirm-password')) {
      notify('The passwords do not match.');
      return;
    }
    try {
      if (getStoredDemoAccount()) {
        notify('An account already exists on this device. Log in to continue.');
        return;
      }
      const salt = createDemoPasswordSalt();
      const passwordHash = await deriveDemoPasswordHash(newPassword, salt);
      localStorage.setItem(demoAccountStorageKey, JSON.stringify({ version: 1, email: next.email, phone: next.phone, salt, passwordHash }));
      localStorage.setItem('air-profile-details', JSON.stringify(next));
      localStorage.setItem('air-height-cm', String(height));
      localStorage.setItem('air-onboarding-complete', 'true');
      localStorage.setItem('air-demo-session', 'true');
      setProfileDetails(next);
      setHeightCm(height);
      setHasDemoAccount(true);
      setPage('dashboard');
      notify('Account created');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to create the account.');
    }
  };
  const handleDemoPasswordChange = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const identifier = String(formData.get('reset-identifier')).trim();
    const newPassword = String(formData.get('new-password'));
    if (newPassword.length < 8) {
      notify('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== formData.get('confirm-password')) {
      notify('The passwords do not match.');
      return;
    }
    try {
      const account = getStoredDemoAccount();
      if (!account) {
        notify('No account was found on this device. Register first.');
        return;
      }
      if (!demoIdentifierMatches(account, identifier)) {
        notify('Enter the email address or phone number linked to your account.');
        return;
      }
      const salt = createDemoPasswordSalt();
      account.salt = salt;
      account.passwordHash = await deriveDemoPasswordHash(newPassword, salt);
      localStorage.setItem(demoAccountStorageKey, JSON.stringify(account));
      if (modal === 'profile-change-password') {
        setModal('update-profile');
        notify('Password updated');
      } else {
        setLoginMode('signin');
        setLoginMessage('Password updated. Sign in with your new password.');
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to change the password.');
    }
  };
  const showPasswordReset = () => {
    setLoginMode('reset');
    setLoginMessage('');
  };
  const openLogin = () => {
    setLoginMode('signin');
    setLoginMessage('');
    setPage('login');
  };
  const completeOnboarding = () => {
    localStorage.setItem('air-onboarding-complete', 'true');
    setPage('auth-choice');
  };
  const pageNames = { dashboard: 'Overview', forecast: 'Flood Forecast', weekly: '7-Day Forecast', map: 'Shelter Navigation', monitor: 'Location Monitor', report: 'Flood report', settings: 'Settings', profile: 'My profile', tips: 'Emergency Guide', alerts: 'Notifications', login: 'Login', register: 'Register', 'auth-choice': 'Welcome to AIR' };
  const toggleGuideStep = (id) => setCompletedGuideSteps(current => ({ ...current, [id]: !current[id] }));
  const toggleKitItem = (id) => setCheckedKitItems(current => ({ ...current, [id]: !current[id] }));
  return <div className="app-shell">
    <div className="main-shell">
      <div className="phone-status" aria-hidden="true"><span>9:41</span><div><Signal size={14}/><Wifi size={14}/><BatteryFull size={19}/></div></div>
      {page !== 'welcome' && <header className="topbar">
        {page === 'dashboard' ? <a className="air-brand" href="#" onClick={e => {e.preventDefault(); navigate('dashboard');}}><img className="air-brand-mark" src={airLogo} alt="House and water waves"/><span>AIR<small>Stay ready. Stay safe.</small></span></a> : ['auth-choice', 'login', 'register'].includes(page) ? <div className="air-brand"><img className="air-brand-mark" src={airLogo} alt="House and water waves"/><span>AIR<small>Stay ready. Stay safe.</small></span></div> : <><button className="icon-button back-button" onClick={() => navigate('dashboard')} aria-label="Back to Home"><ChevronLeft size={22}/></button><h1>{pageNames[page]}</h1></>}
        <div className="header-actions">{!['profile', 'auth-choice', 'login', 'register'].includes(page) && <button className="icon-button header-action" onClick={() => navigate(page === 'monitor' ? 'settings' : 'alerts')} aria-label={page === 'monitor' ? 'Settings' : 'Notifications'}>{page === 'monitor' ? <Settings size={21}/> : <Bell size={21}/>}</button>}{page === 'dashboard' && <button className="avatar header-avatar" onClick={() => navigate('profile')} aria-label="Open profile">{profileInitials}</button>}</div>
      </header>}
      <main className={page === 'dashboard' ? 'home-page' : page === 'welcome' ? 'welcome-page' : 'inner-page'}>
      {page === 'welcome' && <section className="welcome-screen"><div className="welcome-brand"><img src={airLogo} alt="AIR house and water logo"/><strong>AIR</strong></div><p className="welcome-subtitle">Your little weather companion</p><div className="mascot-scene"><span className="scene-cloud cloud-one"/><span className="scene-cloud cloud-two"/><img className="welcome-mascot" src="/floodwise-cloud-mascot.png" alt="A happy little cloud wearing a yellow raincoat and carrying a blue umbrella"/><span className="scene-spark spark-one">✦</span><span className="scene-spark spark-two">✧</span></div><span className="welcome-eyebrow"><ShieldCheck size={14}/> A little prepared. A lot safer.</span><h1>Rainy days,<br/><span>ready hearts.</span></h1><p className="welcome-copy">A friendly heads-up before the rain.<br/>Know your risk, find your way, stay safe.</p><div className="welcome-dots" aria-hidden="true"><i/><i/><i/></div><button className="primary-button" onClick={completeOnboarding}>Let's get ready <ChevronRight size={19}/></button><p className="welcome-footnote">Artificial Intelligence for Readiness</p></section>}
      {page === 'auth-choice' && <Card className="login-card auth-choice-card"><h2>Welcome to AIR</h2><p className="muted">{hasDemoAccount ? 'Your account is available on this device.' : 'Create an account to get started, or log in if you already have one.'}</p><div className="auth-choice-actions"><button className="primary-button" onClick={() => setPage('register')}>Register</button><button className="secondary-button" onClick={openLogin}>Login</button></div><p className="login-demo-note">Account access is limited to this device.</p></Card>}
      {page === 'login' && <Card className="login-card">{loginMode === 'signin' ? <><h2>Login to AIR</h2><p className="muted">Enter your email or phone number and password.</p>{loginMessage && <p className="login-success-note" role="status">{loginMessage}</p>}<form onSubmit={handleDemoLogin}><label>Email or phone number<input type="text" name="demo-identifier" placeholder="Enter email or phone number" required autoComplete="off"/></label><label>Password<input type="password" name="demo-password" placeholder="Enter your password" required autoComplete="current-password"/></label><button className="text-button login-forgot-link" type="button" onClick={showPasswordReset}>Forgot password?</button><button className="primary-button" type="submit">Login</button></form><button className="text-button login-back-link" type="button" onClick={() => setPage('auth-choice')}>Back to choices</button><p className="login-demo-note">Account access is limited to this device.</p></> : <><h2>Change password</h2><DemoPasswordForm defaultIdentifier={profileDetails.email} onSubmit={handleDemoPasswordChange} onCancel={() => setLoginMode('signin')}/></>}</Card>}
      {page === 'register' && <Card className="login-card register-card"><h2>Create your AIR account</h2><p className="muted">Add your details to get started.</p><form onSubmit={handleRegister}><label>Name<input name="register-name" placeholder="Your full name" required maxLength={60} autoComplete="name"/></label><label>Email<input type="email" name="register-email" placeholder="you@example.com" required maxLength={100} autoComplete="email"/></label><label>Phone number<input type="tel" name="register-phone" placeholder="+62" required maxLength={30} autoComplete="tel"/></label><label>Height (cm)<input type="number" name="register-height" placeholder="e.g. 170" min={100} max={250} step={1} required/></label><label>Password<input type="password" name="new-password" placeholder="At least 8 characters" required minLength={8} autoComplete="new-password"/></label><label>Confirm password<input type="password" name="confirm-password" placeholder="Re-enter your password" required minLength={8} autoComplete="new-password"/></label><button className="primary-button" type="submit">Register</button></form><button className="text-button login-back-link" type="button" onClick={() => setPage('auth-choice')}>Back to choices</button><p className="login-demo-note">Account access is limited to this device.</p></Card>}
      {page === 'dashboard' && <div className="home-greeting"><div><h1>{greetingFor(localNow.getHours())}, {firstName} <GreetingWeatherIcon/></h1><p>Stay safe today!</p></div></div>}
    {page === 'dashboard' ? <section className="home-location" aria-label="Forecast location"><div className="home-location-row"><div className="home-location-name"><MapPin size={18}/><span><small>Your current location</small><strong>{activePlace.shortLabel}</strong></span></div><span className="home-date">{localNow.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></div><div className="home-location-actions"><button type="button" onClick={detectCurrentLocation} disabled={locating}><Navigation size={13}/>{locating ? 'Finding your location…' : currentCoordinates ? 'Refresh my location' : 'Use my current location'}</button>{currentCoordinates && <small>GPS · ±{Math.round(currentCoordinates.accuracy)} m</small>}</div>{currentLocationError && <p className="location-feedback" role="alert">{currentLocationError}</p>}{currentCoordinates && !areaLabel && <p className="location-feedback" role="status">{area.error ? `Area name unavailable. Using GPS: ${currentCoordinates.latitude.toFixed(4)}, ${currentCoordinates.longitude.toFixed(4)}.` : 'Finding your area name…'}</p>}</section> : ['forecast', 'weekly', 'report', 'map', 'monitor'].includes(page) && <div className="location-select"><MapPin size={15}/><span>{activePlace.shortLabel}</span></div>}
    {page === 'dashboard' && <>
      {forecast.status === 'error' && <div className="home-connection" role="alert"><CloudRain size={20}/><div><strong>{live ? 'Could not refresh your forecast' : 'Forecast is taking a rain check'}</strong><p>{forecast.error}</p>{live && <small>Showing the last available forecast.</small>}<button type="button" onClick={forecast.reload}><RefreshCw size={13}/>Try again</button></div></div>}
      <section className="home-weather" aria-label="Current weather" aria-busy={forecast.status === 'loading'}>
        <div className="home-weather-heading"><span>Today's weather</span><span className="home-live-chip"><i data-ready={Boolean(live) && forecast.status === 'ready'}/>{live ? (forecast.status === 'error' ? 'Last update' : liveStatusLabel) : forecast.status === 'error' ? 'Not connected' : forecast.status === 'waiting' ? 'Location needed' : 'Connecting'}</span></div>
        <div className="home-weather-body"><HomeWeatherArt group={live?.current.weather.group}/><div className="home-temperature"><strong>{live ? Math.round(live.current.temperature) : '—'}<span>°</span></strong><h2>{live ? activeWeather.label : 'Weather on the way'}</h2><p>{live ? `Feels like ${Math.round(live.current.apparent_temperature)}°` : forecast.status === 'waiting' ? 'Choose a location to get started' : forecast.status === 'error' ? 'Live data is unavailable' : 'Checking the skies for you…'}</p></div></div>
        <button className="home-weather-link" onClick={() => navigate('forecast')}>See your forecast <ChevronRight size={15}/></button>
      </section>
      <button className="home-risk" data-risk={riskKnown ? currentFloodRisk.toLowerCase() : 'unknown'} onClick={() => navigate('forecast')}><span className="home-risk-icon">{riskKnown && currentFloodRisk === 'Low' ? <ShieldCheck size={23}/> : <TriangleAlert size={23}/>}</span><span><small>Flood risk in your area</small><strong>{riskKnown ? `${currentFloodRisk} risk` : 'Awaiting forecast'}</strong></span><ChevronRight size={17}/></button>
      <div className="home-readings"><Card><Droplets size={21}/><span>Rainfall now</span><strong>{live ? live.current.precipitation : '—'}<small> mm/h</small></strong><p>{live ? `${live.current.rain_last_24h} mm in 24 hours` : 'Waiting for weather data'}</p></Card><Card><Waves size={21}/><span>River flow</span><strong>{formatFlow(river?.discharge_today)}<small> m³/s</small></strong><p>{river ? 'GloFAS river estimate' : 'No river estimate yet'}</p></Card></div>
      <section className="quick-section"><SectionHeading title="A little help, right here"/><div className="quick-actions">{[{id:'forecast',icon:CloudRain,label:'Forecast'},{id:'map',icon:MapPin,label:'Shelters'},{id:'monitor',icon:House,label:'Monitor'},{id:'report',icon:Activity,label:'Report'}].map(action => <button key={action.id} onClick={() => navigate(action.id)}><span><Icon icon={action.icon} size={23}/></span>{action.label}</button>)}</div></section>
      <Card className="home-safe-card"><span className="icon-tile green"><House size={23}/></span><div><h3>A little peace of mind</h3><p>Check your location and water-level forecast.</p></div><button className="icon-button" onClick={() => navigate('monitor')} aria-label="Monitor current location"><ChevronRight size={16}/></button></Card>
      <button className="safety-link" onClick={() => navigate('tips')}><span className="icon-tile blue"><Umbrella size={23}/></span><span><strong>Emergency Guide</strong><small>Stay safe during a flood</small></span><ChevronRight size={16}/></button>
      <section className="home-forecast"><SectionHeading title="The week ahead"><button className="text-button" onClick={() => navigate('weekly')}>View all<ChevronRight size={14}/></button></SectionHeading>{activeWeekForecast.length ? <div className="week-strip">{activeWeekForecast.slice(0, 7).map((day,i) => <div key={day.date} className={'day-card ' + (i === 0 ? 'selected' : '')} title={`${day.condition} · ${day.floodRisk} flood risk`}><span>{i === 0 ? 'Today' : day.shortDay}</span><WeatherIcon icon={day.icon}/><strong>{day.high}°</strong><small>{day.low}°</small></div>)}</div> : <div className="home-week-empty"><CloudRain size={22}/><span>{forecast.status === 'error' ? 'Your weekly outlook will appear when connected.' : 'Your weekly outlook is on its way.'}</span></div>}</section>
    </>}
    {page === 'forecast' && <div className="detail-grid forecast-detail-grid"><Card><SectionHeading title="Flood Forecast" subtitle={activePlace.shortLabel}/>
      {!live ? <p className="muted">{forecast.status === 'error' ? forecast.error : 'Running the AI flood model on live data…'}</p> : <>
      <div className="forecast-risk-cards"><section className="forecast-risk-card"><span>Current flood risk</span><strong data-risk={currentFloodRisk.toLowerCase()}>{currentFloodRisk}</strong><p>{riskAdvice[currentFloodRisk] || activeWeather.summary}</p></section><section className="forecast-risk-card"><span>Flood risk within 3 hours</span><strong data-risk={upcomingFloodRisk.toLowerCase()}>{upcomingFloodRisk}</strong><p>{live.current.rain_next_3h} mm of rain expected in the next 3 hours ({live.current.rain_next_3h >= 10 ? 'heavy' : live.current.rain_next_3h >= 1 ? 'light to moderate' : 'little or none'}).</p></section><section className="forecast-risk-card"><span>Tomorrow · AI forecast</span><strong data-risk={tomorrowFloodRisk.toLowerCase()}>{tomorrowFloodRisk}</strong><p>{river ? `${river.model.name} predicts ${formatFlow(river.predicted_tomorrow)} m³/s river flow tomorrow (${river.change_pct != null ? `${river.change_pct > 0 ? '+' : ''}${river.change_pct}%` : 'no change'}).` : 'Based on forecast rainfall; no river data at this location.'}</p></section></div>
      <h3 className="spaced-title">River flow forecast (m³/s)</h3>
      <DischargeChart days={live.daily} thresholds={river?.thresholds}/>
      {river?.thresholds && <p className="muted">Dashed lines: unusually high flow ({formatFlow(river.thresholds.moderate)}) and the local 2-year flood flow ({formatFlow(river.thresholds.high)}), from {river.thresholds.years} years of river history. Lines far above the forecast are hidden.</p>}
      <div className="forecast-summary"><div><span>Next elevated risk</span><strong>{nextRiskyDay ? `${formatWeekday(nextRiskyDay.date)}, ${formatShortDate(nextRiskyDay.date)}` : 'Not expected'}</strong><small>{nextRiskyDay ? `${nextRiskyDay.flood_risk} risk · ${nextRiskyDay.precipitation_sum} mm rain` : 'No moderate or high risk in the next 7 days'}</small></div><div><span>AI model confidence</span><strong>{reliability ? reliability.confidence : '—'}</strong><small>{reliability ? `Past year here: ${Math.round(reliability.risk_level_agreement * 100)}% correct risk level; ${reliability.skill_vs_persistence >= 0 ? `${Math.round(reliability.skill_vs_persistence * 100)}% more accurate` : `${Math.round(-reliability.skill_vs_persistence * 100)}% less accurate`} than assuming no change` : 'No backtest available for this location'}</small></div></div>
      <div className="forecast-condition-details"><h3>Current conditions</h3><div><div><span>Rainfall</span><strong>{live.current.rain_category}</strong><small>{live.current.rain_last_24h} mm in 24 h</small></div><div><span>River trend</span><strong>{river ? river.trend : 'No river data'}</strong>{river && <small>{formatFlow(river.discharge_today)} → {formatFlow(river.predicted_tomorrow)} m³/s</small>}</div><div><span>Humidity</span><strong>{Math.round(live.current.humidity)}%</strong></div><div><span>Rain next 24 h</span><strong>{live.current.rain_next_24h} mm</strong></div></div></div>
      <div className="forecast-condition-details"><h3>Why this risk level</h3>{live.flood_risk.drivers.map(text => <p className="muted" key={text}>{text}</p>)}{live.notes.map(text => <p className="muted" key={text}><TriangleAlert size={12}/> {text}</p>)}</div>
      </>}</Card></div>}
    {page === 'weekly' && <Card><SectionHeading title="7-Day Forecast" subtitle={`Live forecast · ${activePlace.shortLabel}`}/><div className="forecast-list weekly-forecast-list">{activeWeekForecast.length ? activeWeekForecast.map((day, i) => <div className="weekly-forecast-row" key={day.date} title={`${day.rain} mm rain · river ${formatFlow(day.discharge)} m³/s`}><strong><span>{i === 0 ? 'Today' : day.shortDay}</span><small>{day.shortDate}</small></strong><WeatherIcon icon={day.icon} size={24}/><span className="weekly-weather-condition">{day.condition}<small>{day.rain} mm{day.rainChance != null ? ` · ${day.rainChance}%` : ''}</small></span><span className="weekly-temperatures">{day.high}° / {day.low}°</span><span className="weekly-risk" data-risk={day.floodRisk.toLowerCase()}>{day.floodRisk} risk</span></div>) : <p className="muted">{forecast.error || 'Loading…'}</p>}</div></Card>}
    {page === 'map' && <ShelterNavigation key={currentCoordinates?.latitude + ',' + currentCoordinates?.longitude} coordinates={currentCoordinates} placeName={activePlace.shortLabel} onLocate={detectCurrentLocation} locating={locating} locationError={currentLocationError}/>}
    {page === 'monitor' && <div className="detail-grid"><Card><SectionHeading title={`Location Monitor · ${activePlace.name}`} subtitle={activePlace.address}/><span className="status-pill blue-pill">{liveStatusLabel}</span><div className="forecast-condition-details"><h3>Weather and flood conditions</h3><div><div><span>Weather</span><strong>{activeWeather.label}</strong></div><div><span>Rainfall</span><strong>{live ? live.current.rain_category : '—'}</strong>{live && <small>{live.current.rain_last_24h} mm in 24 h</small>}</div><div><span>Flood risk</span><strong>{currentFloodRisk}</strong></div><div><span>River flow</span><strong>{formatFlow(river?.discharge_today)} m³/s</strong>{river && <small>Tomorrow: {formatFlow(river.predicted_tomorrow)} m³/s</small>}</div></div></div>{forecast.status === 'error' && <p className="muted">{forecast.error}</p>}</Card><WaterLevelPredictor/></div>}
    {page === 'report' && <Card><SectionHeading title="Flood risk trend" subtitle="Conditions in your selected area"><div className="segmented">{['Daily','Weekly','Monthly'].map(p => <button key={p} className={period === p ? 'selected' : ''} onClick={() => setPeriod(p)}>{p}</button>)}</div></SectionHeading>{!reportData ? <p className="muted">{forecast.error || 'Loading report data…'}</p> : <><div className="bar-chart">{reportData.bars.map((bar, i) => <div key={i}><span style={{ height: `${Math.max(2, bar.value)}%` }} title={bar.title}/><small>{bar.label}</small></div>)}</div><p className="muted">{reportData.unit}</p><div className="report-stats"><div><Droplets/><span>Total rainfall<strong>{reportData.rainTotal.toFixed(0)} mm</strong><small>{reportData.rainNote}</small></span></div><div><Waves/><span>Highest river flow<strong>{reportPeak ? `${formatFlow(reportPeak.discharge)} m³/s` : '—'}</strong><small>{reportPeak ? `On ${formatWeekday(reportPeak.date)}, ${formatShortDate(reportPeak.date)}` : 'No river data'}</small></span></div><div><TriangleAlert/><span>Average flood risk<strong>{reportAverageRisk}</strong><small>Rainfall and river flow vs. local history</small></span></div></div></>}</Card>}
    {page === 'tips' && <div className="detail-grid emergency-guide-grid"><Card className="tips-card"><div className="tips-art"><Umbrella size={86}/><HouseArt/></div><span className="weather-guide-label">Current forecast: {activeWeather.label}</span><h2>{activeWeather.title}</h2><p className="muted">{activeWeather.summary}</p>{activeGuideSteps.map(step => <div className="guide-step" key={step.id}><label className={step.id === 'prepare-kit' ? 'checklist-item prepare-kit-parent' : 'checklist-item'}><input type="checkbox" checked={step.id === 'prepare-kit' ? allKitItemsReady : !!completedGuideSteps[step.id]} readOnly={step.id === 'prepare-kit'} onChange={step.id === 'prepare-kit' ? undefined : () => toggleGuideStep(step.id)}/><span>{step.text}{step.id === 'prepare-kit' && <small className="kit-progress">{completedKitItemCount}/{emergencyKitItems.length} items ready</small>}</span></label>{step.id === 'prepare-kit' && <div className="kit-sublist">{emergencyKitItems.map(item => <label className="kit-checklist-item" key={item.id}><input type="checkbox" checked={!!checkedKitItems[item.id]} onChange={() => toggleKitItem(item.id)}/><span>{item.label}</span></label>)}<p className="kit-storage-note">Keep the kit somewhere every family member can easily reach.</p></div>}</div>)}<button className="primary-button" onClick={() => navigate('map')}><MapPin size={17}/>Find nearest shelter</button></Card></div>}
    {page === 'alerts' && <div className="detail-grid alerts-grid"><Card className="notification-preference-card"><div className="setting-row"><span><Bell size={19}/>Notifications<small>Turn alerts and reminders on or off</small></span><Toggle label="Notifications" on={notifications} onChange={toggleNotifications}/></div></Card><Card className="notification-list-card"><SectionHeading title="Your notifications" subtitle={todayLabel}><button className="text-button" onClick={() => {setReadNotifications(Object.fromEntries(notificationItems.map(item => [item.id, true]))); notify('All notifications marked as read');}}><CheckCheck size={16}/>Mark all as read</button></SectionHeading><div className="notification-location-select"><MapPin size={15}/><span>{activePlace.shortLabel}</span></div>{notificationItems.map(item => <button className={`alert-item alert-${item.color} ${readNotifications[item.id] ? '' : 'unread'}`} key={item.id} onClick={() => {setReadNotifications(current => ({ ...current, [item.id]: true })); navigate(item.destination);}}><span className={`icon-tile ${item.color}`}><Icon icon={item.icon}/></span><span><strong>{item.title}</strong><p>{item.text}</p><small>{item.time}</small></span><ChevronRight size={18}/></button>)}</Card></div>}
    {(page === 'settings' || page === 'profile') && <div className="detail-grid"><Card>{page === 'profile' ? <><div className="profile-heading"><span className="avatar large-avatar">{profileInitials}</span><h2>Profile Details</h2></div><div className="profile-details-list"><div className="stat-row"><span>Name</span><strong>{profileDetails.name}</strong></div><div className="stat-row"><span>Email</span><strong>{profileDetails.email}</strong></div><div className="stat-row"><span>Phone number</span><strong>{profileDetails.phone}</strong></div><div className="stat-row"><span>Height</span><strong>{heightCm} cm</strong></div><div className="stat-row"><span>Current location</span><strong>{activePlace.shortLabel}</strong></div></div></> : <SectionHeading title="Preferences" subtitle="Make AIR feel like home."/>}{page === 'settings' && <div className="setting-row"><span><MapPin size={19}/>Current location</span><span>{areaLabel || (currentCoordinates ? 'Detected' : 'Not detected')}</span></div>}{page === 'settings' && <button className="setting-row setting-button" onClick={() => navigate('monitor')}><span><House size={19}/>Location monitoring</span><ChevronRight size={17}/></button>}<button className="setting-row setting-button" onClick={() => setModal('about')}><span><BookOpen size={19}/>About AIR</span><ChevronRight size={17}/></button>{page === 'settings' && <div className="stat-row"><span>App version</span><span className="muted">v1.0.0</span></div>}{page === 'profile' && <><button className="setting-row setting-button profile-action-button" onClick={() => setModal('update-profile')}><span><User size={19}/>Update profile</span><ChevronRight size={17}/></button><button className="setting-row setting-button profile-action-button logout-menu-button" onClick={() => setModal('logout')}><span><LogOut size={19}/>Log out</span><ChevronRight size={17}/></button></>}</Card></div>}
    {!['login', 'register', 'auth-choice', 'welcome'].includes(page) && <footer><ShieldCheck size={12}/><span>AIR · Predict early. Stay ready. Stay safe.</span><small>{live ? `Live weather & GloFAS river data · AI forecast · updated ${new Date(live.generated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : liveStatusLabel}</small></footer>}</main></div>
    {!['login', 'register', 'auth-choice', 'welcome'].includes(page) && <nav className="mobile-bottom-nav" aria-label="Main navigation">{[{id:'dashboard',icon:Home,label:'Home'},{id:'map',icon:Map,label:'Map'},{id:'alerts',icon:Bell,label:'Alert'},{id:'profile',icon:User,label:'Profile'}].map(n => <button key={n.id} onClick={() => navigate(n.id)} className={page === n.id ? 'active' : ''} aria-current={page === n.id ? 'page' : undefined}><span><Icon icon={n.icon} size={22}/>{n.id === 'alerts' && !allNotificationsRead && notifications && <i/>}</span><span>{n.label}</span></button>)}</nav>}
    {toast && <div className="toast" role="status"><Check size={18}/>{toast}</div>}
    {modal && <div className="modal-backdrop" onClick={() => setModal(null)}><section className="modal" role="dialog" aria-modal="true" aria-label={modal === 'update-profile' ? 'Update profile' : modal === 'profile-change-password' ? 'Change password' : modal === 'logout' ? 'Confirm logout' : 'Information'} onClick={e => e.stopPropagation()}><button className="modal-close icon-button" onClick={() => setModal(null)} aria-label="Close dialog"><X size={20}/></button>{modal === 'update-profile' ? <><h2>Update profile</h2><p className="muted">Edit your profile details.</p><form onSubmit={saveProfile}><label>Name<input name="profile-name" defaultValue={profileDetails.name} autoComplete="off" required maxLength={60}/></label><label>Email<input type="email" name="profile-email" defaultValue={profileDetails.email} autoComplete="off" required maxLength={100}/></label><label>Phone number<input name="profile-phone" defaultValue={profileDetails.phone} autoComplete="off" required maxLength={30}/></label><label>Height (cm)<input type="number" name="height" defaultValue={heightCm} min={100} max={250} step={1} required/></label><button className="setting-row setting-button profile-action-button" type="button" onClick={() => setModal('profile-change-password')}><span><ShieldCheck size={19}/>Change password</span><ChevronRight size={17}/></button><button className="primary-button" type="submit">Save changes</button></form></> : modal === 'profile-change-password' ? <><h2>Change password</h2><DemoPasswordForm defaultIdentifier={profileDetails.email} onSubmit={handleDemoPasswordChange} onCancel={() => setModal('update-profile')} onCancelLabel="Back to Update profile"/></> : modal === 'logout' ? <><span className="icon-tile pale-red"><LogOut size={20}/></span><h2>Log out?</h2><p className="muted">You will return to account choices. Your account remains available on this device.</p><div className="logout-actions"><button className="secondary-button" onClick={() => setModal(null)}>Cancel</button><button className="logout-confirm" onClick={signOut}><LogOut size={16}/>Log out</button></div></> : <><span className="icon-tile blue"><Waves/></span><h2>About AIR</h2><p className="muted">Predict early. Stay ready. Stay safe.</p><p>AIR helps you understand flood risk, view weather forecasts, find shelters, and monitor your home—all in one app.</p><div className="info-box">Flood risk comes from AIR's XGBoost river-flow model running on live Open-Meteo weather and GloFAS river data, combined with BMKG rainfall categories. Shelter navigation uses OpenStreetMap and OSRM; the uploaded Dijkstra scenario is a simulation. Forecasts use your current device location.</div><p className="muted">Version 1.0.0</p></>}</section></div>}

  </div>;
}
function UsersIcon() { return <User size={15}/>; }
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
