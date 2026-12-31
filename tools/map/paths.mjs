// Computes where the people of the campus walk, from the collisions of the compiled map:
//   node tools/map/paths.mjs
// Writes maps/campus.paths.json: for each place, a few spots where one can stand, and the way from each spot to the
// middle of the place and from there to the middle of every other place. Points are [x, y, floor, free space around].
// The ways that were there and still hold are kept as they were: a new building does not move the people at the other end of
// the campus. Delete the file first to draw them all again.
// To run again when walls, doors or furniture move: test/people.test.mjs tells when the paths no longer fit the map.
import fs from 'node:fs';
import { parseMap } from '../../shared/mapdata.js';
import { MAPS } from '../../shared/maps.js';
import { World } from '../../shared/collision.js';
import { OUTLINES, PLACES, placeAt } from '../../shared/places.js';
import { mulberry32 as rng } from '../../shared/sim.js';
import { G, walkable } from './walkable.mjs';

const FEET = 36;
// Nobody goes there: passages rather than places, or locked away from the people.
const SKIP = new Set(['Escalier du RU', 'Sous-sol', 'Aile est', 'Aile ouest', 'Bureaux', 'Salles est', 'Terrain de sport']);
const MAX_SPOTS = 7;

const map = parseMap(fs.readFileSync(new URL(`../../maps/${MAPS.campus.file}.dsm`, import.meta.url)));
const world = new World(map);

const { X, Y, Z, ids, links, column } = walkable(world), N = X.length;
console.log(N, 'positions');

// ---- free space around each: rings from those that lack a neighbour
const space = new Uint8Array(N).fill(255);
let ring = [];
for (let n = 0; n < N; n++) if ([0, 1, 2, 3].some((d) => links[n * 4 + d] < 0)) { space[n] = 0; ring.push(n); }
for (let k = 1; ring.length && k < 8; k++) {
  const next = [];
  for (const n of ring) for (let d = 0; d < 4; d++) { const m = links[n * 4 + d]; if (m >= 0 && space[m] === 255) { space[m] = k; next.push(m); } }
  ring = next;
}
for (let n = 0; n < N; n++) if (space[n] === 255) space[n] = 8;

// ---- places
const r = rng(4), places = [];
for (const place of PLACES) {
  const [name, x0, y0, x1, y1, low = -1e9, high = 1e9] = place;
  if (SKIP.has(name) || places.some((p) => p.name === name)) continue;
  const all = [];
  for (let n = 0; n < N; n++) if (X[n] > x0 && X[n] < x1 && Y[n] > y0 && Y[n] < y1 && Z[n] - FEET >= low && Z[n] - FEET <= high
    && (!OUTLINES[name] || placeAt([place], X[n], Y[n], Z[n] - FEET))) all.push(n);
  // the storey most of it is on
  const floors = new Map();
  for (const n of all) { const k = Math.round(Z[n] / 60); floors.set(k, (floors.get(k) || 0) + 1); }
  const [floor] = [...floors].sort((a, b) => b[1] - a[1])[0] ?? [];
  const inside = all.filter((n) => Math.round(Z[n] / 60) === floor);
  if (inside.length < 12) { console.log('  out of reach:', name); continue; }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, score = (n) => Math.min(space[n], 4) * 60 - Math.hypot(X[n] - cx, Y[n] - cy) * 0.35;
  const hub = inside.reduce((a, b) => (score(b) > score(a) ? b : a)), spots = [];
  const roomy = Math.min(3, Math.max(...inside.map((n) => space[n])));
  for (let i = 0; i < 4000 && spots.length < MAX_SPOTS; i++) {
    const n = inside[Math.floor(r() * inside.length)];
    if (space[n] < Math.max(1, roomy - (i > 2000 ? 1 : 0)) || Math.hypot(X[n] - X[hub], Y[n] - Y[hub]) > 1100) continue;
    if (spots.every((m) => Math.hypot(X[n] - X[m], Y[n] - Y[m]) > 110)) spots.push(n);
  }
  places.push({ name, hub, spots });
}

