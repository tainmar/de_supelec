// de_supelec client: lobby, networking, client-side prediction, interpolation, rendering.

import * as THREE from '/vendor/three.module.js';
import { parseMap } from '/shared/mapdata.js';
import { MAPS, DEFAULT_MAP } from '/shared/maps.js';
import { Cafeteria } from '/shared/cafeteria.js';
import { Doors } from '/shared/doors.js';
import { GATES, LOOKS, PC_REACH, PIZZA_REACH, TALK_REACH, atGate, facesGate, findPc, findPizza, isLook } from '/shared/campus.js';
import { World } from '/shared/collision.js';
import {
  TICK_DT, TICK_MS, INTERP_MS, BTN, TEAM, WEAPONS, WEAPON_IDS, EQUIPMENT_FLAGS, RULES, AWP_ZOOM, FOV_DEFAULT, PLAYER_MINS, VIEW_DUCK, CLOSE_IDLE,
} from '/shared/constants.js';
import { simulateCmd, unpackSimState, currentItem, currentSpread, hasShield } from '/shared/sim.js';
import { angleVectors } from '/shared/pmove.js';
import { rayPlayer, playerBox } from '/shared/hitzones.js';
import {
  AutoFire, assistStep, assistTarget, glassPanes, lookGain, nextShot, repeatTrigger, targetOnRay,
} from '/shared/touch-assist.js';
import { EffectComposer } from '/vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/jsm/postprocessing/OutputPass.js';
import { WorldRenderer, q2t } from './render/world.js';
import { Radar } from './radar.js';
import { StepSmoother, LandingDip, spreadPixels } from './feel.js';
import { addRim, setRimView } from './render/rim.js';
import { armBodies, loadPlayers, playersReady, visitorReady, hasBody, dressed, footShadow, CharacterModel } from './render/players.js';
import { holdOn } from './render/marks.js';
import { beyond, openTo, throughPane } from './render/fragile.js';
import { Effects } from './render/effects.js';
import { Audio } from './audio.js';
import { ChaseCamera, DeathCamera } from './chase.js';
import { Labels, PeopleView, Room } from './people.js';
import { SliceInView, meal } from './render/pizza.js';
import { Hud, renderPresent, renderScoreboard, renderBuyMenu, BUY_LIST, WEAPON_LABEL } from './hud.js';
import { TouchControls, noDefault, onTap } from './touch.js';
import { Account } from './account.js';
import { Quests } from './quests.js';
import { goalsLeft } from '/shared/quests.js';
import { GateModel } from './render/gate.js';
import { ListsMenu } from './lists.js';
import { listsOf, LISTS, YEARS, watchable } from '/shared/lists.js';
import { amphiAction } from '/shared/places.js';
import { drawSafetySlide } from './render/safety.js';
import { limitTextureSize } from './render/materials.js';
import { usePacked } from './render/packed.js';
import { showcaseAt, asked as fineAsked } from './render/area.js';
import { askFor, drawOnce } from './render/memory.js';
import { limitDrawing } from './render/textures.js';
import { Quality, Resolution, Sharpness, cutArrivals } from './quality.js';
import { ContactPass } from './render/post.js';
import { AirPass } from './render/air.js';
import { Games, asked } from './games/index.js';
import { ball } from './football/kit.js';
import { Guide, isNewcomer } from './guide.js';
import { Offer } from './press.js';
import { Answers, Deeds } from './answers.js';
import { Version } from './version.js';
import { Link, newsOf } from './link.js';
import { Back, setAddress } from './back.js';
import { develop, cornersOff, dress, openEye, layShadow } from './render/evening.js';
import { FineLight } from './render/fine.js';
import { Sight } from './render/sight.js';

const $ = (id) => document.getElementById(id);
const T = TEAM.T, CT = TEAM.CT, SPEC = TEAM.SPEC;
const DEG = Math.PI / 180;
const params = new URLSearchParams(location.search);

// Phone or tablet: the main pointer is a finger. ?touch=1 / ?touch=0 forces it either way (testing).
const HANDHELD = params.has('touch') ? params.get('touch') === '1'
  : navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches;

// ------------------------------------------------------------------ settings

const settings = {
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
function saveSettings() {
  try { localStorage.setItem('desupelec.settings', JSON.stringify(settings)); } catch { /* ignore */ }
}
let store = null;
try { store = localStorage; } catch { /* storage unavailable */ }
let visit = null;
try { visit = sessionStorage; } catch { /* storage unavailable */ }
const version = new Version(visit); // of the server this page came from
const quality = new Quality({ store, phone: HANDHELD, memory: navigator.deviceMemory, before: qualityBefore, cut: await cutArrivals(store), locks: navigator.locks, asked: params.get('bench') === 'details' ? HANDHELD ? 'medium' : 'high' : params.get('bench') });
// The textures are drawn once, at the level chosen when the first map loads.
const drawAtLevel = () => { quality.start = quality.level; showcaseAt(quality.level); limitTextureSize(quality.photo); limitDrawing(quality.finest); };
drawAtLevel();

// ------------------------------------------------------------------ renderer

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
$('game').append(renderer.domElement);
if (HANDHELD) usePacked(renderer);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0.55, 0.65, 0.78);
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 2, 24000);
scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3428, 1.1));
const sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
sun.position.set(0.5, 1, 0.3);
scene.add(sun);

const viewScene = new THREE.Scene();
const viewCamera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.5, 200);
const viewFill = new THREE.HemisphereLight(0xfff7dc, 0x574d3c, 0.92);
viewScene.add(viewFill);
// A small shadow frustum around the hands only. World lighting stays baked.
const vsun = new THREE.DirectionalLight(0xfff0da, 2.25);
vsun.target.position.set(4, -5, -16);
vsun.position.set(-8, 17, -11);
vsun.castShadow = true;
Object.assign(vsun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 56 });
vsun.shadow.camera.updateProjectionMatrix();
vsun.shadow.mapSize.set(1024, 1024);
vsun.shadow.normalBias = 0.025;
vsun.shadow.bias = -0.00025;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const rim = new THREE.DirectionalLight(0xfff3ce, 1.1);
rim.position.set(1, 0.6, -1);
viewScene.add(vsun, vsun.target, rim);
// The weapons (render/weapons.js), the one in hand and what they throw: loaded for the first game of Counter-Strike.
let armsReady = null, arms = null, viewModel = null, utility = null;
const arm = () => armsReady ??= import('./render/weapons.js').catch(offline).then(async (w) => {
  if (!viewModel) {
    viewModel = new w.ViewModel(); viewScene.add(viewModel.root);
    utility = new w.UtilityEffects(scene, $('blind'));
    armBodies(w);
  }
  arms = w;
  await w.loadStudio();
}).catch((e) => { armsReady = null; throw e; });

// Image-based lighting for characters and weapons (the map itself uses its baked lightmaps): what those of a match
// reflect. Nothing on the campus in the evening needs it, and it takes the
// heaviest shaders of all: a phone would wait for them before it even has the map.
async function surroundings() {
  if (scene.environment) return;
  const { RoomEnvironment } = await import('/vendor/jsm/environments/RoomEnvironment.js').catch(offline);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  viewScene.environment = env;
  scene.environmentIntensity = 0.6;
  viewScene.environmentIntensity = 0.72;
  pmrem.dispose();
}

// Post-processing: MSAA render target -> world -> view model -> bloom -> ACES tone mapping + sRGB.
const composerTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
const composer = new EffectComposer(renderer, composerTarget);
const worldPass = new RenderPass(scene, camera);
const viewPass = new RenderPass(viewScene, viewCamera);
viewPass.clear = false;
viewPass.clearDepth = true;
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.1, 0.5, 1.0);
const contactPass = new ContactPass(camera);
const airPass = new AirPass(camera, contactPass);
composer.addPass(worldPass);
composer.addPass(contactPass);
composer.addPass(airPass);
composer.addPass(viewPass);
composer.addPass(bloomPass);
const outputPass = new OutputPass();
outputPass.needsSwap = false; // the last one, on the screen: in low quality nothing then ever needs the second target, 35 MB on a phone
composer.addPass(outputPass);
develop(outputPass, camera);
// lowered on phones that cannot keep up: the first one in high quality, the second one below
const resolution = new Resolution(), sharpness = new Sharpness();
function drawPart(part) { // only a corner of the buffers, that the last pass stretches over the screen
  for (const t of [composer.renderTarget1, composer.renderTarget2]) t.viewport.set(0, 0, Math.round(t.width * part), Math.round(t.height * part));
  const { viewport, width, height } = composer.renderTarget1;
  outputPass.uniforms.part.value.set(viewport.z / width, viewport.w / height);
  outputPass.uniforms.last.value.set((viewport.z - 0.5) / width, (viewport.w - 0.5) / height);
}
let worldRenderer = null; // of the current map
let games = { playing: false, busy: false, taken: false, cut: false, dispose() {} }; // the mini-games of the campus, see the main loop
function applyQuality() {
  const high = quality.level === 'high';
  renderer.shadowMap.enabled = high;
  const { fine } = quality;
  bloomPass.enabled = fine.glow;
  contactPass.enabled = fine.air;
  airPass.enabled = fine.air && !!worldRenderer;
  airPass.world = worldRenderer;
  worldRenderer?.setQuality(fine);
  const pr = quality.sharpness(window.devicePixelRatio || 1) * resolution.scale;
  renderer.setPixelRatio(pr);
  composer.setPixelRatio(pr);
  composer.setSize($('game').clientWidth, $('game').clientHeight);
}
applyQuality();

function zoomFov(st) {
  return WEAPONS[st.weapon].optic ? 55 : AWP_ZOOM[st.zoom];
}
function verticalFov(horizontalAt43) {
  return 2 * Math.atan(Math.tan((horizontalAt43 * DEG) / 2) * 0.75) / DEG;
}

function onResize() {
  const w = $('game').clientWidth, h = $('game').clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = viewCamera.aspect = w / h;
  camera.updateProjectionMatrix();
  viewCamera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
// iOS reports stale sizes in the resize event of a rotation: follow the element itself as well
new ResizeObserver(onResize).observe($('game'));

const hud = new Hud();
const audio = new Audio();
audio.setVolume(settings.volume);
const effects = new Effects(scene);
const labels = new Labels($('labels'));
const people = new PeopleView(scene, labels, { room: HANDHELD ? new Room(9, 24) : new Room(24, 30), far: 2600, phone: HANDHELD, ball: () => ball(1) });
const chase = new ChaseCamera(), fallen = new DeathCamera();
const quests = new Quests({ send: (m) => sendSurely(m), onDone: () => audio.notice(), close: () => closeMenus() });
const listsMenu = new ListsMenu({ onSound: (on) => audio.setVolume(on ? 0 : settings.volume), stillHere: () => reportInput(), close: () => closeMenus() });

// ------------------------------------------------------------------ state
// stroll: on the open campus, unarmed and seen from behind. Otherwise in a game of Counter-Strike.

const S = {
  mapId: null, stroll: false, map: null, world: null, worldRenderer: null, mapReady: false,
  link: null, connected: false, myId: 0, seed: 0, code: '', name: '',
  team: SPEC, alive: false, everSpawned: false,
  pred: null, prevOrigin: null, prevViewOfs: 28, prevPunch: [0, 0, 0], corr: [0, 0, 0],
  pending: [], seq: 0, acc: 0,
  pitch: 0, yaw: 0, slotReq: 0,
  snaps: [], clockOffset: null,
  roster: new Map(), game: null, priv: { hp: 100, ar: 0, hm: 0, mn: 0, kit: 0, al: 0, tm2: 0 },
  meals: new Map(), bodies: new Map(), corpses: [], items: new Map(), broken: new Set(), killed: new Map(), bloodShown: new Set(), paneShots: [], gap: 4, lastSnapTm: 0, buyKey: '',
  spectateId: 0, deathTime: 0, deathPos: null, lastKiller: 0,
  bombMesh: null, lastBeep: 0, stepDist: 0, lastTickRealtime: 0,
  lastPhase: null, rtt: 0, lastPingSent: 0, buyOpen: false, teamOpen: false, chatOpen: false, chatTeam: false,
  freeCam: null, frameTime: 0, fps: 0, playingFree: false, lockPending: false, lockWanted: false, lockTimer: 0,
  self: null, face: 0, firstPerson: false, rush: 0, person: null, mate: null, pc: null, touch: false, glass: null, lookDrag: 1, action: null, wakeLock: null,
};

// ------------------------------------------------------------------ map loading

let weaponsReady = false;

const bodyNormals = () => !HANDHELD && quality.level === 'high';

const offline = (e) => { throw Object.assign(e, { offline: true }); };
const reach = (url, how) => fetch(url, how).catch(offline);

let gateModel = null; // of the map being drawn

// Loads a map in place of the current one, unless it is already there. Tells its progress to show(text).
async function loadMap(id, show) {
  if (S.mapReady && S.mapId === id) return;
  S.mapReady = false;
  let known;
  const map = new Promise((r) => { known = r; }), { stroll } = MAPS[id]; // what goes with it comes at the same time
  const light = MAPS[id].fine && fineAsked ? FineLight.load(map, id) : null, sight = MAPS[id].fine ? Sight.load(map, id) : null;
  const res = await reach(`/maps/${MAPS[id].file}.dsm`);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  let buf;
  if (res.body && total && !res.headers.get('content-encoding')) {
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      show(`Carte… ${Math.round((got / total) * 100)} %`);
    }
    buf = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) { buf.set(c, o); o += c.length; }
  } else {
    show('Carte…');
    buf = new Uint8Array(await res.arrayBuffer());
  }
  const armed = !MAPS[id].stroll, normals = bodyNormals();
  audio.loadSamples({ match: armed });
  if (armed) arm().catch(() => {}); // what goes wrong is said further down, where it is waited for
  Promise.all([armed && arm().then(() => arms.loadAssets()), loadPlayers(renderer, { normals, teams: armed ? [1, 2] : [], looks: armed ? [] : [look], people: !armed })])
    .then(() => { S.rebuildBodies = true; S.rebuildItems = true; }).catch((e) => console.warn('character/weapon models unavailable, using fallback', e));
  if (S.worldRenderer) { scene.remove(S.worldRenderer.group); S.worldRenderer.dispose(); S.worldRenderer = worldRenderer = null; }
  S.broken.clear();
  S.map = parseMap(buf);
  known(S.map);
  performance.mark('carte');
  S.world = new World(S.map);
  S.cafe = new Cafeteria(S.world);
  S.doors = new Doors(S.world);
  S.pc = armed ? null : findPc(S.map.entities);
  S.pizza = armed ? null : findPizza(S.map.entities);
  people.furnish(S.map.entities);
  radar.setMap(S.map, S.world.bombTargets, id);
  S.glass = glassPanes(S.world);
  await new Promise((r) => setTimeout(r, 0));
  const fine = await light;
  if (stroll && !fine) {
    const old = await fetch(`/maps/${MAPS[id].file}.light`);
    if (!old.ok) throw new Error('HTTP ' + old.status);
    S.map.lighting = new Uint8Array(await old.arrayBuffer());
  }
  dress(fine);
  if (armed || !fine) await surroundings();
  performance.mark('lumière');
  const wr = new WorldRenderer(S.map, S.world, renderer, HANDHELD, !armed, fine, await sight);
  wr.setQuality(quality.fine);
  await wr.load((k) => show(`Textures… ${Math.round(k * 100)} %`), (group) => askFor(renderer, group, camera, composerTarget, scene));
  S.worldRenderer = worldRenderer = wr;
  scene.add(S.worldRenderer.group);
  gateModel?.dispose();
  gateModel = GATES[id] ? new GateModel(GATES[id]) : null;
  if (gateModel) scene.add(gateModel.group);
  performance.mark('modèles');
  show('Lumières…');
  await askFor(renderer, scene, camera, composerTarget); // while the page waits, it still answers the server
  wr.forgetAsked?.();
  performance.mark('matières');
  drawOnce(renderer, scene, camera, composerTarget, wr.occlusion.group); // a test from there would hide the furniture of the first pictures
  performance.mark('premier dessin');
  if (armed && !weaponsReady) show('Préparation des armes…');
  if (armed) await arm();
  if (armed && !weaponsReady) {
    // Upload the first-person meshes and compile the HDR shaders before
    // joining a round. A tiny viewport keeps the warm-up cheap on dense screens.
    await new Promise(resolve => requestAnimationFrame(resolve));
    const preview = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
    renderer.setRenderTarget(preview);
    for (const id of WEAPON_IDS) {
      if (id === 'shield') viewModel.set('usp', CT, false, true);
      else viewModel.set(id, WEAPONS[id].team || T);
      if (!viewModel.studio) viewModel.holder.position.set(6, -7, -12);
      renderer.render(viewScene, viewCamera);
    }
    viewModel.set(null);
    renderer.setRenderTarget(null);
    preview.dispose();
    weaponsReady = true;
  }
  applyQuality();
  S.mapReady = true;
  S.mapId = id;
  // initial camera: overview of the CT spawn
  const sp = S.world.spawns[CT][0] || { origin: [0, 0, 300], yaw: 0 };
  S.freeCam = { origin: [sp.origin[0], sp.origin[1], sp.origin[2] + 40], pitch: 10, yaw: sp.yaw };
  S.yaw = sp.yaw;
}

// Map of an existing room; null when there is no such room.
async function mapOfRoom(code) {
  const res = await fetch('/room?code=' + encodeURIComponent(code), { cache: 'no-store' });
  const { map } = await res.json();
  return map && Object.hasOwn(MAPS, map) ? map : null;
}

// ------------------------------------------------------------------ lobby

for (const [id, m] of Object.entries(MAPS)) if (!m.stroll) $('mapInput').add(new Option(m.name, id));
const aboutMap = () => { $('mapAbout').textContent = MAPS[$('mapInput').value].about + '.'; };
$('mapInput').value = DEFAULT_MAP;
$('mapInput').addEventListener('change', aboutMap);
aboutMap();

