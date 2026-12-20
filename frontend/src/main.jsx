import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, Bell, BookOpen, Camera, Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, Cloud, CloudLightning, CloudRain, Droplets, Home, House, LogOut, Map, MapPin, Navigation, RefreshCw, Settings, ShieldCheck, Sun, TriangleAlert, Umbrella, User, Waves, X, Trash2 } from 'lucide-react';
import AppLogo from './AppLogo.jsx';
import WaterLevelPredictor from './WaterLevelPredictor.jsx';
import iphoneStatusIcons from '../../assets/Iphone’s battery.png';
import ShelterNavigation from './EvacuationNavigation.jsx';
import WeatherAtmosphere from './WeatherAtmosphere.jsx';
import { weatherEffects } from './weather-effects.js';
import { useAreaName, useLocationForecast } from './api.js';
import { translateUiText } from './localization.js';
import './mobile.css';
import './pastel.css';
import './home.css';
import './discharge-chart.css';
import './ios.css';

function loadExternalScript(src, isReady) {
  if (isReady()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector(`script[src="${src}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = src;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', () => reject(new Error('Could not load the sign-in provider. Check your internet connection.')), { once: true });
  });
}

function createOAuthNonce() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function requestOAuthNonce() {
  const response = await fetch('/api/auth/nonce', { method: 'POST' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.nonce !== 'string') throw new Error(body.detail || 'Could not start secure sign-in.');
  return body.nonce;
}

const currentLocation = { id: 'current', name: 'Current Location', city: 'Device location', shortLabel: 'Current Location', address: '', primary: false, mapLabels: ['CURRENT AREA', 'GPS LOCATION', 'NEARBY AREA'] };
const demoPhoneNumber = '+62 812-0000-0000';
const defaultProfileDetails = { name: 'Jara Doe', email: 'jara.doe@gmail.com', phone: demoPhoneNumber };
const demoAccountStorageKey = 'air-demo-account';
<<<<<<< HEAD
=======
const demoAccountsStorageKey = 'air-demo-accounts';
const accountPhotosStorageKey = 'air-account-profile-photos';
>>>>>>> 5e1a142 (Initial AIR project commit)
const phoneCountryCodes = [
  { country: 'IDN', code: '+62' }, { country: 'USA', code: '+1' }, { country: 'GBR', code: '+44' },
  { country: 'CAN', code: '+1' }, { country: 'AUS', code: '+61' }, { country: 'NZL', code: '+64' }, { country: 'IRL', code: '+353' }
];
const passwordHashIterations = 120000;
function bytesToHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
function hexToBytes(hex) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) throw new Error('Saved account data is invalid.');
  return Uint8Array.from(hex.match(/.{2}/g), byte => parseInt(byte, 16));
}
<<<<<<< HEAD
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
=======
function getStoredDemoAccounts() {
  const migrateLegacyAccount = () => {
    const savedLegacy = localStorage.getItem(demoAccountStorageKey);
    if (!savedLegacy) return [];
    try {
      const legacy = JSON.parse(savedLegacy);
      if (legacy && legacy.version === 1) {
        localStorage.setItem(demoAccountsStorageKey, JSON.stringify([legacy]));
        localStorage.removeItem(demoAccountStorageKey);
        return [legacy];
      }
    } catch {}
    throw new Error('Saved account data is invalid.');
  };
  const savedAccounts = localStorage.getItem(demoAccountsStorageKey);
  if (!savedAccounts) return migrateLegacyAccount();
  let accounts;
  try { accounts = JSON.parse(savedAccounts); }
  catch { throw new Error('Saved account data is invalid.'); }
  if (!Array.isArray(accounts)) throw new Error('Saved account data is invalid.');
  for (const account of accounts) {
    if (!account || account.version !== 1 || typeof account.email !== 'string' || typeof account.phone !== 'string' || !/^[0-9a-f]{32}$/i.test(account.salt) || !/^[0-9a-f]{64}$/i.test(account.passwordHash)) {
      throw new Error('Saved account data is invalid.');
    }
  }
  return accounts;
}
function getStoredDemoAccount() {
  const accounts = getStoredDemoAccounts();
  if (!accounts.length) return null;
  const activeProfile = (() => {
    try { return JSON.parse(localStorage.getItem('air-profile-details') || '{}'); }
    catch { return {}; }
  })();
  return accounts.find(account => account.email.toLowerCase() === String(activeProfile.email || '').toLowerCase())
    || accounts.find(account => account.phone === String(activeProfile.phone || ''))
    || accounts[0];
>>>>>>> 5e1a142 (Initial AIR project commit)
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
function loadProfilePhoto(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const maxSide = 512;
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) { URL.revokeObjectURL(objectUrl); reject(new Error('Unable to process this image.')); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('Unable to read this image.')); };
    image.src = objectUrl;
  });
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
<<<<<<< HEAD
=======
function getAccountProfilePhoto(email) {
  try {
    const photos = JSON.parse(localStorage.getItem(accountPhotosStorageKey) || '{}');
    return typeof photos[String(email || '').toLowerCase()] === 'string' ? photos[String(email || '').toLowerCase()] : '';
  } catch { return ''; }
}
function setAccountProfilePhoto(email, photo) {
  let photos = {};
  try { photos = JSON.parse(localStorage.getItem(accountPhotosStorageKey) || '{}') || {}; } catch {}
  if (photo) photos[String(email || '').toLowerCase()] = photo;
  else delete photos[String(email || '').toLowerCase()];
  localStorage.setItem(accountPhotosStorageKey, JSON.stringify(photos));
  localStorage.removeItem('air-profile-photo');
}
>>>>>>> 5e1a142 (Initial AIR project commit)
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
function weatherMascotKind({ code, icon, condition, temperature, wind }) {
  const text = `${condition || ''}`.toLowerCase();
  const numericCode = Number(code);
  if (wind != null && Number(wind) >= 25) return 'windy';
  if (temperature != null && Number(temperature) >= 35) return 'heatwave';
  if ([71,73,75,77,85,86].includes(numericCode) || text.includes('snow')) return 'snowy';
  if ([45,48].includes(numericCode) || text.includes('fog')) return 'foggy';
  if ([96].includes(numericCode) || text.includes('hail')) return 'hail';
  if ([95,99].includes(numericCode) || text.includes('thunder')) return 'thunderstorm';
  if ([51,53,55,56,57].includes(numericCode) || text.includes('drizzle')) return 'drizzle';
  if ([61,63,65,66,67,80,81,82].includes(numericCode) || text.includes('rain') || text.includes('shower')) return 'rainy';
  if (numericCode === 2 || text.includes('partly')) return 'partlyCloudy';
  if ([0,1].includes(numericCode) || icon === 'sun' || text.includes('clear')) return 'sunny';
  return 'cloudy';
}
function WeatherMascot({ code, icon, condition, temperature, wind, size = 72, className = '' }) {
  const kind = weatherMascotKind({ code, icon, condition, temperature, wind });
  const fileName = {
    sunny: 'sunny',
    partlyCloudy: 'partlycloudy',
    cloudy: 'cloudy',
    drizzle: 'drizle',
    thunderstorm: 'thunder',
    rainy: 'rainy',
    windy: 'windy',
    snowy: 'snowy',
    foggy: 'foggy',
    hail: 'hail',
    heatwave: 'heatwave',
    tornado: 'tornado'
  }[kind] || 'cloudy';
  return <img className={`weather-mascot mascot-${kind} ${className}`} src={`/weather-mascots/${fileName}.png`} alt="" width={size} height={size} draggable="false"/>;
}
function WeatherIcon({ icon, size = 22, code, condition, temperature, wind }) {
  return <WeatherMascot code={code} icon={icon} condition={condition} temperature={temperature} wind={wind} size={size} className="weather-icon-mascot"/>;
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
function uiLocale() { return localStorage.getItem('air-language') === 'id' ? 'id-ID' : 'en-US'; }
function formatShortDate(isoDate) { return parseLocalDate(isoDate).toLocaleDateString(uiLocale(), { month: 'short', day: 'numeric' }); }
function formatWeekday(isoDate) { return parseLocalDate(isoDate).toLocaleDateString(uiLocale(), { weekday: 'short' }); }
function formatLongDate(date) { return date.toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long' }); }
const riskAdvice = {
  Low: 'No flooding expected right now. Keep an eye on changing weather.',
  Moderate: 'Stay alert: prepare your emergency kit and avoid low-lying roads.',
  High: 'Take precautions now and be ready to move if water levels rise.'
};
function riskLevelFromIndex(index) { return index >= 70 ? 'High' : index >= 40 ? 'Moderate' : 'Low'; }
function riskColor(risk) { return risk === 'Low' ? 'green' : risk === 'Moderate' ? 'amber' : risk === 'High' ? 'pale-red' : 'blue'; }
function floodSummary(risk) { return risk === 'Low' ? 'Safe for now.' : risk === 'Moderate' ? 'Stay alert.' : risk === 'High' ? 'Dangerous conditions. Take shelter.' : 'Flood risk unavailable.'; }
function riverAlert(river, risk) {
  if (!river) return { text: 'River data unavailable.', color: 'blue' };
  if (risk === 'High') return { text: 'Dangerous conditions. Take shelter.', color: 'pale-red' };
  if (risk === 'Moderate' || river.trend === 'Rising') return { text: 'River flow is rising. Stay alert.', color: 'amber' };
  return { text: river.trend === 'Falling' ? 'River flow is falling.' : 'River flow is stable.', color: 'green' };
}
function rainfallAlert(category) {
  const level = (category || '').toLowerCase();
  if (level === 'none') return { text: 'No significant rain.', color: 'green' };
  if (level === 'light') return { text: 'Light rain.', color: 'green' };
  if (level === 'moderate') return { text: 'Moderate rain. Stay alert.', color: 'amber' };
  if (level === 'heavy') return { text: 'Heavy rain. Take shelter.', color: 'pale-red' };
  if (level === 'very heavy' || level === 'extreme') return { text: 'Very heavy rain. Take shelter.', color: 'pale-red' };
  return { text: 'Rain conditions unavailable.', color: 'blue' };
}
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
    <div className="chart-times" aria-label="Choose a forecast day">{points.map((day, index) => <button type="button" key={day.date} onClick={() => setSelectedDate(day.date)} aria-pressed={index === selectedIndex} aria-label={`${index === 0 ? 'Now' : formatWeekday(day.date)}, ${formatShortDate(day.date)}: ${formatFlow(day.discharge)} cubic metres per second`} style={{ left: `${index / (points.length - 1) * 100}%`, transform: index === 0 ? 'none' : index === points.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>{index === 0 ? 'Now' : formatWeekday(day.date)}</button>)}</div></div></div>;
}
function Card({ children, className = '' }) { return <section className={`card ${className}`}>{children}</section>; }
function DemoPasswordForm({ defaultIdentifier, onSubmit, onCancel, onCancelLabel, isIndonesian = false }) {
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const clearError = field => setErrors(current => ({ ...current, [field]: '', ...(field === 'password' ? { confirmPassword: '' } : {}), form: '' }));
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const nextErrors = {};
    if (!String(data.get('reset-identifier')).trim()) nextErrors.identifier = isIndonesian ? 'Masukkan email atau nomor telepon Anda.' : 'Enter your email or phone number.';
    if (String(data.get('new-password')).length < 8) nextErrors.password = isIndonesian ? 'Kata sandi minimal 8 karakter.' : 'Use at least 8 characters.';
    if (!String(data.get('confirm-password'))) nextErrors.confirmPassword = isIndonesian ? 'Masukkan ulang kata sandi baru.' : 'Re-enter your new password.';
    else if (data.get('new-password') !== data.get('confirm-password')) nextErrors.confirmPassword = isIndonesian ? 'Konfirmasi kata sandi tidak cocok.' : 'The passwords do not match.';
    setErrors(nextErrors);
    const fields = { identifier: 'reset-identifier', password: 'new-password', confirmPassword: 'confirm-password' };
    const focusError = values => { const field = Object.keys(fields).find(key => values[key]); if (field) form.elements.namedItem(fields[field])?.focus(); };
    if (Object.keys(nextErrors).length) { focusError(nextErrors); return; }
    setBusy(true);
    try {
      const result = await onSubmit(event);
      if (result) { setErrors(result); focusError(result); }
    } catch {
      setErrors({ form: isIndonesian ? 'Kata sandi belum dapat disimpan. Coba lagi.' : 'Could not save your password. Try again.' });
    } finally { setBusy(false); }
  };
  return <div className="password-change-content">
    <p className="muted">{isIndonesian ? 'Masukkan email atau nomor telepon yang terhubung dengan akun Anda.' : 'Enter the email address or phone number linked to your account.'}</p>
    <form className="password-change-form" noValidate onSubmit={submit}>
<<<<<<< HEAD
      <label>{isIndonesian ? 'Email atau nomor telepon' : 'Email or phone number'}<input type="text" name="reset-identifier" defaultValue={defaultIdentifier} placeholder={isIndonesian ? 'Masukkan email atau nomor telepon' : 'Enter email or phone number'} required autoComplete="off" aria-invalid={Boolean(errors.identifier)} aria-describedby={errors.identifier ? `${formId}-identifier-error` : undefined} onChange={() => clearError('identifier')}/>{errors.identifier && <small className="form-field-error" id={`${formId}-identifier-error`} role="alert">{errors.identifier}</small>}</label>
=======
      <label>{isIndonesian ? 'Email atau nomor telepon' : 'Email or phone number'}<input type="text" name="reset-identifier" defaultValue="" placeholder={isIndonesian ? 'Masukkan email atau nomor telepon' : 'Enter email or phone number'} required autoComplete="off" aria-invalid={Boolean(errors.identifier)} aria-describedby={errors.identifier ? `${formId}-identifier-error` : undefined} onChange={() => clearError('identifier')}/>{errors.identifier && <small className="form-field-error" id={`${formId}-identifier-error`} role="alert">{errors.identifier}</small>}</label>
>>>>>>> 5e1a142 (Initial AIR project commit)
      <label>{isIndonesian ? 'Kata sandi baru' : 'New password'}<input type="password" name="new-password" placeholder={isIndonesian ? 'Minimal 8 karakter' : 'At least 8 characters'} required minLength={8} autoComplete="new-password" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? `${formId}-password-error` : undefined} onChange={() => clearError('password')}/>{errors.password && <small className="form-field-error" id={`${formId}-password-error`} role="alert">{errors.password}</small>}</label>
      <label>{isIndonesian ? 'Konfirmasi kata sandi baru' : 'Confirm new password'}<input type="password" name="confirm-password" placeholder={isIndonesian ? 'Masukkan ulang kata sandi baru' : 'Re-enter new password'} required minLength={8} autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? `${formId}-confirm-error` : undefined} onChange={() => clearError('confirmPassword')}/>{errors.confirmPassword && <small className="form-field-error" id={`${formId}-confirm-error`} role="alert">{errors.confirmPassword}</small>}</label>
      {errors.form && <p className="form-field-error" role="alert">{errors.form}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? (isIndonesian ? 'Menyimpan…' : 'Saving…') : (isIndonesian ? 'Simpan kata sandi baru' : 'Change password')}</button>
    </form>
    <button className="text-button login-back-link" type="button" onClick={onCancel}>{onCancelLabel || (isIndonesian ? 'Kembali ke halaman masuk' : 'Back to Login')}</button>
    <p className="login-demo-note">{isIndonesian ? 'Perubahan kata sandi hanya berlaku di perangkat ini; tidak ada verifikasi yang dikirim.' : 'Password changes apply to this device; no verification is sent.'}</p>
  </div>;
}
function SectionHeading({ title, subtitle, children }) { return <div className="section-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{children}</div>; }
function Toggle({ on, onChange, label }) { return <button type="button" className={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={onChange}><span/></button>; }
function ProfileDropdown({ value, options, label, onChange }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const closeEscape = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [open]);
  const selected = options.find(option => option.value === value) || options[0];
  return <div className="profile-dropdown" ref={root}>
    <button type="button" className="profile-dropdown-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}><span>{selected.label}</span><ChevronDown size={15}/></button>
    {open && <div className="profile-dropdown-menu" role="listbox" aria-label={label}>{options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? 'selected' : ''} key={option.value} onClick={() => { onChange(option.value); setOpen(false); }}><span>{option.label}</span>{option.value === value && <Check size={14}/>}</button>)}</div>}
  </div>;
}
function HomeWeatherArt({ weather, temperature, wind }) {
  return <WeatherMascot code={weather?.code} icon={weather?.icon} condition={weather?.label} temperature={temperature} wind={wind} size={145} className="home-weather-mascot"/>;
}
function App() {
  const [clockNow, setClockNow] = useState(() => Date.now());
  const liveTimeAnchor = useRef(null);
  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const [page, setPage] = useState(() => {
    if (localStorage.getItem('air-onboarding-complete') !== 'true') return 'welcome';
<<<<<<< HEAD
    const savedAccount = localStorage.getItem(demoAccountStorageKey) || localStorage.getItem('air-provider-account');
    return savedAccount && localStorage.getItem('air-demo-session') === 'true' ? 'dashboard' : 'auth-choice';
  });
  const [profileDetails, setProfileDetails] = useState(getStoredProfileDetails);
  const [profilePhoto, setProfilePhoto] = useState(() => localStorage.getItem('air-profile-photo') || '');
=======
    const savedAccount = localStorage.getItem(demoAccountsStorageKey) || localStorage.getItem(demoAccountStorageKey) || localStorage.getItem('air-provider-account');
    return savedAccount && localStorage.getItem('air-demo-session') === 'true' ? 'dashboard' : 'auth-choice';
  });
  const [profileDetails, setProfileDetails] = useState(getStoredProfileDetails);
  const [profilePhoto, setProfilePhoto] = useState(() => getAccountProfilePhoto(getStoredProfileDetails().email));
>>>>>>> 5e1a142 (Initial AIR project commit)
  const [profilePhotoDraft, setProfilePhotoDraft] = useState('');
  const [profilePhotoZoom, setProfilePhotoZoom] = useState(1);
  const [profilePhotoX, setProfilePhotoX] = useState(50);
  const [profilePhotoY, setProfilePhotoY] = useState(0);
  const profilePhotoDrag = useRef(null);
  const profilePhotoInput = useRef(null);
  const [language, setLanguage] = useState(() => localStorage.getItem('air-language') || 'en');
  const [themeMode, setThemeMode] = useState(() => ['default', 'light', 'dark'].includes(localStorage.getItem('air-theme-mode')) ? localStorage.getItem('air-theme-mode') : 'default');
  const isIndonesian = language === 'id';
  const [registerInvalidFields, setRegisterInvalidFields] = useState({});
<<<<<<< HEAD
  const [loginMode, setLoginMode] = useState('signin');
  const [hasDemoAccount, setHasDemoAccount] = useState(() => localStorage.getItem(demoAccountStorageKey) !== null || localStorage.getItem('air-provider-account') !== null);
=======
  useEffect(() => {
    if (page !== 'register') return undefined;
    const form = document.querySelector('.register-card form');
    if (!form) return undefined;
    const phoneInput = form.querySelector('input[name="register-phone"]');
    const passwordInput = form.querySelector('input[name="new-password"]');
    const confirmInput = form.querySelector('input[name="confirm-password"]');
    const cleanups = [];
    const warnPhone = () => {
      setToastError(true);
      setToast(isIndonesian ? 'Nomor telepon maksimal 13 digit. Masukkan nomor dengan benar.' : 'Phone number can contain at most 13 digits. Enter a valid number.');
      window.setTimeout(() => setToast(''), 4500);
    };
    if (phoneInput) {
      phoneInput.minLength = 10;
      phoneInput.maxLength = 13;
      phoneInput.inputMode = 'numeric';
      const handlePhoneInput = () => {
        const digits = phoneInput.value.replace(/\D/g, '');
        if (digits.length > 13) { phoneInput.value = digits.slice(0, 13); warnPhone(); }
        else if (phoneInput.value !== digits) phoneInput.value = digits;
      };
      const handlePhonePaste = event => {
        const digits = (event.clipboardData?.getData('text') || '').replace(/\D/g, '');
        if (digits.length > 13) { event.preventDefault(); warnPhone(); }
      };
      phoneInput.addEventListener('input', handlePhoneInput);
      phoneInput.addEventListener('paste', handlePhonePaste);
      cleanups.push(() => { phoneInput.removeEventListener('input', handlePhoneInput); phoneInput.removeEventListener('paste', handlePhonePaste); });
    }
    const passwordIsValid = value => value.length >= 8 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9\s]/.test(value);
    const updatePasswordHint = () => {
      const hint = passwordInput?.closest('label')?.querySelector('.register-password-hint');
      if (!hint || !passwordInput) return;
      const value = passwordInput.value;
      const requirements = [
        [value.length >= 8, isIndonesian ? 'Minimal 8 karakter' : 'At least 8 characters'],
        [/[A-Z]/.test(value), isIndonesian ? 'Setidaknya satu huruf kapital' : 'At least one uppercase letter'],
        [/[a-z]/.test(value), isIndonesian ? 'Setidaknya satu huruf kecil' : 'At least one lowercase letter'],
        [/\d/.test(value), isIndonesian ? 'Setidaknya satu angka' : 'At least one number'],
        [/[^A-Za-z0-9\s]/.test(value), isIndonesian ? 'Setidaknya satu karakter khusus' : 'At least one special character'],
      ];
      const metCount = requirements.filter(([met]) => met).length;
      hint.className = 'register-password-hint register-password-verification';
      hint.innerHTML = `<span class="register-password-verification-title">${isIndonesian ? 'Verifikasi kata sandi' : 'Password verification'}</span><span class="register-password-progress" aria-hidden="true"><i style="width:${metCount * 20}%"></i></span><span class="register-password-requirements">${requirements.map(([met, text]) => `<span class="${met ? 'is-met' : 'is-unmet'}"><b>${met ? '✓' : '×'}</b>${text}</span>`).join('')}</span>`;
    };
    if (passwordInput) {
      passwordInput.addEventListener('input', updatePasswordHint);
      cleanups.push(() => passwordInput.removeEventListener('input', updatePasswordHint));
      updatePasswordHint();
    }
    return () => cleanups.forEach(cleanup => cleanup());
  }, [page, isIndonesian]);
  useEffect(() => {
    const eyeOpen = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
    const eyeClosed = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A10.9 10.9 0 0 1 12 6c6 0 9.5 6 9.5 6a15 15 0 0 1-2.1 3M6.2 6.8A16 16 0 0 0 2.5 12s3.5 6 9.5 6a9 9 0 0 0 3-.5M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const attach = () => {
      document.querySelectorAll('input[type="password"], input[type="text"][data-password-visibility]').forEach(input => {
        const label = input.closest('label');
        if (!label || label.querySelector('.password-visibility-toggle')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'password-visibility-toggle';
        button.innerHTML = eyeOpen;
        button.setAttribute('aria-label', isIndonesian ? 'Tampilkan kata sandi' : 'Show password');
        const toggle = () => {
          const show = input.type === 'password';
          input.type = show ? 'text' : 'password';
          button.innerHTML = show ? eyeClosed : eyeOpen;
          button.setAttribute('aria-label', show ? (isIndonesian ? 'Sembunyikan kata sandi' : 'Hide password') : (isIndonesian ? 'Tampilkan kata sandi' : 'Show password'));
        };
        button.addEventListener('click', toggle);
        label.appendChild(button);
      });
    };
    attach();
    const observer = new MutationObserver(attach);
    observer.observe(document.querySelector('.app-shell') || document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [page, isIndonesian]);
  const [loginMode, setLoginMode] = useState('signin');
  const [hasDemoAccount, setHasDemoAccount] = useState(() => localStorage.getItem(demoAccountsStorageKey) !== null || localStorage.getItem(demoAccountStorageKey) !== null || localStorage.getItem('air-provider-account') !== null);
>>>>>>> 5e1a142 (Initial AIR project commit)
  const [authProviders, setAuthProviders] = useState(null);
  const [providerBusy, setProviderBusy] = useState(false);
  const googleButtonRef = useRef(null);
  const googleNonceRef = useRef('');
  const appleStateRef = useRef('');
  const providerLoginRef = useRef(null);
  const [loginMessage, setLoginMessage] = useState('');
  useEffect(() => {
    let active = true;
    fetch('/api/auth/providers')
      .then(response => { if (!response.ok) throw new Error('Sign-in configuration unavailable.'); return response.json(); })
      .then(configuration => { if (active) setAuthProviders(configuration); })
      .catch(() => { if (active) setAuthProviders({ googleClientId: '', appleClientId: '', appleRedirectUri: '', unavailable: true }); });
    return () => { active = false; };
  }, []);
  const [currentCoordinates, setCurrentCoordinates] = useState(null);
  const [currentLocationError, setCurrentLocationError] = useState('');
  const [locating, setLocating] = useState(false);
  const locationRequest = useRef(0);
  const autoLocationChecked = useRef(false);
  useEffect(() => {
    document.documentElement.lang = language === 'id' ? 'id' : 'en';
    const root = document.querySelector('.app-shell');
    if (!root) return undefined;
    const textAndLabelAttributes = ['aria-label', 'aria-valuetext', 'alt', 'placeholder', 'title'];
    const translateNode = (node) => {
      if (node.nodeType === 3) {
        if (node.parentElement?.closest('.welcome-screen, .auth-choice-card, .register-card, .login-signin-content, .password-change-content')) return;
        const raw = node.nodeValue;
        const trimmed = raw.trim();
        if (!trimmed) return;
        const translated = translateUiText(trimmed, root.dataset.language || language);
        if (translated !== trimmed) {
          const leading = raw.match(/^\s*/)?.[0] || '';
          const trailing = raw.match(/\s*$/)?.[0] || '';
          node.nodeValue = `${leading}${translated}${trailing}`;
        }
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.closest('.welcome-screen, .auth-choice-card, .register-card, .login-signin-content, .password-change-content')) return;
      textAndLabelAttributes.forEach(attribute => {
        const value = node.getAttribute(attribute);
        if (value == null) return;
        const translated = translateUiText(value, root.dataset.language || language);
        if (translated !== value) node.setAttribute(attribute, translated);
      });
      Array.from(node.childNodes).forEach(translateNode);
    };
    translateNode(root);
    const observer = new MutationObserver(records => {
      records.forEach(record => {
        if (record.type === 'attributes') translateNode(record.target);
        else if (record.type === 'characterData') translateNode(record.target);
        else record.addedNodes.forEach(translateNode);
      });
    });
    observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: textAndLabelAttributes });
    return () => observer.disconnect();
  }, [language, page]);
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
  const [completedGuideSteps, setCompletedGuideSteps] = useState({});
  const [checkedKitItems, setCheckedKitItems] = useState({});
  const [modal, setModal] = useState(null);
<<<<<<< HEAD
  const [readNotifications, setReadNotifications] = useState({});
=======
  const [readNotifications, setReadNotifications] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('air-read-notifications') || '{}');
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    }
    catch { return {}; }
  });
  const [notificationOrigin, setNotificationOrigin] = useState(false);
>>>>>>> 5e1a142 (Initial AIR project commit)
  const [notifications, setNotifications] = useState(() => localStorage.getItem('air-notifications') !== 'false');
  const [period, setPeriod] = useState('Weekly');
  const [toast, setToast] = useState('');
  const [toastError, setToastError] = useState(false);
  const [loginFieldsInvalid, setLoginFieldsInvalid] = useState({ identifier: false, password: false });
  const displayName = profileDetails.name.trim() || defaultProfileDetails.name;
  const firstName = displayName.split(/\s+/)[0];
  const greetingName = firstName.replace(/(^|[\s'-])(\p{L})/gu, (_, boundary, letter) => boundary + letter.toLocaleUpperCase(language === 'id' ? 'id-ID' : 'en-US'));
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
    code: day.weather.code,
    group: day.weather.group,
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
        bars.push({ label: chunk[0].time.slice(11, 16), value: Math.min(100, (rain / 30) * 100), valueLabel: `${rain.toFixed(1)} mm`, title: `${rain.toFixed(1)} mm rain` });
      }
      periodDays = dailyHistory.slice(-1);
      return { bars, unit: 'Rain per 3 hours (100% = 30 mm)', rainTotal: pastHours.reduce((sum, hour) => sum + (hour.precipitation || 0), 0), rainNote: 'Past 24 hours', periodDays };
    }
    if (period === 'Weekly') {
      periodDays = dailyHistory.slice(-7);
      bars = periodDays.map(day => ({ label: formatWeekday(day.date), value: day.risk_index, valueLabel: `${day.risk_index}`, title: `Risk index ${day.risk_index} · ${day.precipitation_sum} mm` }));
    } else {
      periodDays = dailyHistory.slice(-42);
      bars = [];
      for (let i = 0; i < periodDays.length; i += 7) {
        const week = periodDays.slice(i, i + 7);
        const highest = Math.max(...week.map(day => day.risk_index));
        bars.push({ label: formatShortDate(week[0].date), value: highest, valueLabel: `${highest}`, title: `Highest risk index that week` });
      }
    }
    return { bars, unit: 'Daily flood risk index (0–100)', rainTotal: periodDays.reduce((sum, day) => sum + (day.precipitation_sum || 0), 0), rainNote: `Past ${periodDays.length} days`, periodDays };
  })();
  const reportPeak = reportData?.periodDays.filter(day => day.discharge != null).reduce((best, day) => (!best || day.discharge > best.discharge ? day : best), null);
  const reportAverageRisk = reportData?.periodDays.length ? riskLevelFromIndex(reportData.periodDays.reduce((sum, day) => sum + day.risk_index, 0) / reportData.periodDays.length) : '—';
  const liveLocalTime = live?.location?.local_time;
  if (liveLocalTime && liveTimeAnchor.current?.source !== liveLocalTime) liveTimeAnchor.current = { source: liveLocalTime, timestamp: clockNow };
  const localNow = liveLocalTime ? new Date(Date.parse(liveLocalTime) + Math.max(0, clockNow - (liveTimeAnchor.current?.timestamp ?? clockNow))) : new Date(clockNow);
  const isNight = localNow.getHours() >= 19 || localNow.getHours() < 6;
  const activeTheme = themeMode === 'default' ? (isNight ? 'dark' : 'light') : themeMode;
  const todayLabel = formatLongDate(localNow);
  const riverStatus = riverAlert(river, currentFloodRisk);
  const rainStatus = rainfallAlert(live?.current?.rain_category);
  const notificationItems = live ? [
    { id: 'flood-warning', title: `Flood risk · ${activePlace.name}`, text: `${activeWeather.label} at ${activePlace.name}. Flood risk is ${currentFloodRisk.toLowerCase()} now${upcomingFloodRisk !== currentFloodRisk ? ` and may become ${upcomingFloodRisk.toLowerCase()} within 3 hours` : ''}; tomorrow: ${tomorrowFloodRisk.toLowerCase()}.`, time: 'Live', icon: currentFloodRisk === 'Low' ? ShieldCheck : TriangleAlert, color: riskColor(currentFloodRisk), destination: 'forecast' },
    { id: 'water-level', title: `River flow · ${activePlace.name}`, text: riverStatus.text, time: 'Live', icon: Waves, color: riverStatus.color, destination: 'forecast' },
    { id: 'home-status', title: `Rainfall · ${activePlace.name}`, text: rainStatus.text, time: 'Live', icon: rainStatus.color === 'green' ? ShieldCheck : rainStatus.color === 'blue' ? CloudRain : TriangleAlert, color: rainStatus.color, destination: 'monitor' }
  ] : [];
  if (notificationItems[0]) notificationItems[0].text = floodSummary(currentFloodRisk);
  const allNotificationsRead = notificationItems.every(item => readNotifications[item.id]);
  const completedKitItemCount = emergencyKitItems.filter(item => checkedKitItems[item.id]).length;
  const allKitItemsReady = completedKitItemCount === emergencyKitItems.length;
<<<<<<< HEAD
  const navigate = (id) => { setPage(id); document.querySelector('.main-shell')?.scrollTo({ top: 0, behavior: 'instant' }); };
=======
  const navigate = (id) => {
    if (id === 'alerts') setNotificationOrigin(false);
    setPage(id);
    document.querySelector('.main-shell')?.scrollTo({ top: 0, behavior: 'instant' });
  };
>>>>>>> 5e1a142 (Initial AIR project commit)
  const notify = (message) => { setToastError(false); setToast(message); window.setTimeout(() => setToast(''), 3500); };
  const handleProfilePhotoChange = async (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { notify(isIndonesian ? 'Pilih berkas gambar.' : 'Please choose an image file.'); return; }
    if (file.size > 12 * 1024 * 1024) { notify(isIndonesian ? 'Ukuran foto maksimal 12 MB.' : 'Profile photos must be 12 MB or smaller.'); return; }
    try {
      const photo = await loadProfilePhoto(file);
      setProfilePhotoDraft(photo);
      setProfilePhotoZoom(1);
      setProfilePhotoX(0);
      setProfilePhotoY(0);
      setModal('profile-photo');
    } catch (error) {
      notify(error instanceof Error ? error.message : (isIndonesian ? 'Foto tidak dapat dibuka.' : 'Could not open this photo.'));
    }
  };
  const saveProfilePhotoCrop = async () => {
    if (!profilePhotoDraft) return;
    const image = new Image();
    image.onload = () => {
      const side = 512;
      const canvas = document.createElement('canvas');
      canvas.width = side; canvas.height = side;
      const context = canvas.getContext('2d');
      if (!context) { notify(isIndonesian ? 'Foto tidak dapat diproses.' : 'Could not process this photo.'); return; }
      const baseScale = Math.max(side / image.naturalWidth, side / image.naturalHeight) * profilePhotoZoom;
      const width = image.naturalWidth * baseScale;
      const height = image.naturalHeight * baseScale;
      const previewToCanvas = side / 190;
      const x = (side - width) / 2 + profilePhotoX * previewToCanvas;
      const y = (side - height) / 2 + profilePhotoY * previewToCanvas;
      context.drawImage(image, x, y, width, height);
      const photo = canvas.toDataURL('image/jpeg', 0.84);
      try {
<<<<<<< HEAD
        localStorage.setItem('air-profile-photo', photo);
=======
        setAccountProfilePhoto(profileDetails.email, photo);
>>>>>>> 5e1a142 (Initial AIR project commit)
        setProfilePhoto(photo);
        setProfilePhotoDraft('');
        setModal(null);
        notify(isIndonesian ? 'Foto profil diperbarui.' : 'Profile photo updated.');
      } catch { notify(isIndonesian ? 'Penyimpanan penuh. Coba foto yang lebih kecil.' : 'Storage is full. Try a smaller photo.'); }
    };
    image.onerror = () => notify(isIndonesian ? 'Foto tidak dapat dibuka.' : 'Could not open this photo.');
    image.src = profilePhotoDraft;
  };
  const startProfilePhotoDrag = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    profilePhotoDrag.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: profilePhotoX, y: profilePhotoY };
  };
  const moveProfilePhotoDrag = (event) => {
    const drag = profilePhotoDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setProfilePhotoX(Math.max(-95, Math.min(95, drag.x + event.clientX - drag.clientX)));
    setProfilePhotoY(Math.max(-95, Math.min(95, drag.y + event.clientY - drag.clientY)));
  };
  const stopProfilePhotoDrag = () => { profilePhotoDrag.current = null; };
  const removeProfilePhoto = () => {
<<<<<<< HEAD
    localStorage.removeItem('air-profile-photo');
=======
    setAccountProfilePhoto(profileDetails.email, '');
>>>>>>> 5e1a142 (Initial AIR project commit)
    setProfilePhoto('');
    setModal(null);
    notify(isIndonesian ? 'Foto profil dihapus.' : 'Profile photo removed.');
  };
  const notifyLoginError = (message) => { setLoginFieldsInvalid({ identifier: true, password: true }); setToastError(true); setToast(message); window.setTimeout(() => setToast(''), 4500); };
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
    if (Object.values(next).some(value => !value)) {
      notify('Please complete every profile field.');
      return;
    }
    try {
<<<<<<< HEAD
      const account = getStoredDemoAccount();
      if (account) {
        account.email = next.email;
        account.phone = next.phone;
        localStorage.setItem(demoAccountStorageKey, JSON.stringify(account));
=======
      const accounts = getStoredDemoAccounts();
      const profile = (() => { try { return JSON.parse(localStorage.getItem('air-profile-details') || '{}'); } catch { return {}; } })();
      const accountIndex = accounts.findIndex(account => account.email.toLowerCase() === String(profile.email || '').toLowerCase());
      if (accountIndex >= 0) {
        accounts[accountIndex] = { ...accounts[accountIndex], name: next.name, email: next.email, phone: next.phone };
        localStorage.setItem(demoAccountsStorageKey, JSON.stringify(accounts));
>>>>>>> 5e1a142 (Initial AIR project commit)
      }
      localStorage.setItem('air-profile-details', JSON.stringify(next));
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save profile changes.');
      return;
    }
    setProfileDetails(next);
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
    localStorage.removeItem('air-provider-account');
    setLoginMode('signin');
    setLoginMessage('');
    setPage('auth-choice');
  };
  const handleDemoLogin = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
<<<<<<< HEAD
      const account = getStoredDemoAccount();
      if (!account) {
        notifyLoginError('Login failed. No account was found on this device. Select Register to create one.');
        return;
      }
      if (!demoIdentifierMatches(account, String(formData.get('demo-identifier')))) {
        notifyLoginError('Login failed. The email address or phone number was not found.');
        return;
      }
      const submittedHash = await deriveDemoPasswordHash(String(formData.get('demo-password')), account.salt);
      if (submittedHash !== account.passwordHash) {
        notifyLoginError('Login failed. The password is incorrect.');
        return;
      }
      localStorage.setItem('air-demo-session', 'true');
=======
      const identifier = String(formData.get('demo-identifier'));
      const challengeResponse = await fetch('/api/auth/demo/challenge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier }) });
      if (!challengeResponse.ok) throw new Error('Login failed. The email address or phone number was not found.');
      const { salt } = await challengeResponse.json();
      const submittedHash = await deriveDemoPasswordHash(String(formData.get('demo-password')), salt);
      const loginResponse = await fetch('/api/auth/demo/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, passwordHash: submittedHash }) });
      if (!loginResponse.ok) throw new Error('Login failed. The password is incorrect.');
      const { user } = await loginResponse.json();
      const activeProfile = { name: user.name || 'AIR User', email: user.email, phone: user.phone };
      localStorage.setItem('air-demo-session', 'true');
      localStorage.setItem('air-profile-details', JSON.stringify(activeProfile));
      setProfileDetails(activeProfile);
      setProfilePhoto(getAccountProfilePhoto(activeProfile.email));
>>>>>>> 5e1a142 (Initial AIR project commit)
      navigate('dashboard');
      notify('Login successful');
    } catch (error) {
      notifyLoginError(error instanceof Error ? `Login failed. ${error.message}` : 'Login failed. Unable to verify this account.');
    }
  };
  const handleRegister = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const next = {
      name: String(formData.get('register-name')).trim(),
      email: String(formData.get('register-email')).trim(),
      phone: `${String(formData.get('register-country-code'))}${String(formData.get('register-phone')).replace(/\D/g, '').replace(/^0+/, '')}`
    };
    const phoneDigits = String(formData.get('register-phone')).replace(/\D/g, '').replace(/^0+/, '');
    const newPassword = String(formData.get('new-password'));
    const confirmPassword = String(formData.get('confirm-password'));
    const passwordIsValid = newPassword.length >= 8
      && /[a-z]/.test(newPassword)
      && /[A-Z]/.test(newPassword)
      && /\d/.test(newPassword)
      && /[^A-Za-z0-9\s]/.test(newPassword);
    const invalidFields = {
      name: !next.name,
      email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email),
<<<<<<< HEAD
      phone: !phoneDigits,
=======
      phone: phoneDigits.length < 10 || phoneDigits.length > 13,
>>>>>>> 5e1a142 (Initial AIR project commit)
      password: !passwordIsValid,
      confirmPassword: newPassword !== confirmPassword
    };
    setRegisterInvalidFields(invalidFields);
    const firstInvalid = Object.keys(invalidFields).find(field => invalidFields[field]);
    if (firstInvalid) {
      const messages = isIndonesian
<<<<<<< HEAD
        ? { name: 'Nama lengkap harus diisi.', email: 'Format email tidak sesuai. Periksa kembali alamat email Anda.', phone: 'Nomor telepon harus diisi.', password: 'Kata sandi harus memenuhi semua persyaratan.', confirmPassword: 'Konfirmasi kata sandi tidak cocok.' }
        : { name: 'Please enter your full name.', email: 'The email address is invalid. Please check and try again.', phone: 'Please enter your phone number.', password: 'Password must meet all the requirements.', confirmPassword: 'The passwords do not match.' };
=======
        ? { name: 'Nama lengkap harus diisi.', email: 'Format email tidak sesuai. Periksa kembali alamat email Anda.', phone: 'Nomor telepon harus terdiri dari 10–13 digit.', password: 'Kata sandi harus memenuhi semua persyaratan.', confirmPassword: 'Konfirmasi kata sandi tidak cocok.' }
        : { name: 'Please enter your full name.', email: 'The email address is invalid. Please check and try again.', phone: 'Phone number must contain 10–13 digits.', password: 'Password must meet all the requirements.', confirmPassword: 'The passwords do not match.' };
>>>>>>> 5e1a142 (Initial AIR project commit)
      setToastError(true);
      setToast(messages[firstInvalid]);
      window.setTimeout(() => setToast(''), 4500);
      return;
    }
    try {
<<<<<<< HEAD
      const existingAccount = getStoredDemoAccount();
      if (existingAccount) {
        const emailAlreadyRegistered = next.email.toLowerCase() === existingAccount.email.toLowerCase();
        if (emailAlreadyRegistered) setRegisterInvalidFields(current => ({ ...current, email: true }));
        setToastError(true);
        setToast(isIndonesian
          ? emailAlreadyRegistered ? 'Email ini sudah terdaftar. Silakan login, bukan registrasi.' : 'Akun sudah terdaftar di perangkat ini. Silakan login.'
          : emailAlreadyRegistered ? 'This email is already registered. Please log in instead of registering.' : 'An account is already registered on this device. Please log in.');
        window.setTimeout(() => setToast(''), 4500);
        return;
      }
      const salt = createDemoPasswordSalt();
      const passwordHash = await deriveDemoPasswordHash(newPassword, salt);
      localStorage.setItem(demoAccountStorageKey, JSON.stringify({ version: 1, email: next.email, phone: next.phone, salt, passwordHash }));
      localStorage.setItem('air-profile-details', JSON.stringify(next));
      localStorage.setItem('air-onboarding-complete', 'true');
      localStorage.setItem('air-demo-session', 'true');
      setProfileDetails(next);
=======
      const existingAccounts = getStoredDemoAccounts();
      if (existingAccounts.length) {
        setToastError(true);
        setToast(isIndonesian ? 'Perangkat ini sudah memiliki akun. Satu perangkat hanya dapat memiliki satu akun.' : 'This device already has an account. One device can have only one account.');
        window.setTimeout(() => setToast(''), 4500);
        return;
      }
      const duplicateAccount = existingAccounts.find(account => account.email.toLowerCase() === next.email.toLowerCase() || account.phone === next.phone);
      if (duplicateAccount) {
          if (duplicateAccount.email.toLowerCase() === next.email.toLowerCase()) setRegisterInvalidFields(current => ({ ...current, email: true }));
          if (duplicateAccount.phone === next.phone) setRegisterInvalidFields(current => ({ ...current, phone: true }));
          setToastError(true);
          setToast(isIndonesian
            ? 'Email atau nomor telepon ini sudah terdaftar. Silakan login, bukan registrasi.'
            : 'This email address or phone number is already registered. Please log in instead of registering.');
          window.setTimeout(() => setToast(''), 4500);
          return;
      }
      const salt = createDemoPasswordSalt();
      const passwordHash = await deriveDemoPasswordHash(newPassword, salt);
      const serverResponse = await fetch('/api/auth/demo/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...next, salt, passwordHash }) });
      if (!serverResponse.ok) {
        const data = await serverResponse.json().catch(() => ({}));
        throw new Error(serverResponse.status === 409 ? (isIndonesian ? 'Email atau nomor telepon sudah terdaftar pada perangkat lain atau akun lain.' : 'Email or phone number is already registered on another device or account.') : (data.detail || 'Unable to register this account.'));
      }
      localStorage.setItem(demoAccountsStorageKey, JSON.stringify([...existingAccounts, { version: 1, name: next.name, email: next.email, phone: next.phone, salt, passwordHash }]));
      localStorage.setItem('air-profile-details', JSON.stringify(next));
      setAccountProfilePhoto(next.email, '');
      localStorage.setItem('air-onboarding-complete', 'true');
      localStorage.setItem('air-demo-session', 'true');
      setProfileDetails(next);
      setProfilePhoto('');
>>>>>>> 5e1a142 (Initial AIR project commit)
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
    try {
<<<<<<< HEAD
      const account = getStoredDemoAccount();
      if (!account) {
        return { identifier: isIndonesian ? 'Akun tidak ditemukan di perangkat ini. Daftar terlebih dahulu.' : 'No account was found on this device. Register first.' };
      }
      if (!demoIdentifierMatches(account, identifier)) {
=======
      const accounts = getStoredDemoAccounts();
      if (!accounts.length) {
        return { identifier: isIndonesian ? 'Akun tidak ditemukan di perangkat ini. Daftar terlebih dahulu.' : 'No account was found on this device. Register first.' };
      }
      const account = accounts.find(item => demoIdentifierMatches(item, identifier));
      if (!account) {
>>>>>>> 5e1a142 (Initial AIR project commit)
        return { identifier: isIndonesian ? 'Gunakan email atau nomor telepon yang terhubung dengan akun Anda.' : 'Enter the email address or phone number linked to your account.' };
      }
      const salt = createDemoPasswordSalt();
      account.salt = salt;
      account.passwordHash = await deriveDemoPasswordHash(newPassword, salt);
<<<<<<< HEAD
      localStorage.setItem(demoAccountStorageKey, JSON.stringify(account));
=======
      const serverResponse = await fetch('/api/auth/demo/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, salt, passwordHash: account.passwordHash }) });
      if (!serverResponse.ok) throw new Error(isIndonesian ? 'Kata sandi akun tidak dapat diperbarui.' : 'Unable to update account password.');
      const accountIndex = accounts.findIndex(item => item.email.toLowerCase() === account.email.toLowerCase());
      if (accountIndex >= 0) accounts[accountIndex] = account;
      localStorage.setItem(demoAccountsStorageKey, JSON.stringify(accounts));
>>>>>>> 5e1a142 (Initial AIR project commit)
      if (modal === 'profile-change-password') {
        setModal('update-profile');
        notify('Password updated');
      } else {
        setLoginMode('signin');
        setLoginMessage('Password updated. Sign in with your new password.');
      }
    } catch (error) {
      return { form: error instanceof Error ? error.message : (isIndonesian ? 'Kata sandi belum dapat diubah.' : 'Unable to change the password.') };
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
  const completeProviderLogin = async (provider, credential, nonce, name = '') => {
    setProviderBusy(true);
    try {
      const response = await fetch(`/api/auth/${provider}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, nonce, name }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.detail || 'Sign-in could not be verified. Please try again.');
      const user = body.user;
      const next = { name: user.name || user.email.split('@')[0], email: user.email, phone: '' };
      localStorage.setItem('air-profile-details', JSON.stringify(next));
      localStorage.setItem('air-provider-account', JSON.stringify({ provider: user.provider, subject: user.subject, email: user.email }));
      localStorage.setItem('air-demo-session', 'true');
      localStorage.setItem('air-onboarding-complete', 'true');
      if (user.picture) localStorage.setItem('air-profile-photo', user.picture);
      else localStorage.removeItem('air-profile-photo');
      setProfileDetails(next);
      setProfilePhoto(user.picture || '');
      setHasDemoAccount(true);
      setPage('dashboard');
      notify(isIndonesian ? `Berhasil masuk dengan ${provider === 'google' ? 'Google' : 'Apple'}.` : `Signed in with ${provider === 'google' ? 'Google' : 'Apple'}.`);
    } catch (error) {
      setToastError(true);
      setToast(error instanceof Error ? error.message : 'Sign-in failed. Please try again.');
      window.setTimeout(() => setToast(''), 5000);
    } finally {
      setProviderBusy(false);
    }
  };
  providerLoginRef.current = completeProviderLogin;
  useEffect(() => {
    if (page !== 'auth-choice' || !authProviders?.googleClientId || !googleButtonRef.current) return undefined;
    let active = true;
    Promise.all([
      loadExternalScript('https://accounts.google.com/gsi/client', () => Boolean(window.google?.accounts?.id)),
      requestOAuthNonce(),
    ])
      .then(([, nonce]) => {
        if (!active || !googleButtonRef.current) return;
        googleNonceRef.current = nonce;
        window.google.accounts.id.initialize({
          client_id: authProviders.googleClientId,
          nonce,
          callback: response => {
            if (response.credential) providerLoginRef.current?.('google', response.credential, googleNonceRef.current);
          },
        });
        const host = googleButtonRef.current;
        host.replaceChildren();
        window.google.accounts.id.renderButton(host, {
          type: 'standard', text: 'signin_with', theme: activeTheme === 'dark' ? 'filled_black' : 'outline',
          shape: 'rectangular', size: 'large', locale: isIndonesian ? 'id' : 'en',
          width: Math.max(120, Math.floor(host.getBoundingClientRect().width)),
        });
      })
      .catch(error => {
        if (active) {
          setToastError(true);
          setToast(error.message);
          window.setTimeout(() => setToast(''), 4500);
        }
      });
    return () => { active = false; };
  }, [page, authProviders?.googleClientId, activeTheme, isIndonesian]);
  const showProviderSetup = provider => {
    setToastError(true);
    const message = authProviders?.unavailable
      ? (isIndonesian ? 'Tidak dapat memuat konfigurasi login. Pastikan backend berjalan.' : 'Cannot load sign-in settings. Make sure the backend is running.')
      : provider === 'Google'
        ? 'Google sign-in needs AIR_GOOGLE_CLIENT_ID on the backend.'
        : 'Apple sign-in needs AIR_APPLE_CLIENT_ID and a registered HTTPS domain.';
    setToast(message);
    window.setTimeout(() => setToast(''), 5000);
  };
  const handleAppleLogin = async () => {
    if (!authProviders?.appleClientId || !authProviders?.appleRedirectUri) { showProviderSetup('Apple'); return; }
    setProviderBusy(true);
    try {
      await loadExternalScript('https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js', () => Boolean(window.AppleID?.auth));
      const state = createOAuthNonce();
      const nonce = await requestOAuthNonce();
      appleStateRef.current = state;
      window.AppleID.auth.init({
        clientId: authProviders.appleClientId,
        scope: 'name email',
        redirectURI: authProviders.appleRedirectUri,
        state,
        nonce,
        usePopup: true,
      });
      const result = await window.AppleID.auth.signIn();
      if (result.authorization?.state !== appleStateRef.current) throw new Error('Apple sign-in state could not be verified. Please try again.');
      const name = [result.user?.name?.firstName, result.user?.name?.lastName].filter(Boolean).join(' ');
      await completeProviderLogin('apple', result.authorization?.id_token, nonce, name);
    } catch (error) {
      if (error?.error !== 'user_cancelled_authorize') {
        setToastError(true);
        setToast(error instanceof Error ? error.message : 'Apple sign-in failed. Please try again.');
        window.setTimeout(() => setToast(''), 5000);
      }
      setProviderBusy(false);
    }
  };
  const completeOnboarding = () => {
    localStorage.setItem('air-onboarding-complete', 'true');
    setPage('auth-choice');
  };
  const pageNames = { dashboard: 'Overview', forecast: 'Flood Forecast', weekly: '7-Day Forecast', map: isIndonesian ? 'Evakuasi' : 'Evacuation', monitor: 'Location Monitor', report: 'Flood report', settings: 'Settings', profile: 'My profile', tips: 'Emergency Guide', alerts: 'Notifications', login: 'Login', register: 'Register', 'auth-choice': 'Welcome to AIR' };
  const toggleGuideStep = (id) => setCompletedGuideSteps(current => ({ ...current, [id]: !current[id] }));
  const toggleKitItem = (id) => setCheckedKitItems(current => ({ ...current, [id]: !current[id] }));
  const atmosphere = weatherEffects(live?.current);
  const rainIntensity = atmosphere.rain;
  return <div className="app-shell" data-theme={activeTheme} data-rain={rainIntensity} data-language={language} data-page={page}>
    <div className="phone-status" aria-hidden="true"><span>{new Date(clockNow).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span><i className="phone-island"/><div><svg className="iphone-status-icons" width="72" height="14" viewBox="150 178 407 74" focusable="false"><image href={iphoneStatusIcons} width="736" height="414"/></svg></div></div>
    <div className="main-shell">
      {page !== 'welcome' && <header className="topbar">
<<<<<<< HEAD
        {['auth-choice', 'login', 'register'].includes(page) && <button className="icon-button auth-topbar-back" type="button" onClick={() => navigate(page === 'auth-choice' ? 'welcome' : 'auth-choice')} aria-label={isIndonesian ? 'Kembali' : 'Back'}><span className="arrow-cue"><ChevronLeft size={23}/></span></button>}{page === 'dashboard' ? <a className="air-brand" href="#" onClick={e => {e.preventDefault(); navigate('dashboard');}}><AppLogo/></a> : ['auth-choice', 'login', 'register'].includes(page) ? <div className="air-brand"><AppLogo/></div> : <><button className="icon-button back-button" onClick={() => navigate('dashboard')} aria-label="Back to Home"><span className="arrow-cue"><ChevronLeft size={22}/></span></button><h1>{pageNames[page]}</h1></>}
        <div className="header-actions">{!['profile', 'auth-choice', 'login', 'register'].includes(page) && <button className="icon-button header-action" onClick={() => navigate(page === 'monitor' ? 'settings' : 'alerts')} aria-label={page === 'monitor' ? 'Settings' : 'Notifications'}>{page === 'monitor' ? <Settings size={21}/> : <Bell size={21}/>}</button>}{page === 'dashboard' && <button className="avatar header-avatar" onClick={() => navigate('profile')} aria-label="Open profile">{profilePhoto ? <img src={profilePhoto} alt=""/> : profileInitials}</button>}</div>
      </header>}
      <main className={page === 'dashboard' ? 'home-page' : page === 'welcome' ? 'welcome-page' : 'inner-page'}>
      {page === 'welcome' && <section className="welcome-screen"><div className="welcome-brand"><AppLogo/></div><p className="welcome-subtitle">{isIndonesian ? 'Teman cuaca kecilmu' : 'Your little weather companion'}</p><div className="mascot-scene"><span className="scene-cloud cloud-one"/><span className="scene-cloud cloud-two"/><img className="welcome-mascot" src="/floodwise-cloud-mascot.png" alt={isIndonesian ? 'Awan kecil ceria memakai jas hujan kuning dan membawa payung biru' : 'A happy little cloud wearing a yellow raincoat and carrying a blue umbrella'}/><span className="scene-spark spark-one">✦</span><span className="scene-spark spark-two">✧</span></div><span className="welcome-eyebrow"><ShieldCheck size={14}/>{isIndonesian ? 'Sedikit persiapan. Lebih aman.' : 'A little prepared. A lot safer.'}</span><h1>{isIndonesian ? <>Siap hadapi hujan,<br/><span>hati lebih tenang.</span></> : <>Rainy days,<br/><span>ready hearts.</span></>}</h1><p className="welcome-copy">{isIndonesian ? <>Peringatan dini sebelum hujan.<br/>Kenali risiko, temukan jalan, tetap aman.</> : <>A friendly heads-up before the rain.<br/>Know your risk, find your way, stay safe.</>}</p><div className="welcome-language-options" role="group" aria-label={isIndonesian ? 'Pilih bahasa' : 'Choose language'}><button type="button" className={'welcome-language-option' + (language === 'id' ? ' selected' : '')} aria-pressed={language === 'id'} onClick={() => { setLanguage('id'); localStorage.setItem('air-language', 'id'); }}><span className="language-flag-frame"><svg className="language-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="8" fill="#E31B23"/><rect y="8" width="24" height="8" fill="#fff"/></svg></span>Indonesia</button><button type="button" className={'welcome-language-option' + (language === 'en' ? ' selected' : '')} aria-pressed={language === 'en'} onClick={() => { setLanguage('en'); localStorage.setItem('air-language', 'en'); }}><span className="language-flag-frame"><svg className="language-flag language-flag-uk" viewBox="0 0 60 30" aria-hidden="true"><rect width="60" height="30" fill="#012169"/><path d="M0 0 60 30M60 0 0 30" stroke="#fff" stroke-width="6"/><path d="M0 0 60 30M60 0 0 30" stroke="#C8102E" stroke-width="2.5"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#C8102E" stroke-width="6"/></svg></span>English</button></div><button className="primary-button" onClick={completeOnboarding}>{isIndonesian ? 'Selanjutnya' : 'Next'} <span className="arrow-cue"><ChevronRight size={19}/></span></button><p className="welcome-footnote">{isIndonesian ? 'Kecerdasan Buatan untuk Kesiapsiagaan' : 'Artificial Intelligence for Readiness'}</p></section>}
=======
        {['auth-choice', 'login', 'register'].includes(page) && <button className="icon-button auth-topbar-back" type="button" onClick={() => navigate(page === 'auth-choice' ? 'welcome' : 'auth-choice')} aria-label={isIndonesian ? 'Kembali' : 'Back'}><span className="arrow-cue"><ChevronLeft size={23}/></span></button>}{page === 'dashboard' ? <a className="air-brand" href="#" onClick={e => {e.preventDefault(); navigate('dashboard');}}><AppLogo theme={activeTheme}/></a> : ['auth-choice', 'login', 'register'].includes(page) ? <div className="air-brand"><AppLogo theme={activeTheme}/></div> : <><button className="icon-button back-button" onClick={() => { if (notificationOrigin) { setNotificationOrigin(false); navigate('alerts'); } else navigate('dashboard'); }} aria-label={notificationOrigin ? 'Back to Notifications' : 'Back to Home'}><span className="arrow-cue"><ChevronLeft size={22}/></span></button><h1>{pageNames[page]}</h1></>}
        <div className="header-actions">{!['alerts', 'auth-choice', 'login', 'register'].includes(page) && <button className="icon-button header-action" onClick={() => navigate('alerts')} aria-label="Notifications"><Bell size={21}/></button>}{!['profile', 'auth-choice', 'login', 'register'].includes(page) && <button className="avatar header-avatar" onClick={() => navigate('profile')} aria-label="Open profile">{profilePhoto ? <img src={profilePhoto} alt=""/> : profileInitials}</button>}</div>
      </header>}
      <main className={page === 'dashboard' ? 'home-page' : page === 'welcome' ? 'welcome-page' : 'inner-page'}>
      {page === 'welcome' && <section className="welcome-screen"><div className="welcome-brand"><AppLogo theme={activeTheme}/></div><p className="welcome-subtitle">{isIndonesian ? 'Teman cuaca kecilmu' : 'Your little weather companion'}</p><div className="mascot-scene"><span className="scene-cloud cloud-one"/><span className="scene-cloud cloud-two"/><img className="welcome-mascot" src="/floodwise-cloud-mascot.png" alt={isIndonesian ? 'Awan kecil ceria memakai jas hujan kuning dan membawa payung biru' : 'A happy little cloud wearing a yellow raincoat and carrying a blue umbrella'}/><span className="scene-spark spark-one">✦</span><span className="scene-spark spark-two">✧</span></div><span className="welcome-eyebrow"><ShieldCheck size={14}/>{isIndonesian ? 'Sedikit persiapan. Lebih aman.' : 'A little prepared. A lot safer.'}</span><h1>{isIndonesian ? <>Siap hadapi hujan,<br/><span>hati lebih tenang.</span></> : <>Rainy days,<br/><span>ready hearts.</span></>}</h1><p className="welcome-copy">{isIndonesian ? <>Peringatan dini sebelum hujan.<br/>Kenali risiko, temukan jalan, tetap aman.</> : <>A friendly heads-up before the rain.<br/>Know your risk, find your way, stay safe.</>}</p><div className="welcome-language-options" role="group" aria-label={isIndonesian ? 'Pilih bahasa' : 'Choose language'}><button type="button" className={'welcome-language-option' + (language === 'id' ? ' selected' : '')} aria-pressed={language === 'id'} onClick={() => { setLanguage('id'); localStorage.setItem('air-language', 'id'); }}><span className="language-flag-frame"><svg className="language-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="8" fill="#E31B23"/><rect y="8" width="24" height="8" fill="#fff"/></svg></span>Indonesia</button><button type="button" className={'welcome-language-option' + (language === 'en' ? ' selected' : '')} aria-pressed={language === 'en'} onClick={() => { setLanguage('en'); localStorage.setItem('air-language', 'en'); }}><span className="language-flag-frame"><svg className="language-flag language-flag-uk" viewBox="0 0 60 30" aria-hidden="true"><rect width="60" height="30" fill="#012169"/><path d="M0 0 60 30M60 0 0 30" stroke="#fff" stroke-width="6"/><path d="M0 0 60 30M60 0 0 30" stroke="#C8102E" stroke-width="2.5"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#C8102E" stroke-width="6"/></svg></span>English</button></div><button className="primary-button" onClick={completeOnboarding}>{isIndonesian ? 'Selanjutnya' : 'Next'} <span className="arrow-cue"><ChevronRight size={19}/></span></button><p className="welcome-footnote">{isIndonesian ? 'Kecerdasan Buatan untuk Kesiapsiagaan' : 'Artificial Intelligence for Readiness'}</p></section>}
>>>>>>> 5e1a142 (Initial AIR project commit)
      {page === 'auth-choice' && <Card className="login-card auth-choice-card"><h2>{isIndonesian ? 'Selamat datang di AIR' : 'Welcome to AIR'}</h2><p className="muted">{hasDemoAccount ? (isIndonesian ? 'Akun Anda tersedia di perangkat ini.' : 'Your account is available on this device.') : (isIndonesian ? 'Buat akun untuk memulai, atau masuk jika sudah memiliki akun.' : 'Create an account to get started, or log in if you already have one.')}</p><div className="auth-choice-actions"><button className="primary-button" onClick={() => setPage('register')}>{isIndonesian ? 'Daftar' : 'Register'}</button><button className="secondary-button" onClick={openLogin}>{isIndonesian ? 'Masuk' : 'Login'}</button></div><div className="auth-provider-divider"><span>{isIndonesian ? 'Atau lanjutkan dengan' : 'Or continue with'}</span></div><div className="auth-provider-actions">
        {authProviders?.googleClientId ? <div className="auth-provider-google" ref={googleButtonRef} aria-label="Sign in with Google"/> : <button type="button" className="auth-provider-button" onClick={() => showProviderSetup('Google')} disabled={providerBusy}><svg className="provider-logo google-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.1c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.2H5.9v5.2A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.8 27.7a12 12 0 0 1 0-7.4v-5.2H5.9a20 20 0 0 0 0 17.8l6.9-5.2Z"/><path fill="#EA4335" d="M24 12.1c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 6 29.5 4 24 4A20 20 0 0 0 5.9 15.1l6.9 5.2c1.6-4.7 6-8.2 11.2-8.2Z"/></svg>Google</button>}
        <button type="button" className="auth-provider-button" onClick={handleAppleLogin} disabled={providerBusy}><svg className="provider-logo apple-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.7 12.8c0-2.1 1.7-3.1 1.8-3.2a4 4 0 0 0-3.1-1.7c-1.3-.1-2.6.8-3.3.8-.7 0-1.7-.8-2.8-.8a4.2 4.2 0 0 0-3.5 2.1c-1.5 2.6-.4 6.4 1 8.5.7 1 1.5 2.1 2.6 2 1 0 1.4-.7 2.7-.7s1.7.7 2.8.7c1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.2s-1.8-.7-1.8-3.5ZM14.6 6.5c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.7 1.3-.6.7-1.1 1.7-1 2.6 1 0 2.1-.5 2.8-1.2Z"/></svg>{providerBusy ? (isIndonesian ? 'Menghubungkan…' : 'Connecting…') : 'Apple'}</button>
      </div><p className="login-demo-note">{isIndonesian ? 'Profil disimpan di perangkat ini.' : 'Your profile is stored on this device.'}</p></Card>}
      {page === 'login' && <Card className="login-card" key={language}>{loginMode === 'signin' ? <div className="login-signin-content"><h2>{isIndonesian ? 'Masuk ke AIR' : 'Login to AIR'}</h2><p className="muted">{isIndonesian ? 'Masukkan email atau nomor telepon dan kata sandi Anda.' : 'Enter your email or phone number and password.'}</p>{loginMessage && <p className="login-success-note" role="status">{loginMessage}</p>}<form onSubmit={handleDemoLogin}><label>{isIndonesian ? 'Email atau nomor telepon' : 'Email or phone number'}<input className={loginFieldsInvalid.identifier ? 'login-field-invalid' : ''} onChange={() => setLoginFieldsInvalid(current => ({ ...current, identifier: false }))} type="text" name="demo-identifier" placeholder={isIndonesian ? 'Masukkan email atau nomor telepon' : 'Enter email or phone number'} required autoComplete="off"/></label><label>{isIndonesian ? 'Kata sandi' : 'Password'}<input className={loginFieldsInvalid.password ? 'login-field-invalid' : ''} onChange={() => setLoginFieldsInvalid(current => ({ ...current, password: false }))} type="password" name="demo-password" placeholder={isIndonesian ? 'Masukkan kata sandi' : 'Enter your password'} required autoComplete="current-password"/></label><button className="text-button login-forgot-link" type="button" onClick={showPasswordReset}>{isIndonesian ? 'Lupa kata sandi?' : 'Forgot password?'}</button><button className="primary-button" type="submit">{isIndonesian ? 'Masuk' : 'Login'}</button></form><p className="login-demo-note">{isIndonesian ? 'Akun hanya dapat diakses di perangkat ini.' : 'Account access is limited to this device.'}</p></div> : <><h2>{isIndonesian ? 'Ubah kata sandi' : 'Change password'}</h2><DemoPasswordForm isIndonesian={isIndonesian} defaultIdentifier={profileDetails.email} onSubmit={handleDemoPasswordChange} onCancel={() => setLoginMode('signin')}/></>}</Card>}
<<<<<<< HEAD
      {page === 'register' && <Card className="login-card register-card"><h2>{isIndonesian ? 'Buat akun AIR' : 'Create your AIR account'}</h2><p className="muted">{isIndonesian ? 'Isi data diri untuk memulai.' : 'Add your details to get started.'}</p><form noValidate onSubmit={handleRegister}><label>{isIndonesian ? 'Nama Lengkap' : 'Full Name'}<input className={registerInvalidFields.name ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.name} onChange={() => setRegisterInvalidFields(current => ({ ...current, name: false }))} name="register-name" placeholder={isIndonesian ? 'Nama lengkap Anda' : 'Your full name'} required maxLength={60} autoComplete="name"/></label><label>{isIndonesian ? 'Email' : 'Email'}<input className={registerInvalidFields.email ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.email} onChange={() => setRegisterInvalidFields(current => ({ ...current, email: false }))} type="email" name="register-email" placeholder="you@example.com" required maxLength={100} autoComplete="email"/></label><label>{isIndonesian ? 'Nomor Telepon' : 'Phone Number'}<span className="register-phone-field"><select name="register-country-code" aria-label={isIndonesian ? 'Kode negara' : 'Country calling code'} defaultValue="+62">{phoneCountryCodes.map(country => <option key={country.country} value={country.code}>{country.country} ({country.code})</option>)}</select><input type="tel" className={registerInvalidFields.phone ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.phone} onChange={() => setRegisterInvalidFields(current => ({ ...current, phone: false }))} name="register-phone" placeholder="812-3456-7890" required maxLength={20} autoComplete="tel-national"/></span></label><label>{isIndonesian ? 'Kata Sandi' : 'Password'}<input type="password" className={registerInvalidFields.password ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.password} onChange={() => setRegisterInvalidFields(current => ({ ...current, password: false }))} name="new-password" placeholder={isIndonesian ? 'Kata sandi' : 'Password'} required minLength={8} autoComplete="new-password"/><small className="register-password-hint">{isIndonesian ? 'Minimal 8 karakter, huruf besar dan kecil, angka, serta karakter spesial seperti #, $, dan lainnya.' : 'At least 8 characters, uppercase and lowercase letters, a number, and special characters such as #, $, and others.'}</small></label><label>{isIndonesian ? 'Konfirmasi Kata Sandi' : 'Confirm Password'}<input type="password" className={registerInvalidFields.confirmPassword ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.confirmPassword} onChange={() => setRegisterInvalidFields(current => ({ ...current, confirmPassword: false }))} name="confirm-password" placeholder={isIndonesian ? 'Masukkan ulang kata sandi' : 'Re-enter your password'} required minLength={8} autoComplete="new-password"/></label><button className="primary-button" type="submit">{isIndonesian ? 'Daftar' : 'Register'}</button></form><p className="login-demo-note">{isIndonesian ? 'Akun hanya dapat diakses di perangkat ini.' : 'Account access is limited to this device.'}</p></Card>}
=======
      {page === 'register' && <Card className="login-card register-card"><h2>{isIndonesian ? 'Buat akun AIR' : 'Create your AIR account'}</h2><p className="muted">{isIndonesian ? 'Isi data diri untuk memulai.' : 'Add your details to get started.'}</p><form noValidate onSubmit={handleRegister}><label>{isIndonesian ? 'Nama Lengkap' : 'Full Name'}<input className={registerInvalidFields.name ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.name} onChange={() => setRegisterInvalidFields(current => ({ ...current, name: false }))} name="register-name" placeholder={isIndonesian ? 'Nama lengkap Anda' : 'Your full name'} required maxLength={60} autoComplete="name"/></label><label>{isIndonesian ? 'Email' : 'Email'}<input className={registerInvalidFields.email ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.email} onChange={() => setRegisterInvalidFields(current => ({ ...current, email: false }))} type="email" name="register-email" placeholder="you@example.com" required maxLength={100} autoComplete="email"/></label><label>{isIndonesian ? 'Nomor Telepon' : 'Phone Number'}<span className="register-phone-field"><span className="register-country-select"><select name="register-country-code" aria-label={isIndonesian ? 'Kode negara' : 'Country calling code'} defaultValue="+62">{phoneCountryCodes.map(country => <option key={country.country} value={country.code}>{country.country} ({country.code})</option>)}</select></span><input type="tel" className={registerInvalidFields.phone ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.phone} onChange={() => setRegisterInvalidFields(current => ({ ...current, phone: false }))} name="register-phone" placeholder="812-3456-7890" required maxLength={20} autoComplete="tel-national"/></span></label><label>{isIndonesian ? 'Kata Sandi' : 'Password'}<input type="password" className={registerInvalidFields.password ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.password} onChange={() => setRegisterInvalidFields(current => ({ ...current, password: false }))} name="new-password" placeholder={isIndonesian ? 'Kata sandi' : 'Password'} required minLength={8} autoComplete="new-password"/><small className="register-password-hint">{isIndonesian ? 'Minimal 8 karakter, huruf besar dan kecil, angka, serta karakter spesial seperti #, $, dan lainnya.' : 'At least 8 characters, uppercase and lowercase letters, a number, and special characters such as #, $, and others.'}</small></label><label>{isIndonesian ? 'Konfirmasi Kata Sandi' : 'Confirm Password'}<input type="password" className={registerInvalidFields.confirmPassword ? 'login-field-invalid' : ''} aria-invalid={registerInvalidFields.confirmPassword} onChange={() => setRegisterInvalidFields(current => ({ ...current, confirmPassword: false }))} name="confirm-password" placeholder={isIndonesian ? 'Masukkan ulang kata sandi' : 'Re-enter your password'} required minLength={8} autoComplete="new-password"/></label><button className="primary-button" type="submit">{isIndonesian ? 'Daftar' : 'Register'}</button></form><p className="login-demo-note">{isIndonesian ? 'Akun hanya dapat diakses di perangkat ini.' : 'Account access is limited to this device.'}</p></Card>}
>>>>>>> 5e1a142 (Initial AIR project commit)
      {page === 'dashboard' && <div className="home-greeting"><div><h1>{greetingFor(localNow.getHours())}, {greetingName}</h1><p>Stay safe today!</p></div></div>}
    {page === 'dashboard' ? <section className="home-location" aria-label="Forecast location"><div className="home-location-row"><div className="home-location-name"><MapPin size={18}/><span><small>Your current location</small><strong>{activePlace.shortLabel}</strong>{area.data?.display_name && area.data.display_name !== area.data.short_label && <small className="location-full-address">{area.data.display_name}</small>}</span></div><span className="home-date">{localNow.toLocaleDateString(isIndonesian ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short' })}</span></div><div className="home-location-actions"><button type="button" onClick={detectCurrentLocation} disabled={locating}><Navigation size={13}/>{locating ? 'Finding your location…' : currentCoordinates ? 'Refresh my location' : 'Use my current location'}</button>{currentCoordinates && <small>GPS · ±{Math.round(currentCoordinates.accuracy)} m</small>}</div>{currentLocationError && <p className="location-feedback" role="alert">{currentLocationError}</p>}{currentCoordinates && !areaLabel && <p className="location-feedback" role="status">{area.error ? `Area name unavailable. Using GPS: ${currentCoordinates.latitude.toFixed(4)}, ${currentCoordinates.longitude.toFixed(4)}.` : 'Finding your area name…'}</p>}</section> : ['forecast', 'weekly', 'report', 'map', 'monitor'].includes(page) && <div className="location-select"><MapPin size={15}/><span>{activePlace.shortLabel}</span></div>}
    {page === 'dashboard' && <>
      {forecast.status === 'error' && <div className="home-connection" role="alert"><CloudRain size={20}/><div><strong>{live ? 'Could not refresh your forecast' : 'Forecast is taking a rain check'}</strong><p>{forecast.error}</p>{live && <small>Showing the last available forecast.</small>}<button type="button" onClick={forecast.reload}><RefreshCw size={13}/>Try again</button></div></div>}
      <section className="home-weather" data-weather={atmosphere.sky} data-night={atmosphere.night} aria-label="Current weather" aria-busy={forecast.status === 'loading'}>
        <WeatherAtmosphere {...atmosphere}/>
        <div className="home-weather-heading"><span>Today's weather</span><span className="home-live-chip"><i data-ready={Boolean(live) && forecast.status === 'ready'}/>{live ? (forecast.status === 'error' ? 'Last update' : liveStatusLabel) : forecast.status === 'error' ? 'Not connected' : forecast.status === 'waiting' ? 'Location needed' : 'Connecting'}</span></div>
        <div className="home-weather-body"><HomeWeatherArt weather={live?.current.weather} temperature={live?.current.temperature} wind={live?.current.wind_speed}/><div className="home-temperature"><strong>{live ? Math.round(live.current.temperature) : '—'}<span>°</span></strong><h2>{live ? activeWeather.label : 'Weather on the way'}</h2><p>{live ? `Feels like ${Math.round(live.current.apparent_temperature)}°` : forecast.status === 'waiting' ? 'Choose a location to get started' : forecast.status === 'error' ? 'Live data is unavailable' : 'Checking the skies for you…'}</p></div></div>
      </section>
<<<<<<< HEAD
      <button className="home-risk" data-risk={riskKnown ? currentFloodRisk.toLowerCase() : 'unknown'} onClick={() => navigate('forecast')}><span className="home-risk-icon">{riskKnown && currentFloodRisk === 'Low' ? <ShieldCheck size={23}/> : <TriangleAlert size={23}/>}</span><span><small>Flood risk in your area</small><strong>{riskKnown ? `${currentFloodRisk} risk` : 'Awaiting forecast'}</strong></span><span className="arrow-cue"><ChevronRight size={17}/></span></button>
=======
      <div className="home-risk" data-risk={riskKnown ? currentFloodRisk.toLowerCase() : 'unknown'}><span className="home-risk-icon">{riskKnown && currentFloodRisk === 'Low' ? <ShieldCheck size={23}/> : <TriangleAlert size={23}/>}</span><span><small>Flood risk in your area</small><strong>{riskKnown ? `${currentFloodRisk} risk` : 'Awaiting forecast'}</strong></span></div>
>>>>>>> 5e1a142 (Initial AIR project commit)
      <div className="home-readings"><Card><Droplets size={21}/><span>Rainfall now</span><strong>{live ? live.current.precipitation : '—'}<small> mm/h</small></strong><p>{live ? `${live.current.rain_last_24h} mm in 24 hours` : 'Waiting for weather data'}</p></Card><Card><Waves size={21}/><span>River flow</span><strong>{formatFlow(river?.discharge_today)}<small> m³/s</small></strong><p>{river ? 'GloFAS river estimate' : 'No river estimate yet'}</p></Card></div>
      <section className="quick-section"><SectionHeading title="A little help, right here"/><div className="quick-actions">{[{id:'forecast',icon:CloudRain,label:'Forecast'},{id:'map',icon:MapPin,label:'Shelters'},{id:'monitor',icon:House,label:'Monitor'},{id:'report',icon:Activity,label:'Report'}].map(action => <button key={action.id} onClick={() => navigate(action.id)}><span><Icon icon={action.icon} size={23}/></span>{action.label}</button>)}</div></section>
      <button className="safety-link" onClick={() => navigate('tips')}><span className="icon-tile blue"><Umbrella size={23}/></span><span><strong>Emergency Guide</strong><small>Stay safe during a flood</small></span><span className="arrow-cue"><ChevronRight size={16}/></span></button>
      <section className="home-forecast"><SectionHeading title="The week ahead"><button className="text-button" onClick={() => navigate('weekly')}>View all<span className="arrow-cue"><ChevronRight size={14}/></span></button></SectionHeading>{activeWeekForecast.length ? <div className="week-strip">{activeWeekForecast.slice(0, 7).map((day,i) => <div key={day.date} className={'day-card ' + (i === 0 ? 'selected' : '')} title={`${day.condition} · ${day.floodRisk} flood risk`}><span>{i === 0 ? 'Today' : day.shortDay}</span><WeatherIcon icon={day.icon} code={day.code} condition={day.condition} temperature={day.high} size={30}/><strong>{day.high}°</strong><small>{day.low}°</small></div>)}</div> : <div className="home-week-empty"><CloudRain size={22}/><span>{forecast.status === 'error' ? 'Your weekly outlook will appear when connected.' : 'Your weekly outlook is on its way.'}</span></div>}</section>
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
    {page === 'weekly' && <Card><SectionHeading title="7-Day Forecast" subtitle={`Live forecast · ${activePlace.shortLabel}`}/><div className="forecast-list weekly-forecast-list">{activeWeekForecast.length ? activeWeekForecast.map((day, i) => <div className="weekly-forecast-row" key={day.date} title={`${day.rain} mm rain · river ${formatFlow(day.discharge)} m³/s`}><strong><span>{i === 0 ? 'Today' : day.shortDay}</span><small>{day.shortDate}</small></strong><WeatherIcon icon={day.icon} code={day.code} condition={day.condition} temperature={day.high} size={38}/><span className="weekly-weather-condition">{day.condition}<small>{day.rain} mm{day.rainChance != null ? ` · ${day.rainChance}%` : ''}</small></span><div className="weekly-day-summary"><span className="weekly-temperatures">{day.high}° / {day.low}°</span><span className="weekly-risk" data-risk={day.floodRisk.toLowerCase()}>{`${day.floodRisk} risk`}</span></div></div>) : <p className="muted">{forecast.error || 'Loading…'}</p>}</div></Card>}
    {page === 'map' && <ShelterNavigation key={currentCoordinates?.latitude + ',' + currentCoordinates?.longitude} coordinates={currentCoordinates} placeName={activePlace.shortLabel} onLocate={detectCurrentLocation} locating={locating} locationError={currentLocationError} isIndonesian={isIndonesian} floodRisk={live?.flood_risk?.now}/>}
    {page === 'monitor' && <div className="detail-grid"><Card><SectionHeading title={`Location Monitor · ${activePlace.name}`} subtitle={activePlace.address}/><span className="status-pill blue-pill">{liveStatusLabel}</span><div className="forecast-condition-details"><h3>Weather and flood conditions</h3><div><div><span>Weather</span><strong>{activeWeather.label}</strong></div><div><span>Rainfall</span><strong>{live ? live.current.rain_category : '—'}</strong>{live && <small>{live.current.rain_last_24h} mm in 24 h</small>}</div><div><span>Flood risk</span><strong>{currentFloodRisk}</strong></div><div><span>River flow</span><strong>{formatFlow(river?.discharge_today)} m³/s</strong>{river && <small>Tomorrow: {formatFlow(river.predicted_tomorrow)} m³/s</small>}</div></div></div>{forecast.status === 'error' && <p className="muted">{forecast.error}</p>}</Card><WaterLevelPredictor isIndonesian={isIndonesian}/></div>}
    {page === 'report' && <Card><SectionHeading title="Flood risk trend" subtitle="Conditions in your selected area"><div className="segmented">{['Daily','Weekly','Monthly'].map(p => <button key={p} className={period === p ? 'selected' : ''} onClick={() => setPeriod(p)}>{p}</button>)}</div></SectionHeading>{!reportData ? <p className="muted">{forecast.error || 'Loading report data…'}</p> : <><div className="bar-chart-frame"><div className="bar-chart-scale" aria-hidden="true">{(period === 'Daily' ? ['30','20','10','0'] : ['100','75','50','25','0']).map(tick => <span key={tick}>{period === 'Daily' ? `${tick} mm` : tick}</span>)}</div><div className="bar-chart" aria-label={reportData.unit}>{reportData.bars.map((bar, i) => <div key={i}><b style={{ bottom: `calc(${Math.max(2, bar.value)}% + 5px)` }} title={bar.title}>{bar.valueLabel}</b><span style={{ height: `${Math.max(2, bar.value)}%` }} title={bar.title}/><small>{bar.label}</small></div>)}</div></div><p className="muted report-chart-unit">{reportData.unit}</p><div className="report-stats"><div><Droplets/><span>Total rainfall<strong>{reportData.rainTotal.toFixed(0)} mm</strong><small>{reportData.rainNote}</small></span></div><div><Waves/><span>Highest river flow<strong>{reportPeak ? `${formatFlow(reportPeak.discharge)} m³/s` : '—'}</strong><small>{reportPeak ? `On ${formatWeekday(reportPeak.date)}, ${formatShortDate(reportPeak.date)}` : 'No river data'}</small></span></div><div><TriangleAlert/><span>Average flood risk<strong>{reportAverageRisk}</strong><small>Rainfall and river flow vs. local history</small></span></div></div></>}</Card>}
    {page === 'tips' && <div className="detail-grid emergency-guide-grid"><Card className="tips-card"><div className="tips-art"><Umbrella size={86}/><HouseArt/></div><span className="weather-guide-label">Current forecast: {activeWeather.label}</span><h2>{activeWeather.title}</h2><p className="muted">{activeWeather.summary}</p>{activeGuideSteps.map(step => <div className="guide-step" key={step.id}><label className={step.id === 'prepare-kit' ? 'checklist-item prepare-kit-parent' : 'checklist-item'}><input type="checkbox" checked={step.id === 'prepare-kit' ? allKitItemsReady : !!completedGuideSteps[step.id]} readOnly={step.id === 'prepare-kit'} onChange={step.id === 'prepare-kit' ? undefined : () => toggleGuideStep(step.id)}/><span>{step.text}{step.id === 'prepare-kit' && <small className="kit-progress">{completedKitItemCount}/{emergencyKitItems.length} items ready</small>}</span></label>{step.id === 'prepare-kit' && <div className="kit-sublist">{emergencyKitItems.map(item => <label className="kit-checklist-item" key={item.id}><input type="checkbox" checked={!!checkedKitItems[item.id]} onChange={() => toggleKitItem(item.id)}/><span>{item.label}</span></label>)}<p className="kit-storage-note">Keep the kit somewhere every family member can easily reach.</p></div>}</div>)}<button className="primary-button" onClick={() => navigate('map')}><MapPin size={17}/>Find nearest shelter</button></Card></div>}
<<<<<<< HEAD
    {page === 'alerts' && <div className="detail-grid alerts-grid"><Card className="notification-preference-card"><div className="setting-row"><span><Bell size={19}/>Notifications<small>Turn alerts and reminders on or off</small></span><Toggle label="Notifications" on={notifications} onChange={toggleNotifications}/></div></Card><Card className="notification-list-card"><SectionHeading title="Your notifications" subtitle={todayLabel}><button className="text-button" onClick={() => {setReadNotifications(Object.fromEntries(notificationItems.map(item => [item.id, true]))); notify('All notifications marked as read');}}><CheckCheck size={16}/>Mark all as read</button></SectionHeading><div className="notification-location-select"><MapPin size={15}/><span>{activePlace.shortLabel}</span></div>{notificationItems.map(item => <button className={`alert-item alert-${item.color} ${readNotifications[item.id] ? '' : 'unread'}`} key={item.id} onClick={() => {setReadNotifications(current => ({ ...current, [item.id]: true })); navigate(item.destination);}}><span className={`icon-tile ${item.color}`}><Icon icon={item.icon}/></span><span><strong>{item.title}</strong><p>{item.text}</p><small>{item.time}</small></span><span className="arrow-cue"><ChevronRight size={18}/></span></button>)}</Card></div>}
    {(page === 'settings' || page === 'profile') && <div className="detail-grid"><Card className={page === 'profile' ? 'profile-card' : ''}>{page === 'profile' ? <><div className="profile-heading"><button className="avatar large-avatar profile-photo-picker" type="button" onClick={() => profilePhoto ? setModal('profile-photo-actions') : profilePhotoInput.current?.click()} aria-label={isIndonesian ? 'Ubah foto profil' : 'Change profile photo'}>{profilePhoto ? <img src={profilePhoto} alt=""/> : profileInitials}<span className="profile-photo-edit"><Camera size={15}/></span></button><input ref={profilePhotoInput} className="profile-photo-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label={isIndonesian ? 'Pilih foto profil' : 'Choose a profile photo'} onChange={handleProfilePhotoChange}/><h2>Profile Details</h2></div><div className="profile-details-list"><div className="stat-row"><span>Name</span><strong>{profileDetails.name}</strong></div><div className="stat-row"><span>Email</span><strong>{profileDetails.email}</strong></div><div className="stat-row"><span>Phone number</span><strong>{profileDetails.phone}</strong></div><div className="stat-row"><span>Current location</span><strong>{activePlace.shortLabel}</strong></div></div><div className="profile-preferences"><label className="profile-preference"><span>{isIndonesian ? 'Bahasa' : 'Language'}</span><ProfileDropdown value={language} label={isIndonesian ? 'Bahasa' : 'Language'} options={[{ value: 'id', label: 'Indonesia' }, { value: 'en', label: 'English' }]} onChange={nextLanguage => { setLanguage(nextLanguage); localStorage.setItem('air-language', nextLanguage); }}/></label><label className="profile-preference"><span>{isIndonesian ? 'Tampilan' : 'Appearance'}</span><ProfileDropdown value={themeMode} label={isIndonesian ? 'Tampilan' : 'Appearance'} options={[{ value: 'default', label: 'Default' }, { value: 'light', label: isIndonesian ? 'Terang' : 'Light' }, { value: 'dark', label: isIndonesian ? 'Gelap' : 'Dark' }]} onChange={nextMode => { setThemeMode(nextMode); localStorage.setItem('air-theme-mode', nextMode); }}/></label></div></> : <SectionHeading title="Preferences" subtitle="Make AIR feel like home."/>}{page === 'settings' && <div className="setting-row"><span><MapPin size={19}/>Current location</span><span>{areaLabel || (currentCoordinates ? 'Detected' : 'Not detected')}</span></div>}{page === 'settings' && <button className="setting-row setting-button" onClick={() => navigate('monitor')}><span><House size={19}/>Location monitoring</span><span className="arrow-cue"><ChevronRight size={17}/></span></button>}<button className="setting-row setting-button" onClick={() => setModal('about')}><span><BookOpen size={19}/>About AIR</span><span className="arrow-cue"><ChevronRight size={17}/></span></button>{page === 'settings' && <div className="stat-row"><span>App version</span><span className="muted">v1.0.0</span></div>}{page === 'profile' && <><button className="setting-row setting-button profile-action-button" onClick={() => setModal('update-profile')}><span><User size={19}/>Update profile</span><span className="arrow-cue"><ChevronRight size={17}/></span></button><button className="setting-row setting-button profile-action-button" onClick={() => setModal('logout')}><span><LogOut size={19}/>Log out</span><span className="arrow-cue"><ChevronRight size={17}/></span></button></>}</Card></div>}
=======
    {page === 'alerts' && <div className="detail-grid alerts-grid"><Card className="notification-preference-card"><div className="setting-row"><span><Bell size={19}/>Notifications<small>Turn alerts and reminders on or off</small></span><Toggle label="Notifications" on={notifications} onChange={toggleNotifications}/></div></Card><Card className="notification-list-card"><SectionHeading title="Your notifications" subtitle={todayLabel}><button className="text-button mark-all-read" disabled={allNotificationsRead} onClick={() => {const next = Object.fromEntries(notificationItems.map(item => [item.id, true])); setReadNotifications(next); localStorage.setItem('air-read-notifications', JSON.stringify(next)); notify('All notifications marked as read');}}><CheckCheck size={16}/>Mark all as read</button></SectionHeading><div className="notification-location-select"><MapPin size={15}/><span>{activePlace.shortLabel}</span></div>{notificationItems.map(item => <button className={`alert-item alert-${item.color} ${readNotifications[item.id] ? '' : 'unread'}`} key={item.id} onClick={() => {setReadNotifications(current => { const next = { ...current, [item.id]: true }; localStorage.setItem('air-read-notifications', JSON.stringify(next)); return next; }); setNotificationOrigin(true); navigate(item.destination);}}><span className={`icon-tile ${item.color}`}><Icon icon={item.icon}/></span><span><strong>{item.title}</strong><p>{item.text}</p><small>{item.time}</small></span><span className="alert-item-action"><span className="arrow-cue"><ChevronRight size={18}/></span>{readNotifications[item.id] && <img className="alert-read-check" src="/logo-checklist.png" alt="Read"/>}</span></button>)}</Card></div>}
    {(page === 'settings' || page === 'profile') && <div className="detail-grid"><Card className={page === 'profile' ? 'profile-card' : ''}>{page === 'profile' ? <><div className="profile-heading"><button className="avatar large-avatar profile-photo-picker" type="button" onClick={() => profilePhoto ? setModal('profile-photo-actions') : profilePhotoInput.current?.click()} aria-label={isIndonesian ? 'Ubah foto profil' : 'Change profile photo'}>{profilePhoto ? <img src={profilePhoto} alt=""/> : profileInitials}<span className="profile-photo-edit"><Camera size={15}/></span></button><input ref={profilePhotoInput} className="profile-photo-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label={isIndonesian ? 'Pilih foto profil' : 'Choose a profile photo'} onChange={handleProfilePhotoChange}/><h2>Profile Details</h2></div><div className="profile-details-list"><div className="stat-row"><span>Name</span><strong>{profileDetails.name}</strong></div><div className="stat-row"><span>Email</span><strong>{profileDetails.email}</strong></div><div className="stat-row"><span>Phone number</span><strong>{profileDetails.phone}</strong></div><div className="stat-row"><span>Current location</span><strong>{activePlace.shortLabel}</strong></div></div><div className="profile-preferences"><label className="profile-preference"><span>{isIndonesian ? 'Bahasa' : 'Language'}</span><ProfileDropdown value={language} label={isIndonesian ? 'Bahasa' : 'Language'} options={[{ value: 'id', label: 'Indonesia' }, { value: 'en', label: 'English' }]} onChange={nextLanguage => { setLanguage(nextLanguage); localStorage.setItem('air-language', nextLanguage); }}/></label><label className="profile-preference"><span>{isIndonesian ? 'Tampilan' : 'Appearance'}</span><ProfileDropdown value={themeMode} label={isIndonesian ? 'Tampilan' : 'Appearance'} options={[{ value: 'default', label: 'Default' }, { value: 'light', label: isIndonesian ? 'Terang' : 'Light' }, { value: 'dark', label: isIndonesian ? 'Gelap' : 'Dark' }]} onChange={nextMode => { setThemeMode(nextMode); localStorage.setItem('air-theme-mode', nextMode); }}/></label></div></> : <SectionHeading title="Preferences" subtitle="Make AIR feel like home."/>}{page === 'settings' && <div className="setting-row"><span><MapPin size={19}/>Current location</span><span>{areaLabel || (currentCoordinates ? 'Detected' : 'Not detected')}</span></div>}{page === 'settings' && <button className="setting-row setting-button" onClick={() => navigate('monitor')}><span><House size={19}/>Location monitoring</span><span className="arrow-cue"><ChevronRight size={17}/></span></button>}    <button className="setting-row setting-button" onClick={() => setModal('about')}><span><BookOpen size={19}/>{isIndonesian ? 'Tentang AIR' : 'About AIR'}</span><span className="arrow-cue"><ChevronRight size={17}/></span></button>{page === 'settings' && <div className="stat-row"><span>App version</span><span className="muted">v1.0.0</span></div>}{page === 'profile' && <><button className="setting-row setting-button profile-action-button" onClick={() => setModal('update-profile')}><span><User size={19}/>Update profile</span><span className="arrow-cue"><ChevronRight size={17}/></span></button><button className="setting-row setting-button profile-action-button" onClick={() => setModal('logout')}><span><LogOut size={19}/>Log out</span><span className="arrow-cue"><ChevronRight size={17}/></span></button></>}</Card></div>}
>>>>>>> 5e1a142 (Initial AIR project commit)
    {!['login', 'register', 'auth-choice', 'welcome'].includes(page) && <footer><ShieldCheck size={12}/><span>AIR · Predict early. Stay ready. Stay safe.</span><small>{live ? `Live weather & GloFAS river data · AI forecast · updated ${new Date(live.generated_at).toLocaleTimeString(isIndonesian ? 'id-ID' : 'en-US', { hour: '2-digit', minute: '2-digit' })}` : liveStatusLabel}</small></footer>}</main></div>
    {!['login', 'register', 'auth-choice', 'welcome'].includes(page) && <nav className="mobile-bottom-nav" aria-label="Main navigation">{[{id:'dashboard',icon:Home,label:'Home'},{id:'map',icon:Map,label:'Map'},{id:'alerts',icon:Bell,label:'Alert'},{id:'profile',icon:User,label:language === 'id' ? 'Profil' : 'Profile'}].map(n => <button key={n.id} onClick={() => navigate(n.id)} className={page === n.id ? 'active' : ''} aria-current={page === n.id ? 'page' : undefined}><span><Icon icon={n.icon} size={22}/>{n.id === 'alerts' && !allNotificationsRead && notifications && <i/>}</span><span>{n.label}</span></button>)}</nav>}
    <button type="button" className="phone-home-indicator" aria-label={isIndonesian ? 'Kembali ke beranda' : 'Go to home'} onClick={() => navigate(['welcome', 'auth-choice', 'login', 'register'].includes(page) ? 'welcome' : 'dashboard')}><span/></button>
    {toast && <div className={`toast${toastError ? ' toast-error' : ''}`} role={toastError ? 'alert' : 'status'}>{toastError ? <TriangleAlert size={20} /> : <Check size={18} />}{toast}</div>}
<<<<<<< HEAD
    {modal && <div className="modal-backdrop" onClick={() => setModal(null)}><section className="modal" role="dialog" aria-modal="true" aria-label={modal === 'update-profile' ? 'Update profile' : modal === 'profile-change-password' ? 'Change password' : modal === 'logout' ? 'Confirm logout' : 'Information'} onClick={e => e.stopPropagation()}><button className="modal-close icon-button" onClick={() => setModal(null)} aria-label="Close dialog"><X size={20}/></button>{modal === 'profile-photo-actions' ? <><h2>{isIndonesian ? 'Foto profil' : 'Profile photo'}</h2><p className="muted">{isIndonesian ? 'Pilih tindakan untuk foto profil.' : 'Choose what to do with your profile photo.'}</p><button className="setting-row setting-button profile-action-button" type="button" onClick={() => { setModal(null); profilePhotoInput.current?.click(); }}><span><Camera size={18}/>{isIndonesian ? 'Ganti foto' : 'Change photo'}</span><span className="arrow-cue"><ChevronRight size={17}/></span></button><button className="setting-row setting-button profile-action-button profile-remove-action" type="button" onClick={removeProfilePhoto}><span><Trash2 size={18}/>{isIndonesian ? 'Hapus foto' : 'Remove photo'}</span><span className="arrow-cue"><ChevronRight size={17}/></span></button></> : modal === 'profile-photo' ? <><h2>{isIndonesian ? 'Atur foto profil' : 'Adjust profile photo'}</h2><p className="muted">{isIndonesian ? 'Geser posisi dan atur zoom foto.' : 'Position and zoom your photo.'}</p><div className="profile-crop-preview" onPointerDown={startProfilePhotoDrag} onPointerMove={moveProfilePhotoDrag} onPointerUp={stopProfilePhotoDrag} onPointerCancel={stopProfilePhotoDrag}><img src={profilePhotoDraft} alt="" draggable="false" style={{ transform: `translate(${profilePhotoX}px, ${profilePhotoY}px) scale(${profilePhotoZoom})` }}/></div><p className="profile-crop-hint">{isIndonesian ? 'Geser foto untuk mengatur posisinya.' : 'Drag the photo to adjust its position.'}</p><label className="profile-crop-control">Zoom<input type="range" min="1" max="2.5" step="0.05" value={profilePhotoZoom} onChange={event => setProfilePhotoZoom(Number(event.target.value))}/></label><button className="primary-button" type="button" onClick={saveProfilePhotoCrop}>{isIndonesian ? 'Simpan foto' : 'Save photo'}</button></> : modal === 'update-profile' ? <><h2>Update profile</h2><p className="muted">Edit your profile details.</p><form onSubmit={saveProfile}><label>Name<input name="profile-name" defaultValue={profileDetails.name} autoComplete="off" required maxLength={60}/></label><label>Email<input type="email" name="profile-email" defaultValue={profileDetails.email} autoComplete="off" required maxLength={100}/></label><label>Phone number<input name="profile-phone" defaultValue={profileDetails.phone} autoComplete="off" required maxLength={30}/></label><button className="setting-row setting-button profile-action-button" type="button" onClick={() => setModal('profile-change-password')}><span><ShieldCheck size={19}/>Change password</span><span className="arrow-cue"><ChevronRight size={17}/></span></button><button className="primary-button" type="submit">Save changes</button></form></> : modal === 'profile-change-password' ? <><h2>Change password</h2><DemoPasswordForm isIndonesian={isIndonesian} defaultIdentifier={profileDetails.email} onSubmit={handleDemoPasswordChange} onCancel={() => setModal('update-profile')} onCancelLabel={isIndonesian ? 'Kembali ke ubah profil' : 'Back to Update profile'}/></> : modal === 'logout' ? <><span className="icon-tile pale-red"><LogOut size={20}/></span><h2>Log out?</h2><p className="muted">You will return to account choices. Your account remains available on this device.</p><div className="logout-actions"><button className="secondary-button" onClick={() => setModal(null)}>Cancel</button><button className="logout-confirm" onClick={signOut}><LogOut size={16}/>Log out</button></div></> : <><span className="icon-tile blue"><Waves/></span><h2>About AIR</h2><p className="muted">Predict early. Stay ready. Stay safe.</p><p>AIR helps you understand flood risk, view weather forecasts, find shelters, and monitor your home—all in one app.</p><div className="info-box">Flood risk comes from AIR's XGBoost river-flow model running on live Open-Meteo weather and GloFAS river data, combined with BMKG rainfall categories. Evacuation destinations use published BPBD Jakarta locations and mapped emergency meeting points. Opening and flood-free access need local confirmation. Forecasts use your current device location.</div></>}</section></div>}
=======
    {modal && <div className="modal-backdrop" onClick={() => setModal(null)}><section className="modal" role="dialog" aria-modal="true" aria-label={modal === 'update-profile' ? 'Update profile' : modal === 'profile-change-password' ? 'Change password' : modal === 'logout' ? 'Confirm logout' : 'Information'} onClick={e => e.stopPropagation()}><button className="modal-close icon-button" onClick={() => setModal(null)} aria-label="Close dialog"><X size={20}/></button>{modal === 'profile-photo-actions' ? <><h2>{isIndonesian ? 'Foto profil' : 'Profile photo'}</h2><p className="muted">{isIndonesian ? 'Pilih tindakan untuk foto profil.' : 'Choose what to do with your profile photo.'}</p><button className="setting-row setting-button profile-action-button" type="button" onClick={() => { setModal(null); profilePhotoInput.current?.click(); }}><span><Camera size={18}/>{isIndonesian ? 'Ganti foto' : 'Change photo'}</span><span className="arrow-cue"><ChevronRight size={17}/></span></button><button className="setting-row setting-button profile-action-button profile-remove-action" type="button" onClick={removeProfilePhoto}><span><Trash2 size={18}/>{isIndonesian ? 'Hapus foto' : 'Remove photo'}</span><span className="arrow-cue"><ChevronRight size={17}/></span></button></> : modal === 'profile-photo' ? <><h2>{isIndonesian ? 'Atur foto profil' : 'Adjust profile photo'}</h2><p className="muted">{isIndonesian ? 'Geser posisi dan atur zoom foto.' : 'Position and zoom your photo.'}</p><div className="profile-crop-preview" onPointerDown={startProfilePhotoDrag} onPointerMove={moveProfilePhotoDrag} onPointerUp={stopProfilePhotoDrag} onPointerCancel={stopProfilePhotoDrag}><img src={profilePhotoDraft} alt="" draggable="false" style={{ transform: `translate(${profilePhotoX}px, ${profilePhotoY}px) scale(${profilePhotoZoom})` }}/></div><p className="profile-crop-hint">{isIndonesian ? 'Geser foto untuk mengatur posisinya.' : 'Drag the photo to adjust its position.'}</p><label className="profile-crop-control">Zoom<input type="range" min="1" max="2.5" step="0.05" value={profilePhotoZoom} onChange={event => setProfilePhotoZoom(Number(event.target.value))}/></label><button className="primary-button" type="button" onClick={saveProfilePhotoCrop}>{isIndonesian ? 'Simpan foto' : 'Save photo'}</button></> : modal === 'update-profile' ? <><h2>{isIndonesian ? 'Perbarui profil' : 'Update profile'}</h2><p className="muted">{isIndonesian ? 'Edit detail profil Anda.' : 'Edit your profile details.'}</p><form onSubmit={saveProfile}><label>{isIndonesian ? 'Nama' : 'Name'}<input name="profile-name" defaultValue={profileDetails.name} autoComplete="off" required maxLength={60}/></label><label>Email<input type="email" name="profile-email" defaultValue={profileDetails.email} autoComplete="off" required maxLength={100}/></label><label>{isIndonesian ? 'Nomor telepon' : 'Phone number'}<input name="profile-phone" defaultValue={profileDetails.phone} autoComplete="off" required maxLength={30}/></label><button className="setting-row setting-button profile-action-button" type="button" onClick={() => setModal('profile-change-password')}><span><ShieldCheck size={19}/>{isIndonesian ? 'Ubah kata sandi' : 'Change password'}</span><span className="arrow-cue"><ChevronRight size={17}/></span></button><button className="primary-button" type="submit">{isIndonesian ? 'Simpan perubahan' : 'Save changes'}</button></form></> : modal === 'profile-change-password' ? <><h2>{isIndonesian ? 'Ubah kata sandi' : 'Change password'}</h2><DemoPasswordForm isIndonesian={isIndonesian} defaultIdentifier={profileDetails.email} onSubmit={handleDemoPasswordChange} onCancel={() => setModal('update-profile')} onCancelLabel={isIndonesian ? 'Kembali ke ubah profil' : 'Back to Update profile'}/></> : modal === 'logout' ? <><span className="icon-tile pale-red"><LogOut size={20}/></span><h2>{isIndonesian ? 'Keluar?' : 'Log out?'}</h2><p className="muted">{isIndonesian ? 'Anda akan kembali ke pilihan akun. Akun Anda tetap tersedia di perangkat ini.' : 'You will return to account choices. Your account remains available on this device.'}</p><div className="logout-actions"><button className="secondary-button" onClick={() => setModal(null)}>{isIndonesian ? 'Batal' : 'Cancel'}</button><button className="logout-confirm" onClick={signOut}><LogOut size={16}/>{isIndonesian ? 'Keluar' : 'Log out'}</button></div></> : <><span className="icon-tile blue"><Waves/></span><h2>{isIndonesian ? 'Tentang AIR' : 'About AIR'}</h2><p className="muted">{isIndonesian ? 'Prediksi lebih awal. Tetap siaga. Tetap aman.' : 'Predict early. Stay ready. Stay safe.'}</p><p>{isIndonesian ? 'AIR membantu Anda memahami risiko banjir, melihat prakiraan cuaca, menemukan tempat evakuasi, dan memantau rumah—semua dalam satu aplikasi.' : 'AIR helps you understand flood risk, view weather forecasts, find shelters, and monitor your home—all in one app.'}</p><div className="info-box">{isIndonesian ? 'Risiko banjir berasal dari model aliran sungai XGBoost milik AIR yang berjalan dengan data cuaca langsung Open-Meteo dan data sungai GloFAS, dipadukan dengan kategori curah hujan BMKG. Tujuan evakuasi menggunakan lokasi BPBD Jakarta yang dipublikasikan dan titik pertemuan darurat dari peta. Ketersediaan dan akses bebas banjir perlu dikonfirmasi secara lokal. Prakiraan menggunakan lokasi perangkat Anda saat ini.' : "Flood risk comes from AIR's XGBoost river-flow model running on live Open-Meteo weather and GloFAS river data, combined with BMKG rainfall categories. Evacuation destinations use published BPBD Jakarta locations and mapped emergency meeting points. Opening and flood-free access need local confirmation. Forecasts use your current device location."}</div></>}</section></div>}
>>>>>>> 5e1a142 (Initial AIR project commit)

  </div>;
}
function UsersIcon() { return <User size={15}/>; }
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
