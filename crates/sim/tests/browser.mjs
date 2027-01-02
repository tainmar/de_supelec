// What the code of the browser (shared/) computes, one JSON line at a time, for parity.rs to compare with the Rust code.
import fs from 'node:fs';
import * as C from '../../../shared/constants.js';
import { MAPS, DEFAULT_MAP } from '../../../shared/maps.js';
import { ACTS, CAMPUS, EAT_MS, GATES, LOOKS, PIZZA_REACH, TALK_REACH, findBenches } from '../../../shared/campus.js';
import { OUTLINES, PLACES } from '../../../shared/places.js';
import { LIFT, newSet, stepSet } from '../../../shared/benchpress.js';
import { POUR_MS } from '../../../shared/cafeteria.js';
import { DIST_EPSILON, World } from '../../../shared/collision.js';
import { Doors } from '../../../shared/doors.js';
import { playerBox, rayPlayer } from '../../../shared/hitzones.js';
import { parseMap } from '../../../shared/mapdata.js';
import { bestWeapon, deploy, giveWeapon, newSimState, packSimState, simulateCmd } from '../../../shared/sim.js';

const { BTN, WEAPON_IDS, WEAPONS } = C;
let out = '';
const say = (line) => { out += JSON.stringify(line) + '\n'; };

let seed = 20101;
const rnd = (a = 0, b = 1) => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a); };
const int = (n) => Math.floor(rnd(0, n));
const pick = (list) => list[int(list.length)];

say({
  TICK_RATE: C.TICK_RATE, SNAPSHOT_EVERY: C.SNAPSHOT_EVERY, MAX_UNLAG_MS: C.MAX_UNLAG_MS, CLOSE_IDLE: C.CLOSE_IDLE, SMOKE_LIFE: C.SMOKE_LIFE,
  VIEW: [C.VIEW_STAND, C.VIEW_DUCK], HULLS: [C.PLAYER_MINS, C.PLAYER_MAXS], HITGROUP_MULT: C.HITGROUP_MULT, DIST_EPSILON, POUR_MS, TALK_REACH, PIZZA_REACH, EAT_MS,
  BTN, MOVE: C.MOVE, RULES: C.RULES, EQUIPMENT_FLAGS: C.EQUIPMENT_FLAGS, SHIELD: C.SHIELD,
  THROW: [C.THROW_WINDUP, C.THROW_RECOVERY, C.SHIELD_TIME],
  PRICES: [C.EQUIP.vest.price, C.EQUIP.defuser.price, C.equipPrice('vesthelm', 99), C.equipPrice('vesthelm', 100)],
  WEAPONS: Object.values(WEAPONS).map((w) => [w.id, w.slot, w.price, w.clip ?? 0, w.reserve ?? 0, w.dmg ?? 0, w.range ?? 0, w.pen ?? 0, w.cycle ?? 0, !!w.auto,
    w.reload ?? 0, w.speed, w.scopedSpeed ?? 0, w.deploy ?? 0.75, w.team ?? 0, w.pellets ?? 0, w.limit ?? 0, !!w.optic, !!w.suppressed,
    w.burst && [w.burst.cycle, w.burst.count, w.burst.gap, w.burst.dmg, w.burst.range, w.burst.spread], w.silencer && [w.silencer.dmg, w.silencer.range, w.silencer.time]].map((v) => v ?? null)),
  MAPS: Object.entries(MAPS).map(([id, m]) => [id, m.file, !!m.stroll]), DEFAULT_MAP,
  LIFT, CAMPUS, LOOKS: LOOKS.map(([name]) => name), ACTS, PLACES: PLACES.map(([name, x0, y0, x1, y1, low = -1e9, high = 1e9]) => [name, x0, y0, x1, y1, low, high]),
  OUTLINES: Object.entries(OUTLINES), GATES: Object.entries(GATES).flatMap(([map, gates]) => gates.map((g) => [map, g.to, ...g.at, g.yaw, g.look])),
});

