// The other players, as the server tells them: where they are between two of its messages, their bodies, their corpses, the bomb.
// Also one's own body, which is drawn as theirs are.

import * as THREE from '/vendor/three.module.js';
import { WEAPON_IDS, EQUIPMENT_FLAGS, RULES } from '/shared/constants.js';
import { q2t } from './render/world.js';
import { playersReady, visitorReady, dressed, footShadow, CharacterModel } from './render/players.js';
import { meal } from './render/pizza.js';
import { layShadow } from './render/evening.js';
import { levelAt, stepped } from './people.js';
import { DEG, HANDHELD, S, SPEC, T, playerName, playerTeam, renderTime, serverNow, settings } from './state.js';
import { arms, audio, camera, chase, labels, people, scene, verticalFov, viewCamera, viewModel } from './stage.js';

export function interpolatedBodies(rt) {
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
export function viewMuzzleWorld() {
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
export function muzzleOf(b) {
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
export function mealOf(id) { return S.meals.has(id) ? meal(performance.now() - S.meals.get(id)) : null; }
const eaten = (model, id) => !!model.eat && (S.meals.has(id) || !!model.slice?.visible) && model.eat(performance.now() - (S.meals.get(id) ?? -Infinity));

// The player's own body, seen from behind.
export function updateSelf(o, dt) {
  if (!S.stroll || !S.self && !visitorReady(S.look)) return;
  if (S.self?.standIn && dressed(S.look)) { scene.remove(S.self.root); S.self = null; }
  if (!S.self) {
    S.self = new CharacterModel(T, S.myId, S.look);
    S.self.setWeapon(null);
    S.self.root.add(S.self.shade = footShadow());
    scene.add(S.self.root);
  }
  const st = S.pred, speed = Math.hypot(st.velocity[0], st.velocity[1]), { faceTo } = S;
  const to = faceTo?.pos && speed < 20 && performance.now() < faceTo.until ? Math.atan2(faceTo.pos[1] - o[1], faceTo.pos[0] - o[0]) / DEG : null;
  S.face = turnBody(S.face, st.velocity, speed, dt, to);
  S.self.root.visible = !S.firstPerson && chase.far > 24;
  const feet = stepped(S.self, S.world, [o[0], o[1], o[2] - (st.usehull === 1 ? 18 : 36)], st.onground !== -1, dt, true);
  q2t(feet, S.self.root.position);
  if (S.self.root.visible) layShadow(S.self.shade, S.world, feet);
  S.self.root.rotation.y = (S.face - 90) * DEG;
  if (S.self.stroll(st.usehull === 1 ? 1 : Math.max(0, Math.min(1, (28 - st.viewOfs) / 16)), st.velocity, S.face, S.yaw, S.pitch * 0.6, dt, st.onground !== -1)) audio.step(null, speed > 180 ? 0.35 : 0.2);
  if (eaten(S.self, S.myId)) audio.bite(null);
}

// On a phone, a match has ten bodies and no crowd to thin out: from afar, those with fewer triangles do. A scope brings them nearer.
function lighten(model, { x, y, z }) {
  if (!HANDHELD || !model.levels) return;
  const { position: eye, fov } = camera, d = Math.hypot(x - eye.x, y - eye.y, z - eye.z) * Math.min(1, Math.tan(fov * DEG / 2) / Math.tan(verticalFov(settings.fov) * DEG / 2));
  const level = levelAt(d, model.level, true);
  if (level !== model.level) model.detail(model.level = level);
}

export function updateBodies(dt) {
  const rt = renderTime();
  const interp = interpolatedBodies(rt);
  const seen = new Set(), ready = (team, wears) => (S.stroll ? visitorReady(wears) : playersReady(team));
  arms?.setRimView(S.team);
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
      if (S.stroll) b.model.root.add(b.model.shade = footShadow()); else if (soldier) arms.addRim(b.model.root, team);
      b.face = st.yaw;
      S.bodies.set(id, b);
    }
    b.visible = !S.games.hides(S.code, id); // in a mini-game, not here
    b.model.root.visible = b.visible;
    b.pos = st.pos;
    b.yaw = st.yaw;
    b.pitch = st.pitch;
    b.viewOfs = st.viewOfs;
    b.ducked = (st.flags & 1) === 1;
    b.weapon = st.weapon;
    const duck = Math.max(0, Math.min(1, (28 - st.viewOfs) / 16));
    let feet = [st.pos[0], st.pos[1], st.pos[2] - (b.ducked ? 18 : 36)];
    if (S.stroll && b.visible) layShadow(b.model.shade, S.world, feet = stepped(b, S.world, feet, (st.flags & 2) !== 0, dt), 3);
    q2t(feet, b.model.root.position);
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
    lighten(b.model, b.model.root.position);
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
export function reflectSelf(dt) {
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

export function spawnCorpse(id) {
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

export function updateCorpses(dt) {
  for (const c of S.corpses) {
    lighten(c.model, c.root.position);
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

// Names of the others on the campus, and what they write in the chat, above their heads.
export const awayNote = (id) => (S.roster.get(id)?.away ? 'absent' : '');
export function sayAloud(id, name, text) {
  // one's own only shows in third person, to see what the others see
  const mine = (v) => !S.firstPerson && !!S.renderOrigin && !!v.set(S.renderOrigin[0], S.renderOrigin[2] + 46, -S.renderOrigin[1]);
  const above = id === S.myId ? mine : (v) => { const b = S.bodies.get(id); return !!(b?.visible && b.pos && b.near) && !!v.set(b.pos[0], b.pos[2] + 46, -b.pos[1]); };
  if (id !== S.myId || text) labels.set('j' + id, text ? 'speech' : 'name', name, text || awayNote(id), above, text ? performance.now() + 4000 + text.length * 60 : Infinity);
}

// ------------------------------------------------------------------ bomb

export function updateBomb(now) {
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

// Whom one may follow: one's own team while somebody in it is alive.
export function toWatch() {
  return [...S.roster.values()].filter((p) => p.alive && p.id !== S.myId && (S.team === SPEC || p.team === S.team || !teamHasAlive(S.team))).map((p) => p.id).sort((a, b) => a - b);
}
export function cycleSpectate(dir) {
  const ids = toWatch();
  if (!ids.length) { S.spectateId = 0; return; }
  const i = ids.indexOf(S.spectateId);
  S.spectateId = ids[(i + dir + ids.length) % ids.length];
}

function teamHasAlive(team) {
  for (const p of S.roster.values()) if (p.team === team && p.alive && p.id !== S.myId) return true;
  return false;
}
