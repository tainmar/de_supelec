// Touch helpers: stick, auto-fire and aim assist (shared/touch-assist.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMap } from '../shared/mapdata.js';
import { World } from '../shared/collision.js';
import { BTN, TICK_DT, WEAPONS } from '../shared/constants.js';
import { newSimState, simulateCmd, giveWeapon, deploy, currentItem } from '../shared/sim.js';
import {
  AutoFire, assistStep, assistTarget, glassPanes, lookGain, nextShot, readStick, repeatTrigger, targetOnRay,
} from '../shared/touch-assist.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const world = new World(parseMap(fs.readFileSync(path.join(ROOT, 'maps', 'de_supelec.dsm'))));
const glass = glassPanes(world);
const ctx = { world, boxes: [], frozen: false, seed: 1234 };
const DEG = Math.PI / 180;

// A shooter standing on the floor and a point `dist` units away in the open, both at the same height.
function openGround(dist) {
  for (const team of [1, 2]) for (const sp of world.spawns[team]) {
    const o = world.playerTrace([sp.origin[0], sp.origin[1], sp.origin[2] + 1], [sp.origin[0], sp.origin[1], sp.origin[2] - 200], 0).endpos;
    for (let yaw = 0; yaw < 360; yaw += 5) {
      const to = [o[0] + Math.cos(yaw * DEG) * dist, o[1] + Math.sin(yaw * DEG) * dist, o[2]];
      const tr = world.playerTrace(o, to, 0);
      if (tr.fraction === 1 && !tr.startsolid) return { from: o, to, yaw };
    }
  }
  throw new Error('no open ground of ' + dist);
}

function shooter(origin, weapon) {
  const s = newSimState();
  s.origin = [...origin];
  if (weapon !== 'knife') giveWeapon(s, weapon);
  deploy(s, weapon);
  s.deployEnd = 0;
  for (let i = 0; i < 10; i++) simulateCmd(s, { seq: i + 1, buttons: 0, pitch: 0, yaw: 0, slot: 0 }, ctx);
  return s;
}

// Runs the auto-fire loop exactly like the client does. Returns the times (s) of the shots.
function run(s, { yaw, pitch = 0, players, seconds, buttons = 0 }) {
  const af = new AutoFire(), shots = [];
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) {
    const n = nextShot(s, pitch, yaw);
    const pull = af.update(s, targetOnRay(world, glass, n.eye, n.dir, players));
    const evs = simulateCmd(s, { seq: 100 + i, buttons: buttons | (pull ? BTN.ATTACK : 0), pitch, yaw, slot: 0 }, ctx);
    for (const e of evs) if (e.type === 'fire' || e.type === 'knife') shots.push((i + 1) * TICK_DT);
  }
  return shots;
}
const enemy = (pos, extra = {}) => ({ id: 2, pos, ducked: false, enemy: true, ...extra });

test('stick: eight directions, small push walks, boundary does not flicker', () => {
  assert.equal(readStick(3, -3).buttons, 0, 'dead zone');
  assert.equal(readStick(0, -50).buttons, BTN.FORWARD);
  assert.equal(readStick(0, 50).buttons, BTN.BACK);
  assert.equal(readStick(-50, 0).buttons, BTN.LEFT);
  assert.equal(readStick(35, -35).buttons, BTN.FORWARD | BTN.RIGHT);
  assert.equal(readStick(0, -20).buttons, BTN.FORWARD | BTN.WALK);
  const at = (deg, prev) => readStick(Math.cos(deg * DEG) * 50, -Math.sin(deg * DEG) * 50, prev).sector;
  assert.equal(at(69, -1), 2);
  assert.equal(at(65, -1), 1);
  assert.equal(at(65, 2), 2, 'keeps the current direction just past the edge');
  assert.equal(at(55, 2), 1, 'but not further');
  assert.equal(at(-178, 4), 4, 'wraps around');
  assert.equal(lookGain(0), 1);
  assert.equal(lookGain(10), 2);
});

test('auto-fire: shoots an enemy under the crosshair after a reaction delay, never beside one', () => {
  const g = openGround(300);
  const shots = run(shooter(g.from, 'ak47'), { yaw: g.yaw, players: [enemy(g.to)], seconds: 1 });
  assert.ok(shots.length >= 4, 'keeps firing: ' + shots.length);
  assert.ok(shots[0] >= 0.12 && shots[0] < 0.2, 'reaction delay: ' + shots[0]);
  assert.equal(run(shooter(g.from, 'ak47'), { yaw: g.yaw + 8, players: [enemy(g.to)], seconds: 1 }).length, 0);
  assert.equal(run(shooter(g.from, 'ak47'), { yaw: g.yaw, players: [], seconds: 1 }).length, 0);
});