const urlCode = (params.get('r') || location.hash.replace('#', '') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
let savedName = '';
try { savedName = localStorage.getItem('desupelec.name') || ''; } catch { /* ignore */ }
$('nameInput').value ||= savedName || 'Joueur' + Math.floor(100 + Math.random() * 900); // or what was typed before this file came

// Whom one is on the campus: kept from one visit to the next, and through the games of Counter-Strike.
let look = null, lookChosen = false, arriveAt; // arriveAt: where the campus button leads, see connect
try { look = localStorage.getItem('desupelec.look'); } catch { /* ignore */ }
if (isLook(look)) lookChosen = true; else look = LOOKS[Math.floor(Math.random() * LOOKS.length)][0];
function chooseLook(name) {
  look = name;
  lookChosen = true;
  try { localStorage.setItem('desupelec.look', name); } catch { /* ignore */ }
}
$('looks').style.setProperty('--many', LOOKS.length);
$('looks').append(...LOOKS.map(([name, title], i) => {
  const label = document.createElement('label'), input = document.createElement('input'), face = document.createElement('i'); // its place in looks.webp
  Object.assign(input, { type: 'radio', name: 'look', value: name, checked: name === look });
  face.setAttribute('role', 'img');
  face.setAttribute('aria-label', title);
  face.style.setProperty('--at', i);
  label.title = title;
  label.append(input, face);
  input.addEventListener('change', () => chooseLook(name));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('campusBtn').click(); });
  return label;
}));

function suggestJoin(code) {
  $('codeInput').value = code;
  $('joinBtn').classList.add('primary');
  $('createBtn').classList.remove('primary');
}
function forgetRoom() {
  $('codeInput').value = '';
  $('joinBtn').classList.remove('primary');
  $('createBtn').classList.add('primary');
  lobbyMsg('Déconnecté du serveur. La partie n’existe plus : créez-en une nouvelle.');
}
function lobbyMsg(t) { $('lobbyMsg').textContent = $('pcMsg').textContent = t; }

function inviteUrl() {
  return `${location.origin}/?r=${S.code}`;
}

function lobbyBusy(busy) {
  for (const id of ['campusBtn', 'createBtn', 'joinBtn', 'mapInput', 'privateInput', 'pcClose']) $(id).disabled = busy;
  $('looks').disabled = busy;
  for (const input of qualityInputs) input.disabled = busy;
  for (const b of $('roomList').children) b.disabled = busy || 'full' in b.dataset;
}

// Games in progress. The server sleeps when nobody calls it, so a lobby left open must stop asking:
// the list is only refreshed while the page is visible and was used in the last few minutes.
const ROOMS_EVERY = 5000, ROOMS_IDLE = 3 * 60 * 1000;
let lobbyUsed = performance.now(), roomsShown = '';
const roomState = (r) => (r.phase === 'warmup' ? 'Échauffement' : r.phase === 'matchover' ? 'Fin du match' : `Manche ${r.round} · ${r.score[0]}-${r.score[1]}`);

async function refreshRooms() {
  const lobbyOpen = () => !document.hidden && !$('pcMenu').classList.contains('hidden') && !$('createBtn').disabled;
  if (!lobbyOpen() || performance.now() - lobbyUsed > ROOMS_IDLE) return;
  let list;
  try { list = await (await fetch('/rooms', { cache: 'no-store' })).json(); } catch { return; } // keep the last list
  if (!lobbyOpen()) return;
  list = list.filter((r) => Object.hasOwn(MAPS, r.map));
  const key = JSON.stringify(list);
  if (key === roomsShown) return; // no redraw under the finger
  roomsShown = key;
  $('rooms').classList.toggle('hidden', !list.length);
  $('roomList').replaceChildren(...list.map((r) => {
    const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
    const b = document.createElement('button'), who = el('span', 'who', r.host), full = r.players >= r.max;
    who.append(el('span', '', ' · ' + MAPS[r.map].name));
    b.append(who, el('span', 'state', full ? 'Complet' : roomState(r)), el('span', 'count', `${r.players}/${r.max}`));
    if (full) b.dataset.full = b.disabled = true;
    b.addEventListener('click', () => { $('codeInput').value = r.code; connect('join', b.querySelector('.state')); });
    return b;
  }));
}
setInterval(refreshRooms, ROOMS_EVERY);
const useLobby = () => {
  const idle = performance.now() - lobbyUsed > ROOMS_EVERY;
  lobbyUsed = performance.now();
  if (idle) refreshRooms();
};
for (const type of ['pointerdown', 'pointermove', 'keydown']) $('pcMenu').addEventListener(type, useLobby);
document.addEventListener('visibilitychange', useLobby);
refreshRooms();


// mode: 'campus' (at: 'pc' to arrive in front of the old computer), 'create' or 'join'. button: where to show the loading progress
// Someone starts a game: offers everyone else to join it. With the mouse captured, by pressing J.
let notice = null, noticeTimer = 0; // { code, sure }

function onNewGame(m) {
  if (!Object.hasOwn(MAPS, m.map)) return;
  notice = { code: m.code, sure: false };
  $('noticeName').textContent = m.n;
  showNotice(`lance une partie de Counter-Supélec (${MAPS[m.map].name})`);
}
function onNewPlay(m) {
  const what = games.news?.(m);
  if (!what) return;
  notice = { game: m.g, code: m.code, sure: false };
  $('noticeName').textContent = m.n;
  showNotice(what);
}
function showNotice(what) {
  $('noticeWhat').textContent = what;
  labelNotice();
  $('gameNotice').classList.remove('hidden');
  audio.notice();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(hideNotice, 15000);
}
function labelNotice() { $('noticeJoin').textContent = (notice.sure ? 'Quitter mon match ?' : 'Rejoindre') + (S.touch ? '' : ' (J)'); }
function hideNotice() {
  notice = null;
  clearTimeout(noticeTimer);
  $('gameNotice').classList.add('hidden');
}
function joinNotice() {
  if (!S.stroll && S.team !== SPEC && !notice.sure) { // leaving a match takes a second press
    notice.sure = true;
    labelNotice();
    return;
  }
  const { code, game } = notice;
  hideNotice();
  if (S.chatOpen) closeChat(false);
  if (game && S.stroll && S.mapId === 'campus') { games.play(game, code); return; }
  if (game) { // the mini-games are on the campus of Gif
    chooseCampus('campus');
    invited = { name: game, code };
    unlockPointer();
    keys.clear();
    showScreen('lobby');
    connect('campus');
    return;
  }
  $('codeInput').value = code;
  unlockPointer();
  keys.clear();
  showScreen('pcMenu'); // shows the loading, or why one cannot enter
  connect('join');
}
onTap($('noticeJoin'), joinNotice);
onTap($('noticeClose'), hideNotice);

// Which campus one walks on, or goes back to. A reload stays there: the address says so (/?rennes).
let campus = params.has('rennes') ? 'rennes' : 'campus';
const homeAddress = () => (campus === 'campus' ? '/' : '/?' + campus);
function chooseCampus(id) {
  campus = id;
  $('lobbyTag').textContent = id === 'rennes' ? 'Le campus de Rennes, à Cesson-Sévigné, avec ceux qui y sont' : 'Le campus de Gif, en ligne, avec ceux qui y sont';
  $('campusBtn').textContent = id === 'rennes' ? 'Entrer sur le campus de Rennes' : 'Entrer sur le campus';
  $('toGif').classList.toggle('hidden', id === 'campus');
  $('questPlace').classList.toggle('hidden', id === 'campus');
}
chooseCampus(campus);
$('toGif').addEventListener('click', () => { chooseCampus('campus'); setAddress(homeAddress()); });

// Through the gate, to the other campus.
function travel() {
  chooseCampus(GATES[S.mapId].to);
  unlockPointer();
  keys.clear();
  $('lobby').classList.add('travel');
  showScreen('lobby');
  connect('campus', $('campusBtn'), 'gate').finally(() => $('lobby').classList.remove('travel'));
}

async function connect(mode, button = $(mode + 'Btn'), at = undefined) {
  if ($('createBtn').disabled) return; // already on its way
  audio.init();
  const name = $('nameInput').value.trim().slice(0, 20) || 'Joueur';
  const code = $('codeInput').value.trim().toUpperCase();
  if (mode === 'join' && !code) { lobbyMsg('Entrez un code de partie.'); return; }
  if (mode === 'campus') { chooseLook(look); arriveAt = undefined; }
  lobbyMsg('Connexion…');
  lobbyBusy(true);
  if (!S.connected && await version.old()) { renew(mode, code); return; }
  // The map is only loaded now that it is known: the chosen one, or the one of the room.
  const label = button.textContent;
  try {
    const id = mode === 'campus' ? campus : mode === 'join' ? await mapOfRoom(code) : $('mapInput').value;
    if (!id) { lobbyMsg('Partie introuvable. Vérifiez le code.'); lobbyBusy(false); return; }
    leaveRoom();
    quality.arrive();
    await loadMap(id, (text) => { button.textContent = text; });
  } catch (e) {
    if (!e.offline) console.error(e);
    quality.leave();
    lobbyMsg(e.offline ? 'Pas de réseau pour le moment. Réessaie dans un instant.' : 'Erreur de chargement de la carte : ' + e.message);
    lobbyBusy(false);
    return;
  } finally {
    button.textContent = label;
  }
  const hello = mode === 'campus' ? { t: 'campus', name, at, look, map: campus } : mode === 'create' ? { t: 'create', name, map: S.mapId, private: $('privateInput').checked } : { t: 'join', code, name };
  const link = S.link = new Link('/ws', { ...hello, was: lastVisit() }, { message: onMessage, lost: onLost, over });
  function over(ended) {
    const wasConnected = S.connected, { stroll, code: lost } = S;
    S.connected = false;
    quality.leave(); // put out of the campus, or refused: it no longer arrives
    showCut();
    lobbyBusy(false);
    if (wasConnected) {
      unlockPointer();
      hud.show(false);
      hideNotice();
      resetGameState();
      showScreen(stroll ? 'lobby' : 'pcMenu');
      // phones drop the connection whenever the app goes to the background: make coming back one tap
      const min = RULES.idleKick / 60;
      if (ended === CLOSE_IDLE) lobbyMsg(stroll ? `Tu as quitté le campus après ${min} minutes sans rien toucher.` : `Sorti de la partie après ${min} minutes sans rien toucher. « Rejoindre » vous y ramène.`);
      else lobbyMsg(stroll ? 'Déconnecté du serveur.' : 'Déconnecté du serveur. « Rejoindre » vous ramène dans la partie.');
      if (!stroll) {
        suggestJoin(lost);
        // after a restart of the server, the game is gone: do not send the player back to it
        mapOfRoom(lost).then((map) => { if (!map && S.link === link) forgetRoom(); }).catch(() => { /* offline: it may still be there */ });
      }
      useLobby();
      if (ended !== CLOSE_IDLE) version.old().then((old) => { if (old && S.link === link) renew(stroll ? 'campus' : 'create'); });
    } else if ($('lobbyMsg').textContent === 'Connexion…') { // otherwise it says why the server refused
      lobbyMsg('Impossible de se connecter au serveur.');
    }
  }
}

// The server has been updated since this page was opened: opens the new one, on the same screen.
function renew(mode, code) {
  version.renew({ map: $('mapInput').value, alone: $('privateInput').checked });
  try { localStorage.setItem('desupelec.name', $('nameInput').value.trim().slice(0, 20)); } catch { /* ignore */ }
  if (mode === 'campus') location.reload(); else location.href = mode === 'join' ? '/?r=' + encodeURIComponent(code) : '/?cs';
}

// The key of the last visit. If its connection broke and one comes in anew, the server takes away the body left there.
const VISIT = 'desupelec.visit';
function lastVisit() {
  try { return sessionStorage.getItem(VISIT) ?? undefined; } catch { return undefined; }
}

// No news from the server, for now: nothing moves, and the screen says why.
const isCut = () => !!S.link?.lost;
function showCut() { $('cut').classList.toggle('hidden', !(S.connected && (isCut() || games.cut))); }
// Where it says so, and where one is invited to a match: the bubbles leave these places free. The size of the picture, each
// other and an open chat move them.
let banners = [];
const banner = new ResizeObserver(() => { banners = [$('cut'), $('gameNotice'), ...document.querySelectorAll('#guideHint.high')].map((el) => el.getBoundingClientRect()).filter((box) => box.width); });
for (const id of ['game', 'cut', 'gameNotice', 'chat', 'guideHint']) banner.observe($(id));
// Nobody walks on alone meanwhile. What is still held when the network is back counts, but not what was only tapped: no late shot.
function onLost(lost) {
  if (lost && S.pred) S.pred.velocity = [0, 0, 0];
  mouseClicks = touch.clicks = 0;
  useTap = false;
  showCut();
}

// Out of the campus or of a game, on the way to another one.
function leaveRoom() {
  hideNotice();
  quality.leave();
  S.link?.leave();
  S.link = null;
  if (!S.connected) return;
  S.connected = false;
  showCut();
  unlockPointer();
  hud.show(false);
  resetGameState();
  updateClickToPlay();
  $('pcMenu').classList.add('alone');
}

// Back on the campus, in front of the computer.
function backToCampus() {
  chooseCampus('campus');
  showScreen('lobby');
  if (lookChosen) { connect('campus', $('campusBtn'), 'pc'); return; }
  leaveRoom(); // came by an invitation: they have yet to choose a character
  arriveAt = 'pc';
}

// Signed in or out at the old computer: the campus must know who is there from now on.
const account = new Account({
  onChange: () => { if (S.connected && S.stroll) backToCampus(); },
  onDone: (done) => quests.merge(done),
});

$('campusBtn').onclick = $('nameInput').onkeydown = null; // those of early.js
$('campusBtn').addEventListener('click', () => connect('campus', $('campusBtn'), arriveAt));
$('pcClose').addEventListener('click', () => { if (S.connected) closeMenus(); else backToCampus(); });
$('createBtn').addEventListener('click', () => connect('create'));
$('joinBtn').addEventListener('click', () => connect('join'));
$('codeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect('join'); });
$('nameInput').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (!$('lobby').classList.contains('hidden')) $('campusBtn').click(); else connect($('codeInput').value.trim() ? 'join' : 'create');
});

function resetGameState() {
  if (S.chatOpen) closeChat(false); // put out while writing: elsewhere, the keys walk
  hud.forget();
  games.dispose();
  utility?.clear();
  for (const b of S.bodies.values()) scene.remove(b.model.root);
  S.bodies.clear();
  for (const c of S.corpses) scene.remove(c.root);
  S.corpses = [];
  for (const it of S.items.values()) scene.remove(it);
  S.items.clear();
  if (S.bombMesh) { scene.remove(S.bombMesh); S.bombMesh = null; }
  if (S.self) { scene.remove(S.self.root); S.self = null; }
  if (S.ownBody) { scene.remove(S.ownBody.root); S.ownBody = null; }
  guide.leave(); answers.close(); people.clear(); labels.clear(); S.person = null; S.stroll = false; S.meals.clear(); mySlice?.update(camera, null);
  document.documentElement.classList.remove('campus', 'eyes');
  S.pred = null; S.pending = []; S.snaps = []; S.roster.clear(); S.game = null;
  // player ids and the clock start again in another game: a death left here would hide a player there
  S.killed.clear(); S.spectateId = 0; S.lastKiller = 0; S.deathPos = null;
  S.myId = 0; S.team = SPEC; S.alive = false; S.everSpawned = false;
  if (S.wakeLock) S.wakeLock.release().catch(() => {});
  setAddress(homeAddress());
}

// ------------------------------------------------------------------ screens

// The back button of a phone: see back.js.
const back = new Back(() => {
  const open = (id) => !$(id).classList.contains('hidden');
  if (!S.connected) return null;
  if (games.taken) document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', cancelable: true })); // the game has the keys
  else if (S.chatOpen) closeChat(false);
  else if (open('plan')) radar.toggle();
  else if (open('scoreboard')) $('scoreboard').classList.add('hidden');
  else if (quests.writing) toast('Finis d’abord ta copie');
  else if (anyMenuOpen() && !(S.teamOpen && S.team === SPEC)) closeMenus();
  else {
    $('teamMenu').classList.add('hidden'); // open, it means that one has no team yet: the pause menu has the way out, and the teams
    pauseGame();
    return false;
  }
  return true;
});

const MENUS = ['lobby', 'pcMenu', 'teamMenu', 'buyMenu', 'pauseMenu', 'questMenu', 'ranksMenu', 'examMenu', 'projectionMenu', 'listsMenu'];
// A second tap in the same place as the one that opened them would begin a match, or an exam, that nobody has read the name of.
const TWICE = 600, SAME = 40; // ms, px
let opened = null; // { at, x, y }: when a menu came up, and where the last finger was
const finger = { x: 0, y: 0 };
document.addEventListener('pointerdown', (e) => { finger.x = e.clientX; finger.y = e.clientY; }, { capture: true, passive: true });
for (const id of ['pcMenu', 'examMenu']) $(id).addEventListener('click', (e) => { if (opened && performance.now() - opened.at < TWICE && Math.hypot(e.clientX - opened.x, e.clientY - opened.y) < SAME) e.stopPropagation(); }, true);
function showScreen(name) {
  if (name && $(name).classList.contains('hidden')) opened = { at: performance.now(), ...finger };
  if (name === 'lobby' || name === 'pcMenu') $(name).querySelector('.nameSlot').append($('nameBox')); // the same field on both
  if (name !== 'listsMenu') listsMenu.closed();
  for (const id of MENUS) $(id).classList.toggle('hidden', id !== name);
  S.teamOpen = name === 'teamMenu';
  S.buyOpen = name === 'buyMenu';
  updateClickToPlay();
  if (name !== 'pauseMenu') back.stay(); // whoever goes on playing stays
}

function anyMenuOpen() {
  return MENUS.some((id) => !$(id).classList.contains('hidden'));
}

function updateClickToPlay() {
  const show = S.connected && !anyMenuOpen() && !inGame() && !S.chatOpen && !games.taken;
  $('clickToPlay').classList.toggle('hidden', !show);
  document.documentElement.classList.toggle('playing', S.connected && inGame());
}

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}

