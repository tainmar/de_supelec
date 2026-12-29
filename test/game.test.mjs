// Game logic tests: run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMap, FACE_INTS } from '../shared/mapdata.js';
import { World } from '../shared/collision.js';
import { exposure, shieldHit } from '../server/equipment.js';
import { Room } from '../server/room.js';
import { BTN, TEAM, TICK_MS, TICK_DT, RULES, WEAPONS, SMOKE_LIFE, equipPrice } from '../shared/constants.js';
import { currentSpread, newSimState, simulateCmd, cloneSimState, giveWeapon, deploy, packSimState, unpackSimState, eyePosition, shieldActive } from '../shared/sim.js';
import { StepSmoother, LandingDip } from '../client/feel.js';
import { newPlayerState, playerMove, moveFromButtons } from '../shared/pmove.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const map = parseMap(fs.readFileSync(path.join(ROOT, 'maps', 'de_supelec.dsm')));

function fakeWs() {
  return { readyState: 1, bufferedAmount: 0, msgs: [], send(m) { this.msgs.push(m); } };
}

function steps(room, n) { for (let i = 0; i < n; i++) room.step(); }

function aimAt(from, to) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const yaw = ((Math.atan2(d[1], d[0]) * 180) / Math.PI + 360) % 360;
  const pitch = (-Math.atan2(d[2], Math.hypot(d[0], d[1])) * 180) / Math.PI;
  return { yaw, pitch };
}

// Drive the room to a live round with players a (T) and b (CT).
function liveRoom() {
  const room = new Room('TEST1', map);
  const a = room.addPlayer(fakeWs(), 'Alice');
  const b = room.addPlayer(fakeWs(), 'Bob');
  room.setTeam(a, 'T');
  room.setTeam(b, 'CT');
  steps(room, Math.ceil(3100 / TICK_MS)); // commencing
  assert.equal(room.phase, 'freeze');
  steps(room, Math.ceil((RULES.freezeTime * 1000 + 50) / TICK_MS));
  assert.equal(room.phase, 'live');
  return { room, a, b };
}

let seqs = new Map();
function cmd(room, p, { buttons = 0, pitch = 0, yaw = 0, slot = 0, rt = null } = {}) {
  const s = (seqs.get(p) || 0) + 1;
  seqs.set(p, s);
  p.credit = 48;
  room.handleCmds(p, [[s, pitch, yaw, buttons, slot, rt ?? room.time]]);
}

test('the compiled map loads and every face has its light', () => {
  const I = map.faceInts;
  assert.ok(I.length / FACE_INTS > 5000);
  let end = 0;
  for (let i = 0; i < I.length; i += FACE_INTS) {
    if (I[i + 3] < 0) { assert.equal(map.textures[I[i + 2]].name.toLowerCase(), 'sky'); continue; }
    assert.equal(I[i + 3], end);
    end += I[i + 4] * I[i + 5] * 3;
  }
  assert.equal(end, map.lighting.length);
});