// ---- ways: the shortest, a little longer to stay away from the walls
const COST = [9, 4, 2, 1.35, 1.15, 1.05, 1, 1, 1];
function ways(from) {
  const cost = new Float64Array(N).fill(Infinity), back = new Int32Array(N).fill(-1);
  const heap = [[0, from]];
  cost[from] = 0;
  const push = (e) => { let i = heap.push(e) - 1; for (; i;) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
  while (heap.length) {
    const [c, n] = pop();
    if (c > cost[n]) continue;
    for (let d = 0; d < 4; d++) {
      const m = links[n * 4 + d];
      if (m < 0 || (links[m * 4 + ((d + 2) % 4)] !== n)) continue; // both ways, or one could not come back
      const k = c + COST[space[m]] + Math.abs(Z[m] - Z[n]) / 40;
      if (k < cost[m]) { cost[m] = k; back[m] = n; push([k, m]); }
    }
  }
  return { cost, back };
}
const at = (x, y, z) => { // the position of the grid nearest to a point of a segment
  const here = ids.get(column(Math.round(x / G) * G, Math.round(y / G) * G));
  if (here) for (const n of here) if (Math.abs(Z[n] - z) < 20) return n;
  return -1;
};
// Straight from a to b, over positions that all exist, and not much closer to the walls than the way it replaces.
function straight(a, b, least) {
  const l = Math.hypot(X[b] - X[a], Y[b] - Y[a]), k = Math.ceil(l / 8);
  let z = Z[a];
  for (let i = 1; i <= k; i++) {
    const n = at(X[a] + ((X[b] - X[a]) * i) / k, Y[a] + ((Y[b] - Y[a]) * i) / k, z);
    if (n < 0 || space[n] < least) return false;
    z = Z[n];
  }
  return Math.abs(z - Z[b]) < 8;
}
// Where a body stands on the floor, up to a step above or below z; null where there is no room. Lifted less under a low lintel.
function ground(x, y, z) {
  for (const up of [19, 9, 1]) { const t = world.playerTrace([x, y, z + up], [x, y, z - 22], 0); if (!t.startsolid && t.fraction < 1) return t.endpos[2]; }
  return null;
}
// The grid is coarse, and does not see a thin post: the same with the body itself. Many ways share a leg.
const fits = new Map();
function bodyFits(a, b) {
  const leg = a * N + b;
  if (!fits.has(leg)) fits.set(leg, alongside(a, b));
  return fits.get(leg);
}
function alongside(a, b) {
  const k = Math.ceil(Math.hypot(X[b] - X[a], Y[b] - Y[a]) / 2);
  for (let i = 1, h = Z[a]; i < k; i++) {
    const x = X[a] + ((X[b] - X[a]) * i) / k, y = Y[a] + ((Y[b] - Y[a]) * i) / k;
    h = Z[at(x, y, h)];
    if (ground(x, y, h) === null) return false;
  }
  return true;
}
// A place as it is written: to a tenth, and still where a body fits.
function written(x, y, z) {
  const near = [0, 1, -1, 2, -2, 4, -4].flatMap((i) => [0, 1, -1, 2, -2, 4, -4].map((j) => [i, j])).sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
  const all = near.map((d) => [x, y].map((v, c) => Math.round(v * 10 + d[c]) / 10));
  return all.find((q) => ground(...q, z) !== null) ?? all[0];
}
// How far a body can step aside, on the worst side of a line that goes towards dx, dy.
function beside(x, y, z, dx, dy) {
  const far = 8 * G, k = far / Math.hypot(dx, dy);
  return Math.min(...[k, -k].map((s) => Math.max(...[19, 9, 1].map((up) => { const t = world.playerTrace([x, y, z + up], [x - dy * s, y + dx * s, z + up], 0); return t.startsolid ? 0 : t.fraction * far; }))));
}
// Whether a body walks straight from a to b, points as they are written, over a floor that is nowhere further than `off` from
// the straight line.
function walks([x0, y0, z0], [x1, y1, z1], off = Infinity) {
  const k = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
  let z = z0;
  for (let i = 1; i <= k; i++) {
    z = ground(x0 + ((x1 - x0) * i) / k, y0 + ((y1 - y0) * i) / k, z);
    if (z === null || Math.abs(z - z0 - ((z1 - z0) * i) / k) > off) return false;
  }
  return Math.abs(z - z1) < 8;
}
// Through the middle of a narrow passage, not along its edge: whoever follows straight ahead gets through as well.
function centred(way) {
  for (let i = 1; i < way.length - 1; i++) {
    const [x, y, z, free] = way[i], [before, after] = [way[i - 1], way[i + 1]], dx = after[0] - before[0], dy = after[1] - before[1], l = Math.hypot(dx, dy);
    if (free >= G / 2 || !l) continue;
    const side = (s) => { const t = world.playerTrace([x, y, z + 9], [x - (dy / l) * 48 * s, y + (dx / l) * 48 * s, z + 9], 0); return t.startsolid ? 0 : t.fraction * 48; };
    const by = Math.max(-G, Math.min(G, (side(1) - side(-1)) / 2));
    for (const s of [by, by / 2]) {
      const [q, r] = written(x - (dy / l) * s, y + (dx / l) * s, z), floor = ground(q, r, z);
      if (Math.abs(s) < 2 || floor === null || Math.abs(floor - z) > 4) continue;
      const to = [q, r, floor, Math.floor(beside(q, r, floor, dx, dy))];
      if (to[3] <= free || !walks(before, to) || !walks(to, after)) continue;
      way[i] = to;
      break;
    }
  }
  return way;
}
const NARROW = 56; // on both sides of a body together
// An opening between two posts or jambs, with more room on each side of it, unlike a corridor or a flight of stairs: its
// middle, and the direction that goes through it.
function opening([x, y, z]) {
  const reach = 48, middle = ([px, py, pz], u) => {
    const [a, b] = [1, -1].map((s) => { const t = world.playerTrace([px, py, pz + 9], [px + u[0] * reach * s, py + u[1] * reach * s, pz + 9], 0); return t.startsolid ? 0 : t.fraction * reach; });
    return { u, wide: a + b, by: (a - b) / 2 };
  };
  const { u, wide: width, by } = Array.from({ length: 8 }, (_, k) => middle([x, y, z], [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)])).reduce((a, b) => (b.wide < a.wide - 0.1 ? b : a));
  if (width > NARROW) return null;
  const q = written(x + u[0] * by, y + u[1] * by, z), floor = ground(...q, z), through = [-u[1], u[0]];
  if (floor === null || [40, -40].some((s) => middle([q[0] + through[0] * s, q[1] + through[1] * s, floor], u).wide < width + 16)) return null;
  return { at: [...q, floor, Math.floor(width / 2)], through };
}
// Straight on for a few steps past an opening, and only then round the corner: whoever follows some paces behind, straight
// towards them, would be led against the post.
const PAST = [128, 120, 112, 104, 96, 88, 80, 72, 64], LONGER = 96;
// Whether one turns back on the way from a to b to c, rather than round a corner.
const turnsBack = (a, b, c) => { const p = [b[0] - a[0], b[1] - a[1]], q = [c[0] - b[0], c[1] - b[1]]; return p[0] * q[0] + p[1] * q[1] < -0.4 * Math.hypot(...p) * Math.hypot(...q); };
const length = (way) => way.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - way[i][0], q[1] - way[i][1]), 0);
function straightOn(way) {
  for (let i = 1; i < way.length - 1; i++) {
    const gate = opening(way[i]), before = way[i - 1];
    if (!gate) continue;
    const { at: [x, y, z], through } = gate;
    let left = 60, k = i; // where the way is a little further
    while (k < way.length - 2 && (left -= Math.hypot(way[k + 1][0] - way[k][0], way[k + 1][1] - way[k][1])) > 0) k++;
    const on = [way[k + 1][0] - x, way[k + 1][1] - y], ahead = on[0] * through[0] + on[1] * through[1], v = through.map((c) => (ahead < 0 ? -c : c));
    const share = Math.abs(ahead) / (Math.hypot(...on) || 1), came = (x - before[0]) * v[0] + (y - before[1]) * v[1];
    if (share < 0.35 || came <= 0 || (Math.abs(ahead) > PAST[0] && Math.sqrt(1 - Math.min(1, share) ** 2) / share < 0.1)) continue; // it only passes by, or goes straight on already
    for (const far of PAST) {
      const q = written(x + v[0] * far, y + v[1] * far, z), floor = ground(...q, z);
      if (floor === null || Math.abs(floor - z) > 4 || !walks(gate.at, [...q, floor], 5) || !walks(before, gate.at, 5)) continue;
      const here = at(...q, floor), free = here < 0 ? 0 : wide(here);
      let next = way.length - 1;
      while (next > i && (next > i + 6 || !walks([...q, floor], way[next], 5))) next--;
      if (next === i || length([before, gate.at, [...q, floor], way[next]]) > length(way.slice(i - 1, next + 1)) + LONGER) continue;
      if (turnsBack(gate.at, q, way[next]) || (way[next + 1] && turnsBack(q, way[next], way[next + 1]))) continue;
      way.splice(i, next - i, gate.at, [...q, floor, free]);
      i++;
      break;
    }
  }
  return way;
}
const wide = (n) => Math.max(0, space[n]) * G; // free on each side, beyond the body
// Between two of these values, the one that is furthest from the line through them, by more than far. -1: none.
function furthest(of, from, to, far, size) {
  let which = -1;
  for (let m = from + 1; m < to; m++) { const d = size(of[from] + ((of[to] - of[from]) * (m - from)) / (to - from) - of[m]); if (d > far) { far = d; which = m; } }
  return which;
}
// A way whose points have moved: tells again where there is less room on the way than at its points.
function measured(way) {
  const out = [way[0]];
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1], way[i]], k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8), spots = [a];
    for (let m = 1, z = a[2]; m < k; m++) {
      const [x, y] = [0, 1].map((c) => a[c] + ((b[c] - a[c]) * m) / k);
      z = ground(x, y, z) ?? z;
      const here = at(x, y, z);
      spots.push([...written(x, y, z), z, Math.max(0, Math.min(here < 0 ? 0 : wide(here), Math.floor(beside(x, y, z, b[0] - a[0], b[1] - a[1]))))]);
    }
    spots.push(b);
    const room = spots.map((s) => s[3]), less = (from, to) => { const m = furthest(room, from, to, G / 2, Number); if (m > 0) { less(from, m); out.push(spots[m]); less(m, to); } };
    less(0, spots.length - 1);
    out.push(b);
  }
  return out;
}
function line(back, to, between = false) {
  const way = [];
  for (let n = to; n >= 0; n = back[n]) way.push(n);
  const point = (n) => [X[n], Y[n], Z[n], wide(n)], out = [point(way[0])];
  for (let i = 0; i < way.length - 1;) {
    const far = [i + 1];
    let least = Math.min(space[way[i]], space[way[i + 1]]);
    for (let k = i + 2; k < way.length && k < i + 90; k++) {
      least = Math.min(least, space[way[k]]);
      if (straight(way[i], way[k], Math.min(least, 2))) far.push(k);
    }
    while (far.length > 1 && !bodyFits(way[i], way[far.at(-1)])) far.pop();
    const j = far.at(-1);
    // the floor under the straight line: a point where the slope changes
    const a = way[i], b = way[j], k = Math.ceil(Math.hypot(X[b] - X[a], Y[b] - Y[a]) / 8), floor = [Z[a]];
    const spot = (m) => [X[a] + ((X[b] - X[a]) * m) / k, Y[a] + ((Y[b] - Y[a]) * m) / k];
    for (let m = 1; m < k; m++) { const z = Z[at(...spot(m), floor[m - 1])]; floor.push(ground(...spot(m), z) ?? z); }
    floor[k] = Z[b];
    const room = floor.map((z, m) => {
      const [x, y] = spot(m);
      return Math.min(wide(at(x, y, z)), Math.floor(beside(x, y, z, X[b] - X[a], Y[b] - Y[a])));
    });
    const bend = (from, to) => { // a point where the slope changes most, or else where there is much less room than its two ends tell, then the same on each side of it
      let worst = furthest(floor, from, to, 4, Math.abs);
      if (worst < 0) worst = furthest(room, from, to, G / 2, Number);
      if (worst < 0) return;
      bend(from, worst);
      out.push([...written(...spot(worst), floor[worst]), floor[worst], room[worst]]);
      bend(worst, to);
    };
    bend(0, k);
    out.push(point(b));
    i = j;
  }
  const whole = centred(out.reverse());
  if (between) straightOn(straightOn(whole).reverse()).reverse();
  return measured(whole).map(([x, y, z, free]) => [x, y, Math.round(z - FEET), free]);
}