async function copyInvite(url = inviteUrl(), text = 'Rejoins ma partie de_supelec') {
  if (S.touch && navigator.share) {
    try { await navigator.share({ title: 'de_supelec', text, url }); return; } catch (e) {
      if (e.name === 'AbortError') return; // the player closed the share sheet
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Lien copié : ' + url);
  } catch {
    if (!games.taken) $('inviteLink').select();
    toast('Copiez le lien : ' + url);
  }
}
$('copyInvite').addEventListener('click', () => copyInvite());
$('copyInvite2').addEventListener('click', () => copyInvite());
$('inviteLink').addEventListener('focus', (e) => e.target.select());

for (const btn of document.querySelectorAll('#teamMenu [data-team]')) {
  btn.addEventListener('click', () => {
    audio.init();
    sendSurely({ t: 'team', team: btn.dataset.team });
    showScreen(null);
    lockPointer();
  });
}

$('resumeBtn').addEventListener('click', () => { showScreen(null); lockPointer(); });
$('unstuckBtn').addEventListener('click', () => {
  // also lets go of anything the page believes is still held down
  keys.clear(); touch.reset(); touch.setDuck(false);
  mouseButtons = mouseClicks = 0;
  sendSurely({ t: 'unstuck' });
  closeMenus();
});
$('projectionClose').addEventListener('click', closeMenus);
$('questBtn').addEventListener('click', () => showScreen('questMenu'));
for (const b of document.querySelectorAll('.ranksBtn')) b.addEventListener('click', () => {
  showScreen('ranksMenu');
  import('./ranks.js').then(({ loadRanks }) => loadRanks(account.name), () => { $('ranksBody').textContent = 'Les classements ne répondent pas pour le moment.'; });
});
const closeRanks = () => { if (S.connected) closeMenus(); else showScreen('lobby'); };
$('ranksClose').addEventListener('click', closeRanks);
$('pauseTeamBtn').addEventListener('click', () => openTeamMenu());
$('leaveBtn').addEventListener('click', () => {
  if (!S.stroll) { backToCampus(); return; }
  const cut = isCut();
  leaveRoom();
  if (cut) showScreen('lobby'); else back.leave(() => location.replace('/')); // without a network, the browser would only show an error of its own
});

// ?game=football starts a mini-game once on the campus, ?game=football&code=CODE joins the one of a friend (games/index.js).
let invited = asked(params);

// An invitation goes straight to the game; ?cs opens the computer without walking to it.
$('pcMenu').classList.add('alone');
if (urlCode || params.has('cs')) { showScreen('pcMenu'); if (urlCode) suggestJoin(urlCode); }

$('buyClose').addEventListener('click', () => closeMenus());

const sensInput = $('sensInput'), volInput = $('volInput'), fovInput = $('fovInput');
const touchSensInput = $('touchSensInput'), autoFireInput = $('autoFireInput'), aimAssistInput = $('aimAssistInput');
sensInput.value = settings.sens; volInput.value = settings.volume; fovInput.value = settings.fov;
const syncSettingsLabels = () => {
  $('sensVal').textContent = Number(settings.sens).toFixed(1);
  $('touchSensVal').textContent = Number(settings.touchSens).toFixed(1);
  autoFireInput.checked = settings.autoFire;
  aimAssistInput.checked = settings.aimAssist;
  $('volVal').textContent = Math.round(settings.volume * 100) + ' %';
  $('fovVal').textContent = settings.fov + '°';
};
syncSettingsLabels();
sensInput.addEventListener('input', () => { settings.sens = Number(sensInput.value); syncSettingsLabels(); saveSettings(); });
touchSensInput.value = settings.touchSens;
touchSensInput.addEventListener('input', () => { settings.touchSens = Number(touchSensInput.value); syncSettingsLabels(); saveSettings(); });
autoFireInput.addEventListener('change', () => { setAutoFire(autoFireInput.checked); saveSettings(); });
aimAssistInput.addEventListener('change', () => { settings.aimAssist = aimAssistInput.checked; saveSettings(); });
volInput.addEventListener('input', () => { settings.volume = Number(volInput.value); audio.setVolume(settings.volume); syncSettingsLabels(); saveSettings(); });
fovInput.addEventListener('input', () => { settings.fov = Number(fovInput.value); syncSettingsLabels(); saveSettings(); });
// The same choice before entering and in the menu.
const qualityInputs = [...document.querySelectorAll('.qualityInput')], LEVEL_NAMES = { low: 'basse', medium: 'moyenne', high: 'haute' };
const showQuality = () => { for (const input of qualityInputs) { input.value = quality.chosen; input.options[0].textContent = `Automatique (${LEVEL_NAMES[quality.automatic]})`; } };
showQuality();
for (const input of qualityInputs) input.addEventListener('change', () => {
  quality.choose(input.value);
  resolution.again(); sharpness.again(); // measure again from here
  applyQuality();
  showQuality();
  if (!worldRenderer) {
    drawAtLevel();
    if (quality.ended) lobbyMsg(quality.notice);
  } else if ((quality.level === 'low') !== (quality.start === 'low')) toast('Les textures changeront à ta prochaine visite');
});
let lostBefore = false;
try { lostBefore = sessionStorage.getItem('desupelec.lost') !== null; sessionStorage.removeItem('desupelec.lost'); } catch { /* storage unavailable */ }
if (quality.ended) lobbyMsg(quality.notice);
else if (version.renewed) {
  const { map, alone } = version.renewed;
  if (MAPS[map] && !MAPS[map].stroll) { $('mapInput').value = map; aboutMap(); }
  $('privateInput').checked = !!alone;
  lobbyMsg('Le jeu vient d’être mis à jour. C’est reparti !');
  $('pcMsg').scrollIntoView({ block: 'nearest' }); // at the bottom of the window, out of a phone held sideways
}
else if (lostBefore) lobbyMsg('L’affichage 3D s’est coupé et la page s’est rechargée. Tu peux revenir.');
document.addEventListener('visibilitychange', () => quality.show(!document.hidden));
window.addEventListener('pagehide', () => quality.show(false));
// Phones take the graphics card back, mostly from a page left in the background. What it held is gone (render/memory.js).
let drawingLost = false;
renderer.domElement.addEventListener('webglcontextlost', () => {
  drawingLost = true;
  const again = () => {
    if (document.hidden) return;
    try { sessionStorage.setItem('desupelec.lost', '1'); } catch { /* storage unavailable */ }
    location.reload();
  };
  if (!document.hidden) quality.failed();
  document.addEventListener('visibilitychange', again);
  setTimeout(again, 500);
});

// Keys are read by their place on the keyboard, so moving works the same on both. The layout matters for the keys
// that carry another letter: M is elsewhere, and the help must name what is printed on the keys.
const LAYOUTS = {
  azerty: { team: 'Semicolon', move: 'ZQSD', last: 'A' },
  qwerty: { team: 'KeyM', move: 'WASD', last: 'Q' },
};
const LAYOUT_SIGNS = { KeyQ: { a: 'azerty', q: 'qwerty' }, KeyA: { q: 'azerty', a: 'qwerty' }, KeyW: { z: 'azerty', w: 'qwerty' }, KeyZ: { w: 'azerty', z: 'qwerty' } };
let layout;
function setLayout(name) {
  if (layout === name) return;
  layout = name;
  for (const el of document.querySelectorAll('[data-key]')) el.textContent = LAYOUTS[name][el.dataset.key];
  $('keyboardInput').value = name;
  $('keyboardAbout').textContent = `${LAYOUTS[name].move} pour se déplacer, ${LAYOUTS[name].last} pour l’arme précédente`;
}
setLayout(settings.keyboard ?? (/^fr(?!-(CA|CH))/i.test(navigator.language) ? 'azerty' : 'qwerty'));
$('keyboardInput').addEventListener('change', () => { settings.keyboard = $('keyboardInput').value; setLayout(settings.keyboard); saveSettings(); });
// Until the player chooses, the letters they type tell which one it is.
document.addEventListener('keydown', (e) => {
  const seen = !settings.keyboard && LAYOUT_SIGNS[e.code]?.[e.key.toLowerCase()];
  if (seen) setLayout(seen);
}, true);

function openTeamMenu() {
  unlockPointer();
  let t = 0, ct = 0;
  for (const p of S.roster.values()) { if (p.team === T) t++; else if (p.team === CT) ct++; }
  $('countT').textContent = t; $('countCT').textContent = ct;
  $('inviteLink').value = inviteUrl();
  showScreen('teamMenu');
}

function openBuyMenu() {
  if (!S.alive) { hud.chat('', 0, 'Vous devez être en vie pour acheter.', { system: true }); return; }
  unlockPointer();
  S.buyKey = S.team + ':' + S.priv.mn + ':' + S.priv.ar;
  renderBuyMenu(S.team, S.priv.mn, S.priv.ar, buy, S.pred?.slots);
  showScreen('buyMenu');
}

function buy(id) {
  if (isCut()) { toast('Pas de réseau : achat impossible'); return; }
  send({ t: 'buy', i: id });
  audio.ui();
}

function openQuests() {
  unlockPointer();
  keys.clear();
  showScreen('questMenu');
}

function closeMenus() {
  showScreen(null);
  lockPointer();
}

// ------------------------------------------------------------------ pointer lock & input

function showScores() {
  if (S.stroll) renderPresent(S.roster, S.myId); else renderScoreboard(S.roster, S.myId, S.game ? S.game.sc : null);
}

const keys = new Set();
let mouseButtons = 0;
let useTap = false;
let mouseClicks = 0; // buttons pressed since the last command: a click shorter than a tick or a frame still counts

// Pointer lock is preferred. Embedded browsers (iframes, app panes) may refuse it: we then fall
// back to plain mouse movement over the canvas, plus arrow keys to turn.
function inGame() {
  return document.pointerLockElement === renderer.domElement || S.playingFree;
}

function startFreeLook() {
  S.playingFree = true;
  renderer.domElement.style.cursor = 'none';
  updateClickToPlay();
}

function lockPointer() {
  if (!S.connected) return;
  if (S.touch) { startTouchPlay(); return; }
  const el = renderer.domElement;
  S.lockWanted = true;
  if (document.pointerLockElement === el) return;
  S.lockPending = true;
  try {
    const p = el.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => { try { const q = el.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch { /* ignore */ } });
  } catch {
    try { el.requestPointerLock(); } catch { /* ignore */ }
  }
  clearTimeout(S.lockTimer);
  S.lockTimer = setTimeout(() => {
    S.lockPending = false;
    if (document.pointerLockElement !== el && S.connected && !anyMenuOpen() && !S.chatOpen) startFreeLook();
  }, 450);
}

function unlockPointer() {
  S.playingFree = false;
  renderer.domElement.style.cursor = '';
  clearTimeout(S.lockTimer);
  S.lockPending = S.lockWanted = false;
  useTap = false;
  touch.reset();
  if (document.pointerLockElement) document.exitPointerLock();
  updateClickToPlay();
}

function pauseGame() {
  unlockPointer();
  mouseButtons = 0;
  mouseClicks = 0;
  if (S.connected && !anyMenuOpen() && !S.chatOpen && !games.taken) {
    $('pauseCode').textContent = S.code;
    $('unstuckBtn').classList.toggle('hidden', !S.alive);
    $('leaveBtn').textContent = S.stroll ? 'Quitter le campus' : 'Quitter la partie et revenir sur le campus';
    showScreen('pauseMenu');
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked && !S.lockWanted) { document.exitPointerLock(); return; } // asked for just before a menu or a game came, and given since
  if (locked) {
    S.playingFree = false;
    S.lockPending = false; // or the next Escape would not open the pause menu
    clearTimeout(S.lockTimer);
  } else if (!S.lockPending && !S.touch) {
    pauseGame();
  }
  updateClickToPlay();
});

$('clickToPlay').addEventListener('click', () => { audio.init(); lockPointer(); });

document.addEventListener('mousemove', (e) => {
  if (S.touch || !inGame() || S.chatOpen || anyMenuOpen()) return;
  let dx = e.movementX || 0, dy = e.movementY || 0;
  // ignore absurd spikes (some browsers report a jump when locking)
  if (Math.abs(dx) > 800 || Math.abs(dy) > 800) return;
  const zoomScale = S.pred && S.pred.zoom ? zoomFov(S.pred) / 90 : 1;
  const k = settings.sens * 0.022 * zoomScale;
  S.yaw = (S.yaw - dx * k) % 360;
  if (S.yaw < 0) S.yaw += 360;
  S.pitch = Math.max(-89, Math.min(89, S.pitch + dy * k));
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (S.touch || !inGame()) return; // touch screens emulate mouse events
  audio.init();
  if (e.button === 0) { mouseButtons |= 1; mouseClicks |= 1; }
  if (e.button === 2) { mouseButtons |= 2; mouseClicks |= 2; }
  if (!S.alive && e.button === 0) cycleSpectate(1);
  if (!S.alive && e.button === 2) cycleSpectate(-1);
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseButtons &= ~1;
  if (e.button === 2) mouseButtons &= ~2;
});
document.addEventListener('contextmenu', (e) => { if (S.connected) e.preventDefault(); });
document.addEventListener('wheel', (e) => {
  if (!inGame() || !S.pred || S.stroll) return;
  cycleWeapon(e.deltaY > 0 ? 1 : -1);
}, { passive: true });

function cycleWeapon(dir) {
  const order = [1, 2, 3, 4, 5].filter((k) => S.pred.slots[k] && S.pred.slots[k].id !== 'shield');
  if (!order.length) return;
  const cur = WEAPONS[S.pred.weapon] ? WEAPONS[S.pred.weapon].slot : 3;
  let i = order.indexOf(cur);
  i = (i + dir + order.length) % order.length;
  S.slotReq = order[i];
}

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ControlLeft', 'ControlRight', 'KeyC', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyR', 'KeyG', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

document.addEventListener('keydown', (e) => {
  if (!S.connected || games.taken) return;
  if (S.chatOpen) {
    if (e.code === 'Escape') { $('chatInput').value = ''; closeChat(false); e.preventDefault(); }
    return;
  }
  if (e.code === 'KeyJ' && notice && !S.buyOpen && !e.repeat && !e.target.closest?.('input, select')) { e.preventDefault(); joinNotice(); return; }
  if (e.code === 'Tab') {
    e.preventDefault();
    $('scoreboard').classList.remove('hidden');
    showScores();
    return;
  }
  if (S.buyOpen) {
    if (e.code === 'KeyB' || e.code === 'Escape') { e.preventDefault(); closeMenus(); return; }
    const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (m || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      if (e.repeat) return;
      const key = m ? m[1] : e.key.toUpperCase();
      const it = BUY_LIST.find((b) => b.key === key);
      if (it) buy(it.id);
      return;
    }
  }
  if (e.code === 'Escape' && !$('pcMenu').classList.contains('hidden')) { closeMenus(); return; }
  if (!$('questMenu').classList.contains('hidden') && (e.code === 'Escape' || e.code === 'KeyO')) { closeMenus(); return; }
  // not in the middle of an exam: the sheet would be lost
  if (!$('projectionMenu').classList.contains('hidden') && (e.code === 'Escape' || e.code === 'KeyE')) { closeMenus(); return; }
  if (e.code === 'Escape' && !$('examMenu').classList.contains('hidden') && !quests.writing) { closeMenus(); return; }
  if (e.code === 'Escape' && !$('ranksMenu').classList.contains('hidden')) { closeRanks(); return; }
  if (e.code === 'Escape' && !$('listsMenu').classList.contains('hidden')) { closeMenus(); return; }
  if (S.teamOpen) {
    if (e.code === 'Escape' && S.team !== SPEC) { closeMenus(); }
    return;
  }
  if (anyMenuOpen() && !S.buyOpen) return;
  if (e.code === 'Escape' && S.playingFree) { e.preventDefault(); pauseGame(); return; }
  if (GAME_KEYS.has(e.code)) {
    keys.add(e.code);
    if (e.code.startsWith('Control') || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  }
  if (e.repeat) return;
  if (e.code === LAYOUTS[layout].team && !S.stroll) { openTeamMenu(); return; }
  const choice = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
  if (choice && answers.choose(choice[1] - 1, performance.now())) return;
  switch (e.code) {
    case 'KeyE': {
      const action = meant();
      if (useCampus(action)) e.preventDefault(); // or the chat would start with an E
      else if (action || !offer.kind) useTap = true;
      break;
    }
    case 'KeyV': if (S.stroll) { S.firstPerson = !S.firstPerson; document.documentElement.classList.toggle('eyes', S.firstPerson); } break;
    case 'Digit1': S.slotReq = 1; break;
    case 'Digit2': S.slotReq = 2; break;
    case 'Digit3': S.slotReq = 3; break;
    case 'Digit4': S.slotReq = 4; break;
    case 'Digit5': S.slotReq = 5; break;
    case 'KeyQ':
      if (S.pred && S.pred.lastWeapon && WEAPONS[S.pred.lastWeapon]) {
        const sl = WEAPONS[S.pred.lastWeapon].slot;
        if (S.pred.slots[sl] && S.pred.slots[sl].id === S.pred.lastWeapon) S.slotReq = sl;
      }
      break;
    case 'KeyB': if (!S.buyOpen && !S.stroll) openBuyMenu(); break;
    case 'KeyO': if (S.stroll) { e.preventDefault(); openQuests(); } break;
    case 'KeyN': radar.toggle(); break;
    case 'Enter': case 'NumpadEnter': if (S.buyOpen) break; // falls through
    case 'KeyY': openChat(false); e.preventDefault(); break;
    case 'KeyU': openChat(!S.stroll); e.preventDefault(); break;
    default: break;
  }
});

document.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Tab') $('scoreboard').classList.add('hidden');
});
window.addEventListener('blur', () => { keys.clear(); useTap = false; mouseButtons = 0; mouseClicks = 0; touch.reset(); });

// ------------------------------------------------------------------ touch input