test('every spawn point drops onto solid ground and is not stuck', () => {
  const w = new World(map);
  for (const team of [1, 2]) {
    assert.ok(w.spawns[team].length >= 5);
    for (const sp of w.spawns[team]) {
      const ps = newPlayerState();
      ps.origin = [sp.origin[0], sp.origin[1], sp.origin[2] + 1];
      for (let i = 0; i < 100; i++) playerMove(ps, { buttons: 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
      assert.notEqual(ps.onground, -1, `spawn ${sp.origin} lands`);
      assert.equal(w.playerTrace(ps.origin, ps.origin, 0).startsolid, false);
    }
  }
  assert.equal(w.bombTargets.length, 2);
});

test('movement: walls block, max speed is respected, ducking lowers the hull', () => {
  const w = new World(map);
  const sp = w.spawns[2][0];
  const ps = newPlayerState();
  ps.origin = [...sp.origin];
  let maxSpeed = 0;
  for (let i = 0; i < 64 * 20; i++) {
    const b = BTN.FORWARD;
    const m = moveFromButtons(b, 250);
    playerMove(ps, { buttons: b, ...m, pitch: 0, yaw: (i * 0.7) % 360 }, w, { maxspeed: 250 });
    if (ps.onground !== -1) maxSpeed = Math.max(maxSpeed, Math.hypot(ps.velocity[0], ps.velocity[1]));
    // never inside solid
    assert.equal(w.playerTrace(ps.origin, ps.origin, ps.usehull).startsolid, false);
  }
  assert.ok(maxSpeed > 240 && maxSpeed < 275, 'ground speed ~250, got ' + maxSpeed);
  const z = ps.origin[2];
  for (let i = 0; i < 40; i++) playerMove(ps, { buttons: BTN.DUCK, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
  assert.equal(ps.usehull, 1);
  assert.ok(Math.abs(ps.origin[2] - (z - 18)) < 0.5, 'origin lowered by 18 when ducked');
  for (let i = 0; i < 10; i++) playerMove(ps, { buttons: 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
  assert.equal(ps.usehull, 0);
});

test('drifting slowly against a wall never slips into it', () => {
  const w = new World(map);
  const from = w.spawns[1][0].origin;
  let tried = 0;
  for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const wall = w.playerTrace(from, [from[0] + dir[0] * 4000, from[1] + dir[1] * 4000, from[2]], 0);
    if (wall.startsolid || Math.abs(wall.normal[0] * dir[0] + wall.normal[1] * dir[1]) < 0.99) continue;
    // closer to the wall than the tolerance, moving by less than that per tick
    for (const gap of [0.001, 0.01, 0.02]) {
      tried++;
      const o = wall.endpos.map((v, k) => v + (dir[k] ?? 0) * (0.03125 - gap));
      const tr = w.playerTrace(o, [o[0] + dir[0] * gap * 1.5, o[1] + dir[1] * gap * 1.5, o[2]], 0);
      assert.ok(!tr.startsolid, 'starts outside');
      assert.equal(tr.fraction, 0, `stopped by the wall at ${gap}`);
    }
  }
  assert.ok(tried >= 3);
});

test('jumping reaches ~45 units and lands', () => {
  const w = new World(map);
  const sp = w.spawns[1][0];
  const ps = newPlayerState();
  ps.origin = [...sp.origin];
  for (let i = 0; i < 64; i++) playerMove(ps, { buttons: 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
  const z0 = ps.origin[2];
  let zmax = z0;
  for (let i = 0; i < 64; i++) {
    playerMove(ps, { buttons: i < 2 ? BTN.JUMP : 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, w, { maxspeed: 250 });
    zmax = Math.max(zmax, ps.origin[2]);
  }
  assert.ok(zmax - z0 > 40 && zmax - z0 < 50, 'jump height ' + (zmax - z0));
  assert.notEqual(ps.onground, -1);
  assert.ok(Math.abs(ps.origin[2] - z0) < 0.1);
});

test('round flow: warmup -> commencing -> freeze -> live, bomb handed to a terrorist', () => {
  const { room, a, b } = liveRoom();
  assert.ok(a.alive && b.alive);
  assert.equal(room.bomb.state, 'carried');
  assert.equal(room.bomb.carrier, a.id);
  assert.ok(a.sim.slots[5]);
  assert.equal(a.sim.slots[2].id, 'glock');
  assert.equal(b.sim.slots[2].id, 'usp');
  assert.equal(a.money, RULES.startMoney);
});

test('stroll: with a player in each team, no round starts and everyone stays free to move', () => {
  const room = new Room('TEST9', map, { mapId: 'campus', stroll: true });
  const a = room.addPlayer(fakeWs(), 'A'), b = room.addPlayer(fakeWs(), 'B');
  room.setTeam(a, 'T'); room.setTeam(b, 'CT');
  steps(room, Math.ceil(12000 / TICK_MS));
  assert.equal(room.phase, 'warmup');
  assert.ok(a.alive && b.alive);
  assert.equal(room.welcome(a).map, 'campus');
});

test('unstuck: back along the way one came, then to a spawn point; neither in a row nor in a fight', () => {
  const { room, a, b } = liveRoom();
  const answer = () => a.events.filter((e) => e.e === 'unstuck').at(-1);
  const walked = [];
  for (let i = 0; i < 160; i++) { cmd(room, a, { buttons: BTN.FORWARD, yaw: 270 }); walked.push([...a.sim.origin]); room.step(); }
  const trap = [...a.sim.origin];
  const wall = room.world.playerTrace(trap, [trap[0], trap[1], trap[2] - 60], 0);
  a.sim.origin = [trap[0], trap[1], wall.endpos[2] - 30]; // in the floor
  assert.ok(room.world.playerTrace(a.sim.origin, a.sim.origin, 0).startsolid);
  room.unstuck(a);
  assert.equal(answer().ok, 1);
  const o = [...a.sim.origin];
  assert.ok(!room.world.playerTrace(o, o, 0).startsolid, 'free');
  assert.ok(Math.hypot(o[0] - trap[0], o[1] - trap[1]) >= 50, 'away from the trap');
  assert.ok(walked.some((w) => Math.hypot(w[0] - o[0], w[1] - o[1], w[2] - o[2]) < 1), 'somewhere the player walked');

  room.unstuck(a);
  assert.deepEqual([answer().ok, answer().s], [0, 10], 'not twice in a row');
  assert.deepEqual(a.sim.origin, o);
  steps(room, Math.ceil(10000 / TICK_MS));
  room.applyDamage(a, b, 10, 'usp', 0, null);
  room.unstuck(a);
  assert.deepEqual([answer().ok, answer().s], [0, 5], 'not in a fight');
  steps(room, Math.ceil(5000 / TICK_MS));
  room.unstuck(a);
  assert.equal(answer().ok, 1);
  assert.ok(room.world.spawns[TEAM.T].some((s) => Math.hypot(s.origin[0] - a.sim.origin[0], s.origin[1] - a.sim.origin[1]) < 100), 'the second time, at a spawn point');
});

test('freeze time blocks movement, live allows it', () => {
  const room = new Room('TEST2', map);
  const a = room.addPlayer(fakeWs(), 'A');
  const b = room.addPlayer(fakeWs(), 'B');
  room.setTeam(a, 'T'); room.setTeam(b, 'CT');
  steps(room, Math.ceil(3100 / TICK_MS));
  steps(room, 10);
  const o = [...a.sim.origin];
  for (let i = 0; i < 64; i++) { cmd(room, a, { buttons: BTN.FORWARD }); room.step(); }
  assert.ok(Math.hypot(a.sim.origin[0] - o[0], a.sim.origin[1] - o[1]) < 1, 'frozen');
  steps(room, Math.ceil(RULES.freezeTime * 1000 / TICK_MS));
  assert.equal(room.phase, 'live');
  const o2 = [...a.sim.origin];
  for (let i = 0; i < 64; i++) { cmd(room, a, { buttons: BTN.FORWARD, yaw: 90 }); room.step(); } // north: open from every T spawn
  assert.ok(Math.hypot(a.sim.origin[0] - o2[0], a.sim.origin[1] - o2[1]) > 100, 'moves when live');
});

test('hit registration: headshots kill, rewards are paid, round ends by elimination', () => {
  const { room, a, b } = liveRoom();
  // Put Bob 300 units in front of Alice in the T spawn area.
  const base = room.world.spawns[1][0].origin;
  a.sim.origin = [base[0], base[1], 273.03];
  b.sim.origin = [base[0] + 200, base[1], 273.03];
  giveWeapon(a.sim, 'ak47'); deploy(a.sim, 'ak47'); a.sim.deployEnd = 0;
  steps(room, 2);
  const eye = [a.sim.origin[0], a.sim.origin[1], a.sim.origin[2] + a.sim.viewOfs];
  const head = [b.sim.origin[0], b.sim.origin[1], b.sim.origin[2] + 28.5];
  const { yaw, pitch } = aimAt(eye, head);
  const before = a.money;
  cmd(room, a, { buttons: BTN.ATTACK, yaw, pitch });
  steps(room, 2);
  assert.equal(b.alive, false, 'AK headshot without helmet kills');
  assert.equal(a.kills, 1);
  steps(room, 2);
  assert.equal(room.phase, 'over');
  assert.equal(a.money, before + RULES.killReward + RULES.winElim, 'kill reward + elimination win');
  assert.equal(b.money, RULES.startMoney + RULES.lossBase, 'loss bonus');
  assert.equal(room.score[TEAM.T], 1);
  // killed CT drops his pistol
  assert.ok([...room.items.values()].some((it) => it.item.id === 'usp'));
});

test('the first pistol shot is as accurate after spawning as after drawing the gun', () => {
  const { room, a, b } = liveRoom();
  const firstShot = (sim) => {
    const s = cloneSimState(sim);
    const ctx = { world: room.world, boxes: [], frozen: false, seed: 1, inBombTarget: () => false, bomb: null };
    for (let seq = 1; seq < 200; seq++) { // stands still, then clicks once the gun is ready
      const fire = simulateCmd(s, { seq, buttons: seq > 100 ? BTN.ATTACK : 0, pitch: 0, yaw: 0, slot: 0 }, ctx).find((e) => e.type === 'fire');
      if (fire) return { weapon: fire.weapon, spread: fire.spread };
    }
    return null;
  };
  const drawn = (sim) => { const s = cloneSimState(sim); deploy(s, 'knife'); deploy(s, s.slots[2].id); return s; };
  const check = (p, weapon) => {
    const shot = firstShot(p.sim);
    assert.equal(shot.weapon, weapon);
    assert.deepEqual(shot, firstShot(drawn(p.sim)));
    assert.ok(shot.spread < 0.015, `${weapon}: spread ${shot.spread}`);
    assert.equal(p.sim.deployEnd, 0, 'the gun is ready right after spawning');
  };
  check(a, 'glock');
  check(b, 'usp');
  // a survivor keeps their pistol for the next round, whatever state they left it in
  giveWeapon(a.sim, 'deagle'); deploy(a.sim, 'deagle');
  a.sim.accuracy = 0.55;
  room.startRound();
  check(a, 'deagle');
});

test('friendly fire is off and armor absorbs damage', () => {
  const room = new Room('TEST3', map);
  const a = room.addPlayer(fakeWs(), 'A');
  const c = room.addPlayer(fakeWs(), 'C');
  const b = room.addPlayer(fakeWs(), 'B');
  room.setTeam(a, 'T'); room.setTeam(c, 'T'); room.setTeam(b, 'CT');
  steps(room, Math.ceil(3100 / TICK_MS) + Math.ceil((RULES.freezeTime * 1000 + 50) / TICK_MS));
  room.applyDamage(c, a, 50, 'ak47', 2, a.sim.origin, 0.775);
  assert.equal(c.health, 100);
  b.armor = 100;
  room.applyDamage(b, a, 36, 'ak47', 2, a.sim.origin, 0.775);
  assert.equal(b.health, 100 - Math.floor(36 * 0.775));
  assert.ok(b.armor < 100);
});

test('bomb: plant in site A, then CT defuses for the win', () => {
  const { room, a, b } = liveRoom();
  const site = room.world.bombTargets.find((b) => b.mins[1] > 0); // the gym
  // find a standing spot inside site A
  let spot = null;
  for (let x = site.mins[0] + 20; x < site.maxs[0] && !spot; x += 16) {
    for (let y = site.mins[1] + 20; y < site.maxs[1] && !spot; y += 16) {
      const ps = newPlayerState();
      ps.origin = [x, y, site.maxs[2] - 10];
      if (room.world.playerTrace(ps.origin, ps.origin, 0).startsolid) continue;
      for (let i = 0; i < 64; i++) playerMove(ps, { buttons: 0, fmove: 0, smove: 0, pitch: 0, yaw: 0 }, room.world, { maxspeed: 250 });
      if (ps.onground !== -1 && room.world.inBombTarget(ps.origin)) spot = ps.origin;
    }
  }
  assert.ok(spot, 'found a spot inside the bomb site');
  a.sim.origin = [...spot];
  a.sim.onground = 0;
  cmd(room, a, { slot: 5 });
  for (let i = 0; i < 64; i++) { cmd(room, a, {}); room.step(); }
  assert.equal(a.sim.weapon, 'c4');
  for (let i = 0; i < 64 * 3.2; i++) { cmd(room, a, { buttons: BTN.ATTACK }); room.step(); }
  assert.equal(room.bomb.state, 'planted');
  assert.ok(a.sim.slots[5] === null);
  // CT walks over and defuses (no kit = 10 s)
  b.sim.origin = [room.bomb.pos[0] + 30, room.bomb.pos[1], spot[2]];
  steps(room, 2);
  const eye = [b.sim.origin[0], b.sim.origin[1], b.sim.origin[2] + 28];
  const { yaw, pitch } = aimAt(eye, room.bomb.pos);
  const t0 = room.time;
  while (room.phase === 'live' && room.time - t0 < 11000) { cmd(room, b, { buttons: BTN.USE, yaw, pitch }); room.step(); }
  assert.equal(room.bomb.state, 'defused');
  assert.equal(room.score[TEAM.CT], 1);
  assert.ok(room.time - t0 >= RULES.defuseTime * 1000 - 50);
});

test('bomb explodes when not defused and terrorists win', () => {
  const { room, a } = liveRoom();
  room.plantBomb(a, room.world.spawns[1][0].origin); // rejected: not carrying in a site? planting is validated by the sim, direct call allowed for test
  if (room.bomb.state !== 'planted') {
    room.bomb = { state: 'carried', carrier: a.id };
    room.plantBomb(a, [...a.sim.origin]);
  }
  assert.equal(room.bomb.state, 'planted');
  steps(room, Math.ceil((RULES.bombTimer * 1000 + 100) / TICK_MS));
  assert.equal(room.score[TEAM.T], 1);
});

test('cafeteria: USE works on either side of the door, never traps a player and resets each round', () => {
  const { room, a, b } = liveRoom();
  const hall = [495, -628, 274], kitchen = [395, -628, 274];
  const blocked = () => room.world.playerTrace(hall, kitchen, 0).fraction < 1;
  const use = (p, yaw) => cmd(room, p, { buttons: BTN.USE, yaw });
  a.sim.origin = hall.slice();
  assert.ok(blocked());
  use(a, 0); steps(room, 50); // looking away
  assert.ok(blocked());
  cmd(room, a);
  use(a, 180); steps(room, 50);
  assert.ok(!blocked());
  use(a, 180); steps(room, 50); // held, not a second press
  assert.ok(!blocked());
  b.sim.origin = kitchen.slice();
  use(b, 0);
  steps(room, 8);
  a.sim.origin = [446, -628, 274]; // someone enters as the door slides shut
  steps(room, 50);
  assert.ok(!blocked());
  a.sim.origin = hall.slice();
  cmd(room, b); use(b, 0); steps(room, 50);
  assert.ok(blocked());
  cmd(room, b); use(b, 0); steps(room, 50);
  assert.ok(!blocked());
  room.startRound();
  assert.ok(blocked());
});

test('cafeteria: each machine pours once per press, within reach, with state shared by both teams', () => {
  const { room, a, b } = liveRoom();
  const serve = (p) => cmd(room, p, { buttons: BTN.USE, yaw: 270, pitch: 16 });
  a.sim.origin = [122, -425, 274];
  serve(a);
  assert.equal(room.cafe.state.espresso, undefined);
  cmd(room, a); a.sim.origin = [122, -508, 274];
  b.sim.origin = [292, -508, 274];
  serve(a); serve(b);
  const started = room.time;
  for (const p of [a, b]) {
    room.sendSnapshots();
    const snap = p.ws.msgs.map(m => JSON.parse(m)).findLast(m => m.ws);
    assert.equal(snap.ws.cafe.espresso, started);
    assert.equal(snap.ws.cafe.filter, started);
  }
  steps(room, 16); cmd(room, a); serve(a); // already pouring
  steps(room, 320); serve(a); // still held
  assert.equal(room.cafe.state.espresso, started);
  cmd(room, a); serve(a);
  assert.equal(room.cafe.state.espresso, room.time);
  room.startRound();
  assert.deepEqual(room.cafe.state, {});
});

test('a ray grazing the top of a bank hits its slope, not the hidden vertical joint', () => {
  const world = new World(map);
  // At y = -775 this ray is just above z = 60. The slope drops 118 over 150.
  const hit = world.traceLine([-7584, -816, 125.43125], [-7734.752, -734.0625, -5.309]);
  assert.ok(hit.fraction < 1);
  assert.ok(hit.normal[2] > 0.75 && hit.normal[1] > 0.6, hit.normal.join(','));
});

test('shooting a window breaks it and the bullet continues', () => {
  const { room, a } = liveRoom();
  const glass = room.world.brushEnts.find((e) => e.breakable);
  assert.ok(glass);
  const c = [(glass.mins[0] + glass.maxs[0]) / 2, (glass.mins[1] + glass.maxs[1]) / 2, (glass.mins[2] + glass.maxs[2]) / 2];
  // fire from whichever side has a clear line to the pane
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  const shot = dirs.map((d) => ({ d, eye: [c[0] - d[0] * 100, c[1] - d[1] * 100, c[2]] }))
    .find(({ d, eye }) => room.world.traceLine(eye, [eye[0] + d[0] * 200, eye[1] + d[1] * 200, eye[2]]).ent === 100000 + glass.index);
  assert.ok(shot, 'a side of the window is reachable');
  room.handleFire(a, { weapon: 'usp', eye: shot.eye, dir: shot.d, seq: 1 }, room.time);
  assert.equal(glass.broken, true);
  assert.ok(room.events.some((e) => e.e === 'glass' && e.i === glass.index));
});

test('client prediction replays to exactly the server state', () => {
  const { room, a } = liveRoom();
  giveWeapon(a.sim, 'm4a1'); deploy(a.sim, 'm4a1');
  room.step();
  // snapshot the state the client would receive
  const clientState = unpackSimState(JSON.parse(JSON.stringify(packSimState(a.sim))));
  const cmds = [];
  for (let i = 0; i < 300; i++) {
    const buttons = (i % 50 < 30 ? BTN.FORWARD : BTN.LEFT) | (i % 40 === 5 ? BTN.JUMP : 0) | (i > 100 && i < 140 ? BTN.ATTACK : 0) | (i > 200 && i < 230 ? BTN.DUCK : 0);
    cmds.push({ buttons, pitch: 5 + Math.sin(i / 10) * 10, yaw: (180 + i * 1.3) % 360 });
  }
  const seq0 = (seqs.get(a) || 0);
  for (const c of cmds) { cmd(room, a, c); room.step(); }
  // client side: same commands, same world, no other players nearby
  const ctx = { world: room.world, boxes: [], frozen: false, seed: a.seed, inBombTarget: (o) => !!room.world.inBombTarget(o), bomb: null };
  let s = seq0;
  for (const c of cmds) simulateCmd(clientState, { seq: ++s, ...c, slot: 0 }, ctx);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(clientState.origin[k] - a.sim.origin[k]) < 1e-6, 'origin matches');
  assert.equal(clientState.slots[1].clip, a.sim.slots[1].clip);
  assert.ok(Math.abs(clientState.punch[0] - a.sim.punch[0]) < 1e-9);
});

test('lag compensation hits the target where the shooter saw it', () => {
  const { room, a, b } = liveRoom();
  const base = room.world.spawns[1][0].origin;
  a.sim.origin = [base[0], base[1], 273.03];
  b.sim.origin = [base[0] + 250, base[1] - 60, 273.03];
  // Use repeatable spread here. A random miss cannot distinguish broken rewind from inaccuracy.
  a.seed = 1234;
  giveWeapon(a.sim, 'deagle'); deploy(a.sim, 'deagle'); a.sim.deployEnd = 0;
  steps(room, 8);
  const seenAt = room.time;
  const seenPos = [...b.sim.origin];
  // Bob moves 60 units sideways over the next 150 ms
  for (let i = 0; i < 10; i++) { b.sim.origin[1] += 6; room.step(); }
  const eye = [a.sim.origin[0], a.sim.origin[1], a.sim.origin[2] + a.sim.viewOfs];
  const { yaw, pitch } = aimAt(eye, [seenPos[0], seenPos[1], seenPos[2] + 10]);
  const hp = b.health;
  const before = cloneSimState(a.sim);
  cmd(room, a, { buttons: BTN.ATTACK, yaw, pitch, rt: room.time });
  assert.equal(b.health, hp, 'the same shot at Bob’s current position misses');
  a.sim = before;
  a.lastSeq = 0;
  seqs.delete(a);
  cmd(room, a, { buttons: BTN.ATTACK, yaw, pitch, rt: seenAt });
  assert.ok(b.health < hp, 'rewound hit registers');
});

test('cannot buy outside the buy zone or after buy time; can buy at spawn', () => {
  const { room, a } = liveRoom();
  a.money = 5000;
  room.buy(a, 'ak47');
  assert.equal(a.sim.slots[1].id, 'ak47');
  assert.equal(a.money, 2500);
  room.buy(a, 'm4a1'); // CT only
  assert.equal(a.sim.slots[1].id, 'ak47');
  a.sim.origin = [0, 0, 300];
  room.buy(a, 'vest');
  assert.equal(a.armor, 0);
});

// A player standing at the T spawn, driven directly through simulateCmd.
function simAt(room, p, weapon) {
  const s = cloneSimState(p.sim);
  giveWeapon(s, weapon); deploy(s, weapon);
  const ctx = { world: room.world, boxes: [], frozen: false, seed: 1234, inBombTarget: null, bomb: null };
  let seq = 0;
  const run = (buttons, n = 1) => {
    const evs = [];
    for (let i = 0; i < n; i++) evs.push(...simulateCmd(s, { seq: ++seq, buttons, pitch: 0, yaw: 90, slot: 0 }, ctx));
    return evs;
  };
  run(0, 80); // finish deploying
  return { s, run, ctx };
}
const fires = (evs) => evs.filter((e) => e.type === 'fire');

test('Glock: right click toggles burst mode; bursts fire 3 rounds and repeat while held', () => {
  const { room, a } = liveRoom();
  const { s, run } = simAt(room, a, 'glock');
  // semi-automatic: holding fires once
  assert.equal(fires(run(BTN.ATTACK, 64)).length, 1);
  run(0, 40);
  const mode = run(BTN.ATTACK2).find((e) => e.type === 'mode');
  assert.ok(mode && mode.burst, 'switched to burst');
  assert.equal(s.slots[2].burst, 1);
  run(0, 40);
  const clip = s.slots[2].clip;
  const first = fires(run(BTN.ATTACK, 32));
  assert.equal(first.length, 3, 'one burst in 0.5 s');
  assert.deepEqual(first.map((e) => e.dmg), [25, 18, 18]);
  assert.equal(fires(run(BTN.ATTACK, 32)).length, 3, 'holding fires the next burst');
  assert.equal(s.slots[2].clip, clip - 6);
  // right click again: back to semi-automatic
  run(0, 40);
  assert.equal(run(BTN.ATTACK2).find((e) => e.type === 'mode').burst, false);
  assert.equal(fires(run(BTN.ATTACK, 64)).length, 1);
});

test('Glock burst replays identically from a packed mid-burst state (prediction)', () => {
  const { room, a } = liveRoom();
  const { s, run, ctx } = simAt(room, a, 'glock');
  run(BTN.ATTACK2); run(0, 40);
  run(BTN.ATTACK, 3); // first round fired, two pending
  assert.equal(s.burstLeft, 2);
  const copy = unpackSimState(JSON.parse(JSON.stringify(packSimState(s))));
  const evA = [], evB = [];
  for (let i = 0; i < 20; i++) {
    const c = { seq: 1000 + i, buttons: 0, pitch: 3, yaw: 95, slot: 0 };
    evA.push(...simulateCmd(s, c, ctx));
    evB.push(...simulateCmd(copy, c, ctx));
  }
  assert.equal(fires(evA).length, 2);
  assert.deepEqual(fires(evB).map((e) => e.dir), fires(evA).map((e) => e.dir));
  assert.equal(copy.slots[2].clip, s.slots[2].clip);
});

test('USP and M4A1: right click screws the silencer on, blocks firing meanwhile, changes damage', () => {
  const { room, a } = liveRoom();
  for (const [id, slot, time, dmgOff, dmgOn] of [['usp', 2, 3.0, 34, 30], ['m4a1', 1, 2.0, 32, 33]]) {
    const { s, run } = simAt(room, a, id);
    assert.equal(fires(run(BTN.ATTACK))[0].dmg, dmgOff);
    assert.equal(fires(run(BTN.ATTACK))[0]?.sil ?? false, false);
    run(0, 40);
    const ev = run(BTN.ATTACK2).find((e) => e.type === 'silencer');
    assert.ok(ev && ev.on, id + ' silencer on');
    assert.equal(s.slots[slot].sil, 1);
    // firing and reloading are blocked while screwing it on
    assert.equal(fires(run(BTN.ATTACK, Math.floor(time * 64) - 4)).length, 0, id + ' cannot fire while attaching');
    run(0, 10);
    const shot = fires(run(BTN.ATTACK))[0];
    assert.ok(shot && shot.sil, id + ' fires silenced');
    assert.equal(shot.dmg, dmgOn);
  }
});

test('server: silenced shots are flagged, and a dropped weapon keeps its silencer', () => {
  const { room, a } = liveRoom();
  giveWeapon(a.sim, 'usp'); deploy(a.sim, 'usp');
  for (let i = 0; i < 80; i++) { cmd(room, a); room.step(); } // sim time advances with commands
  cmd(room, a, { buttons: BTN.ATTACK2 }); room.step();
  assert.ok(room.bodyFlags(a) & 512, 'body shows the silencer');
  for (let i = 0; i < 200; i++) { cmd(room, a); room.step(); }
  room.events = [];
  cmd(room, a, { buttons: BTN.ATTACK, pitch: 10 });
  const shot = room.events.find((e) => e.e === 'shot');
  assert.ok(shot && shot.sl === 1, 'shot event is silenced');
  cmd(room, a); room.step();
  cmd(room, a, { buttons: BTN.DROP }); room.step();
  const dropped = [...room.items.values()].find((it) => it.item.id === 'usp');
  assert.ok(dropped && dropped.item.sil === 1, 'dropped USP keeps its silencer');
});

test('All 24 firearms can be bought by the right team, fired, synced and reloaded', () => {
  const { room, a, b } = liveRoom();
  const guns = Object.values(WEAPONS).filter((w) => w.clip);
  assert.equal(guns.length, 24);
  for (const def of guns) {
    const buyer = def.team === TEAM.CT ? b : a;
    if (def.team) {
      const wrong = buyer === a ? b : a;
      wrong.money = 16000;
      room.buy(wrong, def.id);
      assert.equal(wrong.money, 16000);
    }
    delete buyer.sim.slots[def.slot]; // Clear the default spawn pistol too.
    buyer.money = 16000;
    room.buy(buyer, def.id);
    assert.equal(buyer.money, 16000 - def.price, def.id);
    assert.equal(buyer.sim.weapon, def.id);
    const { s, run } = simAt(room, buyer, def.id);
    run(0, 40);
    const [shot] = fires(run(BTN.ATTACK));
    assert.equal(shot?.weapon, def.id);
    assert.ok(shot.dir.every(Number.isFinite));
    assert.equal(s.slots[def.slot].clip, def.clip - 1);
    assert.equal(!!shot.sil, !!def.suppressed);
    run(0, 110);
    run(BTN.RELOAD);
    run(0, 330);
    assert.equal(s.slots[def.slot].clip, def.clip, def.id);
    assert.equal(s.slots[def.slot].reserve, def.reserve - 1);
    const copy = unpackSimState(packSimState(s));
    assert.equal(copy.weapon, def.id);
  }
});

test('Shotgun pellets use deterministic distinct rays and one shot event per shell', () => {
  const { room, a } = liveRoom();
  for (const id of ['m3', 'xm1014']) {
    const shoot = () => fires(simAt(room, a, id).run(BTN.ATTACK));
    const shots = shoot();
    assert.equal(shots.length, 1);
    assert.deepEqual(shots, shoot());
    const [shot] = shots;
    assert.equal(new Set([shot.dir, ...shot.pellets].map(String)).size, WEAPONS[id].pellets);
    const events = [];
    room.broadcastEvent = (e) => events.push(e);
    room.handleFire(a, shot, room.time);
    assert.equal(events.filter(e => e.e === 'shot' && !e.pellet).length, 1);
    assert.equal(events.filter(e => e.pellet).length, WEAPONS[id].pellets - 1);
  }
});

test('FAMAS burst consumes three rounds, rifle optics cycle once, sniper scopes twice', () => {
  const { room, a } = liveRoom();
  const { run } = simAt(room, a, 'famas');
  run(BTN.ATTACK2);
  run(0, 40);
  assert.equal(fires(run(BTN.ATTACK, 24)).length, 3);
  for (const id of ['aug', 'sg552', 'sg550', 'scout', 'g3sg1']) {
    const sim = simAt(room, a, id);
    for (const level of WEAPONS[id].optic ? [1, 0] : [1, 2, 0]) {
      sim.run(BTN.ATTACK2);
      assert.equal(sim.s.zoom, level, id);
      sim.run(0, 40);
    }
  }
});

test('grenade purchases, carry limits, cycling and independent inventory prediction', () => {
  const { room, a } = liveRoom();
  a.money = 5000;
  for (const id of ['hegrenade', 'flashbang', 'smokegrenade']) {
    for (let i = 0; i < 3; i++) room.buy(a, id);
  }
  assert.equal(a.money, 4000);
  assert.deepEqual(a.sim.slots[4].counts, { hegrenade: 1, flashbang: 2, smokegrenade: 1 });
  for (const id of ['hegrenade', 'flashbang', 'smokegrenade', 'hegrenade']) {
    cmd(room, a, { slot: 4 });
    assert.equal(a.sim.weapon, id);
  }
  for (const copy of [cloneSimState(a.sim), unpackSimState(packSimState(a.sim))]) {
    copy.slots[4].counts.flashbang--;
    assert.equal(a.sim.slots[4].counts.flashbang, 2);
  }
});

test('holding a pin never cooks the grenade, a tap waits for the windup, the second flash stays equipped', () => {
  const { room, a } = liveRoom();
  const { s, run, ctx } = simAt(room, a, 'flashbang');
  giveWeapon(s, 'flashbang');
  assert.deepEqual(run(BTN.ATTACK, 160).map(e => e.type), ['pin']);
  const copy = unpackSimState(packSimState(s));
  const release = { seq: 241, buttons: BTN.DROP, pitch: 0, yaw: 90, slot: 2 };
  const events = simulateCmd(s, release, ctx);
  assert.deepEqual(events, simulateCmd(copy, release, ctx));
  assert.deepEqual(events.map(e => e.type), ['throw']);
  assert.equal(s.slots[4].counts.flashbang, 1);
  run(0, 80);
  assert.equal(s.weapon, 'flashbang');
  run(BTN.ATTACK);
  assert.equal(run(0, 31).length, 0);
  assert.equal(run(0)[0].type, 'throw');
  run(0, 34);
  assert.equal(s.slots[4], null);
  assert.equal(s.weapon, 'glock');
});

test('the HE fuse starts on release, bounces and hurts its owner', () => {
  const { room, a } = liveRoom();
  room.buy(a, 'hegrenade');
  cmd(room, a, { slot: 4 });
  for (let i = 0; i < 40; i++) cmd(room, a);
  for (let i = 0; i < 40; i++) cmd(room, a, { buttons: BTN.ATTACK });
  assert.equal(room.grenades.active.size, 0);
  cmd(room, a, { pitch: 65 });
  const [g] = room.grenades.active.values();
  assert.ok(g.velocity[2] < 0);
  steps(room, 95);
  assert.ok(g.lastBounce > g.born);
  assert.equal(a.health, 100);
  assert.equal(room.grenades.snapshot().length, 1);
  room.step();
  assert.ok(a.health > 0 && a.health < 100);
  assert.equal(room.grenades.active.size, 0);
});

test('HE respects friendly fire and armor, even if the thrower disconnects', () => {
  const { room, a, b } = liveRoom();
  const g = room.grenades.launch(a, { weapon: 'hegrenade', eye: eyePosition(a.sim) }, { yaw: 0, pitch: 0 });
  g.pos = [...b.sim.origin];
  b.armor = 100;
  const ally = room.addPlayer(fakeWs(), 'Clara');
  ally.team = a.team;
  ally.alive = true;
  ally.sim.origin = [...g.pos];
  room.players.delete(a.id);
  room.grenades.detonate(g);
  assert.equal(b.health, 50);
  assert.ok(b.armor < 100);
  assert.equal(ally.health, 100);
});

test('flash strength depends on facing and distance, opaque geometry blocks the effect', () => {
  const player = { sim: newSimState(), yaw: 0, pitch: 0 };
  const eye = eyePosition(player.sim);
  const flash = (distance, fraction = 1) => exposure({ traceLine: () => ({ fraction }) }, [eye[0] + distance, eye[1], eye[2]], player);
  assert.equal(flash(100).alpha, 1);
  assert.ok(flash(-100).hold < flash(100).hold);
  assert.ok(flash(900).fade < flash(100).fade);
  assert.equal(flash(1501), null);
  assert.equal(flash(500, 0.6), null);
});

test('smoke waits for rest, persists for late viewers, expires and clears at the next round', () => {
  const { room, a } = liveRoom();
  const launch = () => room.grenades.launch(a, { weapon: 'smokegrenade', eye: eyePosition(a.sim) }, { yaw: 0, pitch: 65 });
  const g = launch();
  steps(room, 95);
  assert.equal(g.smoke, 0);
  for (let i = 0; i < 200 && !g.smoke; i++) room.step();
  assert.ok(g.rest && g.smoke);
  assert.equal(room.grenades.snapshot()[0][6], g.smoke);
  steps(room, SMOKE_LIFE * 1000 / TICK_MS - 1);
  assert.equal(room.grenades.active.size, 1);
  room.step();
  assert.equal(room.grenades.active.size, 0);
  launch();
  room.startRound();
  assert.equal(room.grenades.active.size, 0);
});

test('shield is CT-only at purchase and replaces primary weapons and secondary attacks', () => {
  const { room, a, b } = liveRoom();
  a.money = b.money = 10000;
  room.buy(a, 'shield');
  assert.equal(a.money, 10000);
  room.buy(b, 'shield');
  room.buy(b, 'm4a1');
  assert.equal(b.money, 7800);
  const { s, run } = simAt(room, b, 'usp');
  assert.equal(run(BTN.ATTACK2)[0].type, 'shield');
  assert.ok(!shieldActive(s));
  assert.equal(fires(run(BTN.ATTACK, 40)).length, 0);
  assert.ok(shieldActive(unpackSimState(packSimState(s))));
  assert.equal(s.silEnd, 0);
  run(BTN.ATTACK2);
  run(0, 28);
  assert.equal(fires(run(BTN.ATTACK)).length, 1);
  assert.equal(run(BTN.DROP)[0].item.id, 'shield');
  assert.equal(s.weapon, 'usp');
});

test('shield intercepts frontal shots using the historical pose, not the current angle', () => {
  const { room, a, b } = liveRoom();
  const base = room.world.spawns[1][0].origin;
  a.sim.origin = [base[0], base[1], 273.03];
  b.sim.origin = [base[0] + 250, base[1] - 60, 273.03];
  const yaw = aimAt(b.sim.origin, a.sim.origin).yaw;
  giveWeapon(b.sim, 'shield');
  b.sim.deployEnd = 0;
  cmd(room, b, { buttons: BTN.ATTACK2, yaw });
  for (let i = 0; i < 34; i++) cmd(room, b, { yaw });
  steps(room, 3);
  const seen = room.time;
  cmd(room, b, { yaw: yaw + 180 });
  steps(room, 5);
  const eye = eyePosition(a.sim);
  const delta = b.sim.origin.map((v, i) => v - eye[i]);
  const shot = { weapon: 'glock', eye, dir: delta.map(v => v / Math.hypot(...delta)) };
  room.handleFire(a, shot, seen);
  assert.equal(b.health, 100);
  assert.ok(room.events.some(e => e.e === 'block'));
  room.handleFire(a, shot, room.time);
  assert.ok(b.health < 100);
  const plate = { origin: [0, 0, 0], yaw: 0, guarded: true, ducked: false };
  assert.equal(shieldHit([50, 0, -26], [-1, 0, 0], plate, 80), null);
  assert.equal(shieldHit([50, 0, 4], [-1, 0, 0], plate, 20), null);
  assert.ok(shieldHit([50, 0, -15], [-1, 0, 0], { ...plate, ducked: true }, 80));
});

test('values of the wrong type in a message are ignored', () => {
  const { room, a } = liveRoom();
  const evil = JSON.parse('{"toString":1,"valueOf":1}'); // String() and Number() throw on it
  assert.equal(room.addPlayer(fakeWs(), evil).name, 'Joueur');
  room.onMessage(a, { t: 'chat', m: evil });
  const before = a.lastSeq;
  for (let i = 0; i < 6; i++) {
    const c = [before + 1, 0, 0, 0, 0, 0];
    c[i] = evil;
    room.onMessage(a, { t: 'c', c: [c] });
  }
  assert.equal(a.lastSeq, before);
});

test('the bomb dropped against a wall stays within reach', () => {
  const { room, a } = liveRoom();
  let walls = 0;
  for (const sp of room.world.spawns[TEAM.T]) {
    for (let yaw = 0; yaw < 360; yaw += 30) {
      // walk up to whatever is there
      const y = (yaw * Math.PI) / 180, from = [sp.origin[0], sp.origin[1], sp.origin[2] + 1];
      const tr = room.world.playerTrace(from, [from[0] + Math.cos(y) * 2000, from[1] + Math.sin(y) * 2000, from[2]], 0);
      if (tr.fraction === 1 || tr.startsolid) continue;
      walls++;
      a.sim = newSimState();
      a.sim.origin = [...tr.endpos];
      giveWeapon(a.sim, 'c4');
      a.sim.weapon = 'c4';
      room.bomb = { state: 'carried', carrier: a.id };
      cmd(room, a, { buttons: BTN.DROP, yaw });
      assert.equal(room.bomb.state, 'dropped');
      room.updateItems();
      assert.equal(room.bomb.state, 'dropped', 'not picked up again at once');
      const eye = [a.sim.origin[0], a.sim.origin[1], a.sim.origin[2] + 16];
      assert.equal(room.world.traceLine(eye, [room.bomb.pos[0], room.bomb.pos[1], eye[2]]).fraction, 1, `behind a wall: ${tr.endpos} yaw ${yaw}`);
    }
  }
  assert.ok(walls > 20);
});

test('a cooldown stays with its weapon: it neither blocks the next one nor goes away by switching', () => {
  const world = new World(map);
  const s = newSimState();
  s.origin = [...world.spawns[1][0].origin];
  s.time = 10;
  giveWeapon(s, 'usp'); giveWeapon(s, 'awp');
  deploy(s, 'awp');
  let seq = 0;
  const run = (n, c = {}) => {
    const evs = [];
    for (let i = 0; i < n; i++) evs.push(...simulateCmd(s, { seq: ++seq, buttons: 0, pitch: 0, yaw: 0, slot: 0, ...c }, { world, boxes: [], frozen: false, seed: 1 }));
    return evs;
  };
  const ticks = (sec) => Math.ceil(sec / TICK_DT) + 1;
  const until = (type, c, max = 400) => { for (let i = 1; i <= max; i++) if (run(1, c).some((e) => e.type === type)) return i * TICK_DT; return Infinity; };
  run(ticks(WEAPONS.awp.deploy));

  // the pistol fires as soon as it is drawn after an AWP shot
  const shotAt = s.time;
  assert.ok(run(1, { buttons: BTN.ATTACK }).some((e) => e.type === 'fire'));
  run(1, { slot: 2 });
  run(ticks(WEAPONS.usp.deploy));
  assert.ok(run(1, { buttons: BTN.ATTACK }).some((e) => e.type === 'fire'), 'USP ready');
  assert.ok(s.time - shotAt < WEAPONS.awp.cycle);

  // switching away and back does not shorten the bolt cycle
  run(1, { slot: 1 });
  run(ticks(2));
  assert.ok(run(1, { buttons: BTN.ATTACK }).some((e) => e.type === 'fire'));
  const second = s.time;
  run(1, { slot: 3 }); run(1, { slot: 1 });
  let on = 0;
  while (!run(1, { buttons: on++ % 2 ? BTN.ATTACK : 0 }).some((e) => e.type === 'fire')) assert.ok(on < 400);
  assert.ok(s.time - second >= WEAPONS.awp.cycle, 'AWP cycle kept');

  // leaving while screwing the silencer: the knife is usable, and the silencer is not on
  run(1, { slot: 2 }); run(ticks(1));
  assert.ok(run(1, { buttons: BTN.ATTACK2 }).some((e) => e.type === 'silencer'));
  run(1, { slot: 3 });
  assert.ok(until('knife', { buttons: BTN.ATTACK }) <= WEAPONS.knife.deploy + 2 * TICK_DT, 'knife ready');
  assert.ok(!s.slots[2].sil);
});

test('buying a pistol while screwing the silencer of the rifle cancels the silencer and its delay', () => {
  const { room, a } = liveRoom();
  a.money = 16000;
  giveWeapon(a.sim, 'm4a1'); deploy(a.sim, 'm4a1');
  for (let i = 0; i < 80; i++) { cmd(room, a); room.step(); }
  cmd(room, a, { buttons: BTN.ATTACK2 });
  assert.ok(a.sim.silEnd > a.sim.time);
  room.buy(a, 'deagle');
  assert.equal(a.sim.weapon, 'deagle');
  assert.ok(!a.sim.slots[1].sil && !a.sim.slots[1].na);
  assert.ok(a.sim.nextAttack <= a.sim.time);
});

test('a weapon kept into the next round fires at once', () => {
  const { room, a } = liveRoom();
  giveWeapon(a.sim, 'awp');
  a.sim.slots[1].na = a.sim.time + 100;
  room.startRound();
  assert.equal(a.sim.weapon, 'awp');
  assert.ok(a.sim.nextAttack <= a.sim.time);
});

test('the scoreboard shows the bomb carrier to terrorists only', () => {
  const { room, a, b } = liveRoom();
  room.rosterDirty = true;
  a.ws.msgs = []; b.ws.msgs = [];
  steps(room, 2);
  const carriers = (p) => JSON.parse(p.ws.msgs.find((m) => m.startsWith('{"t":"r"'))).l.filter((r) => r[7]).length;
  assert.equal(carriers(a), 1);
  assert.equal(carriers(b), 0);
});

test('with an intact vest, the helmet alone is paid for', () => {
  const { room, a } = liveRoom();
  a.armor = 100; a.money = 400;
  room.buy(a, 'vesthelm');
  assert.equal(a.helmet, true);
  assert.equal(a.money, 400 - equipPrice('vesthelm', 100));
  assert.equal(equipPrice('vesthelm', 100), 350);
  assert.equal(equipPrice('vesthelm', 99), 1000);
});

test('the shooter is told of a hit on an enemy, and whether it killed', () => {
  const { room, a, b } = liveRoom();
  const sent = [];
  room.sendPrivate = (p, ev) => { if (p === a && ev.e === 'dealt') sent.push(ev); };
  b.armor = 0;
  room.applyDamage(b, a, 40, 'ak47', 2, a.sim.origin, 0.775);
  room.applyDamage(b, a, 90, 'ak47', 1, a.sim.origin, 0.775);
  assert.deepEqual(sent.map((e) => [e.v, e.hs, e.k]), [[b.id, 0, 0], [b.id, 1, 1]]);
});

test('the crosshair shows the spread of the next bullet, without changing it', () => {
  for (const weapon of ['glock', 'usp', 'deagle', 'mp5', 'ak47', 'm4a1', 'awp']) {
    const { room, a } = liveRoom();
    giveWeapon(a.sim, weapon); deploy(a.sim, weapon);
    a.sim.nextAttack = a.sim.deployEnd = 0;
    let shots = 0;
    for (let i = 0; i < 120; i++) {
      // the trigger is released from time to time for the guns that are not automatic
      const c = { seq: i + 1, pitch: 0, yaw: 0, buttons: (i % 20 < 14 ? BTN.ATTACK : 0) | (i > 60 ? BTN.LEFT : 0), slot: 0, rt: 0 };
      const probe = cloneSimState(a.sim);
      assert.equal(currentSpread(a.sim), currentSpread(probe));
      assert.deepEqual(packSimState(a.sim), packSimState(probe), weapon + ': the state is untouched');
      // the shot is computed after the movement of the same command
      const moved = cloneSimState(a.sim);
      const evs = simulateCmd(a.sim, c, { world: room.world, seed: 1 });
      const fire = evs.find((e) => e.type === 'fire');
      if (!fire) continue;
      shots++;
      simulateCmd(moved, { ...c, buttons: c.buttons & ~BTN.ATTACK }, { world: room.world, seed: 1 });
      moved.shotsFired = a.sim.shotsFired - 1;
      if (i % 20 < 14 && moved.zoom === a.sim.zoom) assert.ok(Math.abs(currentSpread(moved) - fire.spread) < 0.02, `${weapon}: ${currentSpread(moved)} / ${fire.spread}`);
    }
    assert.ok(shots > 1, weapon + ' fired');
  }
});

test('the camera climbs stairs smoothly and comes back to the eye', () => {
  const cam = new StepSmoother();
  let z = 0, last = 0, jump = 0;
  for (let i = 0; i < 200; i++) {
    const rise = i < 64 && i % 7 % 4 === 0 ? 8.5 : 0; // 18 steps at running speed
    z += rise;
    cam.tick(rise, true);
    jump = Math.max(jump, Math.abs(z + cam.offset - last));
    assert.ok(Math.abs(cam.offset) <= 10, 'near the real eye, bullets leave from there');
    last = z + cam.offset;
  }
  assert.ok(jump < 4, `largest move in a tick: ${jump}`);
  assert.equal(cam.offset, 0);
});

test('landing lowers the camera for a moment, more after a high fall', () => {
  const depth = (speed) => {
    const dip = new LandingDip();
    dip.land(speed);
    let low = 0;
    for (let t = 0; t < 1; t += 1 / 60) low = Math.min(low, dip.update(1 / 60));
    assert.ok(Math.abs(dip.update(1 / 60)) < 0.01, 'over after a second');
    return Math.abs(low);
  };
  assert.equal(depth(100), 0);
  assert.ok(depth(270) > 1.5 && depth(270) < 3);
  assert.ok(depth(1000) > depth(270) && depth(1000) <= 6);
});

test('the published weapon library covers the playable inventory, including hands and action sequences', () => {
  const data = gunzipSync(fs.readFileSync(path.join(ROOT, 'models/weapons.bin.gz')));
  const pack = JSON.parse(data.toString('utf8', 4, data.readUInt32LE(0)));
  assert.equal(pack.version, 1);
  for (const [id, def] of Object.entries(WEAPONS)) {
    if (id === 'shield') continue; // the custom shield is paired with the current sidearm
    const model = pack.models[id];
    for (const kind of ['v', 'p', 'w']) assert.ok(model?.[kind]?.indices[1] > 0, kind + '_' + id);
    const { groups, clips } = model.v;
    for (const texture of ['view_glove.bmp', 'view_skin.bmp', 'view_finger.bmp']) {
      assert.ok(groups.some(g => g.name === texture && pack.textures[g.texture]), id + ' ' + texture);
    }
    const names = clips.map(c => c.name);
    const actions = id === 'c4' ? ['pressbutton'] : id === 'knife' ? ['stab', 'midslash']
      : def.kind === 'grenade' ? ['pullpin', 'throw']
      : def.kind === 'shotgun' ? ['shoot', 'start_reload', 'insert', 'after_reload']
      : ['shoot', 'reload'];
    if (def.silencer) actions.push('add_silencer', 'detach_silencer');
    for (const action of actions) assert.ok(names.some(name => name.startsWith(action)), id + ' ' + action);
  }
});