const file = new URL('../../maps/campus.paths.json', import.meta.url);
const before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : { places: [], routes: {} };
const drawn = (name) => before.places.findIndex((p) => p.name === name);
// Whether a way that was there still holds: a body walks along it, with as much room as it tells.
function holds(way) {
  const all = way.map(([x, y, z, free]) => [x, y, z + FEET, free]);
  return all.every((q, i) => !i || walks(all[i - 1], q)) && measured(all).length === way.length;
}
const same = (a, b) => a.slice(0, 3).join() === b.slice(0, 3).join();
// It stays, unless there is now one between the same two points that is much shorter.
const kept = (was, now) => (was && same(was[0], now[0]) && same(was.at(-1), now.at(-1)) && length(was) < length(now) * 1.05 + 8 && holds(was) ? was : now);

const ok = [], routes = {};
for (const p of places) {
  const w = ways(p.hub);
  if (ok.length && !Number.isFinite(w.cost[ok[0].hub])) { console.log('  cut off:', p.name); continue; }
  // not those one has to leave the place to reach
  p.spots = p.spots.filter((n) => w.cost[n] < 120 + (Math.hypot(X[n] - X[p.hub], Y[n] - Y[p.hub]) / G) * 5);
  p.out = p.spots.map((n) => line(w.back, n)); // from the middle to the spot
  const own = before.places[drawn(p.name)]?.spots ?? [];
  if (own.length >= p.out.length && own.every((way) => same(way[0], p.out[0][0]) && holds(way))) p.out = own;
  ok.forEach((q, i) => {
    const [a, b] = [drawn(q.name), drawn(p.name)], was = before.routes[`${a}-${b}`] ?? before.routes[`${b}-${a}`]?.toReversed();
    routes[`${i}-${ok.length}`] = kept(was, line(w.back, q.hub, true).reverse());
  });
  ok.push(p);
}
fs.writeFileSync(file, `{"places":[\n${ok.map((p) => JSON.stringify({ name: p.name, spots: p.out })).join(',\n')}],\n"routes":{\n${Object.entries(routes).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}}}\n`);
console.log(ok.map((p) => `${p.name} (${p.out.length})`).join(', '));
console.log(Object.keys(routes).length, 'ways,', (fs.statSync(file).size / 1024).toFixed(0), 'KB');