const touch = new TouchControls({
  onLook(dx, dy, speed) {
    if (S.action === 'defuse') return; // the view is held on the bomb
    const zoomScale = S.pred && S.pred.zoom ? zoomFov(S.pred) / 90 : 1;
    const k = 0.32 * settings.touchSens * lookGain(speed) * zoomScale * S.lookDrag;
    turnView(-dx * k, dy * k * 0.8);
  },
  onPress(name) {
    switch (name) {
      case 'action':
        pressed = { action: meant(), mate: S.mate };
        if (pressed.action !== 'write' && !useCampus(pressed.action) && useLabels[pressed.action]) useTap = true;
        break;
      case 'menu': pauseGame(); break;
      case 'quests': openQuests(); break;
      case 'buy': openBuyMenu(); break;
      case 'auto': setAutoFire(!settings.autoFire); saveSettings(); break;
      case 'score':
        $('scoreboard').classList.toggle('hidden');
        showScores();
        break;
      default: break;
    }
  },
  // a long press on the scores shows them only while it lasts; a tap leaves them until the next touch
  onRelease(name, ms) {
    if (name === 'score' && ms > 350) $('scoreboard').classList.add('hidden');
    if (name === 'chat') openChat(false); // on release: iOS refuses to open its keyboard before that
    if (name === 'action' && pressed?.action === 'write' && ms < Infinity) writeTo(pressed.mate);
  },
  onTap() { if (!S.alive) cycleSpectate(1); },
  watching: () => !S.alive && !!S.spectateId,
});
const autoFire = new AutoFire();
const offer = new Offer(); // what the button of the moment says on the campus
const answers = new Answers($('answers'), (n, a) => { audio.ui(); sendSurely({ t: 'reply', n, a }); }); // to a student who asks something
let pressed = null; // { action, mate }: what the thumb that is on it came for

// What a press of that button means now, or null.
function meant() {
  if (!S.pred || anyMenuOpen()) return null;
  return S.stroll ? offer.pressed(performance.now()) : availableAction(S.pred);
}

function turnView(dyaw, dpitch) {
  S.yaw = (((S.yaw + dyaw) % 360) + 360) % 360;
  S.pitch = Math.max(-89, Math.min(89, S.pitch + dpitch));
}

function setAutoFire(on) {
  settings.autoFire = on;
  autoFire.reset();
  touch.el.auto.classList.toggle('active', on);
  syncSettingsLabels();
}
setAutoFire(settings.autoFire); // not saved here: the defaults depend on the device, only choices are stored

// Laptops with a touch screen switch controls with whatever was used last.
function setTouchMode(on) {
  if (S.touch === on) return;
  S.touch = on;
  document.documentElement.classList.toggle('touch', on);
  touch.reset();
  if (S.connected && inGame()) {
    S.playingFree = on;
    if (document.pointerLockElement) document.exitPointerLock();
    updateClickToPlay();
  }
}
setTouchMode(HANDHELD);
// only useful where pages cannot go full screen by themselves (iPhone) and not already started from the home screen
document.querySelector('.ios-hint').classList.toggle('hidden', !!document.fullscreenEnabled || !!navigator.standalone);
window.addEventListener('pointerdown', (e) => {
  if (!params.has('touch')) setTouchMode(e.pointerType !== 'mouse');
  if (!S.touch) return;
  if (S.chatOpen && !e.target.closest('#chatLine')) closeChat(false);
  if (!e.target.closest('[data-t="score"]')) $('scoreboard').classList.add('hidden');
}, true);
window.addEventListener('pointerup', () => { if (S.touch && S.connected) audio.init(); }, true); // iOS suspends audio in the background

$('slots').addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-slot]');
  if (el) S.slotReq = Number(el.dataset.slot);
});
$('slots').addEventListener('touchstart', noDefault, { passive: false });

function startTouchPlay() {
  S.playingFree = true;
  updateClickToPlay();
  if (!HANDHELD) return;
  // Android: full screen, locked in landscape. iPhones support neither: the page stays as it is there.
  const root = document.documentElement;
  const lockLandscape = () => { try { screen.orientation.lock('landscape').catch(() => {}); } catch { /* unsupported */ } };
  if (document.fullscreenElement) lockLandscape();
  else if (root.requestFullscreen) root.requestFullscreen({ navigationUI: 'hide' }).then(lockLandscape, () => {});
  keepAwake();
}

// The screen must not switch off while the player is dead and just watching.
async function keepAwake() {
  if (!navigator.wakeLock || S.wakeLock) return;
  try {
    S.wakeLock = await navigator.wakeLock.request('screen');
    S.wakeLock.addEventListener('release', () => { S.wakeLock = null; });
  } catch { /* refused (low battery...) */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { keys.clear(); touch.reset(); } else if (S.touch && S.connected) keepAwake();
});

// Players as they are drawn at time rt, for the aiming helpers.
function drawnPlayers(rt) {
  const out = [];
  for (const [id, st] of interpolatedBodies(rt)) {
    const b = S.bodies.get(id), team = playerTeam(id);
    if (id === S.myId || !b || !b.visible || (S.pred && utility?.obscured(S.pred.origin, st.pos))) continue;
    out.push({ id, pos: st.pos, ducked: (st.flags & 1) === 1, enemy: (team === T || team === CT) && team !== S.team });
  }
  return out;
}

function updateAimAssist(dt) {
  S.lookDrag = 1;
  const st = S.pred;
  if (!S.touch || S.stroll || !settings.aimAssist || !st || st.shieldUp || WEAPONS[st.weapon].slot === 4 || !inGame() || S.action || st.weapon === 'c4') return;
  const eye = [st.origin[0], st.origin[1], st.origin[2] + st.viewOfs];
  const target = assistTarget(S.world, S.glass, eye, S.pitch, S.yaw, drawnPlayers(renderTime()));
  if (!target) return;
  const a = assistStep(target, dt);
  S.lookDrag = a.drag;
  if (touch.engaged && !st.zoom) turnView(a.dyaw, a.dpitch);
}

const useLabels = { open: 'Ouvrir la porte', close: 'Fermer la porte', espresso: 'Servir un expresso', filter: 'Servir un café', pc: 'S’asseoir devant le vieux PC', pizza: 'Prendre une part de pizza', exam: 'Passer un examen', projection: 'Agrandir la projection', lipdub: 'Regarder le lipdub' };

// The other player one faces, close enough for a word.
function playerAhead(origin, person) {
  let best = null, least = TALK_REACH;
  const x = Math.cos(S.yaw * DEG), y = Math.sin(S.yaw * DEG);
  // A visitor on the side shouldn't turn "Continuer" into "Écrire" when we're looking at a student.
  let threshold = 0.5;
  if (person) {
    const dx = person.pos[0] - origin[0], dy = person.pos[1] - origin[1];
    const ahead = (x * dx + y * dy) / (Math.hypot(dx, dy) || 1);
    if (ahead > 0.8) threshold = ahead;
  }
  for (const [id, b] of S.bodies) {
    if (id === S.myId || !b.visible || !b.pos || Math.abs(b.pos[2] - origin[2]) > 60) continue;
    const dx = b.pos[0] - origin[0], dy = b.pos[1] - origin[1], d = Math.hypot(dx, dy);
    if (d < least && x * dx + y * dy > d * threshold) { least = d; best = id; }
  }
  return best;
}

// On the campus: who or what is within reach. Returns 'pc', 'pizza', 'game' (the mini-game S.mini), 'write' (to the player S.mate), 'talk' (to S.person), 'exam', 'projection', 'lists' and 'lipdub' (S.watch), or null.
function campusAction(st) {
  S.person = null;
  if (!S.stroll) return null;
  const { origin } = st, { pc } = S;
  const gate = GATES[S.mapId], through = atGate(gate, origin);
  if (through && facesGate(gate, origin, S.yaw)) return 'gate';
  if (pc && Math.hypot(pc.at[0] - origin[0], pc.at[1] - origin[1]) < PC_REACH && Math.abs(pc.at[2] - origin[2]) < 50
    && Math.cos((S.yaw - pc.yaw) * DEG) > 0.35) return 'pc';
  if (S.pizza && !mealOf(S.myId)) {
    const [dx, dy, dz] = S.pizza.map((v, i) => v - origin[i]), d = Math.hypot(dx, dy);
    if (d < PIZZA_REACH && Math.abs(dz) < 50 && Math.cos(S.yaw * DEG) * dx + Math.sin(S.yaw * DEG) * dy > d * 0.5) return 'pizza';
  }
  S.mini = games.near(origin);
  if (!S.mini) guide.brought = null;
  if (guide.arrived && S.mini) return 'game';
  if (answers.on) return null; // one answers first, unless one went to one of those
  S.person = people.nearest(origin, S.yaw, serverNow());
  if (guide.brought && guide.brought === S.person) S.person = null; // they came to play: that one has nothing to add
  S.mate = playerAhead(origin, S.person);
  if (S.mate !== null) return 'write';
  if (S.person) return 'talk';
  if (S.mini) return 'game';
  S.watch = watchable([origin[0], origin[1], origin[2] + st.viewOfs], S.yaw, S.pitch);
  if (S.watch) return S.watch.lipdub ? 'lipdub' : 'lists';
  if (through) return 'gate'; // the back turned to it, somebody to talk to comes first
  const there = amphiAction(S.world, st);
  // between two rows one looks at the board, and whoever sits there is at one's side
  if (there === 'exam' && (S.person = people.nearest(origin, S.yaw, serverNow(), true))) return 'talk';
  return there;
}
function writeTo(mate) {
  const to = S.bodies.get(mate);
  if (to) S.faceTo = { pos: to.pos, until: performance.now() + 1500 };
  openChat(false);
}
function actionLabel(action) {
  if (action === 'talk') return (S.person.more > serverNow() ? 'Continuer · ' : 'Parler · ') + S.person.name;
  return action === 'game' ? games.label(S.mini) : action === 'write' ? 'Écrire à ' + playerName(S.mate) : action === 'lists' ? listsLabel(S.watch.year) : action === 'gate' ? GATE_LABELS[GATES[S.mapId].to] : useLabels[action];
}
const GATE_LABELS = { rennes: 'Partir au campus de Rennes', campus: 'Rentrer au campus de Gif' };
function listsLabel(year) { return `Listes ${year} : ${listsOf(YEARS.find((y) => y.year === year)).map((id) => LISTS[id].name).join(' et ')}`; }

// Does what the contextual button says when it is not the server's business. Returns whether it did.
function useCampus(action) {
  if (action === 'pc') {
    unlockPointer();
    keys.clear();
    $('pcMenu').classList.remove('alone');
    lobbyMsg('');
    showScreen('pcMenu');
    useLobby(); refreshRooms();
    audio.ui();
    deeds.did('pc');
  } else if (action === 'gate') travel();
  else if (action === 'game') {
    audio.init();
    games.play(S.mini);
  } else if (action === 'projection') {
    unlockPointer();
    keys.clear();
    const canvas = $('projection');
    drawSafetySlide(canvas.getContext('2d'), canvas.width, canvas.height);
    showScreen('projectionMenu');
    audio.ui();
  } else if (action === 'exam') {
    unlockPointer();
    keys.clear();
    quests.chooseExam();
    showScreen('examMenu');
    audio.ui();
  } else if (action === 'lists' || action === 'lipdub') {
    unlockPointer();
    keys.clear();
    showScreen('listsMenu');
    if (action === 'lipdub') listsMenu.showLipdub(); else listsMenu.showYears(S.watch.year);
    audio.ui();
  } else if (action === 'write') writeTo(S.mate);
  else if (action === 'pizza') sendSurely({ t: 'pizza' });
  else if (action === 'talk') {
    sendSurely({ t: 'talk', n: S.person.id });
    S.faceTo = { pos: S.person.pos, until: performance.now() + 1500 };
  } else return false;
  return true;
}

// A door or a coffee machine.
function serviceAction(st) { return S.cafe.action(st, S, serverNow()) ?? S.doors.action(st, S, serverNow()); }

// What the contextual button does here, if anything.
function availableAction(st) {
  const g = S.game;
  if (!g || (g.ph !== 'live' && g.ph !== 'warmup')) return null;
  if (g.ph === 'warmup' || st.onground === -1) return serviceAction(st) ?? campusAction(st);
  if (S.team === T && st.slots[5] && S.world.inBombTarget(st.origin)) return 'plant';
  if (S.team === CT && g.b.s === 'planted') {
    // within reach once crouched, which the button takes care of
    const feet = st.origin[2] + PLAYER_MINS[st.usehull][2];
    const eye = feet - PLAYER_MINS[1][2] + VIEW_DUCK;
    if (Math.hypot(g.b.p[0] - st.origin[0], g.b.p[1] - st.origin[1], g.b.p[2] - eye) < RULES.defuseRange - 2) return 'defuse';
  }
  return serviceAction(st);
}

// Buttons for the next command, from the fingers and the helpers.
function touchButtons() {
  let b = touch.take();
  const st = S.pred;
  if (!st) { S.action = null; return b; }
  if (S.stroll) return (b | (touch.sprint && !(b & BTN.WALK) ? BTN.SPRINT : 0)) & ~BTN.ATTACK;

  // plant / defuse: one button held down does the whole sequence
  if (!touch.held('action')) {
    if (S.action === 'plant' && st.weapon === 'c4') {
      if (st.plantStart) return b; // the weapon cannot change until the simulation has cancelled the planting
      S.slotReq = st.slots[1] ? 1 : st.slots[2] ? 2 : 3;
    }
    S.action = null;
  } else if (!S.action) S.action = availableAction(st);
  if (useLabels[S.action]) return b | BTN.USE;
  if (S.action === 'plant') {
    if (st.weapon === 'c4') return b | BTN.ATTACK;
    if (st.slots[5]) S.slotReq = 5;
    return b & ~BTN.ATTACK;
  }
  if (S.action === 'defuse') {
    const p = S.game && S.game.b.s === 'planted' ? S.game.b.p : null;
    if (!p) return b;
    const d = [p[0] - st.origin[0], p[1] - st.origin[1], p[2] - st.origin[2] - st.viewOfs];
    const flat = Math.hypot(d[0], d[1]);
    const dyaw = flat > 2 ? ((((Math.atan2(d[1], d[0]) / DEG - S.yaw + 180) % 360) + 360) % 360) - 180 : 0;
    const dpitch = -Math.atan2(d[2], flat) / DEG - S.pitch;
    const step = 540 * TICK_DT;
    turnView(Math.max(-step, Math.min(step, dyaw)), Math.max(-step, Math.min(step, dpitch)));
    return (b & ~(BTN.ATTACK | BTN.JUMP)) | BTN.USE | BTN.DUCK;
  }

  const phase = S.game ? S.game.ph : null;
  if (settings.autoFire && !st.shieldUp && WEAPONS[st.weapon].slot !== 4 && phase !== 'freeze' && phase !== 'matchover') {
    const shot = nextShot(st, S.pitch, S.yaw);
    const hit = targetOnRay(S.world, S.glass, shot.eye, shot.dir, drawnPlayers(renderTime()));
    if (autoFire.update(st, hit)) return b | BTN.ATTACK;
  }
  return repeatTrigger(st, b);
}

const ALT_ICON = { knife: 'i-knife' };
for (const w of Object.values(WEAPONS)) {
  if (w.scopedSpeed) ALT_ICON[w.id] = 'i-scope';
  else if (w.silencer) ALT_ICON[w.id] = 'i-silencer';
  else if (w.burst) ALT_ICON[w.id] = 'i-burst';
}
function updateTouchHud() {
  const st = S.alive ? S.pred : null;
  document.documentElement.classList.toggle('alive', !!st);
  document.documentElement.classList.toggle('watching', touch.cb.watching());
  touch.show('buy', !!st && !S.stroll && canBuyHere(st));
  const action = st && (S.action || availableAction(st));
  touch.show('action', !!action);
  if (action) touch.el.action.textContent = actionLabel(action) || (action === 'plant' ? 'Poser la bombe' : 'Désamorcer');
  if (!st) return;
  const alt = hasShield(st) && st.weapon !== 'c4' ? 'i-shield' : ALT_ICON[st.weapon];
  touch.show('alt', !!alt);
  if (alt) touch.icon('alt', alt);
  touch.el.alt.classList.toggle('active', st.shieldUp || !!st.zoom);
  touch.show('drop', hasShield(st) || (st.weapon !== 'knife' && WEAPONS[st.weapon].slot !== 4));
  const bar = $('slots'), key = bar.textContent + window.innerWidth;
  if (S.slotsKey !== key && bar.lastElementChild) { // the drop button follows the last weapon
    S.slotsKey = key;
    touch.el.drop.style.left = bar.lastElementChild.getBoundingClientRect().right + 4 + 'px';
  }
}

function canBuyHere(st) {
  const g = S.game;
  if (!g) return false;
  if (g.ph === 'warmup') return true;
  if (g.ph !== 'freeze' && g.ph !== 'live') return false;
  const elapsed = RULES.roundTime - (g.pe - serverNow()) / 1000; // since the end of the freeze time
  if (g.ph === 'live' && elapsed > RULES.buyTime - RULES.freezeTime) return false;
  return S.world.inBuyZone(S.team, st.origin);
}

function openChat(team) {
  S.chatOpen = true;
  S.chatTeam = team;
  keys.clear();
  mouseButtons = 0;
  unlockPointer();
  const inp = $('chatInput'), hint = team ? 'Message à l’équipe…' : S.stroll ? 'Dis quelque chose…' : 'Message à tous…';
  $('chatLine').classList.remove('hidden');
  if (inp.placeholder !== hint) inp.value = ''; // what was left unsent waits here, but only for those it was meant for
  inp.placeholder = hint;
  inp.setSelectionRange(inp.value.length, inp.value.length);
  $('chat').classList.add('open');
  if (S.touch) inp.focus(); // within the touch event, or iOS keeps its keyboard closed
  else setTimeout(() => inp.focus(), 0);
}

function closeChat(sendIt) {
  const inp = $('chatInput');
  const text = inp.value.trim();
  if (sendIt && text) sendSurely({ t: 'chat', m: text, team: S.chatTeam });
  if (sendIt) inp.value = '';
  inp.blur();
  $('chatLine').classList.add('hidden');
  $('chat').classList.remove('open');
  S.chatOpen = false;
  if (!anyMenuOpen()) lockPointer();
}

$('chatInput').addEventListener('keydown', (e) => {
  // stopPropagation: the game would see the same Enter once the chat is closed, and open it again
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); closeChat(true); }
});

$('chatSend').addEventListener('pointerdown', (e) => e.preventDefault()); // the field keeps the keyboard of the phone until the click
$('chatSend').addEventListener('click', () => closeChat(true));

