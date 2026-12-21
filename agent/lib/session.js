import { createNav } from './navcore.js';
import { loadJson } from './data-load.js';

const HERE_KEY = 'ces-here';
const TARGET_KEY = 'ces-target';
const CHECK_KEY = 'ces-last-check';

export async function ensureSession(app, fetchFn) {
  const state = app.globalData;
  if (state.nav && state.manifest) return state;
  const manifest = await loadJson('/data/manifest.json', fetchFn);
  const exhibitors = await loadJson('/data/exhibitors.json', fetchFn);
  state.manifest = manifest;
  state.exhibitors = exhibitors;
  state.nav = createNav(exhibitors, manifest);
  state.dataVersion = manifest.pulledAt || '';
  restorePersisted(state);
  return state;
}

export async function ensureHall(state, hallId, fetchFn) {
  if (!hallId) return null;
  if (state.nav.halls[hallId]) return state.nav.halls[hallId];
  const hall = await loadJson('/data/halls/' + hallId + '.json', fetchFn);
  return state.nav.addHall(hall);
}

export function persistHere(state, here) {
  state.here = here;
  writeJson(HERE_KEY, here);
}

export function persistTarget(state, target) {
  state.target = target;
  writeJson(TARGET_KEY, target);
}

export function persistCheck(state, check) {
  state.lastCheck = check;
  writeJson(CHECK_KEY, check);
}

export function cameraCheckPassed(state) {
  const check = (state && state.lastCheck) || readJson(CHECK_KEY);
  const camera = check && (check.camera || check.cameraLine);
  return typeof camera === 'string' && /(?:^|:\s*)ok\b/.test(camera);
}

function restorePersisted(state) {
  if (!state.here) state.here = readJson(HERE_KEY);
  if (!state.target) state.target = readJson(TARGET_KEY);
  if (!state.lastCheck) state.lastCheck = readJson(CHECK_KEY);
}

function writeJson(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.log('[ces] persist fail', key, err && err.message);
  }
}

function readJson(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}
