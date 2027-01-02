// What every part of the page reads and changes: the settings, and where the visitor stands.

import { INTERP_MS, FOV_DEFAULT, TEAM } from '/shared/constants.js';
import { Quality, cutArrivals } from './quality.js';

export const $ = (id) => document.getElementById(id);
export const T = TEAM.T, CT = TEAM.CT, SPEC = TEAM.SPEC;
export const DEG = Math.PI / 180;
export const params = new URLSearchParams(location.search);

// Phone or tablet: the main pointer is a finger. ?touch=1 / ?touch=0 forces it either way (testing).
export const HANDHELD = params.has('touch') ? params.get('touch') === '1'
  : navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches;

// ------------------------------------------------------------------ settings

export const settings = {
  sens: 2.5,
  touchSens: 1,
  autoFire: true,   // touch only
  aimAssist: true,  // touch only
  volume: 0.7,
  fov: HANDHELD ? 80 : FOV_DEFAULT, // narrower on a small screen, so that players are not tiny
  keyboard: null, // 'azerty' or 'qwerty' once chosen in the menu; until then, guessed
};
let qualityBefore;
try {
  const saved = JSON.parse(localStorage.getItem('desupelec.settings') || '{}');
  if (Number.isFinite(saved.sens)) settings.sens = saved.sens;
  if (Number.isFinite(saved.touchSens)) settings.touchSens = saved.touchSens;
  if (typeof saved.autoFire === 'boolean') settings.autoFire = saved.autoFire;
  if (typeof saved.aimAssist === 'boolean') settings.aimAssist = saved.aimAssist;
  if (Number.isFinite(saved.volume)) settings.volume = saved.volume;
  if (Number.isFinite(saved.fov)) settings.fov = saved.fov;
  qualityBefore = saved.quality;
  if (saved.keyboard === 'azerty' || saved.keyboard === 'qwerty') settings.keyboard = saved.keyboard;
} catch { /* storage unavailable */ }
export function saveSettings() {
  try { localStorage.setItem('desupelec.settings', JSON.stringify(settings)); } catch { /* ignore */ }
}
export let store = null;
try { store = localStorage; } catch { /* storage unavailable */ }
export let visit = null;
try { visit = sessionStorage; } catch { /* storage unavailable */ }

// main.js waits for it before anything else. Not here: an old iPhone lets the other files start before one that waits is ready.
export let quality = null;
export async function chooseQuality() {
  quality = new Quality({ store, phone: HANDHELD, memory: navigator.deviceMemory, before: qualityBefore, cut: await cutArrivals(store), locks: navigator.locks, asked: params.get('bench') === 'details' ? HANDHELD ? 'medium' : 'high' : params.get('bench') });
}

// ------------------------------------------------------------------ state
// stroll: on the open campus, unarmed and seen from behind. Otherwise in a game of Counter-Strike.
// slice: the pizza in one's hand. invited: { name, code }, the mini-game that an invitation leads to.

export const S = {
  mapId: null, gate: null, stroll: false, map: null, world: null, worldRenderer: null, mapReady: false,
  link: null, connected: false, myId: 0, seed: 0, code: '', name: '',
  team: SPEC, alive: false, everSpawned: false,
  pred: null, prevOrigin: null, prevViewOfs: 28, prevPunch: [0, 0, 0], corr: [0, 0, 0],
  pending: [], seq: 0, acc: 0,
  pitch: 0, yaw: 0, slotReq: 0,
  games: { playing: false, busy: false, taken: false, cut: false, dispose() {}, see() {} }, // the mini-games of the campus, see the main loop
  snaps: [], clockOffset: null,
  roster: new Map(), game: null, priv: { hp: 100, ar: 0, hm: 0, mn: 0, kit: 0, al: 0, tm2: 0 },
  meals: new Map(), bodies: new Map(), corpses: [], items: new Map(), broken: new Set(), killed: new Map(), bloodShown: new Set(), paneShots: [], gap: 4, lastSnapTm: 0, buyKey: '',
  spectateId: 0, deathTime: 0, deathPos: null, lastKiller: 0,
  bombMesh: null, lastBeep: 0, stepDist: 0, lastTickRealtime: 0,
  lastPhase: null, rtt: 0, lastPingSent: 0, buyOpen: false, teamOpen: false, chatOpen: false, chatTeam: false,
  freeCam: null, frameTime: 0, fps: 0, playingFree: false, lockPending: false, lockWanted: false, lockTimer: 0,
  slice: null, invited: null, self: null, face: 0, firstPerson: false, rush: 0, person: null, mate: null, pc: null, look: null, touch: false, glass: null, lookDrag: 1, action: null, wakeLock: null,
};

// The clock of the server, and the moment the others are drawn at.
export function serverNow() { return performance.now() + (S.clockOffset ?? 0); }
export function renderTime() { return serverNow() - INTERP_MS; }

export function playerName(id) {
  const p = S.roster.get(id);
  return p ? p.name : '?';
}
export function playerTeam(id) {
  const p = S.roster.get(id);
  return p ? p.team : 0;
}
