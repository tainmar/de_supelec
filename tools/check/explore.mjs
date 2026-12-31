// Bots that wander over a map with the game's own movement, without a server nor a picture, looking for where a player gets
// caught, falls out of the world, or gets in and cannot get out.
//   node tools/check/explore.mjs [campus] [--bots 8] [--minutes 5] [--seed 1]
// First, every place where one can stand (as in test/map-tools.mjs) and where one can go from each: what has no way back
// is a trap, once bots have tried to get out of it. Then the bots walk, run, jump and crouch from anywhere.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { parseMap } from '../../shared/mapdata.js';
import { MAPS } from '../../shared/maps.js';
import { World } from '../../shared/collision.js';
import { Doors } from '../../shared/doors.js';
import { Cafeteria } from '../../shared/cafeteria.js';
import { PLACES, RENNES, placeAt } from '../../shared/places.js';
import { BTN, PLAYER_MINS } from '../../shared/constants.js';
import { mulberry32, newSimState, cloneSimState, simulateCmd } from '../../shared/sim.js';

// Trouble already known, and not repaired yet: told, but not counted. Take a line out when it is repaired.
const KNOWN = JSON.parse(fs.readFileSync(new URL('./known.json', import.meta.url), 'utf8'));
const known = (map, { kind, at: [x, y] }) => KNOWN.find((k) => k.map === map && k.kind === kind && x > k.x[0] && x < k.x[1] && y > k.y[0] && y < k.y[1]);
const G = 48; // between two places looked at
const TRIES = 60; // what a bot does to get out before a place is called a trap

// id: a map of the game, or the bytes of another one (for the tests)
function open(id) {
  const bytes = typeof id === 'string' ? fs.readFileSync(new URL(`../../maps/${MAPS[id].file}.dsm`, import.meta.url)) : id;
  const map = parseMap(bytes), world = new World(map);
  new Cafeteria(world);
  const doors = new Doors(world);
  for (const name of doors.all.keys()) doors.state[name] = { open: true, at: -1e9 };
  doors.move(0);
  return { world, ctx: { world, boxes: [], unarmed: !MAPS[id] || !!MAPS[id].stroll, seed: 1 }, bounds: map.models[0] };
}

// Everywhere one can stand from these places, a step at a time, and where one can go from each. Drops only go one way.
// Nobody looks further than a place already known to be fine. On a slope too steep to stand on, one only slides down: small
// steps would climb it otherwise, each as high as a jump.
function flood(world, step, starts, fine = () => false) {
  const seen = new Map(), at = [], ways = [], steep = [];
  const add = (x, y, z) => {
    const t = world.playerTrace([x, y, z], [x, y, z - 600], 0);
    if (t.startsolid || t.fraction === 1) return -1;
    const k = key([x, y, t.endpos[2]]);
    if (!seen.has(k)) { seen.set(k, at.length); at.push([x, y, t.endpos[2]]); ways.push([]); steep.push(t.normal[2] < 0.7); }
    return seen.get(k);
  };
  const first = starts.map((o) => add(...o)).filter((i) => i >= 0);
  for (let i = 0; i < at.length; i++) {
    const [x, y, z] = at[i];
    if (fine(at[i])) continue;
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) for (const up of [0.1, 18, 44]) {
      const a = [x, y, z + up];
      if (world.playerTrace([x, y, z], a, 0).fraction < 1) break;
      if (world.playerTrace(a, [x + dx, y + dy, a[2]], 0).fraction < 1) continue;
      const to = add(x + dx, y + dy, a[2]);
      if (to >= 0 && !(steep[i] && at[to][2] > z)) ways[i].push(to);
      break;
    }
  }
  return { at, ways, first };
}
const key = ([x, y, z]) => `${x},${y},${Math.round(z / 8)}`;
// Of these places, those from where one can get to one of the goals.
function reach(ways, goals) {
  const back = ways.map(() => []), home = new Uint8Array(ways.length), queue = [...goals];
  ways.forEach((list, i) => list.forEach((to) => back[to].push(i)));
  for (const i of goals) home[i] = 1;
  while (queue.length) for (const i of back[queue.pop()]) if (!home[i]) { home[i] = 1; queue.push(i); }
  return home;
}

