// Game logic tests: run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBSP, computeLightmapLayout } from '../shared/bsp.js';
import { World } from '../shared/collision.js';
import { Room } from '../server/room.js';
import { BTN, TEAM, TICK_MS, RULES, WEAPONS } from '../shared/constants.js';
import { newSimState, simulateCmd, cloneSimState, giveWeapon, deploy, packSimState, unpackSimState } from '../shared/sim.js';
import { newPlayerState, playerMove, moveFromButtons } from '../shared/pmove.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bsp = parseBSP(fs.readFileSync(path.join(ROOT, 'maps', 'de_supelec.bsp')));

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
  const room = new Room('TEST1', bsp);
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

test('BSP parses and lightmap layout matches the lighting lump', () => {
  assert.equal(bsp.version, 30);
  assert.equal(bsp.faces.length, 11035);
  const layout = computeLightmapLayout(bsp);
  const lit = bsp.faces.map((f, i) => i).filter((i) => bsp.faces[i].lightofs >= 0 && bsp.faces[i].styles[0] !== 255);
  assert.equal(lit.filter((i) => !layout[i]).length, 0, 'every lit face gets a lightmap');
  // sizes now match the stored gaps for every face but the last one
  const sorted = [...lit].sort((x, y) => bsp.faces[x].lightofs - bsp.faces[y].lightofs);
  let bad = 0;
  for (let k = 0; k < sorted.length - 1; k++) {
    const info = layout[sorted[k]];
    if (bsp.faces[sorted[k + 1]].lightofs - bsp.faces[sorted[k]].lightofs !== info.width * info.height * 3) bad++;
  }
  assert.equal(bad, 0);
});

test('every spawn point drops onto solid ground and is not stuck', () => {
  const w = new World(bsp);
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
  const w = new World(bsp);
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

test('jumping reaches ~45 units and lands', () => {
  const w = new World(bsp);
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

test('freeze time blocks movement, live allows it', () => {
  const room = new Room('TEST2', bsp);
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
  for (let i = 0; i < 64; i++) { cmd(room, a, { buttons: BTN.FORWARD, yaw: 270 }); room.step(); }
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

test('friendly fire is off and armor absorbs damage', () => {
  const room = new Room('TEST3', bsp);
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
  const site = room.world.bombTargets[0];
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
  giveWeapon(a.sim, 'deagle'); deploy(a.sim, 'deagle'); a.sim.deployEnd = 0;
  steps(room, 8);
  const seenAt = room.time;
  const seenPos = [...b.sim.origin];
  // Bob moves 60 units sideways over the next 150 ms
  for (let i = 0; i < 10; i++) { b.sim.origin[1] += 6; room.step(); }
  const eye = [a.sim.origin[0], a.sim.origin[1], a.sim.origin[2] + a.sim.viewOfs];
  const { yaw, pitch } = aimAt(eye, [seenPos[0], seenPos[1], seenPos[2] + 10]);
  const hp = b.health;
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
