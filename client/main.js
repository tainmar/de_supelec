// de_supelec client: the start, the loading of a map, the camera, what is written on the screen, the loop.

import * as THREE from '/vendor/three.module.js';
import { parseMap } from '/shared/mapdata.js';
import { MAPS } from '/shared/places.js';
import { Cafeteria } from '/shared/cafeteria.js';
import { Doors } from '/shared/doors.js';
import { findPc, findPizza, GATES } from '/shared/campus.js';
import { World } from '/shared/collision.js';
import { BTN, RULES, TICK_DT, WEAPON_IDS, WEAPONS } from '/shared/constants.js';
import { currentItem, currentSpread, hasShield } from '/shared/sim.js';
import { angleVectors } from '/shared/pmove.js';
import { rayPlayer } from '/shared/hitzones.js';
import { glassPanes } from '/shared/touch-assist.js';
import { q2t, WorldRenderer } from './render/world.js';
import { spreadPixels } from './feel.js';
import { loadPlayers } from './render/players.js';
import { SliceInView } from './render/pizza.js';
import { goalsLeft } from '/shared/quests.js';
import { GateModel } from './render/gate.js';
import { asked as fineAsked } from './render/area.js';
import { askFor, drawOnce } from './render/memory.js';
import { Games } from './games/index.js';
import { cornersOff, dress, openEye } from './render/evening.js';
import { FineLight } from './render/fine.js';
import { Sight } from './render/sight.js';
import {
  $, chooseQuality, CT, DEG, HANDHELD, params, playerName, playerTeam, quality, renderTime, S, serverNow, settings,
  SPEC, T,
} from './state.js';
import {
  airPass, applyQuality, arm, arms, audio, bodyNormals, camera, chase, composer, composerTarget, contactPass,
  drawAtLevel, drawPart, effects, fallen, halves, hud, labels, offline, outputPass, people, radar, renderer, resolution, rim,
  scene, sharpness, surroundings, utility, verticalFov, viewCamera, viewFill, viewModel, viewPass, viewScene, vsun,
  zoomFov,
} from './stage.js';
import {
  awayNote, cycleSpectate, mealOf, reflectSelf, toWatch, updateBodies, updateBomb, updateCorpses, updateSelf,
} from './others.js';
import {
  anyMenuOpen, banners, connect, copyInvite, deeds, guide, hideNotice, isCut, lobbyMsg, quests, showCut, showQuality, tellDoing,
  showScreen, startLobby, toast,
} from './lobby.js';
import {
  actionLabel, answers, availableAction, facing, closeChat, held, inGame, keys, lockPointer, offer, startControls, touch,
  unlockPointer, updateAimAssist, updateTouchHud,
} from './controls.js';
import { landing, reportInput, send, stairs, startNetwork, tick } from './network.js';

await chooseQuality();
drawAtLevel();
applyQuality();

// ------------------------------------------------------------------ map loading

let weaponsReady = false;

const reach = (url, how) => fetch(url, how).catch(offline);

let gateModels = []; // of the map being drawn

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
  Promise.all([armed && arm().then(() => arms.loadAssets()), loadPlayers(renderer, { normals, teams: armed ? [1, 2] : [], looks: armed ? [] : [S.look], people: !armed })])
    .then(() => { S.rebuildBodies = true; S.rebuildItems = true; }).catch((e) => console.warn('character/weapon models unavailable, using fallback', e));
  if (S.worldRenderer) { scene.remove(S.worldRenderer.group); S.worldRenderer.dispose(); S.worldRenderer = null; }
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
  S.worldRenderer = wr;
  scene.add(S.worldRenderer.group);
  for (const gate of gateModels) gate.dispose();
  gateModels = (GATES[id] ?? []).map((gate) => new GateModel(gate));
  for (const gate of gateModels) scene.add(gate.group);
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
const calmCamera = matchMedia('(prefers-reduced-motion: reduce)');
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
    if (S.stroll && (S.slice || S.meals.has(S.myId))) (S.slice ??= new SliceInView(scene)).update(camera, S.firstPerson ? mealOf(S.myId) : null);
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
  hud.spectate(S.stroll ? null : spectText); // on the campus, whoever has not arrived yet is not watching a match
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

// ------------------------------------------------------------------ main loop

startLobby(loadMap);
startControls();
startNetwork();