test('auto-fire: holds fire on teammates, and on an enemy behind a teammate or a wall', () => {
  const g = openGround(300);
  const mid = [(g.from[0] + g.to[0]) / 2, (g.from[1] + g.to[1]) / 2, g.to[2]];
  const fire = (players, yaw = g.yaw) => run(shooter(g.from, 'ak47'), { yaw, players, seconds: 0.6 }).length;
  assert.equal(fire([enemy(g.to, { enemy: false })]), 0, 'teammate');
  assert.equal(fire([enemy(g.to), enemy(mid, { id: 3, enemy: false })]), 0, 'teammate in the way');
  // someone standing behind the first wall met in some direction
  const s = shooter(g.from, 'ak47');
  const eye = [s.origin[0], s.origin[1], s.origin[2] + s.viewOfs];
  let tested = 0;
  for (let yaw = 0; yaw < 360; yaw += 15) {
    const d = [Math.cos(yaw * DEG), Math.sin(yaw * DEG)];
    const wall = world.traceLine(eye, [eye[0] + d[0] * 2000, eye[1] + d[1] * 2000, eye[2]], glass);
    if (wall.fraction === 1) continue;
    const r = wall.fraction * 2000 + 40;
    tested++;
    assert.equal(fire([enemy([eye[0] + d[0] * r, eye[1] + d[1] * r, g.from[2]])], yaw), 0, 'behind a wall, yaw ' + yaw);
  }
  assert.ok(tested > 10);
});

test('auto-fire: sees through windows (bullets break them) but not through unbreakable ones', () => {
  assert.ok(glass.size > 50, glass.size + ' windows');
  for (const i of glass) assert.ok(world.brushEnts[i].breakable && world.brushEnts[i].rendermode === 2);
  let through = 0;
  for (const i of glass) {
    const b = world.brushEnts[i];
    const c = [0, 1, 2].map((k) => (b.mins[k] + b.maxs[k]) / 2);
    const axis = b.maxs[0] - b.mins[0] < b.maxs[1] - b.mins[1] ? 0 : 1;
    const eye = [...c], to = [...c];
    eye[axis] -= 40; to[axis] += 40;
    if (world.traceLine(eye, to, glass).fraction < 1 || world.traceLine(eye, to).fraction === 1) continue;
    const dir = [0, 0, 0]; dir[axis] = 1;
    assert.ok(targetOnRay(world, glass, eye, dir, [enemy([to[0], to[1], to[2] - 10])]));
    through++;
  }
  assert.ok(through > 20, through + ' windows tested');
});

test('auto-fire: bursts at range, one click per shot with pistols, AWP only when scoped and still', () => {
  const far = openGround(700);
  const s = shooter(far.from, 'mp5'); // little recoil: only the burst limit stops it
  const shots = run(s, { yaw: far.yaw, players: [enemy(far.to)], seconds: 1.5 });
  const pause = shots.findIndex((t, i) => i > 0 && t - shots[i - 1] > 0.3);
  assert.equal(pause, 5, 'five-round bursts: ' + shots.map((t) => t.toFixed(2)));

  const near = openGround(280);
  for (const id of ['glock', 'usp', 'deagle']) {
    const gun = shooter(near.from, id);
    const start = gun.accuracy;
    const p = run(gun, { yaw: near.yaw, players: [enemy(near.to)], seconds: 2 });
    assert.ok(p.length >= 4, id + ' repeats: ' + p.length);
    assert.ok(gun.accuracy >= start - 0.01, id + ' is tapped slowly enough to stay accurate: ' + gun.accuracy);
  }

  let awp = shooter(near.from, 'awp');
  assert.equal(run(awp, { yaw: near.yaw, players: [enemy(near.to)], seconds: 0.5 }).length, 0, 'no unscoped shot at range');
  awp.zoom = 1;
  assert.equal(run(awp, { yaw: near.yaw, players: [enemy(near.to)], seconds: 0.3, buttons: BTN.LEFT }).length, 0, 'not while moving');
  awp = shooter(near.from, 'awp');
  awp.zoom = 1;
  assert.equal(run(awp, { yaw: near.yaw, players: [enemy(near.to)], seconds: 1 }).length, 1, 'scoped and still');
});

