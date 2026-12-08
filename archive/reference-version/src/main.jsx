import React, {
  useEffect,
  useState
} from 'react';
import {
  createRoot
} from 'react-dom/client';
import {
  BatteryFull,
  Signal,
  Activity,
  ArrowUp,
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Droplets,
  Home,
  House,
  LogOut,
  Map,
  MapPin,
  Navigation,
  Settings,
  ShieldCheck,
  Sun,
  Thermometer,
  TriangleAlert,
  Umbrella,
  User,
  Waves,
  Wifi,
  X,
  Zap
} from 'lucide-react';
import './mobile.css';

const defaultHomeAddress = 'Jl. Tulip Raya No. 18, Perumahan Bukit Duri Permai, Tebet, Jakarta Selatan, DKI Jakarta 12840';
const defaultHomeLocation = {
  id: 'home',
  name: 'Home',
  city: '',
  shortLabel: 'Home',
  address: defaultHomeAddress,
  primary: true,
  mapLabels: [
    'HOME AREA',
    'NEARBY AREA',
    'LOCAL AREA'
  ]
};
const campusLocation = {
  id: 'campus',
  name: 'Campus Alam Sutera',
  city: 'Tangerang',
  shortLabel: 'Campus Alam Sutera · Tangerang',
  address: 'BINUS University Alam Sutera, Jl. Jalur Sutera Barat Kav. 21, Panunggangan Timur, Pinang, Kota Tangerang, Banten 15143',
  primary: false,
  mapLabels: [
    'ALAM SUTERA',
    'PINANG',
    'TANGERANG'
  ]
};
const currentLocation = {
  id: 'current',
  name: 'Current Location',
  city: 'Device location',
  shortLabel: 'Current Location',
  address: '',
  primary: false,
  mapLabels: [
    'CURRENT AREA',
    'GPS LOCATION',
    'NEARBY AREA'
  ]
};
const demoPhoneNumber = '+62 812-0000-0000';
const defaultProfileDetails = {
  name: 'Jara Doe',
  email: 'jara.doe@gmail.com',
  phone: demoPhoneNumber,
  address: defaultHomeAddress
};
const demoAccountStorageKey = 'air-demo-account';
const devDummyAccountStorageKey = 'air-dev-dummy-account';
const isLocalTestingEnvironment = () => import.meta.env.DEV || ['localhost', '127.0.0.1', '::1'].includes(globalThis.location?.hostname);
const passwordHashIterations = 120000;
const sha256RoundConstants = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];
function bytesToHex(bytes) {
  return Array.from(bytes,
    byte => byte.toString(16).padStart(2,
      '0')).join('');
}
function hexToBytes(hex) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) throw new Error('Saved account data is invalid.');
  return Uint8Array.from(hex.match(/.{2}/g),
    byte => parseInt(byte,
      16));
}
function getStoredDemoAccount(storageKey = demoAccountStorageKey) {
  const savedAccount = localStorage.getItem(storageKey);
  if (!savedAccount) return null;
  let account;
  try {
    account = JSON.parse(savedAccount);
  } catch {
    throw new Error('Saved account data is invalid.');
  }
  if (!account || account.version !== 1 || !isValidEmail(account.email) || !isValidPhoneNumber(account.phone) || !/^[0-9a-f]{32}$/i.test(account.salt) || !/^[0-9a-f]{64}$/i.test(account.passwordHash)) {
    throw new Error('Saved account data is invalid.');
  }
  return account;
}
async function ensureDevelopmentDummyAccount() {
  const existingAccount = getStoredDemoAccount(devDummyAccountStorageKey);
  if (existingAccount) return existingAccount;
  const salt = createDemoPasswordSalt();
  const passwordHash = await deriveDemoPasswordHash('admin123', salt);
  const account = {
    version: 1,
    username: 'admin123',
    email: 'admin123@floodwise.test',
    phone: '+620000000000',
    salt,
    passwordHash
  };
  localStorage.setItem(devDummyAccountStorageKey, JSON.stringify(account));
  return account;
}
function rotateRight(value, bits) {
  return (value >>> bits) | (value << (32 - bits));
}
function concatBytes(first, second) {
  const result = new Uint8Array(first.length + second.length);
  result.set(first);
  result.set(second, first.length);
  return result;
}
function initialSha256State() {
  return new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);
}
function sha256Compress(state, view, offset, words) {
  for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + i * 4);
  for (let i = 16; i < 64; i++) {
    const x = words[i - 15];
    const y = words[i - 2];
    const sigma0 = rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3);
    const sigma1 = rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10);
    words[i] = (words[i - 16] + sigma0 + words[i - 7] + sigma1) >>> 0;
  }
  let [a, b, c, d, e, f, g, h] = state;
  for (let i = 0; i < 64; i++) {
    const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
    const choice = (e & f) ^ (~e & g);
    const temp1 = (h + sum1 + choice + sha256RoundConstants[i] + words[i]) >>> 0;
    const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const temp2 = (sum0 + majority) >>> 0;
    h = g;
    g = f;
    f = e;
    e = (d + temp1) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (temp1 + temp2) >>> 0;
  }
  state[0] = (state[0] + a) >>> 0;
  state[1] = (state[1] + b) >>> 0;
  state[2] = (state[2] + c) >>> 0;
  state[3] = (state[3] + d) >>> 0;
  state[4] = (state[4] + e) >>> 0;
  state[5] = (state[5] + f) >>> 0;
  state[6] = (state[6] + g) >>> 0;
  state[7] = (state[7] + h) >>> 0;
}
function writeSha256State(state, output, view) {
  for (let i = 0; i < 8; i++) view.setUint32(i * 4, state[i]);
  return output;
}
function sha256(message) {
  const bitLength = message.length * 8;
  const paddedLength = Math.ceil((message.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(message);
  padded[message.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(paddedLength - 4, bitLength >>> 0);
  const state = initialSha256State();
  const words = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) sha256Compress(state, view, offset, words);
  const digest = new Uint8Array(32);
  return writeSha256State(state, digest, new DataView(digest.buffer));
}
function sha256StateAfterBlock(block) {
  const state = initialSha256State();
  sha256Compress(state, new DataView(block.buffer, block.byteOffset, 64), 0, new Uint32Array(64));
  return state;
}
function sha256AfterPrefix(state, message, workspace, output) {
  workspace.block.fill(0);
  workspace.block.set(message);
  workspace.block[message.length] = 0x80;
  workspace.view.setUint32(56, 0);
  workspace.view.setUint32(60, (64 + message.length) * 8);
  workspace.state.set(state);
  sha256Compress(workspace.state, workspace.view, 0, workspace.words);
  return writeSha256State(workspace.state, output, workspace.outputView);
}
function createHmacPads(key) {
  const block = key.length > 64 ? sha256(key) : key;
  const inner = new Uint8Array(64).fill(0x36);
  const outer = new Uint8Array(64).fill(0x5c);
  for (let i = 0; i < block.length; i++) {
    inner[i] ^= block[i];
    outer[i] ^= block[i];
  }
  return [sha256StateAfterBlock(inner), sha256StateAfterBlock(outer)];
}
function createHmacWorkspace() {
  const innerBlock = new Uint8Array(64);
  const outerBlock = new Uint8Array(64);
  return {
    inner: {
      block: innerBlock,
      view: new DataView(innerBlock.buffer),
      state: new Uint32Array(8),
      words: new Uint32Array(64),
      output: new Uint8Array(32),
      outputView: null
    },
    outer: {
      block: outerBlock,
      view: new DataView(outerBlock.buffer),
      state: new Uint32Array(8),
      words: new Uint32Array(64),
      output: new Uint8Array(32),
      outputView: null
    }
  };
}
function hmacSha256(pads, message, workspace, output) {
  const [inner, outer] = pads;
  sha256AfterPrefix(inner, message, workspace.inner, workspace.inner.output);
  sha256AfterPrefix(outer, workspace.inner.output, workspace.outer, workspace.outer.output);
  output.set(workspace.outer.output);
  return output;
}
async function deriveFallbackPasswordHash(password, saltBytes) {
  if (typeof TextEncoder === 'undefined') throw new Error('Password hashing is unavailable in this browser.');
  const pads = createHmacPads(new TextEncoder().encode(password));
  const workspace = createHmacWorkspace();
  workspace.inner.outputView = new DataView(workspace.inner.output.buffer);
  workspace.outer.outputView = new DataView(workspace.outer.output.buffer);
  const block = concatBytes(saltBytes, new Uint8Array([0, 0, 0, 1]));
  let digest = hmacSha256(pads, block, workspace, new Uint8Array(32));
  const result = new Uint8Array(digest);
  let nextDigest = new Uint8Array(32);
  for (let iteration = 1; iteration < passwordHashIterations; iteration++) {
    hmacSha256(pads, digest, workspace, nextDigest);
    for (let i = 0; i < result.length; i++) result[i] ^= nextDigest[i];
    [digest, nextDigest] = [nextDigest, digest];
    if (iteration % 2048 === 0) await new Promise(resolve => globalThis.setTimeout(resolve, 0));
  }
  return bytesToHex(result);
}
async function deriveDemoPasswordHash(password,
  saltHex) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) throw new Error('This browser cannot generate secure password salts.');
  const saltBytes = hexToBytes(saltHex);
  if (cryptoApi.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const key = await cryptoApi.subtle.importKey('raw',
        new TextEncoder().encode(password),
        'PBKDF2',
        false,
        ['deriveBits']);
      const bits = await cryptoApi.subtle.deriveBits({
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: passwordHashIterations,
        hash: 'SHA-256'
      }, key, 256);
      return bytesToHex(new Uint8Array(bits));
    } catch {
      return deriveFallbackPasswordHash(password, saltBytes);
    }
  }
  return deriveFallbackPasswordHash(password, saltBytes);
}
function createDemoPasswordSalt() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('This browser cannot generate secure password salts.');
  return bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(16)));
}
function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}
function isValidPhoneNumber(phone) {
  if (typeof phone !== 'string' || !/^\+?[0-9\s().-]+$/.test(phone.trim())) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}