window.addEventListener('beforeunload', (e) => {
  if (S.connected && S.team !== SPEC && !S.stroll && !drawingLost) { e.preventDefault(); e.returnValue = ''; }
});

function currentButtons() {
  const tapped = useTap;
  useTap = false;
  if (S.chatOpen || games.taken || (anyMenuOpen() && !S.buyOpen)) return 0;
  let b = 0;
  if (keys.has('KeyW')) b |= BTN.FORWARD;
  if (keys.has('KeyS')) b |= BTN.BACK;
  if (keys.has('KeyA')) b |= BTN.LEFT;
  if (keys.has('KeyD')) b |= BTN.RIGHT;
  if (keys.has('Space')) b |= BTN.JUMP;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC')) b |= BTN.DUCK;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) b |= S.stroll ? BTN.SPRINT : BTN.WALK;
  if (tapped || keys.has('KeyE')) b |= BTN.USE;
  if (keys.has('KeyR')) b |= BTN.RELOAD;
  if (keys.has('KeyG')) b |= BTN.DROP;
  if (inGame()) {
    const m = mouseButtons | mouseClicks;
    if (m & 1) b |= BTN.ATTACK;
    if (m & 2) b |= BTN.ATTACK2;
    if (S.touch) b |= touchButtons();
  }
  mouseClicks = 0;
  return b;
}

// ------------------------------------------------------------------ networking

function send(obj) {
  S.link?.send(obj);
}
// For what the player expects to arrive, now or once the network is back.
function sendSurely(obj) {
  if (!(S.link?.keep(obj) ?? true)) toast('Trop de messages en attente : celui-ci ne partira pas');
  else if (isCut()) toast('Ce sera envoyé dès le retour du réseau');
}

// Tells the server that someone is there: it shows as away, then removes, those who touch nothing (RULES.awayAfter, idleKick).
const INPUT_EVERY = 2000;
let inputSent = 0;
function reportInput(now = performance.now()) {
  if (!S.connected || now - inputSent < INPUT_EVERY) return;
  inputSent = now;
  send({ t: 'input' });
}
for (const type of ['keydown', 'pointerdown', 'wheel', 'input']) window.addEventListener(type, () => reportInput(), { capture: true, passive: true });
// browsers also send mouse moves when only the page moved under the pointer
window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.movementX || e.movementY) reportInput(); }, { capture: true, passive: true });

function serverNow() { return performance.now() + (S.clockOffset ?? 0); }
function renderTime() { return serverNow() - INTERP_MS; }

function onMessage(m) {
  switch (m.t) {
    case 'welcome': onWelcome(m); break;
    case 'error': {
      const msgs = { notfound: 'Partie introuvable. Vérifiez le code.', full: 'Le serveur est plein.', roomfull: 'La partie est pleine.', nametaken: 'Ce pseudo est réservé.' };
      lobbyMsg(msgs[m.k] || 'Erreur.');
      if (m.k === 'nametaken') account.refused();
      S.link?.leave();
      quality.leave(); // refused: it no longer arrives, and whoever reads that may stay on this screen
      lobbyBusy(false);
      break;
    }
    case 's': onSnapshot(m); break;
    case 'r': onRoster(m); break;
    case 'heard': if (m.no) toast('Trop de messages d’un coup : le dernier n’est pas parti'); break;
    case 'chat': {
      if (m.c <= S.said) break; // told again after a cut, in case it had not arrived
      S.said = m.c;
      const p = { name: m.n, team: m.tm };
      if (S.stroll && !m.old) sayAloud(m.id, p.name, m.m);
      hud.chat(p.name, S.stroll ? 0 : p.team, m.m, { teamOnly: !!m.to, dead: !!m.d });
      break;
    }
    case 'newgame': onNewGame(m); break;
    case 'newplay': onNewPlay(m); break;
    case 'exam': quests.onExam(m); break;
    case 'grade': quests.onGrade(m); break;
    case 'pong': {
      if (Number.isFinite(m.c)) S.rtt = performance.now() - m.c;
      break;
    }
    default: break;
  }
}

function onWelcome(m) {
  try { sessionStorage.setItem(VISIT, m.key); } catch { /* storage unavailable */ }
  if (m.back) { // the same visit goes on: the next snapshot says where everything is
    S.pending = []; S.snaps = []; S.clockOffset = m.tm - performance.now();
    inputSent = -Infinity;
    reportInput();
    return;
  }
  S.connected = true;
  // only now: whoever left while it loaded has never been here
  try { localStorage.setItem('desupelec.name', $('nameInput').value.trim().slice(0, 20) || 'Joueur'); } catch { /* ignore */ }
  inputSent = -Infinity; S.idleWarned = false;
  reportInput();
  S.myId = m.id;
  S.seed = m.seed;
  S.said = m.c;
  S.tick = m.tk;
  S.code = m.code;
  S.name = m.name;
  S.stroll = !!m.stroll;
  S.clockOffset = m.tm - performance.now();
  setAddress(S.stroll ? homeAddress() : '/?r=' + encodeURIComponent(m.code));
  back.arrive();
  lobbyMsg('');
  lobbyBusy(false);
  document.documentElement.classList.toggle('campus', S.stroll);
  hud.show(true);
  hud.badge(m.code);
  $('pauseCode').textContent = m.code;
  if (!S.stroll) { openTeamMenu(); return; }
  people.setRoster(m.people);
  chase.reset();
  showScreen(null);
  lockPointer();
  if (invited) { games.play(invited.name, invited.code); invited = null; return; }
  deeds.tell();
  if (campus !== 'campus') { hud.center('Supélec, Rennes', 'Le téléporteur ramène à Gif', 5000); return; }
  const met = isNewcomer(store, { name: savedName, progress: quests.progress, measuring: params.has('bench') });
  if (met) guide.start();
  hud.center('Supélec, Gif-sur-Yvette', met ? '' : S.touch ? 'Promène-toi, parle aux gens' : 'Promène-toi, parle aux gens (E)', met ? 3000 : 5000);
}

function onRoster(m) {
  const seen = new Set();
  for (const r of m.l) {
    const [id, name, team, kills, deaths, alive, ping, bomb, away, look] = r;
    seen.add(id);
    S.roster.set(id, { id, name, team, kills, deaths, alive: !!alive, ping, bomb: !!bomb, away: !!away, look });
    if (look && !hasBody(look)) loadPlayers(renderer, { normals: bodyNormals(), teams: [], looks: [look] }).catch(() => { /* asked again with the next list */ });
  }
  for (const id of [...S.roster.keys()]) if (!seen.has(id)) S.roster.delete(id);
  if (S.idleWarned && !S.roster.get(S.myId)?.away) { S.idleWarned = false; hud.center('', '', 0); }
  if (!$('scoreboard').classList.contains('hidden')) showScores();
  if (S.teamOpen) {
    let t = 0, ct = 0;
    for (const p of S.roster.values()) { if (p.team === T) t++; else if (p.team === CT) ct++; }
    $('countT').textContent = t; $('countCT').textContent = ct;
  }
}

function predictCtx() {
  const g = S.game;
  const phase = g ? g.ph : 'warmup';
  return {
    world: S.world,
    boxes: latestBoxes(),
    unarmed: S.stroll,
    frozen: phase === 'freeze' || phase === 'matchover',
    seed: S.seed,
    inBombTarget: S.team === T && phase === 'live' ? (o) => !!S.world.inBombTarget(o) : null,
    bomb: S.team === CT && g && g.b.s === 'planted' && phase === 'live' ? g.b.p : null,
  };
}

function latestBoxes() {
  const snap = S.snaps[S.snaps.length - 1];
  if (!snap || !S.pred) return [];
  const out = [];
  const o = S.pred.origin;
  for (const [id, b] of snap.bodies) {
    if (id === S.myId) continue;
    if (Math.abs(b[1] - o[0]) > 200 || Math.abs(b[2] - o[1]) > 200 || Math.abs(b[3] - o[2]) > 200) continue;
    const box = playerBox([b[1], b[2], b[3]], (b[6] & 1) === 1);
    box.id = id;
    out.push(box);
  }
  return out;
}

function onSnapshot(m) {
  const now = performance.now();
  const sample = m.tm - now;
  if (S.clockOffset === null || Math.abs(sample - S.clockOffset) > 250) S.clockOffset = sample;
  else S.clockOffset += (sample - S.clockOffset) * 0.04;

  const bodies = new Map();
  for (const b of m.pl) bodies.set(b[0], b);
  S.snaps.push({ tm: m.tm, bodies });
  while (S.snaps.length > 2 && S.snaps[1].tm < renderTime() - 500) S.snaps.shift();
  if (S.snaps.length > 64) S.snaps.shift();

  const before = S.game;
  S.game = m.g;
  S.priv = { hp: m.hp, ar: m.ar, hm: m.hm, mn: m.mn, kit: m.kit, al: m.al, tm2: m.tm2 };
  const wasAlive = S.alive;
  S.alive = !!m.al;
  S.team = m.tm2;
  if (wasAlive && !S.alive) { fallen.reset(); S.deathTime = now; S.deathPos = S.pred ? [...S.pred.origin] : null; }
  if (!S.alive) S.pred = null;

  if (m.np) people.news(m.tm, m.np);
  if (m.ws) applyWorldState(m.ws);
  S.lastSnapTm = m.tm;
  // private events first: 'spawn' resets prediction before the new authoritative state is applied. With them, on a slow
  // network, what happened to everybody in the snapshots that were skipped. After a cut some are told again, with their tick
  const news = newsOf(m, S.tick), won = news.find(({ ev, late }) => ev.k === 'matchwin' && late > 1000);
  for (const { ev, late } of news) if (ev !== won?.ev) handleEvent(ev, true, late);
  S.tick = m.tk;
  if (m.me && S.alive) reconcile(m.me, m.ack);
  else S.pending = S.pending.filter((c) => c.seq > m.ack);

  utility?.sync(m.gr || [], m.tm, S.world);
  for (const ev of m.ev) handleEvent(ev);
  if (before?.be !== m.g.be) newRound();
  if (before?.ph !== m.g.ph) onPhase(before?.ph, m.g.ph);
  if (won) wonMeanwhile(won.ev, m);

  if (S.buyOpen) {
    const key = S.team + ':' + S.priv.mn + ':' + S.priv.ar;
    if (key !== S.buyKey) {
      S.buyKey = key;
      renderBuyMenu(S.team, S.priv.mn, S.priv.ar, buy, S.pred?.slots);
    }
  }
}

function reconcile(me, ack) {
  const st = unpackSimState(me);
  S.pending = S.pending.filter((c) => c.seq > ack);
  const ctx = predictCtx();
  for (const c of S.pending) simulateCmd(st, c, ctx);
  if (S.pred) {
    const d = [S.pred.origin[0] - st.origin[0], S.pred.origin[1] - st.origin[1], S.pred.origin[2] - st.origin[2]];
    const dist = Math.hypot(d[0], d[1], d[2]);
    if (dist > 0 && dist < 64) {
      S.corr[0] += d[0]; S.corr[1] += d[1]; S.corr[2] += d[2];
      if (S.prevOrigin) { S.prevOrigin[0] -= d[0]; S.prevOrigin[1] -= d[1]; S.prevOrigin[2] -= d[2]; }
    } else if (dist >= 64) {
      S.corr = [0, 0, 0];
      S.prevOrigin = [...st.origin];
    }
  } else {
    S.corr = [0, 0, 0];
    S.prevOrigin = [...st.origin];
    S.prevViewOfs = st.viewOfs;
  }
  S.pred = st;
}

function applyWorldState(ws) {
  const cafe = S.cafe, next = ws.cafe || {}, now = serverNow();
  for (const { id, min, max } of cafe.targets) {
    const key = id === 'door' ? 'slide' : id;
    if (next[key] !== cafe.state[key] && now - next[key] < 200) {
      audio.service(id, min.map((v, i) => (v + max[i]) / 2));
    }
  }
  cafe.state = next;
  cafe.move(now);
  const { doors } = S, moved = ws.doors || {};
  for (const { name, min, max } of doors.all.values()) {
    const s = moved[name];
    if (s && s.at !== doors.state[name]?.at && now - s.at < 200) audio.door(s.open, min.map((v, i) => (v + max[i]) / 2));
  }
  doors.state = moved;
  doors.move(now);
  const broken = new Set(ws.broken);
  for (const b of S.world.brushEnts) {
    if (!b.breakable) continue;
    const isBroken = broken.has(b.index);
    b.broken = isBroken;
    S.worldRenderer.setBroken(b.index, isBroken);
  }
  S.broken = broken;
  const seen = new Set();
  for (const [id, wid, x, y, z, sil] of ws.items) {
    seen.add(id);
    if (S.items.has(id)) continue;
    const dropped = arms.studioDropped(wid);
    const g = dropped || arms.gunMesh(wid, !!sil) || arms.weaponMesh(wid);
    const holder = new THREE.Group();
    holder.add(g);
    if (wid === 'shield') g.rotation.x = Math.PI / 2;
    else if (!dropped) g.rotation.set(0, 0, Math.PI / 2);
    q2t([x, y, z + (dropped ? -1.9 : wid === 'shield' ? 2 : 1)], holder.position);
    holder.rotation.y = (id * 2.3) % (Math.PI * 2);
    scene.add(holder);
    S.items.set(id, holder);
  }
  for (const [id, obj] of S.items) if (!seen.has(id)) { scene.remove(obj); S.items.delete(id); }
}

// Corpses and decals disappear, like in CS. Each round has its own end of the purchases (be), which tells it from the others even
// when the network was away during the freeze time, or the match started again from round 1.
function newRound() {
  for (const c of S.corpses) scene.remove(c.root);
  S.corpses = [];
  effects.clearDecals();
  S.worldRenderer?.fragile.mend();
}

function onPhase(prev, ph) {
  if (ph === 'freeze') {
    hud.center('Manche ' + S.game.rn, S.touch ? 'Achetez votre équipement' : 'Achetez votre équipement (B)', 2500);
  }
  if (ph === 'live' && prev === 'freeze') audio.radio('go');
}

// ------------------------------------------------------------------ events

function playerName(id) {
  const p = S.roster.get(id);
  return p ? p.name : '?';
}
function playerTeam(id) {
  const p = S.roster.get(id);
  return p ? p.team : 0;
}

function bodyPos(id) {
  const b = S.bodies.get(id);
  if (b && b.pos) return b.pos;
  return null;
}

const MSG = {
  commencing: () => ['La partie commence !', 'Les deux équipes ont des joueurs'],
  warmup: () => ['Échauffement', 'En attente d’au moins un joueur dans chaque équipe'],
  go: () => ['C’est parti !', ''],
  planted: () => ['La bombe a été posée !', ''],
};

function bleed(pos, dir) {
  effects.blood(pos, dir);
  // splat on a wall behind the victim
  const end = [pos[0] + dir[0] * 96, pos[1] + dir[1] * 96, pos[2] + dir[2] * 96 - 20];
  const tr = S.world.traceLine(pos, end);
  if (tr.fraction < 1 && !tr.sky) effects.bloodSplat(tr.endpos, tr.normal, S.worldRenderer.leafOf(tr.ent));
}

// Names of the others on the campus, and what they write in the chat, above their heads.
const awayNote = (id) => (S.roster.get(id)?.away ? 'absent' : '');
function sayAloud(id, name, text) {
  // one's own only shows in third person, to see what the others see
  const mine = (v) => !S.firstPerson && !!S.renderOrigin && !!v.set(S.renderOrigin[0], S.renderOrigin[2] + 46, -S.renderOrigin[1]);
  const above = id === S.myId ? mine : (v) => { const b = S.bodies.get(id); return !!(b?.visible && b.pos && b.near) && !!v.set(b.pos[0], b.pos[2] + 46, -b.pos[1]); };
  if (id !== S.myId || text) labels.set('j' + id, text ? 'speech' : 'name', name, text || awayNote(id), above, text ? performance.now() + 4000 + text.length * 60 : Infinity);
}

const winners = (team) => team === T ? 'Les Terroristes' : 'Les Anti-Terroristes';
// The match ended while the network was away. In the chat too: the next round may already be calling.
function wonMeanwhile({ w }, { g, tm }) {
  const title = `${winners(w)} ont remporté le match !`, left = Math.ceil((g.pe - tm) / 1000);
  hud.center(title, g.ph === 'matchover' ? `Nouvelle partie dans ${left} seconde${left > 1 ? 's' : ''}` : 'La partie suivante a commencé', 6000, w === T ? 't1' : 't2');
  hud.chat('', 0, title, { system: true });
}