// Everywhere one can stand, and whether one can get back from there to where one starts.
export function survey({ world }) {
  const starts = [...world.spawns[1], ...world.spawns[2]].map(({ origin: o }) => [Math.round(o[0] / G) * G, Math.round(o[1] / G) * G, o[2] + 1]);
  const { at, ways, first } = flood(world, G, starts), home = reach(ways, first);
  // Such large steps miss a narrow staircase, that falls between two of them: look again, closer and closer, from where there
  // seems to be no way back. The smallest step finds a passage 40 wide, for a player of 32, wherever it is.
  for (const step of [G / 3, G / 6]) {
    const lost = at.filter((_, i) => !home[i]);
    if (!lost.length) break;
    const safe = new Set(at.filter((_, i) => home[i]).map(key)), fine = (o) => safe.has(key(o));
    const closer = flood(world, step, lost, fine), out = reach(closer.ways, closer.at.flatMap((o, i) => (fine(o) ? [i] : [])));
    const found = new Set(closer.at.filter((_, i) => out[i]).map(key));
    at.forEach((o, i) => { if (found.has(key(o))) home[i] = 1; });
  }
  return { at, home };
}

function standing(origin) {
  const s = newSimState();
  s.origin = [...origin];
  return s;
}
// Does the same thing for some time. Returns how far it went.
function act(s, ctx, buttons, yaw, ticks, seq) {
  const from = [...s.origin];
  let far = 0;
  for (let i = 0; i < ticks; i++) {
    // a held jump only counts once: let go of it in between
    const b = (buttons & BTN.JUMP) && i % 24 > 12 ? buttons & ~BTN.JUMP : buttons;
    simulateCmd(s, { seq: seq + i, buttons: b, pitch: 0, yaw, slot: 0 }, ctx);
    far = Math.max(far, Math.hypot(s.origin[0] - from[0], s.origin[1] - from[1]));
  }
  return far;
}
const WAYS_OUT = [0, BTN.JUMP, BTN.JUMP | BTN.DUCK, BTN.DUCK, BTN.SPRINT | BTN.JUMP];
const caught = (s, ctx) => !WAYS_OUT.some((b) => [0, 45, 90, 135, 180, 225, 270, 315].some((yaw) => act(cloneSimState(s), ctx, BTN.FORWARD | b, yaw, 96, 1) > 24));

// Whether who gets there, standing or crouched, stays there. False where there is no room for anybody.
export function staysAt(map, origin, crouched = false) {
  const { ctx, world } = open(map), s = standing(origin);
  if (world.playerTrace(origin, origin, crouched ? 1 : 0).startsolid) return false;
  if (crouched) s.usehull = 1;
  act(s, ctx, crouched ? BTN.DUCK : 0, 0, 40, 1);
  return caught(s, ctx);
}

function wander({ map: id, seed, bots, minutes, places, pits }) {
  const map = open(id), { world, ctx, bounds } = map, found = [];
  let ticks = 0, metres = 0;
  const tell = (kind, o, how) => found.push({ kind, at: o.map((v) => Math.round(v * 100) / 100), place: placeAt(id === 'rennes' ? RENNES : PLACES, o[0], o[1], o[2] - 36) ?? '', how });
  const between = (rnd, a, b) => a + rnd() * (b - a);
  const random = (rnd) => BTN.FORWARD | (rnd() < 0.5 ? BTN.SPRINT : 0) | (rnd() < 0.3 ? BTN.JUMP : 0) | (rnd() < 0.15 ? BTN.DUCK : 0) | (rnd() < 0.2 ? BTN.LEFT : 0);
  for (const { from, home } of pits) { // is there really no way out?
    const rnd = mulberry32(seed), way = new Set(home);
    let out = false;
    for (let t = 0; t < TRIES && !out; t++) {
      const s = standing(from);
      for (let k = 0; k < 12 && !out; k++) {
        act(s, ctx, random(rnd) | (k % 2 ? BTN.JUMP : 0), between(rnd, 0, 360), 40, 1);
        out = s.onground !== -1 && way.has(`${Math.round(s.origin[0] / 128)},${Math.round(s.origin[1] / 128)},${Math.round(s.origin[2] / 40)}`);
      }
    }
    if (!out) tell('no way back', from, 'one can get in, not out');
  }
  for (const n of bots) {
    const rnd = mulberry32(seed * 1000 + n);
    let s = standing(places[Math.floor(rnd() * places.length)]);
    for (let left = minutes * 60 * 64; left > 0;) {
      const long = Math.round(between(rnd, 20, 130)), buttons = random(rnd), yaw = between(rnd, 0, 360), before = cloneSimState(s);
      const far = act(s, ctx, buttons, yaw, long, ticks);
      left -= long; ticks += long; metres += far * 0.0254;
      const o = s.origin, how = `${s.usehull ? 'crouched, ' : ''}from ${before.origin.map(Math.round)}, heading ${Math.round(yaw)}, buttons ${buttons}, ${long} ticks`;
      const lost = o.some((v) => !Number.isFinite(v)) || o.some((v, k) => v < bounds.mins[k] - 64 || v > bounds.maxs[k] + 64);
      if (lost) tell('out of the world', before.origin, how);
      else if (world.playerTrace(o, o, s.usehull).startsolid) tell('inside a wall', o, how);
      else if (far > 6 || !caught(s, ctx)) {
        if (rnd() < 0.02) s = standing(places[Math.floor(rnd() * places.length)]); // see somewhere else
        continue;
      } else tell('caught', o, how);
      s = standing(places[Math.floor(rnd() * places.length)]);
    }
  }
  return { found, ticks, metres };
}