function passwordHashesMatch(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string' || first.length !== second.length) return false;
  first = first.toLowerCase();
  second = second.toLowerCase();
  let difference = 0;
  for (let i = 0; i < first.length; i++) difference |= first.charCodeAt(i) ^ second.charCodeAt(i);
  return difference === 0;
}
function authFailureMessage(error, fallback) {
  if (error?.name === 'QuotaExceededError') return 'Browser storage is full. Clear some space and try again.';
  if (error?.name === 'SecurityError') return 'Browser storage is blocked. Allow site storage and try again.';
  return error instanceof Error && error.message ? error.message : fallback;
}
function demoIdentifierMatches(account,
  identifier) {
  const normalizedIdentifier = identifier.trim().toLowerCase();
  if (typeof account.username === 'string' && normalizedIdentifier === account.username.toLowerCase()) return true;
  if (normalizedIdentifier.includes('@')) return normalizedIdentifier === account.email.toLowerCase();
  const identifierDigits = normalizedIdentifier.replace(/\D/g,
    '');
  const phoneDigits = account.phone.replace(/\D/g,
    '');
  return normalizedIdentifier === account.email.toLowerCase() || (identifierDigits.length > 0 && identifierDigits === phoneDigits);
}
function getStoredProfileDetails() {
  try {
    const stored = JSON.parse(localStorage.getItem('air-profile-details'));
    if (!stored || typeof stored !== 'object') return defaultProfileDetails;
    return {
      name: typeof stored.name === 'string' ? stored.name : defaultProfileDetails.name,
      email: typeof stored.email === 'string' ? stored.email : defaultProfileDetails.email,
      phone: typeof stored.phone === 'string' ? stored.phone : defaultProfileDetails.phone,
      address: typeof stored.address === 'string' ? stored.address : defaultProfileDetails.address
    };
  } catch {
    return defaultProfileDetails;
  }
}
function createRegisteredHomeLocation(address) {
  return {
    ...defaultHomeLocation,
    address
  };
}
function getStoredSavedLocations() {
  const savedLocations = localStorage.getItem('air-saved-locations');
  if (!savedLocations) {
    const home = createRegisteredHomeLocation(getStoredProfileDetails().address);
    return localStorage.getItem('air-selected-location') === 'campus' ? [
      home,
      campusLocation
    ] : [
      home
    ];
  }
  try {
    const parsedLocations = JSON.parse(savedLocations);
    if (!Array.isArray(parsedLocations)) throw new Error('Invalid saved locations.');
    const normalizedLocations = parsedLocations
      .filter(place => place && place.id !== currentLocation.id && typeof place.id === 'string' && typeof place.name === 'string' && typeof place.address === 'string')
      .map(place => ({
        ...place,
        city: typeof place.city === 'string' ? place.city : '',
        shortLabel: typeof place.shortLabel === 'string' ? place.shortLabel : place.name,
        primary: place.id === 'home',
        mapLabels: Array.isArray(place.mapLabels) && place.mapLabels.length === 3 && place.mapLabels.every(label => typeof label === 'string') ? place.mapLabels : [
            place.name.toUpperCase(),
            'NEARBY AREA',
            'LOCAL AREA'
          ]
      }));
    if (!normalizedLocations.some(place => place.id === 'home')) normalizedLocations.unshift(createRegisteredHomeLocation(getStoredProfileDetails().address));
    return normalizedLocations.filter((place,
        index,
        places) => places.findIndex(candidate => candidate.id === place.id) === index);
  } catch {
    return [
      createRegisteredHomeLocation(getStoredProfileDetails().address)
    ];
  }
}
const shelters = [
  {
    id: 'smpn-45',
    name: 'SMPN 45 Jakarta',
    address: 'Jl. Bendungan Hilir No. 6, Jakarta Pusat',
    distance: '2.8 km',
    travel: '🚗 8 min by car',
    facilities: [
      'Clean water',
      'First aid',
      'Charging points',
      'Accessible toilets'
    ],
    mapPoint: [
      443,
      147
    ],
    mapPath: 'M272 273L304 218L356 198L385 168L443 147',
    capacity: 300,
    featured: true
  },
  {
    id: 'setiabudi-mall',
    name: 'Setiabudi Mall',
    address: 'Jl. Setiabudi Barat No. 12, Jakarta Selatan',
    distance: '3.4 km',
    travel: '🚗 11 min by car',
    facilities: [
      'Clean water',
      'First aid',
      'Charging points',
      'Accessible toilets'
    ],
    mapPoint: [
      521,
      255
    ],
    mapPath: 'M272 273L325 300L385 294L445 270L485 250L521 255',
    capacity: 500,
    featured: true
  },
  {
    id: 'benhil-hall',
    name: 'Bendungan Hilir Community Hall',
    distance: '1.6 km',
    travel: '🚶 22 min walk',
    facilities: [
      'Clean water',
      'First aid',
      'Blankets',
      'Accessible toilets'
    ],
    mapPoint: [
      170,
      192
    ],
    mapPath: 'M272 273L245 255L218 235L194 213L170 192',
    capacity: 200
  },
  {
    id: 'karet-sports-hall',
    name: 'Karet Sports Hall',
    distance: '2.4 km',
    travel: '🚗 7 min by car',
    facilities: [
      'Clean water',
      'First aid',
      'Rest area',
      'Charging points'
    ],
    mapPoint: [
      208,
      112
    ],
    mapPath: 'M272 273L258 235L245 198L230 155L208 112',
    capacity: 250
  },
  {
    id: 'menteng-civic-center',
    name: 'Menteng Civic Center',
    distance: '5.2 km',
    travel: '🚗 16 min by car',
    facilities: [
      'Clean water',
      'First aid',
      'Meal service',
      'Accessible toilets'
    ],
    mapPoint: [
      480,
      86
    ],
    mapPath: 'M272 273L325 235L372 198L416 150L450 112L480 86',
    capacity: 400
  }
];
const weekForecast = [
  {
    shortDay: 'Sat',
    date: 'Nov 28',
    condition: 'Partly cloudy',
    high: 29,
    low: 24,
    floodRisk: 'Low',
    icon: 'rain'
  },
  {
    shortDay: 'Sun',
    date: 'Nov 29',
    condition: 'Mostly sunny',
    high: 30,
    low: 24,
    floodRisk: 'Low',
    icon: 'sun'
  },
  {
    shortDay: 'Mon',
    date: 'Nov 30',
    condition: 'Partly cloudy',
    high: 30,
    low: 24,
    floodRisk: 'Low',
    icon: 'rain'
  },
  {
    shortDay: 'Tue',
    date: 'Dec 1',
    condition: 'Passing showers',
    high: 29,
    low: 24,
    floodRisk: 'Moderate',
    icon: 'rain'
  },
  {
    shortDay: 'Wed',
    date: 'Dec 2',
    condition: 'Mostly sunny',
    high: 30,
    low: 24,
    floodRisk: 'Low',
    icon: 'sun'
  },
  {
    shortDay: 'Thu',
    date: 'Dec 3',
    condition: 'Cloudy',
    high: 29,
    low: 24,
    floodRisk: 'Low',
    icon: 'rain'
  },
  {
    shortDay: 'Fri',
    date: 'Dec 4',
    condition: 'Scattered showers',
    high: 29,
    low: 24,
    floodRisk: 'Moderate',
    icon: 'rain'
  }
];
const weeklyWeatherProfiles = {
  campus: [
    {
      condition: 'Partly cloudy',
      high: 31,
      low: 25,
      floodRisk: 'Low',
      icon: 'sun'
    },
    {
      condition: 'Light rain',
      high: 30,
      low: 25,
      floodRisk: 'Low',
      icon: 'rain'
    },
    {
      condition: 'Mostly sunny',
      high: 31,
      low: 25,
      floodRisk: 'Low',
      icon: 'sun'
    },
    {
      condition: 'Passing showers',
      high: 30,
      low: 24,
      floodRisk: 'Low',
      icon: 'rain'
    },
    {
      condition: 'Partly cloudy',
      high: 31,
      low: 25,
      floodRisk: 'Low',
      icon: 'sun'
    },
    {
      condition: 'Cloudy',
      high: 30,
      low: 25,
      floodRisk: 'Low',
      icon: 'rain'
    },
    {
      condition: 'Light rain',
      high: 29,
      low: 24,
      floodRisk: 'Low',
      icon: 'rain'
    }
  ],
  current: [
    {
      condition: 'Partly cloudy',
      high: 30,
      low: 25,
      floodRisk: 'Low',
      icon: 'sun'
    },
    {
      condition: 'Mostly sunny',
      high: 31,
      low: 25,
      floodRisk: 'Low',
      icon: 'sun'
    },
    {
      condition: 'Cloudy',
      high: 30,
      low: 24,
      floodRisk: 'Low',
      icon: 'rain'
    },
    {
      condition: 'Passing showers',
      high: 29,
      low: 24,
      floodRisk: 'Low',
      icon: 'rain'
    },
    {
      condition: 'Partly cloudy',
      high: 30,
      low: 25,
      floodRisk: 'Low',
      icon: 'sun'
    },
    {
      condition: 'Mostly sunny',
      high: 31,
      low: 25,
      floodRisk: 'Low',
      icon: 'sun'
    },
    {
      condition: 'Cloudy',
      high: 30,
      low: 24,
      floodRisk: 'Low',
      icon: 'rain'
    }
  ]
};
const locationWeatherData = {
  home: {
    condition: 'heavyRain',
    temperature: 28,
    rainDuration: 1,
    rainfall: 'Heavy',
    waterDepthM: 0.10,
    waterRiseM: 0.02,
    peakLevel: 1.82
  },
  campus: {
    condition: 'drizzle',
    temperature: 29,
    rainDuration: 1,
    rainfall: 'Light',
    waterDepthM: 0.02,
    waterRiseM: 0,
    peakLevel: 0.62
  },
  current: {
    condition: 'partlyCloudy',
    temperature: 30,
    rainDuration: 0,
    rainfall: 'None',
    waterDepthM: 0,
    waterRiseM: 0,
    peakLevel: 0.35
  }
};
const days = weekForecast.map(day => day.shortDay);
const highRiskAfterHours = 4;
const floodPeakInHours = 3;
const clearAndSafeInHours = 8;
const weatherConditions = {
  heavyRain: {
    label: 'Heavy rain',
    title: 'Stay safe during heavy rain',
    summary: 'Take precautions now and be ready to move if water levels rise.'
  },
  drizzle: {
    label: 'Light rain',
    title: 'Stay safe during light rain',
    summary: 'Stay aware of changing conditions and prepare before rain intensifies.'
  },
  partlyCloudy: {
    label: 'Partly cloudy',
    title: 'Stay aware of changing conditions',
    summary: 'No rain is expected in this illustrative forecast. Keep checking local updates.'
  }
};
function weatherAssetSrc(condition, icon = '') {
  const normalizedCondition = String(condition || '').toLowerCase();
  if (icon === 'sun' || normalizedCondition.includes('sun')) return '/floodwise-weather-sun.png';
  if (normalizedCondition.includes('cloud')) return '/floodwise-weather-cloud.png';
  return '/floodwise-weather-rain.png';
}
function getFloodRisk(condition,
  heavyRainDurationHours) {
  if (condition === 'heavyRain') return heavyRainDurationHours >= highRiskAfterHours ? 'High' : 'Moderate';
  return 'Low';
}
const weatherGuideSteps = {
  heavyRain: [
    {
      id: 'alerts',
      text: 'Follow official weather alerts and monitor nearby water levels.'
    },
    {
      id: 'prepare-kit',
      text: 'Prepare an emergency kit.'
    },
    {
      id: 'move-valuables',
      text: 'Move documents, medicines, and valuables to a higher level.'
    },
    {
      id: 'charge-phone',
      text: 'Keep your phone charged and stay indoors; avoid nonessential trips.'
    },
    {
      id: 'protect-home',
      text: 'If water starts entering your home, move to higher ground and switch off electricity only if it is safe.'
    },
    {
      id: 'evacuate',
      text: 'Go to the nearest shelter if water rises quickly or officials advise evacuation. Never walk or drive through floodwater.'
    }
  ],
  drizzle: [
    {
      id: 'alerts',
      text: 'Check the forecast and local flood alerts.'
    },
    {
      id: 'prepare-kit',
      text: 'Prepare an emergency kit.'
    },
    {
      id: 'drains',
      text: 'Check drains and nearby water levels only from a safe, dry place.'
    },
    {
      id: 'charge-phone',
      text: 'Keep your phone charged and important items ready to move.'
    },
    {
      id: 'avoid-water',
      text: 'Avoid standing water and adjust travel plans if rainfall intensifies.'
    },
    {
      id: 'evacuate',
      text: 'If water rises or officials advise evacuation, move to higher ground or the nearest shelter. Never cross floodwater.'
    }
  ]
};
const emergencyKitItems = [
  {
    id: 'food-water',
    label: 'Drinking water & non-perishable food'
  },
  {
    id: 'first-aid',
    label: 'First-aid kit & personal medication'
  },
  {
    id: 'flashlight',
    label: 'Flashlight & spare batteries'
  },
  {
    id: 'power-bank',
    label: 'Power bank & charging cable'
  },
  {
    id: 'documents',
    label: 'Important documents in a waterproof pouch'
  },
  {
    id: 'clothing',
    label: 'Clothing & hygiene supplies'
  }
];
function Icon({
    icon: I,
    size = 20,
    ...props
  }) {
  return <I size={
    size
  }
    strokeWidth={
    1.8
  }
    {
    ...props
  }
  />;
  }