// late: how long ago it happened, in milliseconds
function handleEvent(ev, priv = false, late = 0) {
  switch (ev.e) {
    case 'idle':
      S.idleWarned = true;
      hud.center(S.stroll ? 'Tu es toujours là ?' : 'Vous êtes toujours là ?', `${S.touch ? 'Touche' + (S.stroll ? '' : 'z') + ' l’écran' : 'Bouge' + (S.stroll ? '' : 'z') + ' la souris'} pour rester : sortie dans ${ev.s} s`, 10500);
      break;
    case 'ask': if (ev.until > serverNow()) answers.ask(ev, ev.until - serverNow(), performance.now()); break;
    case 'say': people.say(ev.n, ev.s, ev.more, answers.says(ev.n, ev.s, performance.now())); break;
    case 'letgo': answers.letGo(ev.n); break;
    case 'told': deeds.spokenOf(ev.d); break;
    case 'pizza': S.meals.set(ev.p, performance.now() - late); break;
    case 'blind':
      if (S.alive) utility?.flash(ev);
      break;
    case 'lob':
      if (ev.p !== S.myId && bodyPos(ev.p)) audio.utility('lob', bodyPos(ev.p));
      if (playerTeam(ev.p) === S.team) hud.chat('', 0, playerName(ev.p) + ' · ' + WEAPON_LABEL[ev.w] + ' !', { system:true });
      break;
    case 'bounce': audio.utility('bounce', ev.at); break;
    case 'block':
      if (!ev.quiet) audio.utility('block', ev.at);
      for (let i=0;i<5;i++) effects.sprite(effects.sparkMat,ev.at,2.4,0.18,[Math.random()*180-90,Math.random()*180-90,Math.random()*130],480);
      break;
    case 'detonation':
      audio.utility(ev.w,ev.at);
      if (ev.w === 'hegrenade') { effects.grenadeBlast(ev.at); smashAround(ev.at, 220); }
      if (ev.w === 'flashbang') effects.sprite(effects.flashMat,ev.at,94,0.13);
      break;
    case 'shot': {
      if (ev.p === S.myId) { // predicted locally, but for what is behind a pane, which only the server knows to be broken
        const dir = norm3(ev.d.map((v, i) => v - ev.s[i]));
        if (!throughPane(S.paneShots, ev.q, dir)) break;
        smashAlong(ev.s, ev.d);
        if (ev.h === 1) shotMark(ev, dir);
        break;
      }
      if (!ev.pellet) audio.shot(ev.w, ev.s, !!ev.sl);
      const b = S.bodies.get(ev.p);
      const muzzle = b && b.model ? muzzleOf(b) : ev.s;
      if (b && b.soldier) b.model.fired();
      effects.tracer(muzzle, ev.d);
      smashAlong(ev.s, ev.d);
      if (b && !ev.sl && !ev.pellet) effects.muzzle(muzzle); // silencers hide the flash
      if (ev.h === 1) {
        const dir = norm3([ev.d[0] - ev.s[0], ev.d[1] - ev.s[1], ev.d[2] - ev.s[2]]);
        shotMark(ev, dir);
        if (!ev.pellet) audio.impact(ev.d);
      }
      break;
    }
    case 'blood': {
      const hit = S.bodies.get(ev.v);
      if (hit && hit.soldier) hit.model.hurt();
      if (ev.a === S.myId && S.bloodShown.delete(ev.q)) break; // already shown when we fired
      bleed(ev.p, ev.d);
      break;
    }
    case 'glass': {
      const b = S.world.brushEnts[ev.i];
      if (b) {
        b.broken = true;
        S.worldRenderer.setBroken(ev.i, true);
        effects.glass(b.mins, b.maxs);
        audio.glass(ev.p);
      }
      break;
    }
    case 'kill': {
      const kn = ev.k ? playerName(ev.k) : '';
      const mine = ev.k === S.myId || ev.v === S.myId;
      hud.kill(ev.k && ev.k !== ev.v ? kn : '', playerTeam(ev.k), playerName(ev.v), playerTeam(ev.v), ev.w, ev.hs, mine);
      spawnCorpse(ev.v);
      S.killed.set(ev.v, S.lastSnapTm || 0);
      if (ev.v === S.myId) {
        S.lastKiller = ev.k;
        S.deathTime = performance.now();
        hud.center('Vous êtes mort', ev.k && ev.k !== S.myId ? 'Tué par ' + kn + ' (' + (WEAPON_LABEL[ev.w] || ev.w) + ')' : '', 3000);
      }
      break;
    }
    case 'msg': {
      if (ev.k === 'elim' || ev.k === 'bombed' || ev.k === 'defused' || ev.k === 'time') {
        const winT = ev.w === T;
        const title = winT ? 'Les Terroristes gagnent !' : 'Les Anti-Terroristes gagnent !';
        const sub = { elim: '', bombed: 'Cible détruite', defused: 'Bombe désamorcée', time: 'Cible protégée' }[ev.k];
        hud.center(title, sub, 4500, winT ? 't1' : 't2');
        if (S.team === T || S.team === CT) audio.radio(ev.w === S.team ? 'win' : 'lose');
        else audio.radio('win');
      } else if (ev.k === 'matchwin') {
        hud.center(winners(ev.w) + ' remportent le match !', 'Nouvelle partie dans 10 secondes', 9000, ev.w === T ? 't1' : 't2');
      } else if (MSG[ev.k]) {
        const [a, b] = MSG[ev.k]();
        hud.center(a, b, 3000);
        if (ev.k === 'planted') audio.radio('planted');
      }
      break;
    }
    case 'round': break;
    case 'quest': quests.achieved(ev.q); deeds.did(ev.q); break;
    case 'guide': guide.stage(ev.s, ev.n); break;
    case 'way': guide.way(ev.p); break;
    case 'bomb': {
      if (ev.s === 'exploded') {
        effects.explosion(ev.p);
        smashAround(ev.p, 700);
        audio.explosion(ev.p);
        S.shake = 1;
      } else if (ev.s === 'defused') {
        audio.defuse(ev.p);
      } else if (ev.s === 'dropped' && S.team === T) {
        hud.chat('', 0, 'La bombe a été lâchée !', { system: true });
      } else if (ev.s === 'pickup' && S.team === T) {
        hud.chat('', 0, 'La bombe a été ramassée.', { system: true });
      }
      break;
    }
    case 'snd': {
      if (ev.p === S.myId && ['reload', 'dry', 'knife', 'plant', 'land', 'silencer', 'pin', 'shield'].includes(ev.s)) break; // already played by prediction
      const pos = ev.p === S.myId ? null : bodyPos(ev.p);
      if (ev.p !== S.myId && !pos) break;
      switch (ev.s) {
        case 'pin': case 'shield': audio.utility(ev.s, pos); break;
        case 'reload': audio.reload(pos, ev.w); break;
        case 'dry': audio.dry(pos); break;
        case 'land': audio.land(pos); break;
        case 'knife': audio.knife(pos); if (S.bodies.get(ev.p)?.soldier) S.bodies.get(ev.p).model.fired(); break;
        case 'knifehit': audio.knifeHit(pos); if (S.bodies.get(ev.p)?.soldier) S.bodies.get(ev.p).model.fired(); break;
        case 'knifewall': audio.knifeWall(pos); break;
        case 'plant': audio.plant(pos); break;
        case 'defuse': audio.defuse(pos); break;
        case 'silencer': audio.silencer(pos); break;
        default: break;
      }
      break;
    }
    case 'info': {
      const texts = {
        join: () => `${ev.n} ${S.stroll ? 'arrive sur le campus' : 'a rejoint la partie'}.`,
        leave: () => `${ev.n} ${S.stroll ? 'est parti ailleurs' : 'a quitté la partie'}.`,
        idle: () => `${ev.n} ${S.stroll ? 'a quitté le campus' : 'est sorti de la partie'} : absent depuis trop longtemps.`,
        team: () => `${ev.n} rejoint ${ev.t === T ? 'les Terroristes' : ev.t === CT ? 'les Anti-Terroristes' : 'les spectateurs'}.`,
        teamfull: () => 'Cette équipe est pleine.',
      };
      if (texts[ev.k]) hud.chat('', 0, texts[ev.k](), { system: true });
      break;
    }
    case 'spawn': {
      utility?.clearFlash();
      if (Number.isFinite(ev.yaw)) { S.yaw = S.face = ev.yaw; S.pitch = S.stroll ? 6 : 0; }
      S.pred = null;
      stairs.reset();
      landing.reset();
      touch.setDuck(false);
      autoFire.reset();
      S.everSpawned = true;
      S.spectateId = 0;
      break;
    }
    case 'unstuck': {
      if (!ev.ok) { toast(`Pas tout de suite : réessayez dans ${ev.s} s.`); break; }
      S.pred = null; // start again from what the server says
      stairs.reset();
      landing.reset();
      chase.reset();
      toast('Vous voilà débloqué.');
      break;
    }
    case 'hurt': {
      audio.hurt();
      let dir = null;
      if (ev.f && S.pred) {
        const dx = ev.f[0] - S.pred.origin[0], dy = ev.f[1] - S.pred.origin[1];
        const ang = Math.atan2(dy, dx) / DEG;
        dir = -(ang - S.yaw); // 0 = in front
      }
      hud.damageFlash(dir);
      break;
    }
    case 'dealt': audio.hitConfirm(!!ev.hs, !!ev.k); hud.hitMarker(!!ev.hs, !!ev.k); break;
    case 'buy': if (ev.ok) audio.pickup(); else hud.buyResult(ev); break;
    case 'pickup': audio.pickup(); break;
    default: break;
  }
}

// The mark of a shot the server tells of.
function shotMark(ev, dir) {
  const tr = S.world.traceLine(ev.s, ev.d.map((v, i) => v + dir[i] * 4));
  struck(ev.s, ev.d, tr, tr.fraction < 1 ? tr.normal : dir.map((v) => -v), ev.w, ev.pellet);
}

// What a bullet from an eye does where it stops: its mark, as large as the bullet.
function struck(from, at, tr, normal, weapon, pellet) {
  at = at.map((v) => Math.round(v * 100) / 100); // as the server tells it to the others, who draw the same mark
  const solid = !tr.sky && tr.fraction < 1, brush = S.world.brushEnts[tr.ent - 100000];
  if (solid && brush?.breakable) return; // a pane that resists for now: its mark would stay in the air once it breaks
  const w = WEAPONS[weapon], kind = solid ? S.worldRenderer.surfaceAt(tr) : null, board = solid && kind === null && S.worldRenderer.covers.onBoard(at);
  // the box that stops bullets around a low table is higher than what stands on it
  if (solid && kind === null && !board) smashAlong(at, beyond(from, at));
  const { spot, edge } = kind ? holdOn(S.world, at, normal) : { spot: at, edge: false };
  const scale = (edge ? 0.55 : 1) * (pellet ? 0.6 : w?.slot === 2 && weapon !== 'deagle' ? 0.8 : weapon === 'awp' ? 1.35 : 1);
  effects.impact(board ? board.at : spot, board ? board.normal : normal, { sky: tr.sky, onto: S.worldRenderer.leafOf(tr.ent), kind: board ? board.kind : kind, scale });
}

// The bottles and cups a bullet goes through, or that a blast throws down.
function smashThings(list, dirOf) {
  const { fragile } = S.worldRenderer;
  list.forEach(({ key, thing }, i) => {
    fragile.smash(key);
    effects.smash(thing, dirOf(thing), (p) => S.world.traceLine(p, [p[0], p[1], p[2] - 400]).endpos[2]);
    if (i < 3) audio.glass(thing.base);
  });
}
function smashAlong(from, to) {
  const dir = norm3(to.map((v, i) => v - from[i]));
  smashThings(S.worldRenderer.fragile.onRay(from, to), () => dir);
}
function smashAround(at, reach) {
  const clear = openTo(S.world, at, (tr) => S.worldRenderer.surfaceAt(tr));
  smashThings(S.worldRenderer.fragile.near(at, reach, clear), (t) => norm3(t.base.map((v, i) => v - at[i])));
}

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// ------------------------------------------------------------------ local prediction & effects

function handlePredicted(evs) {
  for (const ev of evs) {
    switch (ev.type) {
      case 'fire': {
        audio.shot(ev.weapon, null, ev.sil);
        viewModel.fire(ev.sil, currentItem(S.pred)?.clip);
        for (const dir of ev.pellets ? [ev.dir, ...ev.pellets] : [ev.dir]) {
          const end = [ev.eye[0] + dir[0] * 8192, ev.eye[1] + dir[1] * 8192, ev.eye[2] + dir[2] * 8192];
          const tr = S.world.traceLine(ev.eye, end);
          // stop the tracer at the first remote player along the ray
          let dist = tr.fraction * 8192, touched = false;
          for (const b of S.bodies.values()) {
            if (!b.visible || !b.pos) continue;
            const h = rayPlayer(ev.eye, dir, b.pos, b.ducked, dist);
            if (h) { dist = h.t; touched = !b.guarding; }
          }
          const hit = [ev.eye[0] + dir[0] * dist, ev.eye[1] + dir[1] * dist, ev.eye[2] + dir[2] * dist];
          const muzzleStart = viewMuzzleWorld() || [ev.eye[0] + dir[0] * 20, ev.eye[1] + dir[1] * 20, ev.eye[2] + dir[2] * 20 - 4];
          effects.tracer(muzzleStart, hit);
          smashAlong(ev.eye, hit);
          if (touched) {
            if (S.bloodShown.size > 64) S.bloodShown.clear();
            S.bloodShown.add(ev.seq);
            bleed(hit, dir);
          }
          if (dist >= tr.fraction * 8192 - 0.01 && tr.fraction < 1) {
            const brush = tr.ent >= 100000 ? S.world.brushEnts[tr.ent - 100000] : null;
            if (brush?.breakable) { S.paneShots.push({ seq: ev.seq, dir }); if (S.paneShots.length > 40) S.paneShots.shift(); } else {
              struck(ev.eye, tr.endpos, tr, tr.normal, ev.weapon, !!ev.pellets);
              if (!tr.sky && dir === ev.dir) audio.impact(tr.endpos);
            }
          }
        }
        break;
      }
      case 'pin': case 'shield': audio.utility(ev.type, null); break;
      case 'throw': audio.utility('lob', null); break;
      case 'knife': viewModel.slash(ev.kind); audio.knife(null); break;
      case 'dry': audio.dry(null); break;
      case 'reload': audio.reload(null, ev.weapon); break;
      case 'zoom': audio.click(null, 2000, 0.25); break;
      case 'silencer': audio.silencer(null); break;
      case 'mode':
        audio.click(null, 2600, 0.3);
        hud.center(ev.burst ? 'Mode rafale' : ev.weapon === 'famas' ? 'Mode automatique' : 'Mode semi-automatique', '', 1500);
        break;
      case 'jump': break;
      case 'land':
        landing.land(ev.vel);
        if (ev.vel > 300) audio.land(null); else if (ev.vel > 150) audio.step(null, 0.4);
        break;
      case 'switch': audio.deploy(null); break;
      case 'plantStart': audio.plant(null); break;
      default: break;
    }
  }
}

const stairs = new StepSmoother();
const landing = new LandingDip();
const calmCamera = matchMedia('(prefers-reduced-motion: reduce)');

function tick() {
  const cmd = {
    seq: ++S.seq,
    pitch: Math.round(S.pitch * 1000) / 1000,
    yaw: Math.round(S.yaw * 1000) / 1000,
    buttons: currentButtons(),
    slot: S.slotReq,
    rt: renderTime(),
  };
  S.slotReq = 0;
  if (S.pred && S.alive) {
    S.prevOrigin = [...S.pred.origin];
    S.prevViewOfs = S.pred.viewOfs;
    S.prevPunch = [...S.pred.punch];
    const { onground, usehull } = S.pred, z = S.pred.origin[2];
    const evs = simulateCmd(S.pred, cmd, predictCtx());
    stairs.tick(S.pred.origin[2] - z, onground !== -1 && S.pred.onground !== -1 && usehull === S.pred.usehull);
    handlePredicted(evs);
    // footsteps; on the campus, when the feet land (updateSelf)
    const sp = Math.hypot(S.pred.velocity[0], S.pred.velocity[1]);
    if (S.pred.onground !== -1 && !(S.stroll && S.self) && sp > (S.stroll ? 90 : 150)) {
      S.stepDist += sp * TICK_DT;
      if (S.stepDist > 72) { S.stepDist = 0; audio.step(null, 0.35); }
    }
  }
  S.pending.push(cmd);
  if (S.pending.length > 256) S.pending.shift();
  send({ t: 'c', c: [[cmd.seq, cmd.pitch, cmd.yaw, cmd.buttons, cmd.slot, Math.round(cmd.rt)]] });
}

// ------------------------------------------------------------------ remote players

function interpolatedBodies(rt) {
  const snaps = S.snaps;
  const out = new Map();
  if (!snaps.length) return out;
  let a = snaps[0], b = snaps[snaps.length - 1];
  for (let i = 0; i < snaps.length - 1; i++) {
    if (snaps[i].tm <= rt && snaps[i + 1].tm >= rt) { a = snaps[i]; b = snaps[i + 1]; break; }
  }
  if (rt >= snaps[snaps.length - 1].tm) { a = b = snaps[snaps.length - 1]; }
  const f = b.tm > a.tm ? Math.max(0, Math.min(1, (rt - a.tm) / (b.tm - a.tm))) : 1;
  const extra = a === b ? Math.min(0.1, Math.max(0, (rt - b.tm) / 1000)) : 0;
  for (const [id, bb] of b.bodies) {
    const aa = a.bodies.get(id) || bb;
    const lerp = (i) => aa[i] + (bb[i] - aa[i]) * f;
    let dyaw = bb[4] - aa[4];
    if (dyaw > 180) dyaw -= 360; else if (dyaw < -180) dyaw += 360;
    out.set(id, {
      pos: [lerp(1) + bb[8] * extra, lerp(2) + bb[9] * extra, lerp(3) + (bb[10] > 0 ? bb[10] * extra : 0)],
      yaw: aa[4] + dyaw * f,
      pitch: lerp(5),
      flags: f < 0.5 ? aa[6] : bb[6],
      weapon: WEAPON_IDS[bb[7]] || 'knife',
      vel: rt - b.tm > 250 ? [0, 0, 0] : [bb[8], bb[9], bb[10]], // without news, they stay there: their legs too
      viewOfs: lerp(11),
      stm: b.tm,
    });
  }
  return out;
}

// The first-person gun is drawn by a separate camera (own FOV, own space). To make the bullet leave the gun
// on screen, project its muzzle to the screen and take the world point under that pixel at the same depth.
const _vmA = new THREE.Vector3(), _vmB = new THREE.Vector3();
function viewMuzzleWorld() {
  if (!viewModel.id || !viewModel.root.visible || viewModel.id === 'knife' || viewModel.id === 'c4') return null;
  viewModel.muzzleView(_vmA);
  const depth = -_vmA.z;
  if (!(depth > 2)) return null;
  _vmA.applyMatrix4(viewCamera.projectionMatrix); // normalised screen coordinates
  _vmB.set(_vmA.x, _vmA.y, 0.5).applyMatrix4(camera.projectionMatrixInverse);
  _vmB.multiplyScalar(-depth / _vmB.z).applyMatrix4(camera.matrixWorld);
  return [_vmB.x, -_vmB.z, _vmB.y];
}

const _mzl = new THREE.Vector3();
function muzzleOf(b) {
  // the gun actually held by the character model
  if (b.model.muzzleWorld && b.model.muzzleWorld(_mzl)) return [_mzl.x, -_mzl.z, _mzl.y];
  const y = b.yaw * DEG, p = b.pitch * DEG;
  const f = [Math.cos(p) * Math.cos(y), Math.cos(p) * Math.sin(y), -Math.sin(p)];
  const r = [Math.sin(y), -Math.cos(y), 0];
  const eye = [b.pos[0], b.pos[1], b.pos[2] + (b.viewOfs || 28)];
  return [eye[0] + f[0] * 30 + r[0] * 4, eye[1] + f[1] * 30 + r[1] * 4, eye[2] + f[2] * 30 - 6];
}