// An event, reduced to what the server uses of it.
const event = (e) => ({
  land: () => [e.vel], drop: () => [e.item.id], throw: () => [e.weapon, ...e.eye], reload: () => [e.weapon], plant: () => e.origin,
  knife: () => [e.kind === 'stab' ? 1 : 0, ...e.eye, ...e.dir],
  fire: () => [e.weapon, ...e.eye, ...e.dir, e.spread, e.dmg, e.range, e.sil ? 1 : 0, ...(e.pellets ?? []).flat()],
  pin: () => [], shield: () => [], dry: () => [], silencer: () => [], plantStart: () => [],
})[e.type]?.();

for (const id of Object.keys(MAPS)) {
  const map = parseMap(fs.readFileSync(new URL(`../../../maps/${MAPS[id].file}.dsm`, import.meta.url)));
  const world = new World(map), doors = new Doors(world);
  const [lo, hi] = [world.spawns[1], world.spawns[2]].flat().map((s) => s.origin).reduce(([a, b], o) => [a.map((v, k) => Math.min(v, o[k] - 1500)), b.map((v, k) => Math.max(v, o[k] + 1500))], [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]);
  // somewhere one can stand
  const spot = (inside = () => true) => {
    for (;;) {
      const o = lo.map((v, k) => rnd(v, hi[k])), t = world.playerTrace(o, [o[0], o[1], o[2] - 600], 0);
      if (!t.startsolid && t.fraction < 1 && t.normal[2] > 0.7 && inside(t.endpos)) return t.endpos;
    }
  };
  const near = (o, r) => o.map((v, k) => v + rnd(-r, r) * (k === 2 ? 0.3 : 1));

  for (let i = 0; i < 25; i++) {
    const unarmed = !!MAPS[id].stroll && i % 2 === 0, plants = !MAPS[id].stroll && i % 5 === 0;
    const start = i % 5 === 1 ? [...pick(world.spawns[1]).origin] : spot(plants ? (o) => !!world.inBombTarget(o) : undefined);
    const guns = plants ? ['c4'] : [pick(WEAPON_IDS), pick(WEAPON_IDS), 'usp'].filter((w) => w !== 'c4' && w !== 'knife');
    const box = near(start, 90), bomb = i % 5 === 2 ? start : null, shotSeed = int(1e9);
    const s = newSimState();
    s.origin = [...start]; s.time = 10;
    for (const g of guns) giveWeapon(s, g);
    const hand = plants || WEAPONS[guns[0]].slot === 4 ? guns[0] : bestWeapon(s);
    deploy(s, hand);
    const boxes = [{ id: 7, ...playerBox(box, false) }];
    const ctx = { world, boxes, frozen: false, unarmed, seed: shotSeed, inBombTarget: (o) => !!world.inBombTarget(o), bomb };
    say({ map: id, start, guns, hand, box, bomb, unarmed, seed: shotSeed });
    let buttons = 0, yaw = rnd(0, 360), pitch = rnd(-20, 30), turn = 0;
    for (let seq = 1; seq <= 240; seq++) {
      if (rnd() < 0.12) buttons ^= pick([BTN.FORWARD, BTN.FORWARD, BTN.LEFT, BTN.RIGHT, BTN.BACK, BTN.JUMP, BTN.DUCK, BTN.WALK, BTN.SPRINT, BTN.ATTACK, BTN.ATTACK, BTN.ATTACK2, BTN.RELOAD, BTN.USE]);
      if (plants) buttons = seq < 215 ? BTN.ATTACK : 0;
      if (rnd() < 0.05) turn = rnd(-4, 4);
      if (!bomb) { yaw = (yaw + turn + 360) % 360; pitch = Math.max(-89, Math.min(89, pitch + turn / 4)); }
      else { buttons = seq > 20 ? BTN.USE : 0; pitch = 85; }
      const c = { seq, buttons: buttons | (rnd() < 0.004 ? BTN.DROP : 0), yaw, pitch, slot: !plants && rnd() < 0.01 ? 1 + int(4) : 0 };
      const events = simulateCmd(s, c, ctx).map((e) => [e.type, event(e)]).filter(([, v]) => v);
      say({ c: [c.seq, c.buttons, c.pitch, c.yaw, c.slot], s: packSimState(s), e: events });
    }
  }

  if (id === 'campus') {
    say({ benches: findBenches(map.entities).map((b) => b.at) });
    for (let i = 0; i < 40; i++) {
      const s = newSet(), pushes = [], steps = [];
      while (!s.over) {
        if (rnd() < 0.03) { s.push = !s.push; pushes.push(s.ticks); }
        stepSet(s);
        steps.push([s.h, s.v, s.energy, s.reps, +s.low, s.still]);
      }
      say({ pushes, steps });
    }
  }

  // Down the stairs of the RU, at each speed: without a weapon the feet follow the steps, with one the player falls from each to the next.
  if (id === 'campus') for (const speed of [0, BTN.WALK, BTN.SPRINT]) for (const unarmed of [true, false]) {
    const s = newSimState(), start = [610, -1100, 274], box = [610, 0, 54];
    s.origin = [...start]; s.time = 10;
    giveWeapon(s, 'usp'); deploy(s, 'usp');
    say({ map: id, start, guns: ['usp'], hand: 'usp', box, bomb: null, unarmed, seed: 1 });
    for (let seq = 1; seq <= 240; seq++) {
      const c = { seq, buttons: BTN.FORWARD | speed, yaw: 90, pitch: 10, slot: 0 };
      const events = simulateCmd(s, c, { world, boxes: [{ id: 7, ...playerBox(box, false) }], frozen: false, unarmed, seed: 1, inBombTarget: (o) => !!world.inBombTarget(o), bomb: null });
      say({ c: [c.seq, c.buttons, c.pitch, c.yaw, c.slot], s: packSimState(s), e: events.map((e) => [e.type, event(e)]).filter(([, v]) => v) });
    }
  }

  const trace = (t) => [t.fraction, +t.startsolid, ...t.endpos, ...t.normal, t.ent, +!!t.sky];
  for (let i = 0; i < 1500; i++) {
    const from = spot(), to = near(from, pick([5, 60, 800])), hull = int(2), body = near(from, 60), d = to.map((v, k) => v - from[k]), n = Math.hypot(...d);
    const hit = rayPlayer(from, d.map((v) => v / n), body, !!hull, 200);
    say({ map: id, from, to, hull, body, move: trace(world.playerTrace(from, to, hull)), shot: trace(world.traceLine(from, to)), at: world.pointContents(to),
      site: !!world.inBombTarget(from), buy: [1, 2].map((t) => !!world.inBuyZone(t, from)), hit: hit && [hit.t, hit.group] });
  }

  for (let i = 0; i < 300 && doors.all.size; i++) {
    const state = Object.fromEntries([...doors.all.keys()].filter(() => rnd() < 0.6).map((n) => [n, { open: rnd() < 0.5, at: int(600) }]));
    doors.state = state; doors.move(600);
    const looks = [...doors.all.values()].map((d) => { // somebody by each door, who looks at it or beside it
      const o = [rnd(d.min[0] - 90, d.max[0] + 90), rnd(d.min[1] - 90, d.max[1] + 90), d.min[2] + 37], view = { pitch: rnd(-20, 40), yaw: Math.atan2((d.min[1] + d.max[1]) / 2 - o[1], (d.min[0] + d.max[0]) / 2 - o[0]) * 180 / Math.PI + rnd(-60, 60) };
      return [o[0], o[1], o[2] + 28, view.pitch, view.yaw, doors.facing({ origin: o, viewOfs: 28 }, view)?.name ?? null];
    });
    say({ map: id, doors: state, now: 600, looks, leaves: [...doors.all.values()].flatMap((d) => d.leaves.map((l) => [l.index, l.angle, +l.moving, ...l.mins, ...l.maxs])) });
  }
}
process.stdout.write(out);