function GreetingWeatherIcon() {
  return <svg className="greeting-weather-icon"
    viewBox="0 0 48 40"
    aria-hidden="true">
  <g fill="none"
      stroke="#29264d"
      strokeWidth="2.5"
      strokeLinecap="round"><circle cx="38"
        cy="8"
        r="5"
        fill="#ffd978"/><path d="M38 1V0M45 3l2-2M46 10h2M31 2l-2-2"/></g>
  <path d="M11 33c-5 0-8-3-8-7s3-7 7-7c1-5 5-8 10-8 4 0 8 2 10 6 1-1 3-2 5-2 5 0 8 4 8 8 3 1 5 3 5 6 0 3-3 5-7 5H11Z"
      fill="#8fc5e8"/>
  <path d="M16 25c1 2 2 2 3 0m7 0c1 2 2 2 3 0m-8 4c2 2 4 2 6 0"
      fill="none"
      stroke="#29264d"
      strokeWidth="1.8"
      strokeLinecap="round"/>
</svg>;
  }
function WeatherArt({
    small = false
  }) {
  return <div className={
    `weather-art ${small ? 'small' : ''}`
}
    aria-hidden="true"><svg viewBox="0 0 150 112">
  <path d="M31 77C19 77 10 69 10 58C10 47 18 39 29 39C30 23 42 11 57 11C68 11 77 17 81 26C85 18 93 13 103 13C117 13 128 25 128 39C139 40 146 48 146 59C146 69 138 77 127 77H31Z"
      fill="#F7FBFF"
      stroke="#B8CFE7"
      strokeWidth="2"
      strokeLinejoin="round"/>
  <g fill="#378FE0">
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(23 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(47 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(71 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(95 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(119 79)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(35 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(59 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(83 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(107 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(131 87)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(23 95)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(47 95)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(71 95)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(95 95)"/>
    <path d="M0 0C-2 4-5 8-5 9a5 5 0 1 0 10 0C5 8 2 4 0 0Z"
        transform="translate(119 95)"/>
  </g>
</svg></div>;
}
function HouseArt() {
  return <svg className="house-art"
    viewBox="0 0 420 230"
    aria-hidden="true"><defs><linearGradient id="water"
        x2="0"
        y2="1"><stop stopColor="#79c8ff"/><stop offset="1"
          stopColor="#3e94f3"/></linearGradient><linearGradient id="sky"
        x2="0"
        y2="1"><stop stopColor="#d7edff"/><stop offset="1"
          stopColor="#edf8ff"/></linearGradient></defs><rect width="420"
      height="230"
      rx="18"
      fill="url(#sky)"/><circle cx="342"
      cy="50"
      r="26"
      fill="#fff0b0"/><path d="M0 143Q70 79 145 145Q240 90 420 140V230H0"
      fill="#a8dcd5"/><path d="M35 178V109M22 144Q0 112 23 93Q47 72 57 107Q78 121 55 145"
      fill="#73c8b4"
      stroke="#73c8b4"
      strokeWidth="7"/><path d="M353 178V117M339 141Q316 109 339 90Q363 69 376 110Q398 128 372 146"
      fill="#7ccab7"
      stroke="#7ccab7"
      strokeWidth="7"/><path d="M133 100L218 43L298 103V190H133Z"
      fill="#fff1d5"/><path d="M121 105L218 36L310 103L301 115L218 58L130 119Z"
      fill="#4a75b0"/><path d="M140 105L218 58L296 109"
      fill="#f1dcae"/><rect x="196"
      y="129"
      width="38"
      height="61"
      rx="4"
      fill="#6d93ba"/><rect x="151"
      y="121"
      width="27"
      height="30"
      rx="3"
      fill="#8ecdf0"/><path d="M164 121V151M151 135H178"
      stroke="#fff"
      strokeWidth="3"/><rect x="252"
      y="121"
      width="27"
      height="30"
      rx="3"
      fill="#8ecdf0"/><path d="M265 121V151M252 135H279"
      stroke="#fff"
      strokeWidth="3"/><path d="M0 190Q50 182 108 190T220 191T330 188T440 190V230H0Z"
      fill="url(#water)"/><path d="M0 202Q55 193 110 202T221 203T332 199T440 202M20 218Q65 208 110 218M258 218Q302 208 350 218"
      fill="none"
      stroke="#c4edff"
      strokeWidth="3"
      opacity=".8"/></svg>;
  }
function Chart({
    compact = false,
    peakLevel = 1.82
  }) {
  const peakY = Math.max(12,
    140 - peakLevel / 2 * 130);
  const curve = `M0 132 C75 128 125 ${peakY + 28} 210 ${peakY + 20} S310 ${peakY + 5} 360 ${peakY} S445 ${peakY + 19} 500 ${peakY + 29} S560 128 600 132`;
return <div className={
  `chart ${compact ? 'compact' : ''}`
}><div className="chart-scale"><span>2.0 m</span><span>1.5 m</span><span>1.0 m</span><span>0.5 m</span></div><div className="chart-plot"><svg viewBox="0 0 600 160"
      preserveAspectRatio="none"
      role="img"
      aria-label={
  `Illustrative water level reaches a ${peakLevel.toFixed(2)} meter peak in 3 hours, then recedes through hour 5`
}><defs><linearGradient id="area"
          x1="0"
          y1="0"
          x2="0"
          y2="1"><stop offset="0%"
            stopColor="#4799ff"
            stopOpacity=".35"/><stop offset="100%"
            stopColor="#4799ff"
            stopOpacity=".01"/></linearGradient></defs><path d={
  `${curve} L600 160 L0 160Z`
}
        fill="url(#area)"/><path d={
  curve
}
        fill="none"
        stroke="#428fff"
        strokeWidth="3"/><path d={
  `M360 ${peakY}V160`
}
        stroke="#70afff"
        strokeDasharray="5 5"/><circle cx="360"
        cy={
  peakY
}
        r="5"
        fill="#428fff"
        stroke="white"
        strokeWidth="3"/></svg><div className="peak">Peak {
  peakLevel.toFixed(2)
} m · +3h</div><div className="chart-times">{
  [
    'Now',
    '+1h',
    '+2h',
    '+3h',
    '+4h',
    '+5h'
  ].map(t => <span key={
      t
    }>{
      t
    }</span>)
}</div></div></div>;
}
function MapArt({
    route = null,
    place,
    showRisk,
    shelters = [],
    selectedShelterId = '',
    onShelterSelect = () => {},
    onShelterDetails = () => {}
  }) {
  return <div className="map-art"><svg viewBox="0 0 600 400"
      preserveAspectRatio="none"
      aria-label={
    `Illustrative map of ${place.city}`
}>
    <rect width="600"
      height="400"
      fill="#e9eef1"/>
    <g fill="#d6e9dc"><path d="M20 20H140V90H30Z"/><path d="M280 130L350 105L390 164L320 194Z"/><path d="M455 240L535 210L580 310L492 339Z"/><path d="M60 280L143 254L173 348L89 380Z"/><path d="M440 10H540V80H440Z"/></g>
    <g stroke="#fff"
      strokeWidth="13"
      fill="none"><path d="M-50 80L650 270M-40 220L620 40M90 -40L230 450M280 -40L440 450M540 -30L60 450"/><path d="M0 345L610 190M0 28L600 390"
        strokeWidth="7"/></g>
    <g stroke="#d6dfe7"
      strokeWidth="1.5"
      fill="none"><path d="M-50 80L650 270M-40 220L620 40M90 -40L230 450M280 -40L440 450M540 -30L60 450"/></g>
    <path d="M120 -20C220 90 80 135 160 210S255 270 220 430"
      fill="none"
      stroke="#b1dafa"
      strokeWidth="24"/>
    {
  route && <><path d={
    route.mapPath
  }
        stroke="#fff"
        strokeWidth="12"
        fill="none"
        strokeLinejoin="round"/><path d={
    route.mapPath
  }
        stroke="#448eff"
        strokeWidth="7"
        fill="none"
        strokeLinejoin="round"/><circle cx={
    route.mapPoint[
      0
    ]
  }
        cy={
    route.mapPoint[
      1
    ]
  }
        r="10"
        fill="#448eff"
        stroke="#fff"
        strokeWidth="5"/></>
}
    <g fill="#8a98a6"
      fontFamily="sans-serif"
      fontSize="12"><text x="335"
        y="66">{
  place.mapLabels[
    0
  ]
}</text><text x="72"
        y="242">{
  place.mapLabels[
    1
  ]
}</text><text x="336"
        y="323">{
  place.mapLabels[
    2
  ]
}</text></g>
  </svg>
    <div className="map-pin pin-home"
    style={
  {
    left: place.id === 'home' ? '42%' : '52%',
    top: place.id === 'home' ? '64%' : '48%'
  }
  }>{
  place.id === 'home' ? <Home size={
    19
  }/> : <MapPin size={
    19
  }/>
}</div>
    {
  place.id === 'home' && <><div className="map-pin pin-school"><ShieldCheck size={
    20
  }/></div><div className="map-pin pin-mall"><ShieldCheck size={
    20
  }/></div></>
}
    {
  showRisk && <><div className="map-risk-zone"
      style={
    {
      left: place.id === 'home' ? '42%' : '52%',
      top: place.id === 'home' ? '64%' : '48%'
    }
    }/><div className="map-warning"
      style={
    {
      left: place.id === 'home' ? '42%' : '52%',
      top: place.id === 'home' ? '64%' : '48%'
    }
    }><TriangleAlert size={
    19
  }/></div></>
}
    {shelters.map(shelter => <button
      key={shelter.id}
      className={`shelter-map-marker${selectedShelterId === shelter.id ? ' is-selected' : ''}`}
      style={{ left: `${shelter.mapPoint[0] / 6}%`, top: `${shelter.mapPoint[1] / 4}%` }}
      onClick={() => onShelterSelect(shelter.id)}
      aria-label={`Select shelter ${shelter.name}`}
    ><House size={18}/></button>)}
    {selectedShelterId && shelters.find(shelter => shelter.id === selectedShelterId) && (() => {
      const shelter = shelters.find(item => item.id === selectedShelterId);
      return <button
        className="shelter-map-popup"
        style={{ left: `${shelter.mapPoint[0] / 6}%`, top: `${shelter.mapPoint[1] / 4}%` }}
        onClick={() => onShelterDetails(shelter.id)}
        aria-label={`Open details for ${shelter.name}`}
      ><span className="shelter-popup-thumbnail"><HouseArt/></span><span className="shelter-popup-copy"><strong>{shelter.name}</strong><small>{shelter.address || 'Address unavailable'}</small><small>Estimated capacity · {shelter.capacity} people</small></span><ChevronRight size={18}/></button>;
    })()}
    <div className="map-caption">Map illustration · {
  place.name
}</div>
  </div>;
}
function ShelterDirectory({
    shelters,
    onSelect
  }) {
  const sortedShelters = shelters.slice().sort((a,
      b) => parseFloat(a.distance) - parseFloat(b.distance));
  return <div className="shelter-directory"><h2>All Nearby Shelters</h2>{
    sortedShelters.map(shelter => <article className="shelter-directory-item"
          key={
        shelter.id
      }><div className="shelter-directory-heading"><h3>{
        shelter.name
      }</h3></div><div className="shelter-directory-details"><div><small>Distance</small><strong>{
        shelter.distance
      } · {
        shelter.travel
      }</strong></div></div><div className="shelter-directory-facilities"><small>Facilities</small><div>{
        shelter.facilities.map(facility => <span key={
            facility
          }>{
            facility
          }</span>)
      }</div></div><button className="secondary-button"
            onClick={
        () => onSelect(shelter.id)
      }><Navigation size={
        15
      }/>Go to shelter</button></article>)
  }</div>;
}
function Card({
    children,
    className = ''
  }) {
  return <section className={
    `card ${className}`
}>{
  children
}</section>;
}
function DemoPasswordForm({
    defaultIdentifier,
    onSubmit,
    onCancel,
    onCancelLabel = 'Back to Login'
  }) {
  return <>
    <p className="muted">Enter the email address or phone number linked to your account.</p>
    <form onSubmit={
    onSubmit
  }>
      <label>Email or phone number<input type="text"
        name="reset-identifier"
        defaultValue={
    defaultIdentifier
  }
        placeholder="Enter email or phone number"
        required
        autoComplete="off"/></label>
      <label>New password<input type="password"
        name="new-password"
        placeholder="At least 8 characters"
        required
        minLength={
    8
  }
        autoComplete="new-password"/></label>
      <label>Confirm new password<input type="password"
        name="confirm-password"
        placeholder="Re-enter new password"
        required
        minLength={
    8
  }
        autoComplete="new-password"/></label>
      <button className="primary-button"
      type="submit">Change password</button>
    </form>
    <button className="text-button login-back-link"
    type="button"
    onClick={
    onCancel
  }>{
    onCancelLabel
  }</button>
    <p className="login-demo-note">Password changes apply to this device; no verification is sent.</p>
  </>;
}
function SectionHeading({
    title,
    subtitle,
    children
  }) {
  return <div className="section-heading"><div><h2>{
    title
  }</h2>{
    subtitle && <p>{
      subtitle
    }</p>
  }</div>{
    children
  }</div>;
  }
function Toggle({
    on,
    onChange,
    label
  }) {
  return <button type="button"
    className={
    `toggle ${on ? 'on' : ''}`
}
    role="switch"
    aria-checked={
  on
}
    aria-label={
  label
}
    onClick={
  onChange
}><span/></button>;
}
function getWaterHeightEstimate(depthM,
  heightCm) {
  if (depthM <= 0) return 'no standing water';
  if (depthM <= 0.03) return 'below ankle height';
  const ratio = depthM / (heightCm / 100);
  if (ratio < 0.1) return 'ankle height';
  if (ratio < 0.2) return 'lower-leg height';
  if (ratio < 0.32) return 'knee height';
  if (ratio < 0.45) return 'upper-thigh height';
  if (ratio < 0.56) return 'hip height';
  if (ratio < 0.72) return 'waist height';
  if (ratio < 0.86) return 'chest height';
  if (ratio < 1) return 'shoulder height';
  return 'above-head height';
}
function FloodLevelArt({
    heightCm,
    depthM
  }) {
  const houseTop = 36;
  const houseGround = 190;
  const houseHeightM = 2;
  const personGround = houseGround;
  const personHeight = (heightCm / 100) * ((houseGround - houseTop) / houseHeightM);
  const personTop = personGround - personHeight;
  const personScale = heightCm / 175;
  const waterlineY = personGround - depthM * ((houseGround - houseTop) / houseHeightM);
  const estimate = getWaterHeightEstimate(depthM,
    heightCm);
  return <svg className="flood-person-art"
    viewBox="0 0 420 230"
    role="img"
    aria-label={
    `Illustration of a ${heightCm} cm person standing in water at approximately ${estimate}.`
}>
    <g transform={
  `translate(0 ${personGround}) scale(${personScale}) translate(0 -190)`
}
    fill="#45678b"
    stroke="#45678b"
    strokeWidth="7"
    strokeLinecap="round"
    strokeLinejoin="round">
      <circle cx="81"
      cy="64"
      r="7"
      stroke="none"/>
      <path d="M75 73Q81 69 87 73L90 110L86 118H76L72 110Z"
      stroke="none"/>
      <path d="M75 78L66 105M87 78L96 105"
      fill="none"/>
      <path d="M77 115L74 187M85 115L89 187"
      fill="none"/>
      <path d="M70 190H79M86 190H96"
      fill="none"/>
    </g>
    <path d={
  `M0 ${waterlineY}Q52 ${waterlineY - 5} 105 ${waterlineY}T210 ${waterlineY + 2}T315 ${waterlineY - 2}T420 ${waterlineY}V230H0Z`
}
    fill="#48a5e8"
    fillOpacity=".72"/>
    <path d={
  `M0 ${waterlineY}Q52 ${waterlineY - 5} 105 ${waterlineY}T210 ${waterlineY + 2}T315 ${waterlineY - 2}T420 ${waterlineY}`
}
    fill="none"
    stroke="#e2f5ff"
    strokeWidth="3"
    opacity=".9"/>
    <path d={
  `M117 ${personTop}V${personGround}M112 ${personTop}H122M112 ${personGround}H122M315 ${houseTop}V${houseGround}M310 ${houseTop}H320M310 ${houseGround}H320`
}
    fill="none"
    stroke="#fff"
    strokeWidth="2"
    strokeDasharray="4 4"
    opacity=".95"/>
  </svg>;
}
function App() {
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashExiting, setSplashExiting] = useState(false);
  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setSplashExiting(true), 3000);
    const hideTimer = window.setTimeout(() => setSplashVisible(false), 3500);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);
  useEffect(() => {
    if (!isLocalTestingEnvironment()) return;
    let cancelled = false;
    const seedDevelopmentAccount = async () => {
      try {
        await ensureDevelopmentDummyAccount();
      } catch (error) {
        console.error('Unable to prepare the development test account.', error);
      }
    };
    seedDevelopmentAccount();
    return () => {
      cancelled = true;
    };
  }, []);
  const [
    page,
    setPage
  ] = useState(() => {
    if (localStorage.getItem('air-onboarding-complete') !== 'true') return 'welcome';
    const hasAccount = localStorage.getItem(demoAccountStorageKey) || (isLocalTestingEnvironment() && localStorage.getItem(devDummyAccountStorageKey));
    return hasAccount && localStorage.getItem('air-demo-session') === 'true' ? 'dashboard' : 'auth-choice';
  });
  const [
    profileDetails,
    setProfileDetails
  ] = useState(getStoredProfileDetails);
  const [
    savedLocations,
    setSavedLocations
  ] = useState(getStoredSavedLocations);
  const [
    loginMode,
    setLoginMode
  ] = useState('signin');
  const [
    hasDemoAccount,
    setHasDemoAccount
  ] = useState(() => localStorage.getItem(demoAccountStorageKey) !== null);
  const [
    loginMessage,
    setLoginMessage
  ] = useState('');
  const [
    storedSelectedLocationId,
    setSelectedLocationId
  ] = useState(() => localStorage.getItem('air-selected-location') || 'home');
  const [
    currentCoordinates,
    setCurrentCoordinates
  ] = useState(null);
  const [
    currentLocationError,
    setCurrentLocationError
  ] = useState('');
  const [
    heightCm,
    setHeightCm
  ] = useState(() => {
      const stored = Number(localStorage.getItem('air-height-cm'));
      return Number.isInteger(stored) && stored >= 100 && stored <= 250 ? stored : 175;
      });
  const [
    completedGuideSteps,
    setCompletedGuideSteps
  ] = useState({});
  const [
    checkedKitItems,
    setCheckedKitItems
  ] = useState({});
  const [
    modal,
    setModal
  ] = useState(null);
  const [
    readNotifications,
    setReadNotifications
  ] = useState({});
  const [
    notifications,
    setNotifications
  ] = useState(() => localStorage.getItem('air-notifications') !== 'false');
  const [
    period,
    setPeriod
  ] = useState('Weekly');
  const [
    route,
    setRoute
  ] = useState('');
  const [
    selectedShelterId,
    setSelectedShelterId
  ] = useState('');
  const [
    featuredSheltersOnly,
    setFeaturedSheltersOnly
  ] = useState(false);
  const [
    toast,
    setToast
  ] = useState('');
  const locationOptions = [
    ...savedLocations,
    currentLocation
  ];
  const selectedLocationId = locationOptions.some(place => place.id === storedSelectedLocationId) ? storedSelectedLocationId : savedLocations[
    0
  ]?.id || defaultHomeLocation.id;
  const selectedLocation = locationOptions.find(place => place.id === selectedLocationId) || defaultHomeLocation;
  const activeLocationId = selectedLocation.id;
  const displayName = profileDetails.name.trim() || defaultProfileDetails.name;
  const firstName = displayName.split(/\s+/)[
    0
  ];
  const profileInitials = displayName.split(/\s+/).slice(0,
    2).map(part => part[
      0
    ]).join('').toUpperCase();
  const activePlace = selectedLocation.id === 'current' ? {
    ...selectedLocation,
    address: currentCoordinates
      ? `${currentCoordinates.latitude.toFixed(5)}, ${currentCoordinates.longitude.toFixed(5)} (±${Math.round(currentCoordinates.accuracy)} m)`
      : currentLocationError || 'Allow location access to find your position'
  }
: selectedLocation.id === 'home' ? {
  ...selectedLocation,
  address: profileDetails.address
}
: selectedLocation;
  const primaryPlace = {
  ...(savedLocations.find(place => place.primary) || savedLocations[
      0
    ] || defaultHomeLocation),
  address: profileDetails.address
};
  const selectedShelter = shelters.find(shelter => shelter.id === route) || null;
  const highlightedShelter = shelters.find(shelter => shelter.id === selectedShelterId) || null;
  const activeWeatherData = locationWeatherData[
  activeLocationId
] || locationWeatherData.campus;
  const activeWeather = weatherConditions[
  activeWeatherData.condition
];
  const activeGuideSteps = weatherGuideSteps[
  activeWeatherData.condition
] || weatherGuideSteps.drizzle;
  const currentFloodRisk = getFloodRisk(activeWeatherData.condition,
  activeWeatherData.rainDuration);
  const upcomingFloodRisk = getFloodRisk(activeWeatherData.condition,
  activeWeatherData.rainDuration + floodPeakInHours);
  const activeWeeklyProfile = weeklyWeatherProfiles[
  activeLocationId
] || weeklyWeatherProfiles.campus;
  const activeWeekForecast = activeLocationId === 'home' ? weekForecast : weekForecast.map((day,
    index) => ({
      ...day,
      ...activeWeeklyProfile[
        index
      ]
    }));
  const notificationItems = [
    {
    id: 'flood-warning',
    title: `Weather update · ${activePlace.name}`,
  text: `${activeWeather.label} at ${activePlace.name}. Flood risk is ${currentFloodRisk.toLowerCase()} now${upcomingFloodRisk !== currentFloodRisk ? ` and may become ${upcomingFloodRisk.toLowerCase()} within 3 hours` : ''}. This forecast is illustrative and not live.`,
time: '5 min ago',
icon: TriangleAlert,
color: 'pale-red',
destination: 'forecast'
},
    {
  id: 'water-level',
  title: `Water level · ${activePlace.name}`,
text: `Illustrative water level is ${activeWeatherData.waterDepthM.toFixed(2)} m, changing by ${activeWeatherData.waterRiseM.toFixed(2)} m in the last hour.`,
time: '15 min ago',
icon: Waves,
color: 'blue',
destination: 'monitor'
},
    {
  id: 'home-status',
  title: `Area status · ${activePlace.name}`,
text: `${activePlace.name} has ${activeWeather.label.toLowerCase()} conditions and ${currentFloodRisk.toLowerCase()} flood risk; these conditions are illustrative.`,
time: '30 min ago',
icon: ShieldCheck,
color: 'green',
destination: 'monitor'
}
  ];
  const allNotificationsRead = notificationItems.every(item => readNotifications[
    item.id
  ]);
  const completedKitItemCount = emergencyKitItems.filter(item => checkedKitItems[
    item.id
  ]).length;
  const allKitItemsReady = completedKitItemCount === emergencyKitItems.length;
  const navigate = (id) => {
  setPage(id);
  setRoute('');
  document.querySelector('.main-shell')?.scrollTo({
      top: 0,
      behavior: 'instant'
    });
  };
  const notify = (message) => {
  setToast(message);
  window.setTimeout(() => setToast(''),
    3500);
  };
  const selectLocation = (id) => {
    setSelectedLocationId(id);
    setModal(null);
    setRoute('');
    if (id !== 'current') {
      localStorage.setItem('air-selected-location',
      id);
      return;
    }
    setCurrentCoordinates(null);
    setCurrentLocationError('');
    if (!navigator.geolocation) {
      const message = 'Location access is not available in this browser.';
      setCurrentLocationError(message);
      notify(message);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({
        coords
      }) => {
      setCurrentCoordinates({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy
        });
      setCurrentLocationError('');
      },
      (error) => {
      const message = error.code === 1 ? 'Location permission was denied.' : 'Unable to detect your current location. Try again.';
      setCurrentLocationError(message);
      notify(message);
      },
      {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000
    }
    );
  };
  const saveNewLocation = (place) => {
    if (savedLocations.some(location => location.id === place.id)) {
      notify(`${place.name} is already in My locations.`);
      setModal('locations');
      return;
    }
    const nextLocations = [
  ...savedLocations,
  place
];
    try {
      localStorage.setItem('air-saved-locations',
    JSON.stringify(nextLocations));
      localStorage.setItem('air-selected-location',
    place.id);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save this location.');
      return;
    }
    setSavedLocations(nextLocations);
    setSelectedLocationId(place.id);
    setRoute('');
    setModal(null);
    notify(`${place.name} added to My locations.`);
  };
  const addCampusLocation = () => saveNewLocation(campusLocation);
  const addCustomLocation = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get('location-name')).trim();
    const address = String(formData.get('location-address')).trim();
    if (!name || !address) {
      notify('Enter a location name and full address.');
      return;
    }
    saveNewLocation({
      id: `saved-${Date.now()}`,
      name,
      city: '',
      shortLabel: name,
      address,
      primary: false,
      mapLabels: [
      name.toUpperCase().slice(0,
        20),
      'NEARBY AREA',
      'LOCAL AREA'
    ]
    });
  };
  const toggleNotifications = () => {
    const next = !notifications;
    setNotifications(next);
    localStorage.setItem('air-notifications',
    String(next));
    notify(next ? 'Notifications turned on' : 'Notifications turned off');
  };
  const saveProfile = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const next = {
      name: String(formData.get('profile-name')).trim(),
      email: String(formData.get('profile-email')).trim(),
      phone: String(formData.get('profile-phone')).trim(),
      address: String(formData.get('profile-address')).trim()
    };
    const height = Number(formData.get('height'));
    if (Object.values(next).some(value => !value) || !Number.isInteger(height) || height < 100 || height > 250) {
      notify('Please complete every profile field.');
      return;
    }
    const nextLocations = savedLocations.map(place => place.id === 'home' ? {
      ...place,
      address: next.address
    }
    : place);
    try {
      const account = getStoredDemoAccount();
      if (account) {
        account.email = next.email;
        account.phone = next.phone;
        localStorage.setItem(demoAccountStorageKey,
        JSON.stringify(account));
      }
      localStorage.setItem('air-profile-details',
      JSON.stringify(next));
      localStorage.setItem('air-height-cm',
      String(height));
      localStorage.setItem('air-saved-locations',
      JSON.stringify(nextLocations));
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to save profile changes.');
      return;
    }
    setProfileDetails(next);
    setHeightCm(height);
    setSavedLocations(nextLocations);
    setModal(null);
    notify('Profile updated');
  };
  const signOut = () => {
    setModal(null);
    setSelectedLocationId('home');
    localStorage.setItem('air-selected-location',
    'home');
    localStorage.removeItem('air-demo-session');
    setLoginMode('signin');
    setLoginMessage('');
    setPage('auth-choice');
  };
  const handleDemoLogin = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const identifier = String(formData.get('demo-identifier'));
      let account = getStoredDemoAccount();
      if (!account || !demoIdentifierMatches(account, identifier)) {
        account = isLocalTestingEnvironment() ? await ensureDevelopmentDummyAccount() : null;
      }
      if (!account) {
        notify('No account was found on this device. Choose Register to create one.');
        return;
      }
      if (!demoIdentifierMatches(account, identifier)) {
        notify('Email or phone number was not found.');
        return;
      }
      const submittedHash = await deriveDemoPasswordHash(String(formData.get('demo-password')),
      account.salt);
      if (!passwordHashesMatch(submittedHash, account.passwordHash)) {
        notify('Incorrect password.');
        return;
      }
      localStorage.setItem('air-demo-session',
      'true');
      navigate('dashboard');
      notify('Login successful');
    } catch (error) {
      notify(authFailureMessage(error, 'Unable to verify this account.'));
    }
  };
  const handleRegister = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const next = {
      name: String(formData.get('register-name')).trim(),
      email: String(formData.get('register-email')).trim().toLowerCase(),
      phone: String(formData.get('register-phone')).trim(),
      address: String(formData.get('register-address')).trim()
    };
    const height = Number(formData.get('register-height'));
    if (Object.values(next).some(value => !value) || !Number.isInteger(height) || height < 100 || height > 250) {
      notify('Complete all profile fields with a valid height.');
      return;
    }
    if (!isValidEmail(next.email)) {
      notify('Enter a valid email address.');
      return;
    }
    if (!isValidPhoneNumber(next.phone)) {
      notify('Enter a valid phone number with 8 to 15 digits.');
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
      const passwordHash = await deriveDemoPasswordHash(newPassword,
      salt);
      const registeredHome = createRegisteredHomeLocation(next.address);
      localStorage.setItem('air-profile-details',
      JSON.stringify(next));
      localStorage.setItem('air-height-cm',
      String(height));
      localStorage.setItem('air-saved-locations',
      JSON.stringify([
          registeredHome
        ]));
      localStorage.setItem('air-selected-location',
      'home');
      localStorage.setItem('air-onboarding-complete',
      'true');
      localStorage.setItem('air-demo-session',
      'true');
      localStorage.setItem(demoAccountStorageKey,
      JSON.stringify({
          version: 1,
          email: next.email,
          phone: next.phone,
          salt,
          passwordHash
        }));
      setProfileDetails(next);
      setHeightCm(height);
      setSavedLocations([
        registeredHome
      ]);
      setSelectedLocationId('home');
      setHasDemoAccount(true);
      setPage('dashboard');
      notify('Account created');
    } catch (error) {
      notify(authFailureMessage(error, 'Unable to create the account.'));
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
      if (!demoIdentifierMatches(account,
        identifier)) {
        notify('Enter the email address or phone number linked to your account.');
        return;
      }
      const salt = createDemoPasswordSalt();
      account.salt = salt;
      account.passwordHash = await deriveDemoPasswordHash(newPassword,
      salt);
      localStorage.setItem(demoAccountStorageKey,
      JSON.stringify(account));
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
    localStorage.setItem('air-onboarding-complete', 'true');
    setLoginMode('signin');
    setLoginMessage('');
    setPage('login');
  };
  const completeOnboarding = () => {
    localStorage.setItem('air-onboarding-complete',
    'true');
    setPage('register');
  };
  const pageNames = {
  dashboard: 'Overview',
  forecast: 'Flood Forecast',
  weekly: '7-Day Forecast',
  map: 'Shelter Navigation',
  'shelter-detail': 'Shelter Details',
  monitor: 'Location Monitor',
  report: 'Flood report',
  settings: 'Settings',
  profile: 'My profile',
  tips: 'Emergency Guide',
  alerts: 'Notifications',
  'flood-warning': 'Alert',
  login: 'Login',
  register: 'Register',
  'auth-choice': 'Welcome to AIR'
};
  const toggleGuideStep = (id) => setCompletedGuideSteps(current => ({
      ...current,
      [
        id
      ]: !current[
        id
      ]
    }));
  const toggleKitItem = (id) => setCheckedKitItems(current => ({
      ...current,
      [
        id
      ]: !current[
        id
      ]
    }));
  return <>
    <div className="app-shell">
    <div className={`main-shell${page === 'welcome' || page === 'auth-choice' ? ' welcome-shell' : ''}${page === 'map' ? ' shelter-map-shell' : ''}`}>
      <div className="phone-status"
      aria-hidden="true"><span>9:41</span><div><Signal size={
  14
}/><Wifi size={
  14
}/><BatteryFull size={
  19
}/></div></div>
      {
  page !== 'welcome' && page !== 'auth-choice' && page !== 'weekly' && page !== 'forecast' && page !== 'map' && page !== 'flood-warning' && <header className="topbar">
        {
    page === 'dashboard' ? <a className="air-brand"
            href="#"
            onClick={
      e => {
        e.preventDefault();
        navigate('dashboard');
        }
      }><img className="air-brand-mark"
              src="/floodwise-logo.png"
              alt="FloodWise logo"/></a> : [
      'auth-choice',
      'login',
      'register'
    ].includes(page) ? <div className="air-brand"><img className="air-brand-mark"
              src="/floodwise-logo.png"
              alt="FloodWise logo"/></div> : <><button className="icon-button back-button"
            onClick={
      () => navigate(page === 'shelter-detail' ? 'map' : 'dashboard')
    }
            aria-label="Back to Home"><ChevronLeft size={
      22
    }/></button><h1>{
      pageNames[
        page
      ]
    }</h1></>
  }
        <div className="header-actions">{
    ![
      'profile',
      'auth-choice',
      'login',
      'register'
    ].includes(page) && <button className="icon-button header-action"
              onClick={
      () => navigate(page === 'monitor' ? 'settings' : 'alerts')
    }
              aria-label={
      page === 'monitor' ? 'Settings' : 'Notifications'
    }>{
      page === 'monitor' ? <Settings size={
        21
      }/> : <Bell size={
        21
      }/>
    }</button>
    }{
    page === 'dashboard' && <button className="avatar header-avatar"
              onClick={
      () => navigate('profile')
    }
              aria-label="Open profile">{
      profileInitials
    }</button>
  }</div>
      </header>
}
      <main className={
  page === 'dashboard' ? 'home-page' : page === 'welcome' || page === 'auth-choice' ? 'welcome-page' : page === 'weekly' ? 'weekly-page' : page === 'forecast' ? 'forecast-page' : page === 'map' ? 'map-page' : page === 'flood-warning' ? 'flood-warning-page' : page === 'alerts' ? 'alerts-page' : 'inner-page'
}>
      {(page === 'welcome' || page === 'auth-choice') && (
        <>
          <img className="welcome-cloud welcome-cloud-left" src="/floodwise-cloud.png" alt="" aria-hidden="true" />
          <img className="welcome-cloud welcome-cloud-right" src="/floodwise-cloud.png" alt="" aria-hidden="true" />
          <section className="welcome-auth-screen">
            <img className="welcome-mascot" src="/floodwise-cloud-mascot.png" alt="FloodWise smiling cloud mascot" />
            <h1>Welcome to AIR</h1>
            <p className="welcome-auth-subtitle">Create an account to get started, or log in if you already have one.</p>
            <div className="welcome-auth-card">
              <button className="primary-button welcome-auth-primary" onClick={completeOnboarding}>Create Account</button>
              <button className="secondary-button welcome-auth-secondary" onClick={openLogin}>Login</button>
              <div className="welcome-auth-divider"><span>or</span></div>
              <div className="welcome-social-actions">
                <button type="button" className="welcome-social-button" aria-label="Continue with Google" onClick={() => notify('Google sign-in is not configured yet.')}>
                  <svg viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.7h11c-.5 2.5-1.9 4.6-4.1 6v5h6.6c3.9-3.6 6.1-8.8 6.1-14.6z" />
                    <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.2C9.2 39.5 16 44 24 44z" />
                    <path fill="#FBBC05" d="M12.6 27.7c-.4-1.2-.7-2.4-.7-3.7s.2-2.5.7-3.7v-5.2H5.8C4.4 17.9 3.6 20.8 3.6 24s.8 6.1 2.2 8.9l6.8-5.2z" />
                    <path fill="#EA4335" d="M24 9.2c3 0 5.7 1 7.8 3l5.8-5.8C34.1 3.1 29.5 1.2 24 1.2 16 1.2 9.2 5.7 5.8 12.9l6.8 5.2C14.2 12.8 18.7 9.2 24 9.2z" />
                  </svg>
                </button>
                <button type="button" className="welcome-social-button" aria-label="Continue with Apple" onClick={() => notify('Apple sign-in is not configured yet.')}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="currentColor" d="M16.37 1.43c0 1.14-.41 2.25-1.16 3.1-.83.93-2.18 1.66-3.53 1.57-.17-1.1.39-2.27 1.1-3.06 1.19-1.27 2.53-1.58 3.59-1.61ZM20.99 16.67c-.57 1.27-.84 1.84-1.57 2.97-1.02 1.57-2.46 3.53-4.24 3.54-1.58.02-1.99-1.03-4.13-1.02-2.14.01-2.59 1.04-4.17 1.03-1.78-.02-3.15-1.8-4.17-3.37-2.86-4.4-3.16-9.56-1.39-12.31 1.26-1.96 3.26-3.11 5.15-3.11 1.93 0 3.14 1.04 4.71 1.04 1.53 0 2.46-1.04 4.68-1.04 1.68 0 3.46.92 4.72 2.51-4.15 2.27-3.48 8.2.41 9.76Z" />
                  </svg>
                </button>
              </div>
            </div>
          </section>
        </>
      )}
      {
  page === 'flood-warning' && <div className="flood-warning-screen">
      <header className="flood-warning-header">
        <button className="icon-button" onClick={() => navigate('dashboard')} aria-label="Back to Home"><ChevronLeft size={22}/></button>
        <h1>Alert</h1>
        <span aria-hidden="true"/>
      </header>
      <img className="flood-warning-bell" src="/floodwise-alert.png" alt="Yellow warning bell with red notification waves"/>
      <section className="flood-warning-copy">
        <h2>Flood Warning!</h2>
        <p>High risk of flooding in your area within the next 3 hours.</p>
      </section>
      <section className="flood-warning-recommendations" aria-label="Safety recommendations">
        <div className="flood-warning-recommendation"><Home size={21}/><span>Move valuables to higher places.</span></div>
        <div className="flood-warning-recommendation"><ShieldCheck size={21}/><span>Prepare emergency kit.</span></div>
        <div className="flood-warning-recommendation"><MapPin size={21}/><span>Check nearby shelters.</span></div>
      </section>
      <button className="primary-button flood-warning-confirm" onClick={() => navigate('alerts')}>Got it</button>
    </div>
}
      {
  page === 'login' && <Card className="login-card">{
    loginMode === 'signin' ? <><h2>Login to AIR</h2><p className="muted">Enter your email or phone number and password.</p>{
      loginMessage && <p className="login-success-note"
                role="status">{
        loginMessage
      }</p>
    }<form onSubmit={
      handleDemoLogin
    }><label>Email or phone number<input type="text"
                  name="demo-identifier"
                  placeholder="Enter email or phone number"
                  required
                  autoComplete="off"/></label><label>Password<input type="password"
                  name="demo-password"
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"/></label><button className="text-button login-forgot-link"
                type="button"
                onClick={
      showPasswordReset
    }>Forgot password?</button><button className="primary-button"
                type="submit">Login</button></form><button className="text-button login-back-link"
              type="button"
              onClick={
      () => setPage('auth-choice')
    }>Back to choices</button><p className="login-demo-note">Account access is limited to this device.</p></> : <><h2>Change password</h2><DemoPasswordForm defaultIdentifier={
      profileDetails.email
    }
              onSubmit={
      handleDemoPasswordChange
    }
              onCancel={
      () => setLoginMode('signin')
    }/></>
  }</Card>
}
      {
  page === 'register' && <Card className="login-card register-card"><h2>Create your AIR account</h2><p className="muted">Add your details to get started.</p><form onSubmit={
    handleRegister
  }><label>Name<input name="register-name"
                placeholder="Your full name"
                required
                maxLength={
    60
  }
                autoComplete="name"/></label><label>Email<input type="email"
                name="register-email"
                placeholder="you@example.com"
                required
                maxLength={
    100
  }
                autoComplete="email"/></label><label>Phone number<input type="tel"
                name="register-phone"
                placeholder="+62"
                required
                maxLength={
    30
  }
                autoComplete="tel"/></label><label>Height (cm)<input type="number"
                name="register-height"
                placeholder="e.g. 170"
                min={
    100
  }
                max={
    250
  }
                step={
    1
  }
                required/></label><label>Primary address<input name="register-address"
                placeholder="Your home address"
                required
                maxLength={
    180
  }
                autoComplete="street-address"/></label><label>Password<input type="password"
                name="new-password"
                placeholder="At least 8 characters"
                required
                minLength={
    8
  }
                autoComplete="new-password"/></label><label>Confirm password<input type="password"
                name="confirm-password"
                placeholder="Re-enter your password"
                required
                minLength={
    8
  }
                autoComplete="new-password"/></label><button className="primary-button"
              type="submit">Register</button></form><button className="text-button login-back-link"
            type="button"
            onClick={
    () => setPage('auth-choice')
  }>Back to choices</button><p className="login-demo-note">Account access is limited to this device.</p></Card>
}
      {
  page === 'dashboard' && <div className="home-greeting"><div><h1>Good morning, {
    firstName
  } <GreetingWeatherIcon/></h1><p>Stay safe today!</p></div></div>
}
    {
  page === 'dashboard' ? <div className="location-date-row"><button className="location-select"
            onClick={
    () => setModal('locations')
  }><MapPin size={
    15
  }/><span>{
    activePlace.shortLabel
  }</span><ChevronDown size={
    14
  }/></button><div className="weather-date"><span>Today</span><span>Friday, 27 November</span></div></div> : [
    'report',
    'monitor'
  ].includes(page) && <button className="location-select"
          onClick={
    () => setModal('locations')
  }><MapPin size={
    15
  }/><span>{
    activePlace.shortLabel
  }</span><ChevronDown size={
    14
  }/></button>
}
    {
  page === 'dashboard' && <>
      <Card className="weather-card">
        <div className="weather-main">
          <div className="weather-condition"><img className="home-weather-art" src={weatherAssetSrc(activeWeatherData.condition)} alt={activeWeather.label}/><button className="risk-notice-link"
                onClick={
    () => navigate('forecast')
  }><span>Flood Risk</span><strong>{
    currentFloodRisk.toUpperCase()
  }</strong></button></div>
          <div className="weather-summary"><div className="weather-temp">{
    activeWeatherData.temperature
  }<span>°</span></div><div className="weather-description"><h2>{
    activeWeather.label
  }</h2><p className="rain-duration">{
    activeWeatherData.rainDuration ? `Duration: ${activeWeatherData.rainDuration} ${activeWeatherData.rainDuration === 1 ? 'hour' : 'hours'}` : 'No rain currently'
}</p></div></div>
        </div>
        <button className="weather-details-link"
          onClick={
  () => navigate('forecast')
}
          aria-label="View weather and flood forecast details">View details<span className="link-chevron"
            aria-hidden="true"><ChevronRight size={
  16
}/></span></button>
        <div className="weather-landscape"
          aria-hidden="true"><span/><span/><span/></div>
      </Card>
      <Card className="home-safe-card"><span className="icon-tile green"><ShieldCheck size={
  25
}/></span><div><h3>Location Monitor</h3><p>{
  selectedLocationId === 'home' ? 'Everything is looking good.' : `View conditions at ${activePlace.name}.`
}</p></div><button className="icon-button"
          onClick={
  () => navigate('monitor')
}
          aria-label="Monitor selected location"><ChevronRight size={
  16
}/></button></Card>
      <button className="safety-link"
        onClick={
  () => navigate('tips')
}><span className="icon-tile blue"><Umbrella size={
  23
}/></span><span><strong>Emergency Guide</strong><small>Stay safe during a flood</small></span><ChevronRight size={
  16
}/></button>
      <section className="home-forecast"><SectionHeading title="The Week Ahead"><button className="text-button"
            onClick={
  () => navigate('weekly')
}>View all<span className="link-chevron"
              aria-hidden="true"><ChevronRight size={
  16
}/></span></button></SectionHeading><div className="week-strip">{
  activeWeekForecast.map((day,
      i) => <div key={
      day.date
    }
                className={
      'day-card ' + (i === 0 ? 'selected' : '')
    }><span>{
      day.shortDay
    }</span><small className="day-date">{
      day.date.split(' ')[
        1
      ]
    }</small>{
      <img className="day-weather-art" src={weatherAssetSrc(day.condition, day.icon)} alt="" aria-hidden="true"/>
    }<strong>{
      day.high
    }°</strong><small>{
      day.low
    }°</small></div>)
}</div></section>
    </>
}
    {
  page === 'forecast' && <div className="forecast-screen">
      <header className="forecast-page-header">
        <div className="forecast-title-row">
          <button className="icon-button" onClick={() => navigate('dashboard')} aria-label="Back to Home"><ChevronLeft size={22}/></button>
          <div><h1>Flood Forecast</h1><p>Flood risk prediction &amp; weather update</p></div>
          <button className="icon-button" onClick={() => navigate('alerts')} aria-label="Notifications"><Bell size={21}/></button>
        </div>
        <button className="forecast-location-select" onClick={() => setModal('locations')}>
          <MapPin size={17}/><span>{activeLocationId === 'home' ? 'Home' : activePlace.shortLabel}</span><ChevronDown size={16}/>
        </button>
      </header>
      <section className="forecast-weather-visual" aria-label="Current weather">
        <img className="forecast-weather-illustration" src={weatherAssetSrc(activeWeatherData.condition)} alt={`${activeWeather.label} illustration`}/>
        <div className="forecast-weather-facts">
          <div className="forecast-weather-fact"><Droplets size={23}/><span><strong>Rainfall</strong><small>{activeWeather.label}</small></span></div>
          <span className="forecast-facts-divider" aria-hidden="true"/>
          <div className="forecast-weather-fact"><Waves size={24}/><span><strong>Water Level</strong><small>{activeWeatherData.waterRiseM > 0 ? 'Rising' : 'Stable'}</small></span></div>
        </div>
      </section>
      <Chart peakLevel={activeWeatherData.peakLevel}/>
      <div className="forecast-risk-indicators">
        <section className="forecast-risk-indicator" data-risk={currentFloodRisk.toLowerCase()}>
          <ShieldCheck size={22}/><span><small>Current Flood Risk</small><strong>{currentFloodRisk}</strong></span>
        </section>
        <section className="forecast-risk-indicator" data-risk={upcomingFloodRisk.toLowerCase()}>
          <TriangleAlert size={22}/><span><small>Within 3 Hours</small><strong>{upcomingFloodRisk}</strong></span>
        </section>
      </div>
      <section className="forecast-insight-card">
        <div className="forecast-insight-column"><Activity size={20}/><div><h2>Forecast Insight</h2><p>{activeWeatherData.waterRiseM > 0 ? 'Water level is expected to keep rising over the next few hours due to continued heavy rain.' : activeWeather.summary}</p></div></div>
        <span className="forecast-insight-divider" aria-hidden="true"/>
        <div className="forecast-insight-column"><Zap size={20}/><div><h2>Recommendation</h2><p>Stay alert, avoid flood-prone areas, and prepare necessary essentials.</p></div></div>
      </section>
    </div>
}
    {
  page === 'weekly' && <div className="weekly-screen">
      <header className="weekly-page-header">
        <div className="weekly-title-row">
          <button className="icon-button" onClick={() => navigate('dashboard')} aria-label="Back to Home"><ChevronLeft size={22}/></button>
          <h1>7-Day Forecast</h1>
          <span className="weekly-header-spacer" aria-hidden="true"/>
        </div>
        <button className="weekly-location-select" onClick={() => setModal('locations')}>
          <MapPin size={16}/>
          <span>{activeLocationId === 'home' ? 'Jakarta, ID' : activeLocationId === 'campus' ? 'Tangerang, ID' : 'Current Location'}</span>
          <ChevronDown size={15}/>
        </button>
      </header>
      <section className="weekly-days-section" aria-label="Five day forecast">
        <div className="weekly-day-strip">
          {activeWeekForecast.slice(0, 5).map((day, index) => <article className={`weekly-day-card${index === 0 ? ' is-selected' : ''}`} key={day.date}>
            <strong>{index === 0 ? 'Today' : day.shortDay}</strong>
            <small>{day.date}</small>
            <img src={weatherAssetSrc(day.condition, day.icon)} alt="" aria-hidden="true"/>
            <span className="weekly-day-temperatures"><b>{day.high}°</b><small>{day.low}°</small></span>
          </article>)}
        </div>
      </section>
      <section className="weekly-highlight-card" aria-label="Current weather">
        <img className="weekly-highlight-art" src={weatherAssetSrc(activeWeatherData.condition)} alt="" aria-hidden="true"/>
        <div className="weekly-highlight-details">
          <strong className="weekly-highlight-temperature">{activeWeatherData.temperature}°</strong>
          <span>Feels Like {activeWeatherData.temperature}°</span>
        </div>
        <h2>{activeWeather.label}</h2>
      </section>
      <section className="weekly-weather-info" aria-label="Weather information">
        <div className="weekly-info-row"><span><Droplets size={20}/>Rainfall</span><strong>{activeWeatherData.rainfall === 'Heavy' ? '42 mm' : activeWeatherData.rainfall === 'Light' ? '8 mm' : '0 mm'}</strong></div>
        <div className="weekly-info-row"><span><Waves size={20}/>Water Level</span><strong>{activeWeatherData.waterDepthM.toFixed(2)} m</strong></div>
      </section>
      <section className="weekly-remaining-section">
        <h2>Daily Forecast</h2>
        <div className="weekly-remaining-list">
          {activeWeekForecast.slice(5).map(day => <article className="weekly-remaining-row" key={day.date}>
            <strong><span>{day.shortDay}</span><small>{day.date}</small></strong>
            <span className="weekly-remaining-temperatures">{day.high}° / {day.low}°</span>
            <img src={weatherAssetSrc(day.condition, day.icon)} alt="" aria-hidden="true"/>
          </article>)}
        </div>
      </section>
    </div>
}
    {
  page === 'map' && <div className="shelter-map-screen">
      <MapArt
        route={selectedLocationId === 'home' ? selectedShelter : null}
        place={activePlace}
        showRisk={selectedLocationId === 'home' && currentFloodRisk !== 'Low'}
        shelters={shelters.filter(shelter => !featuredSheltersOnly || shelter.featured)}
        selectedShelterId={selectedShelterId}
        onShelterSelect={id => {
          setSelectedShelterId(id);
          setRoute(id);
        }}
        onShelterDetails={id => {
          setSelectedShelterId(id);
          navigate('shelter-detail');
        }}
      />
      <header className="shelter-map-header">
        <div className="shelter-map-title-row">
          <button className="icon-button" onClick={() => navigate('dashboard')} aria-label="Back to Home"><ChevronLeft size={22}/></button>
          <h1>Shelter Navigation</h1>
          <button className="icon-button" onClick={() => navigate('alerts')} aria-label="Notifications"><Bell size={20}/></button>
        </div>
        <div className="shelter-map-controls">
          <button className="forecast-location-select" onClick={() => setModal('locations')}><MapPin size={17}/><span>{activeLocationId === 'home' ? 'Home' : activePlace.shortLabel}</span><ChevronDown size={16}/></button>
          <span className="shelter-map-control-spacer"/>
          <button className="icon-button" onClick={() => selectLocation('current')} aria-label="Use current location"><Navigation size={19}/></button>
          <button className={`icon-button${featuredSheltersOnly ? ' is-filtered' : ''}`} onClick={() => setFeaturedSheltersOnly(value => !value)} aria-label="Toggle featured shelter filter" aria-pressed={featuredSheltersOnly}><Settings size={19}/></button>
        </div>
      </header>
      {selectedLocationId === 'home' && currentFloodRisk !== 'Low' && <div className="shelter-map-risk-label"><span/>Flood risk zone</div>}
      {selectedShelter && <div className="shelter-route-chip"><Navigation size={14}/>Route · {selectedShelter.distance} · {selectedShelter.travel}</div>}
      <div className="shelter-map-carousel" aria-label="Nearby shelters">
        {shelters.filter(shelter => !featuredSheltersOnly || shelter.featured).map(shelter => <button className={`shelter-carousel-card${selectedShelterId === shelter.id ? ' is-selected' : ''}`} key={shelter.id} onClick={() => {
          setSelectedShelterId(shelter.id);
          setRoute(shelter.id);
        }}>
          <span className="shelter-carousel-thumbnail"><HouseArt/></span>
          <span className="shelter-carousel-copy"><strong>{shelter.name}</strong><small>{shelter.address || 'Address unavailable'}</small><small>~{shelter.capacity} people</small></span>
        </button>)}
      </div>
    </div>
}
    {
  page === 'shelter-detail' && highlightedShelter && <div className="detail-grid shelter-detail-grid"><Card className="shelter-full-detail-card"><div className="shelter-detail-image"><HouseArt/></div><span className="status-pill green-pill">Availability unverified</span><h2>{highlightedShelter.name}</h2><p className="muted">{highlightedShelter.address || 'Address unavailable'}</p><div className="shelter-detail-stats"><div><small>Estimated capacity</small><strong>~{highlightedShelter.capacity} people</strong></div><div><small>Distance</small><strong>{highlightedShelter.distance}</strong></div><div><small>Travel estimate</small><strong>{highlightedShelter.travel}</strong></div></div><h3>Available facilities</h3><div className="facility-list">{highlightedShelter.facilities.map(facility => <span key={facility}><ShieldCheck/>{facility}</span>)}</div><p className="shelter-detail-note">Shelter availability and route conditions have not been verified. Confirm before traveling.</p><button className="primary-button" onClick={() => {
          setRoute(highlightedShelter.id);
          navigate('map');
        }}><Navigation size={17}/>Show route on map</button></Card></div>
}
    {
  page === 'monitor' && (selectedLocationId === 'home' ? <div className="detail-grid"><Card><SectionHeading title="Location Monitor"
                subtitle={
      <strong className="monitor-location-subtitle">{
        activePlace.address
      }</strong>
    }><span className="status-pill blue-pill">Camera illustration</span></SectionHeading><div className="camera-view"><HouseArt/><FloodLevelArt heightCm={
      heightCm
    }
                  depthM={
      activeWeatherData.waterDepthM
    }/><span className="camera-tag"><i/>ILLUSTRATION</span><span className="camera-height-tag">{
      heightCm
    } cm person</span></div><div className="monitor-bottom"><div><span className="muted">Estimated flood depth</span><h2>{
      activeWeatherData.waterDepthM.toFixed(2)
    } <small>m</small></h2><p className="water-change"><ArrowUp size={
      15
    }/>{
      activeWeatherData.waterRiseM.toFixed(2)
    } m in the last hour</p><p className="water-estimate"><strong>Approximately {
      getWaterHeightEstimate(activeWeatherData.waterDepthM,
        heightCm)
    }</strong><small>(sc: {
      heightCm
    }cm)</small></p></div><span className="status-pill green-pill"><ShieldCheck size={
      16
    }/>House safe</span></div></Card><Card><SectionHeading title="Indoor status"/><div className="stat-row"><span><Zap size={
      18
    }/>Electricity</span><span className="status-pill green-pill">ON</span></div><div className="stat-row"><span><Thermometer size={
      18
    }/>Temperature</span><strong>27°C</strong></div><div className="stat-row"><span><Droplets size={
      18
    }/>Humidity</span><strong>68%</strong></div><div className="home-safe-box"><ShieldCheck size={
      33
    }/><div><strong>House safety: Safe</strong><p>All systems looking good.</p></div></div><p className="muted">Illustration only; no home camera or sensors are connected.</p></Card></div> : <div className="detail-grid"><Card><SectionHeading title={
      `Location Monitor · ${activePlace.name}`
  }
                subtitle={
    activePlace.address
  }/><span className="status-pill blue-pill">Illustrative conditions</span><div className="forecast-condition-details"><h3>Weather and flood conditions</h3><div><div><span>Weather</span><strong>{
    activeWeather.label
  }</strong></div><div><span>Rainfall</span><strong>{
    activeWeatherData.rainfall
  }</strong></div><div><span>Flood risk</span><strong>{
    currentFloodRisk
  }</strong></div><div><span>Estimated water depth</span><strong>{
    activeWeatherData.waterDepthM.toFixed(2)
  } m</strong></div></div></div><p className="muted">Weather and flood conditions are illustrative, not live.</p></Card></div>)
}
    {
  page === 'report' && <Card><SectionHeading title="Flood risk trend"
            subtitle="Conditions in your selected area"><div className="segmented">{
    [
      'Daily',
      'Weekly',
      'Monthly'
    ].map(p => <button key={
        p
      }
                    className={
        period === p ? 'selected' : ''
      }
                    onClick={
        () => setPeriod(p)
      }>{
        p
      }</button>)
  }</div></SectionHeading><div className="bar-chart">{
    (period === 'Daily' ? [
        22,
        35,
        28,
        42,
        60,
        75,
        55,
        40
      ] : period === 'Weekly' ? [
        35,
        43,
        52,
        68,
        90,
        53,
        62
      ] : [
        42,
        65,
        48,
        80,
        72,
        55
      ]).map((v,
        i) => <div key={
        i
      }><span style={
        {
          height: `${v}%`
      }
      }
                    title={
      `Risk index: ${v}`
  }/><small>{
    period === 'Weekly' ? days[
      i
    ] : period === 'Daily' ? `${i * 3}:00` : `Week ${i + 1}`
}</small></div>)
}</div><div className="report-stats"><div><Droplets/><span>Total rainfall<strong>{
  period === 'Daily' ? '42' : period === 'Weekly' ? '318' : '1246'
} mm</strong><small>Illustrative rainfall data</small></span></div><div><Waves/><span>Highest water level<strong>1.82 m</strong><small>Peak on Friday, 18:00</small></span></div><div><TriangleAlert/><span>Average flood risk<strong>Moderate</strong><small>Stay aware of local updates</small></span></div></div></Card>
}
    {
  page === 'tips' && <div className="detail-grid emergency-guide-grid"><Card className="tips-card"><div className="tips-art"><Umbrella size={
    86
  }/><HouseArt/></div><span className="weather-guide-label">Current forecast: {
    activeWeather.label
  }</span><h2>{
    activeWeather.title
  }</h2><p className="muted">{
    activeWeather.summary
  }</p>{
    activeGuideSteps.map(step => <div className="guide-step"
                  key={
        step.id
      }><label className={
        step.id === 'prepare-kit' ? 'checklist-item prepare-kit-parent' : 'checklist-item'
      }><input type="checkbox"
                      checked={
        step.id === 'prepare-kit' ? allKitItemsReady : !!completedGuideSteps[
          step.id
        ]
      }
                      readOnly={
        step.id === 'prepare-kit'
      }
                      onChange={
        step.id === 'prepare-kit' ? undefined : () => toggleGuideStep(step.id)
      }/><span>{
        step.text
                    }{
        step.id === 'prepare-kit' && <small className="kit-progress">{
          completedKitItemCount
        }/{
          emergencyKitItems.length
        } items ready</small>
      }</span></label>{
        step.id === 'prepare-kit' && <div className="kit-sublist">{
          emergencyKitItems.map(item => <label className="kit-checklist-item"
                            key={
              item.id
            }><input type="checkbox"
                              checked={
              !!checkedKitItems[
                item.id
              ]
            }
                              onChange={
              () => toggleKitItem(item.id)
            }/><span>{
              item.label
            }</span></label>)
        }<p className="kit-storage-note">Keep the kit somewhere every family member can easily reach.</p></div>
      }</div>)
  }<button className="primary-button"
              onClick={
    () => navigate('map')
  }><MapPin size={
    17
  }/>Find nearest shelter</button></Card></div>
}
    {
  page === 'alerts' && <div className="detail-grid alerts-grid"><Card className="notification-preference-card"><div className="setting-row"><span><Bell size={
    19
  }/>Notifications<small>Turn alerts and reminders on or off</small></span><Toggle label="Notifications"
                on={
    notifications
  }
                onChange={
    toggleNotifications
  }/></div></Card><Card className="notification-list-card"><SectionHeading title="Your notifications"
              subtitle="Friday, 27 November"><button className="text-button"
                onClick={
    () => {
      setReadNotifications(Object.fromEntries(notificationItems.map(item => [
              item.id,
              true
            ])));
      notify('All notifications marked as read');
      }
    }><CheckCheck size={
    16
  }/>Mark all as read</button></SectionHeading><button className="notification-location-select"
              onClick={
    () => setModal('locations')
  }><MapPin size={
    15
  }/><span>{
    activePlace.shortLabel
  }</span><ChevronDown size={
    15
  }/></button>{
    notificationItems.map(item => <button className={
        `alert-item alert-${item.color} ${readNotifications[item.id] ? '' : 'unread'} is-expanded`
  }
                  key={
    item.id
  }
                  onClick={
    () => {
      setReadNotifications(current => ({
            ...current,
            [
              item.id
            ]: true
          }));
      navigate(item.destination);
      }
    }><span className={
    `icon-tile ${item.color}`
}><Icon icon={
  item.icon
}/></span><span><strong>{
  item.title
}</strong><p>{
  item.text
}</p><small className="alert-item-location">{activePlace.shortLabel}</small><small>{
  item.time
}</small></span><ChevronRight size={
  18
}/></button>)
}</Card></div>
}
    {
  (page === 'settings' || page === 'profile') && <div className="detail-grid"><Card>{
    page === 'profile' ? <><div className="profile-heading"><span className="avatar large-avatar">{
      profileInitials
    }</span><h2>Profile Details</h2></div><div className="profile-details-list"><div className="stat-row"><span>Name</span><strong>{
      profileDetails.name
    }</strong></div><div className="stat-row"><span>Email</span><strong>{
      profileDetails.email
    }</strong></div><div className="stat-row"><span>Phone number</span><strong>{
      profileDetails.phone
    }</strong></div><div className="stat-row"><span>Height</span><strong>{
      heightCm
    } cm</strong></div><div className="stat-row"><span>Primary address</span><strong>{
      primaryPlace.address
    }</strong></div></div></> : <SectionHeading title="Preferences"
                subtitle="Make AIR feel like home."/>
  }<button className="setting-row setting-button"
              onClick={
    () => setModal('locations')
  }><span><MapPin size={
    19
  }/>My locations</span><span>{
    locationOptions.length
  }<ChevronRight size={
    17
  }/></span></button>{
    page === 'settings' && <button className="setting-row setting-button"
                onClick={
      () => {
        selectLocation('home');
        navigate('monitor');
        }
      }><span><House size={
      19
    }/>Home monitoring</span><ChevronRight size={
      17
    }/></button>
  }<button className="setting-row setting-button"
              onClick={
    () => setModal('about')
  }><span><BookOpen size={
    19
  }/>About AIR</span><ChevronRight size={
    17
  }/></button>{
    page === 'settings' && <div className="stat-row"><span>App version</span><span className="muted">v1.0.0</span></div>
  }{
    page === 'profile' && <><button className="setting-row setting-button profile-action-button"
                onClick={
      () => setModal('update-profile')
    }><span><User size={
      19
    }/>Update profile</span><ChevronRight size={
      17
    }/></button><button className="setting-row setting-button profile-action-button logout-menu-button"
                onClick={
      () => setModal('logout')
    }><span><LogOut size={
      19
    }/>Log out</span><ChevronRight size={
      17
    }/></button></>
  }</Card></div>
}
    {
  ![
    'login',
    'register',
    'auth-choice',
    'welcome',
    'forecast',
    'map',
    'flood-warning'
  ].includes(page) && <footer><ShieldCheck size={
    12
  }/><span>AIR · Predict early. Stay ready. Stay safe.</span><small>Illustrative data: not live</small></footer>
}</main></div>
    {
  ![
    'login',
    'register',
    'auth-choice',
    'welcome'
  ].includes(page) && <nav className="mobile-bottom-nav"
      aria-label="Main navigation">{
    [
      {
        id:'dashboard',
        icon:Home,
        label:'Home'
      },
      {
        id:'map',
        icon:Map,
        label:'Map'
      },
      {
        id:'alerts',
        icon:Bell,
        label:'Alert'
      },
      {
        id:'profile',
        icon:User,
        label:'Profile'
      }
    ].map(n => <button key={
        n.id
      }
            onClick={
        () => navigate(n.id === 'alerts' ? 'flood-warning' : n.id)
      }
            className={
      page === n.id || (page === 'forecast' && n.id === 'dashboard') || (page === 'flood-warning' && n.id === 'alerts') ? 'active' : ''
      }
            aria-current={
        page === n.id || (page === 'forecast' && n.id === 'dashboard') || (page === 'flood-warning' && n.id === 'alerts') ? 'page' : undefined
      }><span><Icon icon={
        n.icon
      }
                size={
        22
      }/>{
        n.id === 'alerts' && !allNotificationsRead && notifications && <i/>
      }</span><span>{
        n.label
      }</span></button>)
  }</nav>
}
    {
  toast && <div className="toast"
      role="status"><Check size={
    18
  }/>{
    toast
  }</div>
}
    {
  modal && modal !== 'shelters' && <div className="modal-backdrop"
      onClick={
    () => setModal(null)
  }><section className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={
    modal === 'locations' ? 'Choose a location' : modal === 'add-location' ? 'Add a location' : modal === 'update-profile' ? 'Update profile' : modal === 'profile-change-password' ? 'Change password' : modal === 'logout' ? 'Confirm logout' : 'Information'
  }
        onClick={
    e => e.stopPropagation()
  }><button className="modal-close icon-button"
          onClick={
    () => setModal(null)
  }
          aria-label="Close dialog"><X size={
    20
  }/></button>{
    modal === 'locations' ? <><h2>My locations</h2><p className="muted">Choose a saved place or use your current device location.</p>{
      locationOptions.map(place => <button className="location-option"
                key={
          place.id
        }
                onClick={
          () => selectLocation(place.id)
        }><MapPin size={
          21
        }/><span><strong>{
          place.name
        }</strong><small>{
          place.id === 'current' ? activePlace.id === 'current' ? activePlace.address : 'Use this device’s location' : place.address
        }</small></span>{
          place.id === selectedLocation.id && <Check size={
            20
          }/>
        }</button>)
    }<button className="secondary-button add-location-action"
            onClick={
      () => setModal('add-location')
    }>Add location</button></> : modal === 'add-location' ? <><h2>Add a location</h2><p className="muted">Save another place to monitor.</p>{
      !savedLocations.some(place => place.id === campusLocation.id) && <button className="location-option"
              type="button"
              onClick={
        addCampusLocation
      }><MapPin size={
        21
      }/><span><strong>{
        campusLocation.name
      }</strong><small>{
        campusLocation.address
      }</small></span><ChevronRight size={
        17
      }/></button>
    }<form onSubmit={
      addCustomLocation
    }><label>Location name<input name="location-name"
                placeholder="e.g. Office"
                required
                maxLength={
      60
    }
                autoComplete="off"/></label><label>Full address<input name="location-address"
                placeholder="Street, district, city, postal code"
                required
                maxLength={
      180
    }
                autoComplete="off"/></label><button className="primary-button"
              type="submit">Save location</button></form><button className="text-button login-back-link"
            type="button"
            onClick={
      () => setModal('locations')
    }>Back to My locations</button></> : modal === 'update-profile' ? <><h2>Update profile</h2><p className="muted">Edit your profile details.</p><form onSubmit={
      saveProfile
    }><label>Name<input name="profile-name"
                defaultValue={
      profileDetails.name
    }
                autoComplete="off"
                required
                maxLength={
      60
    }/></label><label>Email<input type="email"
                name="profile-email"
                defaultValue={
      profileDetails.email
    }
                autoComplete="off"
                required
                maxLength={
      100
    }/></label><label>Phone number<input name="profile-phone"
                defaultValue={
      profileDetails.phone
    }
                autoComplete="off"
                required
                maxLength={
      30
    }/></label><label>Height (cm)<input type="number"
                name="height"
                defaultValue={
      heightCm
    }
                min={
      100
    }
                max={
      250
    }
                step={
      1
    }
                required/></label><label>Primary address<input name="profile-address"
                defaultValue={
      profileDetails.address
    }
                autoComplete="off"
                required
                maxLength={
      180
    }/></label><button className="setting-row setting-button profile-action-button"
              type="button"
              onClick={
      () => setModal('profile-change-password')
    }><span><ShieldCheck size={
      19
    }/>Change password</span><ChevronRight size={
      17
    }/></button><button className="primary-button"
              type="submit">Save changes</button></form></> : modal === 'profile-change-password' ? <><h2>Change password</h2><DemoPasswordForm defaultIdentifier={
      profileDetails.email
    }
            onSubmit={
      handleDemoPasswordChange
    }
            onCancel={
      () => setModal('update-profile')
    }
            onCancelLabel="Back to Update profile"/></> : modal === 'logout' ? <><span className="icon-tile pale-red"><LogOut size={
      20
    }/></span><h2>Log out?</h2><p className="muted">You will return to account choices. Your account remains available on this device.</p><div className="logout-actions"><button className="secondary-button"
              onClick={
      () => setModal(null)
    }>Cancel</button><button className="logout-confirm"
              onClick={
      signOut
    }><LogOut size={
      16
    }/>Log out</button></div></> : <><span className="icon-tile blue"><Waves/></span><h2>About AIR</h2><p className="muted">Predict early. Stay ready. Stay safe.</p><p>AIR helps you understand flood risk, view weather forecasts, find shelters, and monitor your home—all in one app.</p><div className="info-box">Weather, maps, and home monitoring require connected services to provide live information.</div><p className="muted">Version 1.0.0</p></>
  }</section></div>
}
    {
  modal === 'shelters' && <div className="modal-backdrop"
      onClick={
    () => setModal(null)
  }><section className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="All nearby shelters"
        onClick={
    e => e.stopPropagation()
  }><button className="modal-close icon-button"
          onClick={
    () => setModal(null)
  }
          aria-label="Close shelter directory"><X size={
    20
  }/></button><ShelterDirectory shelters={
    shelters
  }
          onSelect={
    id => {
      setRoute(id);
      setModal(null);
      }
    }/></section></div>
}
    {splashVisible && <div className={`splash-screen${splashExiting ? ' is-exiting' : ''}`} aria-hidden="true">
      <img src="/floodwise-splash.png" alt="" />
    </div>}
  </div>
  </>;
}
function UsersIcon() {
  return <User size={
    15
  }/>;
  }
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