// On the campus a body faces where it goes, whatever its owner looks at. Angles in degrees.
function turnBody(face, vel, speed, dt, to = null) {
  if (to === null && speed < 20) return face;
  const want = to ?? Math.atan2(vel[1], vel[0]) / DEG;
  // quickly at a walk, in a curve at a run
  return face + ((((want - face) % 360) + 540) % 360 - 180) * (1 - Math.exp(-dt * (speed > 180 ? 8 : 11)));
}

// The slice of pizza a player is eating: see render/pizza.js. null when they have none.
function mealOf(id) { return S.meals.has(id) ? meal(performance.now() - S.meals.get(id)) : null; }
const eaten = (model, id) => !!model.eat && (S.meals.has(id) || !!model.slice?.visible) && model.eat(performance.now() - (S.meals.get(id) ?? -Infinity));
let mySlice = null;

// The player's own body, seen from behind.
function updateSelf(o, dt) {
  if (!S.stroll || !S.self && !visitorReady(look)) return;
  if (S.self?.standIn && dressed(look)) { scene.remove(S.self.root); S.self = null; }
  if (!S.self) {
    S.self = new CharacterModel(T, S.myId, look);
    S.self.setWeapon(null);
    S.self.root.add(S.self.shade = footShadow());
    scene.add(S.self.root);
  }
  const st = S.pred, speed = Math.hypot(st.velocity[0], st.velocity[1]), { faceTo } = S;
  const to = faceTo?.pos && speed < 20 && performance.now() < faceTo.until ? Math.atan2(faceTo.pos[1] - o[1], faceTo.pos[0] - o[0]) / DEG : null;
  S.face = turnBody(S.face, st.velocity, speed, dt, to);
  S.self.root.visible = !S.firstPerson && chase.far > 24;
  const feet = [o[0], o[1], o[2] - (st.usehull === 1 ? 18 : 36)];
  q2t(feet, S.self.root.position);
  if (S.self.root.visible) layShadow(S.self.shade, S.world, feet);
  S.self.root.rotation.y = (S.face - 90) * DEG;
  if (S.self.stroll(st.usehull === 1 ? 1 : Math.max(0, Math.min(1, (28 - st.viewOfs) / 16)), st.velocity, S.face, S.yaw, S.pitch * 0.6, dt, st.onground !== -1)) audio.step(null, speed > 180 ? 0.35 : 0.2);
  if (eaten(S.self, S.myId)) audio.bite(null);
}

function updateBodies(dt) {
  const rt = renderTime();
  const interp = interpolatedBodies(rt);
  const seen = new Set(), ready = (team, wears) => (S.stroll ? visitorReady(wears) : playersReady(team));
  setRimView(S.team);
  for (const [id, st] of interp) {
    if (id === S.myId && S.alive) continue;
    const k = S.killed.get(id);
    if (k !== undefined) {
      if (st.stm < k) continue; // still interpolating pre-death data: the corpse is shown instead
      S.killed.delete(id);
    }
    const r = S.roster.get(id);
    const team = r ? r.team : T;
    seen.add(id);
    let b = S.bodies.get(id);
    if (!b || b.team !== team || (S.rebuildBodies && !b.soldier && ready(team, r?.look)) || (b.model.standIn && dressed(r?.look))) {
      const soldier = ready(team, r?.look);
      if (S.stroll && !soldier) continue; // the body that stands in for theirs knows nothing but the match
      if (b) scene.remove(b.model.root);
      b = { model: soldier ? new CharacterModel(team, id, r?.look) : new arms.PlayerModel(team), soldier, team, stepDist: 0, lastPos: null };
      scene.add(b.model.root);
      if (S.stroll) b.model.root.add(b.model.shade = footShadow()); else if (soldier) addRim(b.model.root, team);
      b.face = st.yaw;
      S.bodies.set(id, b);
    }
    b.visible = !games.hides(S.code, id); // in a mini-game, not here
    b.model.root.visible = b.visible;
    b.pos = st.pos;
    b.yaw = st.yaw;
    b.pitch = st.pitch;
    b.viewOfs = st.viewOfs;
    b.ducked = (st.flags & 1) === 1;
    b.weapon = st.weapon;
    const duck = Math.max(0, Math.min(1, (28 - st.viewOfs) / 16));
    const feetZ = st.pos[2] - (b.ducked ? 18 : 36);
    q2t([st.pos[0], st.pos[1], feetZ], b.model.root.position);
    if (S.stroll && b.visible) layShadow(b.model.shade, S.world, [st.pos[0], st.pos[1], feetZ], 3);
    b.model.root.rotation.y = (st.yaw - 90) * DEG;
    const speed = Math.hypot(st.vel[0], st.vel[1]);
    if (S.stroll) {
      b.face = turnBody(b.face, st.vel, speed, dt);
      b.model.root.rotation.y = (b.face - 90) * DEG;
      if (b.soldier) b.model.setWeapon(null);
      if (b.model.stroll(b.ducked ? 1 : duck, st.vel, b.face, st.yaw, st.pitch * 0.6, dt, (st.flags & 2) !== 0) && speed > 80) audio.step(st.pos, speed > 180 ? 0.6 : 0.35);
      if (eaten(b.model, id) && b.visible) audio.bite(st.pos);
      const d = Math.hypot(st.pos[0] - camera.position.x, st.pos[1] + camera.position.z);
      b.near = d < 1400 && (d < 200 || S.world.traceLine([camera.position.x, -camera.position.z, camera.position.y], [st.pos[0], st.pos[1], st.pos[2] + 30]).fraction > 0.99);
      const label = labels.all.get('j' + id);
      if (!label || (label.kind === 'name' && label.text !== awayNote(id))) sayAloud(id, playerName(id), '');
    } else {
    b.model.setWeapon(st.weapon === 'c4' && !(st.flags & 8) ? 'c4' : st.weapon, (st.flags & 512) !== 0);
    b.model.bombPack.visible = (st.flags & 64) !== 0 && st.weapon !== 'c4';
    b.model.kitPack.visible = (st.flags & 256) !== 0;
    b.guarding = !!(st.flags & EQUIPMENT_FLAGS.GUARD);
    arms.poseEquipment(b.model, st.flags, dt, duck);
    b.model.pose(b.ducked ? 1 : duck, speed, dt, st.pitch, (st.flags & 2) !== 0, st.flags, Math.atan2(st.vel[1], st.vel[0]) - st.yaw * DEG);
    }
    // footsteps of others
    if (!S.stroll && b.lastPos && (st.flags & 2) && speed > 150) {
      b.stepDist += Math.hypot(st.pos[0] - b.lastPos[0], st.pos[1] - b.lastPos[1]);
      if (b.stepDist > 72) { b.stepDist = 0; audio.step(st.pos, 0.6); }
    }
    b.lastPos = [...st.pos];
  }
  S.rebuildBodies = false;
  for (const [id, b] of S.bodies) {
    if (!seen.has(id)) {
      b.visible = false;
      b.model.root.visible = false;
      b.lastPos = null;
    }
  }
}

// For the mirror of the weight room: the player's own body, which on the campus is the one the camera follows, and the
// people behind them.
function reflectSelf(dt) {
  const w = S.worldRenderer, st = S.pred;
  w.reflected = [];
  if (S.ownBody) S.ownBody.root.visible = false;
  if (!w.mirror?.visible || !S.alive || !st || !S.renderOrigin) return;
  if (S.stroll) { w.reflected = [...people.behind, ...(S.self ? [S.self.root] : [])]; return; }
  if (!playersReady(S.team)) return;
  if (S.ownBody?.team !== S.team) {
    if (S.ownBody) scene.remove(S.ownBody.root);
    S.ownBody = new CharacterModel(S.team, S.myId);
    S.ownBody.root.visible = false;
    scene.add(S.ownBody.root);
  }
  const m = S.ownBody, flags = S.snaps.at(-1)?.bodies.get(S.myId)?.[6] ?? 0, o = S.renderOrigin, [vx, vy] = st.velocity;
  const low = st.usehull === 1;
  q2t([o[0], o[1], o[2] - (low ? 18 : 36)], m.root.position);
  m.root.rotation.y = (S.yaw - 90) * DEG;
  m.setWeapon(st.weapon, (flags & 512) !== 0);
  m.bombPack.visible = (flags & 64) !== 0 && st.weapon !== 'c4';
  m.kitPack.visible = (flags & 256) !== 0;
  m.pose(low ? 1 : Math.max(0, Math.min(1, (28 - st.viewOfs) / 16)), Math.hypot(vx, vy), dt, S.pitch, st.onground !== -1, flags, Math.atan2(vy, vx) - S.yaw * DEG);
  w.reflected = [m.root];
}

function spawnCorpse(id) {
  const b = S.bodies.get(id);
  let pos = null, yaw = b ? b.yaw : 0;
  let ducked = b ? b.ducked : false;
  for (let i = S.snaps.length - 1; i >= 0 && !pos; i--) {
    const sb = S.snaps[i].bodies.get(id);
    if (sb) { pos = [sb[1], sb[2], sb[3]]; yaw = sb[4]; ducked = (sb[6] & 1) === 1; }
  }
  const team = playerTeam(id) || (b ? b.team : T);
  if (id === S.myId && S.deathPos) { pos = S.deathPos; yaw = S.yaw; }
  if (!pos) return;
  const soldier = playersReady(team);
  const m = soldier ? new CharacterModel(team, id) : new arms.PlayerModel(team);
  if (soldier) m.die();
  else { m.setWeapon(null); m.pose(0, 0, 0, 0, true); }
  const feet = [pos[0], pos[1], pos[2] - (ducked ? 18 : 36)];
  // find the floor below
  const tr = S.world.traceLine([pos[0], pos[1], pos[2]], [pos[0], pos[1], pos[2] - 200]);
  if (tr.fraction < 1) feet[2] = tr.endpos[2];
  q2t(feet, m.root.position);
  m.root.rotation.y = (yaw - 90) * DEG;
  scene.add(m.root);
  const c = { root: m.root, model: m, t: 0, dir: Math.random() < 0.5 ? 1 : -1, soldier };
  S.corpses.push(c);
  if (S.corpses.length > 24) scene.remove(S.corpses.shift().root);
  if (b) { b.model.root.visible = false; b.visible = false; }
}

function updateCorpses(dt) {
  for (const c of S.corpses) {
    if (c.soldier) {
      if (c.t < 3) { c.t += dt; c.model.update(dt); }
      continue;
    }
    if (c.t >= 1) continue;
    c.t = Math.min(1, c.t + dt * 2.2);
    const e = 1 - (1 - c.t) ** 3;
    c.model.root.rotation.x = 0;
    c.model.root.children[0].rotation.x = -e * 1.5 * c.dir;
    c.model.hips.position.y = 32 - e * 28;
  }
}

// ------------------------------------------------------------------ bomb

function updateBomb(now) {
  const g = S.game;
  const b = g ? g.b : null;
  const show = b && (b.s === 'planted' || b.s === 'dropped' || b.s === 'defused');
  if (!show) {
    if (S.bombMesh) S.bombMesh.visible = false;
    return;
  }
  if (!S.bombMesh) {
    S.bombMesh = new THREE.Group();
    const bomb = arms.studioDropped('c4');
    if (bomb) {
      const led = arms.weaponMesh('c4').getObjectByName('led');
      led.position.set(1, bomb.geometry.boundingBox.max.y + 0.1, 0);
      bomb.add(led);
    }
    S.bombMesh.add(bomb || arms.weaponMesh('c4'));
    scene.add(S.bombMesh);
  }
  S.bombMesh.visible = true;
  q2t([b.p[0], b.p[1], b.p[2] - (S.bombMesh.children[0].name === 'w_c4' ? 1.9 : 0.8)], S.bombMesh.position);
  const led = S.bombMesh.getObjectByName('led');
  if (b.s === 'planted') {
    const remain = (b.et - serverNow()) / 1000;
    const frac = Math.max(0, Math.min(1, remain / RULES.bombTimer));
    const interval = 0.12 + frac * 0.9;
    const t = now / 1000;
    if (t - S.lastBeep > interval && remain > 0) {
      S.lastBeep = t;
      audio.beep(b.p, 1500 + (1 - frac) * 600);
    }
    if (led) led.visible = t - S.lastBeep < 0.08;
  } else if (led) led.visible = false;
}

// ------------------------------------------------------------------ camera & HUD

// Whom one may follow: one's own team while somebody in it is alive.
function toWatch() {
  return [...S.roster.values()].filter((p) => p.alive && p.id !== S.myId && (S.team === SPEC || p.team === S.team || !teamHasAlive(S.team))).map((p) => p.id).sort((a, b) => a - b);
}
function cycleSpectate(dir) {
  const ids = toWatch();
  if (!ids.length) { S.spectateId = 0; return; }
  const i = ids.indexOf(S.spectateId);
  S.spectateId = ids[(i + dir + ids.length) % ids.length];
}

function teamHasAlive(team) {
  for (const p of S.roster.values()) if (p.team === team && p.alive && p.id !== S.myId) return true;
  return false;
}

const tmpV = new THREE.Vector3();
const tmpF = new THREE.Vector3();

function setCameraFrom(eyeQ, pitch, yaw) {
  q2t(eyeQ, camera.position);
  const { forward } = angleVectors(pitch, yaw);
  q2t([eyeQ[0] + forward[0], eyeQ[1] + forward[1], eyeQ[2] + forward[2]], tmpV);
  camera.up.set(0, 1, 0);
  camera.lookAt(tmpV);
}

function updateCamera(now, alpha, dt) {
  let fovH = settings.fov;
  let spectText = '';
  if (S.alive && S.pred) {
    const p = S.prevOrigin || S.pred.origin;
    const c = S.pred.origin;
    const decay = Math.exp(-dt * 12);
    S.corr[0] *= decay; S.corr[1] *= decay; S.corr[2] *= decay;
    const o = [p[0] + (c[0] - p[0]) * alpha + S.corr[0], p[1] + (c[1] - p[1]) * alpha + S.corr[1], p[2] + (c[2] - p[2]) * alpha + S.corr[2]];
    const vo = S.prevViewOfs + (S.pred.viewOfs - S.prevViewOfs) * alpha;
    const pu = [S.prevPunch[0] + (S.pred.punch[0] - S.prevPunch[0]) * alpha, S.prevPunch[1] + (S.pred.punch[1] - S.prevPunch[1]) * alpha];
    let shake = 0;
    if (S.shake) { shake = S.shake; S.shake = Math.max(0, S.shake - dt * 1.2); }
    const dip = landing.update(dt);
    o[2] += stairs.at(alpha) + (calmCamera.matches ? 0 : dip);
    const eye = [o[0], o[1], o[2] + vo];
    updateSelf(o, dt);
    if (S.stroll) { // the view opens up in a sprint
      const fast = Math.max(0, Math.min(1, (Math.hypot(S.pred.velocity[0], S.pred.velocity[1]) - 230) / 150));
      S.rush += (fast - S.rush) * (1 - Math.exp(-dt * 4));
      if (!calmCamera.matches) fovH += 9 * S.rush;
    }
    if (S.stroll && !S.firstPerson) setCameraFrom(chase.place(S.world, eye, S.pitch, S.yaw, dt, S.rush), S.pitch, S.yaw);
    else setCameraFrom(eye, S.pitch + pu[0] + (Math.random() - 0.5) * shake * 3, S.yaw + pu[1] + (Math.random() - 0.5) * shake * 3);
    if (S.stroll && (mySlice || S.meals.has(S.myId))) (mySlice ??= new SliceInView(scene)).update(camera, S.firstPerson ? mealOf(S.myId) : null);
    if (S.pred.zoom) fovH = zoomFov(S.pred);
    S.renderOrigin = o;
  } else {
    // dead or spectating
    const sinceDeath = now - S.deathTime;
    if (S.deathPos && sinceDeath < 2000 && S.team !== SPEC) {
      const by = S.lastKiller !== S.myId && S.bodies.get(S.lastKiller)?.pos, { at, pitch, yaw } = fallen.place(S.world, S.deathPos, by || null, S.yaw, dt);
      setCameraFrom(at, pitch, yaw);
    } else {
      if (!S.spectateId || !S.bodies.get(S.spectateId) || !S.bodies.get(S.spectateId).visible) cycleSpectate(1);
      const tb = S.spectateId ? S.bodies.get(S.spectateId) : null;
      if (tb && tb.pos) {
        const eye = [tb.pos[0], tb.pos[1], tb.pos[2] + (tb.viewOfs || 28)];
        const { forward } = angleVectors(Math.max(-30, Math.min(60, S.pitch)), S.yaw);
        const want = [eye[0] - forward[0] * 90, eye[1] - forward[1] * 90, eye[2] - forward[2] * 90 + 12];
        const tr = S.world.traceLine(eye, want);
        const cam = [eye[0] + (want[0] - eye[0]) * tr.fraction * 0.95, eye[1] + (want[1] - eye[1]) * tr.fraction * 0.95, eye[2] + (want[2] - eye[2]) * tr.fraction * 0.95];
        setCameraFrom(cam, Math.max(-30, Math.min(60, S.pitch)), S.yaw);
        spectText = 'Spectateur : ' + playerName(S.spectateId) + (toWatch().length < 2 ? '' : S.touch ? ' · touchez l’écran pour changer' : ' · clic pour changer');
      } else {
        // free fly
        const fc = S.freeCam || { origin: [0, 0, 300] };
        const { forward, right } = angleVectors(S.pitch, S.yaw);
        const sp = (keys.has('ShiftLeft') ? 900 : 450) * dt;
        const mv = [0, 0, 0];
        const stick = touch.moveBits;
        if (keys.has('KeyW') || stick & BTN.FORWARD) { mv[0] += forward[0]; mv[1] += forward[1]; mv[2] += forward[2]; }
        if (keys.has('KeyS') || stick & BTN.BACK) { mv[0] -= forward[0]; mv[1] -= forward[1]; mv[2] -= forward[2]; }
        if (keys.has('KeyD') || stick & BTN.RIGHT) { mv[0] += right[0]; mv[1] += right[1]; }
        if (keys.has('KeyA') || stick & BTN.LEFT) { mv[0] -= right[0]; mv[1] -= right[1]; }
        if (keys.has('Space')) mv[2] += 1;
        if (S.connected && !anyMenuOpen() && !S.chatOpen) {
          fc.origin[0] += mv[0] * sp; fc.origin[1] += mv[1] * sp; fc.origin[2] += mv[2] * sp;
        }
        fc.pitch = S.pitch; fc.yaw = S.yaw;
        S.freeCam = fc;
        setCameraFrom(fc.origin, S.pitch, S.yaw);
        if (S.connected) spectText = S.team === SPEC ? 'Mode spectateur libre · ' + (S.touch ? 'menu' : 'M') + ' pour choisir une équipe' : 'En attente de la prochaine manche…';
      }
    }
    if (S.team !== SPEC && S.connected && S.game && S.game.ph === 'warmup' && !S.alive && S.everSpawned) spectText = 'Réapparition…';
  }
  hud.spectate(spectText);
  const vfov = verticalFov(fovH);
  if (Math.abs(camera.fov - vfov) > 0.01) { camera.fov = vfov; camera.updateProjectionMatrix(); }
  // Leave the rear of the scope in frame on 4:3 and 16:10 displays.
  const minView = 2 * Math.atan(1.176 / Math.max(viewCamera.aspect, 4 / 3)) / DEG;
  const vm = viewModel?.studio ? arms.studioFov(viewCamera.aspect) : Math.max(minView, verticalFov(Math.min(settings.fov, 100)) * 0.92);
  if (Math.abs(viewCamera.fov - vm) > 0.01) { viewCamera.fov = vm; viewCamera.updateProjectionMatrix(); }

  // listener
  camera.getWorldDirection(tmpF);
  audio.setListener(camera.position, tmpF, camera.up);
}