test('auto-fire: the further the enemy, the longer the crosshair must stay on them, above all with a sniper rifle', () => {
  // view(t): how far the crosshair is from the enemy, in degrees. others: more enemies, around the same shooter.
  const first = (id, dist, view = () => 0, others = () => [], seconds = 4) => {
    const g = openGround(dist), s = shooter(g.from, id), af = new AutoFire();
    if (WEAPONS[id].kind === 'sniper') s.zoom = 1;
    for (let i = 0; i < seconds / TICK_DT; i++) {
      const yaw = g.yaw + view(i * TICK_DT), n = nextShot(s, 0, yaw);
      const pull = af.update(s, targetOnRay(world, glass, n.eye, n.dir, [enemy(g.to), ...others(g)]));
      const evs = simulateCmd(s, { seq: 100 + i, buttons: pull ? BTN.ATTACK : 0, pitch: 0, yaw, slot: 0 }, ctx);
      if (evs.some((e) => e.type === 'fire')) return (i + 1) * TICK_DT;
    }
    return Infinity;
  };
  for (const id of ['usp', 'ak47', 'awp']) {
    const near = first(id, 250), far = first(id, 900), wanted = id === 'awp' ? 0.5 : 0.35;
    assert.ok(near >= 0.13 && near < 0.16, `${id} answers at once from close: ${near}`);
    assert.ok(far >= wanted && far < wanted + 0.03, `${id} from afar: ${far}`);
    assert.equal(first(id, 900, (t) => 4 * (t - 2)), Infinity, id + ' does not shoot when the crosshair only passes over somebody');
    // a thumb that follows a runner slips off now and then: 0.1 s on them, 0.3 s beside
    assert.ok(first(id, 900, (t) => (t % 0.4 < 0.1 ? 0 : 6)) < 2.2, id + ' still shoots somebody it follows with difficulty');
    // but the time does not add up for ever: a second and a bit beside them, and it starts again
    assert.equal(first(id, 900, (t) => (t % 1.3 < 0.2 ? 0 : 6)), Infinity, id + ' forgets');
  }
});

test('auto-fire: the time spent on somebody does not count for another one far away', () => {
  const g = openGround(900), s = shooter(g.from, 'ak47'), af = new AutoFire(), n = nextShot(s, 0, g.yaw);
  const hit = targetOnRay(world, glass, n.eye, n.dir, [enemy(g.to)]);
  const ticks = (sec) => Math.floor(sec / TICK_DT);
  for (let i = 0; i < ticks(0.33); i++) assert.equal(af.update(s, hit), false);
  for (let i = 0; i < ticks(0.2); i++) assert.equal(af.update(s, { ...hit, id: 3 }), false, 'the second one');
  let waited = 0;
  while (!af.update(s, { ...hit, id: 3 })) assert.ok(++waited < ticks(0.1), 'but not forever');
});

test('auto-fire: knife only within reach, and an empty gun reloads', () => {
  const g = openGround(300);
  const at = (d) => enemy([g.from[0] + Math.cos(g.yaw * DEG) * d, g.from[1] + Math.sin(g.yaw * DEG) * d, g.from[2]]);
  assert.equal(run(shooter(g.from, 'knife'), { yaw: g.yaw, players: [at(100)], seconds: 1 }).length, 0);
  assert.ok(run(shooter(g.from, 'knife'), { yaw: g.yaw, players: [at(45)], seconds: 1 }).length >= 2);
  const s = shooter(g.from, 'ak47');
  currentItem(s).clip = 2;
  run(s, { yaw: g.yaw, players: [enemy(g.to)], seconds: 0.6 });
  assert.ok(s.reloadEnd > 0, 'reloading');
});

test('holding the fire button repeats pistols at their normal rate, not the AWP', () => {
  const g = openGround(300);
  const count = (weapon, seconds) => {
    const s = shooter(g.from, weapon);
    let n = 0;
    for (let i = 0; i < seconds / TICK_DT; i++) {
      const buttons = repeatTrigger(s, BTN.ATTACK);
      n += simulateCmd(s, { seq: 100 + i, buttons, pitch: 0, yaw: g.yaw, slot: 0 }, ctx).filter((e) => e.type === 'fire').length;
    }
    return n;
  };
  const usp = count('usp', 2);
  assert.ok(usp >= 7 && usp <= Math.ceil(2 / WEAPONS.usp.cycle), 'usp shots in 2 s: ' + usp);
  assert.equal(count('awp', 3), 1);
});

test('aim assist: pulls gently toward a visible enemy near the crosshair, and only then', () => {
  const g = openGround(300);
  const s = shooter(g.from, 'ak47');
  const eye = [s.origin[0], s.origin[1], s.origin[2] + s.viewOfs];
  const find = (yaw, players = [enemy(g.to)], pitch = 0) => assistTarget(world, glass, eye, pitch, yaw, players);
  assert.equal(find(g.yaw + 30), null, 'far from the crosshair');
  assert.equal(find(g.yaw + 4, [enemy(g.to, { enemy: false })]), null, 'teammate');
  let yaw = g.yaw + 4;
  const first = assistStep(find(yaw), 1 / 60);
  assert.ok(first.dyaw < 0 && first.dyaw >= -40 / 60, 'turns the right way, at a capped speed: ' + first.dyaw);
  assert.ok(first.drag < 1 && first.drag >= 0.5);
  for (let i = 0; i < 120; i++) yaw += assistStep(find(yaw), 1 / 60).dyaw;
  assert.ok(Math.abs(yaw - g.yaw) < 1.5, 'ends on the body: ' + (yaw - g.yaw));
  assert.equal(assistStep(find(g.yaw), 1 / 60).dyaw, 0, 'does not hold the view once on target');
  // angles wrap around 0/360
  assert.ok(Math.abs(find(((g.yaw + 3) % 360) - 360).dyaw + 3) < 0.01);
});