export async function explore({ map = 'campus', bots = 8, minutes = 5, seed = 1, threads = Math.min(bots, Math.max(1, os.availableParallelism() - 1)) } = {}) {
  const began = Date.now(), here = open(map), { at, home } = survey(here);
  // of the places without a way back, one per patch of two metres
  const cell = ([x, y, z]) => `${Math.round(x / 128)},${Math.round(y / 128)},${Math.round(z / 40)}`;
  const safe = [...new Set(at.filter((_, i) => home[i]).map(cell))], back = new Set(safe), patches = new Map();
  at.forEach((o, i) => { if (!home[i] && !back.has(cell(o))) patches.set(cell(o), o); });
  const pits = [...patches.values()], places = at.filter((_, i) => home[i]);
  const share = (list, k) => list.filter((_, i) => i % threads === k);
  const done = await Promise.all(Array.from({ length: threads }, (_, k) => new Promise((ok, no) => {
    const workerData = { map, seed, minutes, places, bots: share([...Array(bots).keys()], k), pits: share(pits, k).map((from) => ({ from, home: safe })) };
    new Worker(new URL(import.meta.url), { workerData }).on('message', ok).on('error', no);
  })));
  const found = done.flatMap((d) => d.found), sum = (f) => done.reduce((a, d) => a + d[f], 0);
  // the same trouble next door is the same trouble
  const kept = [];
  for (const f of found) if (!kept.some((k) => k.kind === f.kind && Math.hypot(...k.at.map((v, i) => v - f.at[i])) < 200)) kept.push(f);
  return { map, seed, places: at.length, pits: pits.length, bots, hours: sum('ticks') / 64 / 3600, km: sum('metres') / 1000, seconds: (Date.now() - began) / 1000, found: kept.filter((f) => !known(map, f)), known: [...new Set(kept.map((f) => known(map, f)?.why).filter(Boolean))] };
}

if (!isMainThread) parentPort.postMessage(wander(workerData));
else if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), option = (name, otherwise) => (args.includes('--' + name) ? Number(args[args.indexOf('--' + name) + 1]) : otherwise);
  const map = Object.hasOwn(MAPS, args[0] ?? '') ? args[0] : 'campus';
  const r = await explore({ map, bots: option('bots', 8), minutes: option('minutes', 5), seed: option('seed', 1) });
  console.log(`${r.map}: ${r.places} places, ${r.pits} without an obvious way back; ${r.bots} bots, ${r.hours.toFixed(1)} h of walking, ${r.km.toFixed(1)} km, in ${r.seconds.toFixed(0)} s`);
  for (const f of r.found) console.log(`  ${f.kind} at ${f.at} ${f.place && `(${f.place})`}: ${f.how}`);
  for (const why of r.known) console.log(`  known: ${why}`);
  process.exitCode = r.found.length ? 1 : 0;
}