function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}

const radar = new Radar($('radarMap'), $('placeName'), $('plan'), HANDHELD ? 12 : 8);
radar.touch(document.querySelector('.t-map'));

function updateRadar() {
  const f = camera.getWorldDirection(tmpF), b = S.game.b;
  const on = S.stroll && S.renderOrigin;
  const me = on ? { x: on[0], y: on[1], feet: on[2] - 36, yaw: S.yaw * DEG } : { x: camera.position.x, y: -camera.position.z, feet: camera.position.y - (S.alive && S.pred && S.pred.usehull === 1 ? 30 : 64), yaw: Math.atan2(-f.z, f.x) };
  const mates = [];
  for (const [id, m] of S.bodies) if (m.visible && m.pos && (m.team === S.team || S.team === SPEC) && (S.alive || id !== S.spectateId)) mates.push({ x: m.pos[0], y: m.pos[1], yaw: m.yaw * DEG, team: m.team });
  // the counter-terrorists have to look for it
  const bomb = b.p && S.team === T && (b.s === 'planted' || b.s === 'dropped') ? { x: b.p[0], y: b.p[1] } : null;
  radar.draw(me, mates, bomb, S.stroll && S.mapId === 'campus' ? (at) => goalsLeft(quests.progress, at) : null);
}

function updateHud(now, dt) {
  hud.update(now);
  const g = S.game;
  if (!g) return;
  const sn = serverNow();
  let timer = '0:00', urgent = false;
  if (g.ph === 'warmup') timer = S.stroll ? 'BALADE' : 'ÉCHAUF.';
  else if (g.ph === 'freeze' || g.ph === 'live' || g.ph === 'over' || g.ph === 'matchover') {
    const rem = (g.pe - sn) / 1000;
    if (g.b.s === 'planted' && g.ph === 'live') { timer = 'BOMBE'; urgent = true; }
    else timer = fmtTime(rem);
    if (g.ph === 'live' && rem < 15 && g.b.s !== 'planted') urgent = true;
  }
  updateRadar();
  hud.setTimer(timer, urgent);
  hud.setScore(g.sc[0], g.sc[1], g.ph === 'warmup' ? (S.stroll ? 'Balade' : 'Échauffement') : 'Manche ' + g.rn);
  hud.setVitals(S.alive ? S.priv.hp : 0, S.alive ? S.priv.ar : 0, S.priv.hm);
  hud.setMoney(S.priv.mn);
  hud.net(`${Math.round(S.rtt)} ms · ${S.fps} fps`);

  const st = S.pred;
  if (S.alive && st) {
    const it = currentItem(st);
    hud.setAmmo(st.weapon, it && it.clip !== undefined ? it.clip : null, it ? it.reserve : 0,
      st.shieldUp ? 'À couvert' : it?.counts ? '×' + it.counts[st.weapon] : it && it.sil ? 'Silencieux' : it && it.burst ? 'Rafale' : '');
    hud.setSlots(st.slots, st.weapon, S.touch);
    hud.setIcons(!!st.slots[5], !!S.priv.kit);
    // the crosshair opens to the cone the next bullet can take (capped: it would leave the screen in a jump)
    const def = WEAPONS[st.weapon];
    const h = innerHeight, edge = def && def.clip ? spreadPixels(currentSpread(st), h, camera.fov) : 4;
    S.gap += (Math.max(3, Math.min(h * 0.1, edge)) - S.gap) * (1 - Math.exp(-dt * 25));
    hud.crosshair(S.gap, !st.shieldUp && !(def && def.kind === 'sniper'));
    hud.scope(st.zoom > 0 && !def?.optic);
    // plant / defuse progress
    if (st.plantStart) hud.progress('Pose de la bombe…', (st.time - st.plantStart) / RULES.plantTime);
    else if (g.b.s === 'planted' && g.b.df === S.myId) hud.progress('Désamorçage…', (sn - g.b.ds) / (g.b.de - g.b.ds));
    else hud.progress('', null);
  } else {
    hud.setAmmo('', null, 0);
    hud.setSlots(null, null);
    hud.setIcons(false, false);
    hud.crosshair(5, false);
    hud.scope(false);
    hud.progress('', null);
  }
  if (g.b.s === 'planted' && g.b.df && g.b.df !== S.myId && S.team === CT) {
    const frac = (sn - g.b.ds) / (g.b.de - g.b.ds);
    hud.progress(playerName(g.b.df) + ' désamorce…', frac);
  }

  // name of the player under the crosshair
  let aim = null;
  if (S.alive && st && !S.stroll) {
    const eye = [st.origin[0], st.origin[1], st.origin[2] + st.viewOfs];
    const { forward } = angleVectors(S.pitch, S.yaw);
    const tr = S.world.traceLine(eye, [eye[0] + forward[0] * 4096, eye[1] + forward[1] * 4096, eye[2] + forward[2] * 4096]);
    let best = tr.fraction * 4096;
    for (const [id, b] of S.bodies) {
      if (!b.visible || !b.pos) continue;
      const h = rayPlayer(eye, forward, b.pos, b.ducked, best);
      if (h) { best = h.t; aim = utility?.obscured(eye, b.pos) ? null : id; }
    }
  }
  if (aim) hud.aimName(playerName(aim) + (awayNote(aim) && ' (absent)'), playerTeam(aim), playerTeam(aim) === S.team);
  else hud.useHint(!S.touch && S.alive && st && inGame() && actionLabel(availableAction(st)));
  const action = S.stroll && S.alive && st ? availableAction(st) : null;
  offer.is(action, performance.now());
  // on a phone they are where the button of the moment goes: a door that one has walked to comes first
  answers.update(now, st?.origin, people.all.get(answers.asked?.n)?.pos, anyMenuOpen() || S.chatOpen || (S.touch && !!action));
  if (S.touch) updateTouchHud();
  if (guide.on && S.stroll) guide.update(dt, S.alive && st && !anyMenuOpen() && !S.chatOpen ? { pos: st.origin, yaw: S.yaw, speed: Math.hypot(st.velocity[0], st.velocity[1]), action: availableAction(st), person: S.person } : null, camera);
}

const deeds = new Deeds((d) => { if (S.connected && S.stroll) S.link?.keep({ t: 'deeds', d }); });

// The first minute of a newcomer, see guide.js.
const guide = new Guide({ store, send: (m) => S.link?.keep(m), people, labels, keys: () => LAYOUTS[layout].move, touch: () => S.touch, scene, floor: (x, y, z) => S.world.traceLine([x, y, z + 20], [x, y, z - 20]).endpos[2] });

// ------------------------------------------------------------------ main loop

// What every mini-game is lent: games/README.md.
games = new Games({
  camera, renderer, audio, phone: HANDHELD, root: $('games'),
  stage() { const g = new THREE.Group(); scene.add(g); return g; },
  hello: () => ({ name: S.name, look, campus: [S.code, S.myId] }),
  at: () => S.pred?.origin,
  lost: showCut,
  enter(game) {
    hideNotice();
    if (guide.on) guide.skip(); // there they are
    answers.close();
    if (game.walks) return; // the campus keeps the screen and the hands
    if (S.chatOpen) closeChat(false); // opened while the game was loading: what was written waits there
    hud.forget();
    keys.clear();
    mouseButtons = mouseClicks = 0;
    showScreen(null);
    unlockPointer();
    $('plan').classList.add('hidden');
    $('scoreboard').classList.add('hidden');
  },
  left(message) {
    if (message) toast(message);
    if (S.connected) lockPointer();
  },
  quest: (id) => { quests.achieved(id); deeds.did(id); },
  toast,
  invite: (url, text) => copyInvite(url, text),
  touched: reportInput,
});
people.skip = (pos) => games.clears(pos);
games.ready.then(() => { if (invited && !S.connected && games.awaits(invited.name)) lobbyMsg(`Choisis ton personnage, ${games.awaits(invited.name)}.`); });

let bench = null; // see bench.js
function leaveOut(without, sharpest) { // draws without some of the parts of quality.js
  Object.assign(quality, { without, sharpest });
  if (quality.level === 'medium') {
    worldRenderer.leaveOut(without);
    cornersOff(without.has('corners'));
    for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = without.has('smooth') ? 0 : 4; t.dispose(); }
  }
  applyQuality();
}
if (params.has('bench')) {
  import('./bench.js').then(({ Bench }) => {
    bench = new Bench({ renderer, quality, sharpness, ready: () => S.connected && S.worldRenderer.complete, enter: () => connect('campus'), details: params.get('bench') === 'details' && leaveOut });
  });
}

let last = performance.now();
let fpsCount = 0, fpsTime = last;

function frame(now) {
  requestAnimationFrame(frame);
  const began = performance.now();
  let dt = (now - last) / 1000;
  if (HANDHELD && S.mapReady && !document.hidden && !bench?.details) sharpness.shown(now - last);
  last = now;
  if (dt > 0.25) dt = 0.25;
  fpsCount++;
  if (now - fpsTime > 1000) {
    S.fps = fpsCount; fpsCount = 0; fpsTime = now;
    if (S.connected && !document.hidden) quality.second();
    const w = S.worldRenderer, mirror = !!w?.reflections; // on show since the last second
    if (w) w.reflections = 0;
    // One automatic downgrade if a high-quality session runs slowly (only while actually playing, tab visible).
    if (bench) { /* measures the level it started with */ } else if (HANDHELD) {
      if (quality.level === 'high' && S.alive && (inGame() || games.playing) && !document.hidden && resolution.second(S.fps, mirror)) applyQuality();
    } else if (S.alive && (inGame() || games.playing) && !document.hidden && quality.chosen === 'auto' && quality.level === 'high') {
      S.slowSeconds = S.fps < 40 && !mirror ? (S.slowSeconds || 0) + 1 : 0;
      if (S.slowSeconds >= 6 && quality.lower()) {
        applyQuality();
        showQuality();
        toast('Qualité graphique réduite pour plus de fluidité (modifiable dans le menu Échap)');
      }
    }
  }

  if (S.connected && !S.chatOpen && !games.taken && !(anyMenuOpen() && !S.buyOpen)) {
    // keyboard look (CS +left/+right/+lookup/+lookdown)
    const yawSpeed = 210 * (keys.has('ShiftLeft') ? 0.5 : 1), pitchSpeed = 150;
    if (keys.has('ArrowLeft')) S.yaw = (S.yaw + yawSpeed * dt) % 360;
    if (keys.has('ArrowRight')) S.yaw = (S.yaw - yawSpeed * dt + 360) % 360;
    if (keys.has('ArrowUp')) S.pitch = Math.max(-89, S.pitch - pitchSpeed * dt);
    if (keys.has('ArrowDown')) S.pitch = Math.min(89, S.pitch + pitchSpeed * dt);
  }
  if (S.connected && S.mapReady) {
    S.cafe.move(serverNow());
    S.doors.move(serverNow());
    updateAimAssist(dt);
    S.acc += dt;
    let n = 0;
    while (S.acc >= TICK_DT && n < 16) { if (!isCut()) tick(); S.acc -= TICK_DT; n++; }
    if (S.acc > TICK_DT * 4) S.acc = 0;
    if (keys.size || mouseButtons || touch.fingers.size) reportInput(now); // held down: no new event
    if (now - S.lastPingSent > 2000) { S.lastPingSent = now; send({ t: 'ping', c: now, rtt: S.rtt }); }
  }
  const alpha = isCut() ? 1 : Math.min(1, S.acc / TICK_DT); // or one would tremble between two ticks

  if (S.mapReady) {
    updateBodies(dt);
    updateCorpses(dt);
    updateBomb(now);
    gateModel?.update(dt);
    if (S.stroll && S.mapId === 'campus') games.update(dt);
    const filmed = games.taken && games.current.film ? games.current : null; // a game with a camera of its own
    if (filmed) {
      if (S.self) S.self.root.visible = false;
      filmed.film(camera, dt);
      camera.getWorldDirection(tmpF);
      audio.setListener(filmed.ear ?? camera.position, tmpF, camera.up);
    } else updateCamera(now, alpha, dt);
    if (bench) {
      bench.step('joueurs', began);
      const { eye, pitch, yaw } = bench.frame(now);
      setCameraFrom(eye, pitch, yaw);
    }
    people.building = !S.worldRenderer.complete;
    if (S.stroll) people.update(renderTime(), dt, camera, S.world, S.worldRenderer.mirror?.visible ? S.worldRenderer : null, S.pred?.origin);
    bench?.step('gens');
    openEye(outputPass, S.worldRenderer.fineLight, filmed?.eye ?? camera.position, dt, now); // the camera of a match is behind a wall
    labels.update(camera, now, [hud.hintBox, radar.corner, answers.box, ...banners, ...(S.touch ? touch.boxes(now) : [])].filter(Boolean));
    utility?.update(serverNow(), camera, S.world);
    effects.update(dt);
    S.worldRenderer.update(camera, S.cafe, serverNow(), filmed?.eye);
    reflectSelf(dt);
    bench?.step('décor');
    if (S.connected && !games.taken) updateHud(now, dt);
    bench?.step('affichage');

    // view model
    const st = S.alive ? S.pred : null;
    // The procedural USP swaps models when lowered. Studio rigs animate the full transition.
    const vit = st && currentItem(st);
    const silDef = st && WEAPONS[st.weapon] && WEAPONS[st.weapon].silencer;
    const screwing = !!(silDef && st.silEnd > st.time);
    let silOn = !!(vit && vit.sil);
    const remaining = screwing ? (st.silEnd - st.time) / silDef.time : 0;
    if (st?.weapon === 'usp' && remaining > 0.5 && !arms?.hasStudio('usp')) silOn = !silOn;
    viewModel?.set((!S.stroll && st?.weapon) || null, S.team, silOn, !!st && hasShield(st) && st.weapon !== 'c4');
    viewModel?.update(dt, {
      bobSpeed: st && st.onground !== -1 ? Math.hypot(st.velocity[0], st.velocity[1]) : 0,
      time: now / 1000,
      reloading: !!(st && st.reloadEnd) || screwing,
      progress: st?.reloadEnd ? 1 - (st.reloadEnd - st.time) / WEAPONS[st.weapon].reload : 0,
      silencer: silOn ? 1 - remaining : remaining,
      silencerProgress: screwing ? 1 - remaining : -1,
      plantProgress: st?.plantStart ? (st.time - st.plantStart) / RULES.plantTime : -1,
      missing: st?.reloadEnd && vit ? Math.min(vit.reserve, WEAPONS[st.weapon].clip - vit.clip) : 1,
      pinAge: st?.pin ? st.time - st.pin : -1,
      throwAge: st?.thrown ? st.time - st.thrown : -1,
      shieldUp: st?.shieldUp,
      shieldRemaining: st ? Math.max(0, st.shieldTime - st.time) : 0,
      yaw: S.yaw,
      scoped: !!(st && st.zoom && !WEAPONS[st.weapon].optic),
    });

    viewPass.enabled = !!st && !S.stroll;
    contactPass.enabled = airPass.enabled = quality.fine.air && !filmed; // both read the depth of an ordinary camera
    if (viewPass.enabled) arms.lightWeapon(dt, camera, viewScene, vsun, viewFill, rim, S.worldRenderer);
    drawPart(quality.level === 'high' ? 1 : sharpness.part); // each time: a new size of the window takes the buffers back to the whole
    for (let i = bench?.details?.repeat ?? 1; i > 0; i--) composer.render(dt);
    bench?.step('dessin');
  }
  bench?.worked(performance.now() - began);
}
requestAnimationFrame(frame);
// The game is there. Who tapped before (early.js) enters, unless the page opened on the old computer: an invitation to a match, or ?cs.
$('campusBtn').dataset.there = '';
if ('asked' in $('campusBtn').dataset && !$('lobby').classList.contains('hidden')) $('campusBtn').click();

// Debug hook for testing (state is client-side only; the server stays authoritative).
if (params.get('debug') === '1') window.__S = Object.assign(S, { leaveOut, people, guide, offer, answers, quests, games, effects, renderer, composer, camera, setCameraFrom, settings, quality, sharpness });
if (window.__S) Object.defineProperty(window.__S, 'foot', { get: () => games.get('football') }); // what the checks look at