// What every mini-game is lent: games/README.md.
S.games = new Games({
  camera, renderer, audio, phone: HANDHELD, root: $('games'),
  stage() { const g = new THREE.Group(); scene.add(g); return g; },
  hello: () => ({ name: S.name, look: S.look, campus: [S.code, S.myId] }),
  at: () => S.pred?.origin,
  yaw: () => S.yaw,
  furniture: () => S.map.entities,
  bars: (moved) => S.worldRenderer.moveBars(moved),
  send,
  lost: showCut,
  enter(game) {
    hideNotice();
    if (guide.on) guide.skip(); // there they are
    answers.close();
    if (game.walks) return; // the campus keeps the screen and the hands
    if (S.chatOpen) closeChat(false); // opened while the game was loading: what was written waits there
    facing.leave(); facing.drop(); // begun meanwhile, too
    hud.forget();
    keys.clear();
    held.buttons = held.clicks = 0;
    showScreen(null);
    unlockPointer();
    radar.close();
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
people.skip = (pos) => S.games.clears(pos);
S.games.ready.then(() => { if (S.invited && !S.connected && S.games.awaits(S.invited.name)) lobbyMsg(`Choisis ton personnage, ${S.games.awaits(S.invited.name)}.`); });

let bench = null; // see bench.js
function leaveOut(without, sharpest) { // draws without some of the parts of quality.js
  Object.assign(quality, { without, sharpest });
  if (quality.level === 'medium') {
    S.worldRenderer.leaveOut(without);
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
      if (quality.level === 'high' && S.alive && (inGame() || S.games.playing) && !document.hidden && resolution.second(S.fps, mirror)) applyQuality();
    } else if (S.alive && (inGame() || S.games.playing) && !document.hidden && quality.chosen === 'auto' && quality.level === 'high') {
      S.slowSeconds = S.fps < 40 && !mirror ? (S.slowSeconds || 0) + 1 : 0;
      if (S.slowSeconds >= 6 && quality.lower()) {
        applyQuality();
        showQuality();
        toast('Qualité graphique réduite pour plus de fluidité (modifiable dans le menu Échap)');
      }
    }
  }

  if (S.connected && !S.chatOpen && !S.games.taken && !facing.on && !(anyMenuOpen() && !S.buyOpen)) {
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
    if (keys.size || held.buttons || touch.fingers.size) reportInput(now); // held down: no new event
    if (now - S.lastPingSent > 2000) { S.lastPingSent = now; send({ t: 'ping', c: now, rtt: S.rtt }); }
  }
  const alpha = isCut() ? 1 : Math.min(1, S.acc / TICK_DT); // or one would tremble between two ticks

  if (S.mapReady) {
    updateBodies(dt);
    updateCorpses(dt);
    updateBomb(now);
    for (const gate of gateModels) gate.update(dt);
    if (S.stroll && S.mapId === 'campus') S.games.update(dt);
    if (S.stroll) tellDoing();
    const filmed = S.games.taken && S.games.current.film ? S.games.current : null; // a game with a camera of its own
    if (filmed) {
      if (S.self) S.self.root.visible = !!S.games.poses(S.myId, S.self, dt);
      filmed.film(camera, dt);
      camera.getWorldDirection(tmpF);
      audio.setListener(filmed.ear ?? camera.position, tmpF, camera.up);
    } else updateCamera(now, alpha, dt);
    facing.update(now);
    if (!filmed) facing.film(camera, dt);
    if (bench) {
      bench.step('joueurs', began);
      const { eye, pitch, yaw } = bench.frame(now);
      setCameraFrom(eye, pitch, yaw);
    }
    people.building = !S.worldRenderer.complete;
    if (S.stroll) people.update(renderTime(), dt, camera, S.world, S.worldRenderer.mirror?.visible ? S.worldRenderer : null, S.pred?.origin);
    facing.clear(camera, [...people.all.values()].filter((p) => p.body && p !== facing.who).map((p) => ({ root: p.body.root, pos: p.pos })).concat([...S.bodies.values()].filter((b) => b.model && b.pos).map((b) => ({ root: b.model.root, pos: b.pos }))));
    bench?.step('gens');
    openEye(outputPass, S.worldRenderer.fineLight, filmed?.eye ?? camera.position, dt, now); // the camera of a match is behind a wall
    labels.update(camera, now, [hud.hintBox, radar.corner, answers.box, ...banners, ...(S.touch ? touch.boxes(now) : [])].filter(Boolean));
    utility?.update(serverNow(), camera, S.world);
    effects.update(dt);
    halves.cameras = filmed?.halves ?? null;
    S.worldRenderer.update(camera, S.cafe, serverNow(), filmed?.eye, !halves.cameras);
    reflectSelf(dt);
    bench?.step('décor');
    if (S.connected && !S.games.taken) updateHud(now, dt);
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
halves.before = (half) => { S.worldRenderer.seen(half, true); S.games.current?.show?.(half); };
halves.after = () => S.games.current?.show?.(null);
requestAnimationFrame(frame);
// The game is there. Who tapped before (early.js) enters, unless the page opened on the old computer: an invitation to a match, or ?cs.
$('campusBtn').dataset.there = '';
if ('asked' in $('campusBtn').dataset && !$('lobby').classList.contains('hidden')) $('campusBtn').click();

// Debug hook for testing (state is client-side only; the server stays authoritative).
if (params.get('debug') === '1') window.__S = Object.assign(S, { leaveOut, people, guide, offer, answers, facing, quests, effects, renderer, composer, camera, setCameraFrom, settings, quality, sharpness });
if (window.__S) Object.defineProperty(window.__S, 'foot', { get: () => S.games.get('football') }); // what the checks look at
