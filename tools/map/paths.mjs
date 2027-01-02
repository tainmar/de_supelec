// Computes where the people of the campus walk, from the collisions of the compiled map:
//   node tools/map/paths.mjs [rennes]
// Writes maps/campus.paths.json, or maps/rennes.paths.json: for each place, a few spots where one can stand, and the way from each spot to the
// middle of the place and from there to the middle of every other place. Points are [x, y, floor, free space around].
// Then the seats one can walk to, where the cooks stand, and the queue of the restaurant.
// The ways and the seats that were there and still hold are kept as they were: a new building does not move the people at the other end of
// the campus. Delete the file first to draw them all again.
// To run again when walls, doors or furniture move: test/people.test.mjs tells when the paths no longer fit the map.
import fs from 'node:fs';
import { parseMap } from '../../shared/mapdata.js';
import { MAPS } from '../../shared/maps.js';
import { World } from '../../shared/collision.js';
import { OUTLINES, placeAt, placeOf, placesOf } from '../../shared/places.js';
import { mulberry32 as rng } from '../../shared/sim.js';
import { G, walkable } from './walkable.mjs';
import { amid, lawn } from './lawn.mjs';

const FEET = 36, gif = process.argv[2] !== 'rennes', id = gif ? 'campus' : 'rennes';
const inPlaces = (name) => JSON.parse(fs.readFileSync(new URL(`../../places/${name}`, import.meta.url)));
const { characters, spots: unnamed = [] } = inPlaces(`${placeOf(id).id}/people.json`);
const PLACED = placesOf(id).concat(unnamed); // those that the visitor knows by no name come last: the numbers of the others stay
// Nobody goes there: passages rather than places, or locked away from the people.
const SKIP = new Set((!gif ? ['Couloir', 'Sous le hall', 'Hall du gymnase', 'Parking'] : ['Escalier du RU', 'Sous-sol', 'Aile est', 'Aile ouest', 'Bureaux', 'Salles est']).concat(placeOf(id).quiet ?? []));
const MAX_SPOTS = 7;

const map = parseMap(fs.readFileSync(new URL(`../../maps/${MAPS[id].file}.dsm`, import.meta.url)));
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
// Within a step of a passage hardly wider than a body, as a doorway: whoever stops there to talk is in the way of the others.
// Gif keeps the spots it has.
const blocked = (from, dx, dy) => world.playerTrace(from, [from[0] + dx, from[1] + dy, from[2]], 0).fraction < 1;
const narrow = (at) => blocked(at, 30, 0) && blocked(at, -30, 0) || blocked(at, 0, 30) && blocked(at, 0, -30);
const byDoorway = (here) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => {
  const t = world.playerTrace(here, [here[0] + i * 36, here[1] + j * 36, here[2]], 0);
  return narrow(t.endpos);
});
// On a lawn one stops on the grass: not on the path that crosses it, nor on the road beside it.
const grass = lawn(map);
const r = rng(4), places = [];
for (const place of PLACED) {
  const [name, x0, y0, x1, y1, low = -1e9, high = 1e9] = place;
  if (SKIP.has(name) || places.some((p) => p.name === name)) continue;
  const all = [];
  for (let n = 0; n < N; n++) if (X[n] > x0 && X[n] < x1 && Y[n] > y0 && Y[n] < y1 && Z[n] - FEET >= low && Z[n] - FEET <= high
    && (gif ? !OUTLINES[name] || placeAt([place], X[n], Y[n], Z[n] - FEET) : placeAt(PLACED, X[n], Y[n], Z[n] - FEET) === name)) all.push(n);
  // the storey most of it is on
  const floors = new Map();
  for (const n of all) { const k = Math.round(Z[n] / 60); floors.set(k, (floors.get(k) || 0) + 1); }
  const [floor] = [...floors].sort((a, b) => b[1] - a[1])[0] ?? [];
  let inside = all.filter((n) => Math.round(Z[n] / 60) === floor);
  const on = (n) => [X[n], Y[n], Z[n] - FEET], isLawn = unnamed.includes(place) && inside.filter((n) => grass(...on(n))).length > inside.length / 2;
  if (isLawn) inside = inside.filter((n) => amid(grass, on(n)));
  if (inside.length < 12) { console.log('  out of reach:', name); continue; }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, score = (n) => Math.min(space[n], 4) * 60 - Math.hypot(X[n] - cx, Y[n] - cy) * 0.35;
  const hub = inside.reduce((a, b) => (score(b) > score(a) ? b : a)), spots = [];
  const roomy = Math.min(3, Math.max(...inside.map((n) => space[n])));
  for (let i = 0; i < 4000 && spots.length < MAX_SPOTS; i++) {
    const n = inside[Math.floor(r() * inside.length)];
    if (space[n] < Math.max(1, roomy - (i > 2000 ? 1 : 0)) || Math.hypot(X[n] - X[hub], Y[n] - Y[hub]) > 1100) continue;
    if (!gif && byDoorway([X[n], Y[n], Z[n]])) continue;
    if (spots.every((m) => Math.hypot(X[n] - X[m], Y[n] - Y[m]) > 110)) spots.push(n);
  }
  places.push({ name, hub, spots, isLawn, inside: new Set(inside) });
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
    const n = at(x, y, h);
    if (n >= 0) h = Z[n];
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
const WIDE = 64; // nobody steps aside further
const wide = (n) => Math.min(WIDE, Math.max(0, space[n]) * G); // free on each side, beyond the body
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
    for (let m = 1; m < k; m++) { const n = at(...spot(m), floor[m - 1]), z = n < 0 ? floor[m - 1] : Z[n]; floor.push(ground(...spot(m), z) ?? z); }
    floor[k] = Z[b];
    const room = floor.map((z, m) => {
      const [x, y] = spot(m);
      const n = at(x, y, z);
      return Math.min(n < 0 ? 0 : wide(n), Math.floor(beside(x, y, z, X[b] - X[a], Y[b] - Y[a])));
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

const file = new URL(`../../maps/${id}.paths.json`, import.meta.url);
const before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : { places: [], routes: {} };
for (const way of [...Object.values(before.routes), ...before.places.flatMap((p) => p.spots)]) for (const point of way) point[3] = Math.min(WIDE, point[3]);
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
  const own = (before.places[drawn(p.name)]?.spots ?? []).filter((way) => gif || !byDoorway([way.at(-1)[0], way.at(-1)[1], way.at(-1)[2] + FEET])).filter((way) => !p.isLawn || amid(grass, way.at(-1)));
  if (own.length >= p.out.length && own.every((way) => same(way[0], p.out[0][0]) && holds(way))) p.out = own;
  ok.forEach((q, i) => {
    const [a, b] = [drawn(q.name), drawn(p.name)], was = before.routes[`${a}-${b}`] ?? before.routes[`${b}-${a}`]?.toReversed();
    routes[`${i}-${ok.length}`] = kept(was, line(w.back, q.hub, true).reverse());
  });
  ok.push(p);
}
// ---- those who stop to talk stand aside where more ways go through them than lead to the place itself, each with a body around them.
// Where a passage has no side, nobody stops.
const ASIDE = 56; // the radius of a group, a body, and the side that walkers keep
const passing = Object.values(routes).flatMap((way) => way.slice(1).map((b, i) => {
  const a = way[i], [x0, x1, y0, y1] = [0, 1].flatMap((k) => [Math.min(a[k], b[k]) - ASIDE, Math.max(a[k], b[k]) + ASIDE]);
  return [a, b, way, x0, x1, y0, y1];
}));
// How far the nearest of them is, and how many come within a body.
function traffic(x, y, z) {
  let near = Infinity; const through = new Set();
  for (const [a, b, way, x0, x1, y0, y1] of passing) {
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (Math.min(a[2], b[2]) > z + 40 || Math.max(a[2], b[2]) < z - 40) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
    near = Math.min(near, d);
    if (d < ASIDE) through.add(way);
  }
  return { near: Math.min(near, ASIDE), many: through.size };
}
// Not against those who always stand at the same place either.
const ALWAYS_THERE = characters ? inPlaces(characters).map(({ at }) => at) : [];
const besideOne = (x, y, z) => ALWAYS_THERE.some((c) => Math.hypot(c[0] - x, c[1] - y) < 60 && Math.abs(c[2] - z) < 40);
// Whoever arrives has to see somebody: where one arrives (`arrival` in people.json), a group stays in sight, further if need be.
const ARRIVAL = ['Parvis', 'Entrée sud'];
const arrivals = [...world.spawns[1], ...world.spawns[2]].map((e) => [...e.origin.slice(0, 2), e.origin[2] + 28]);
const inSight = (a, [x, y, z]) => Math.hypot(a[0] - x, a[1] - y) < 1300
  && [0, 120, 240].filter((turn) => world.traceLine(a, [x + Math.cos(turn * Math.PI / 180) * 19, y + Math.sin(turn * Math.PI / 180) * 19, z + 60]).fraction > 0.99).length > 1;
for (const p of ok) {
  let w = null, left = p.out.length;
  const all = p.out.slice();
  p.out = all.flatMap((way, i) => {
    const [x, y, z] = way.at(-1), now = traffic(x, y, z);
    if (now.many < ok.length) return [way];
    w ??= ways(p.hub);
    let best = null, most = now.near + 8;
    const from = ARRIVAL.includes(p.name) ? arrivals.filter((a) => inSight(a, [x, y, z])) : [], within = from.length ? 240 : 80;
    for (const n of p.inside) {
      if (Math.hypot(X[n] - x, Y[n] - y) > within || Math.abs(Z[n] - FEET - z) > 20 || space[n] < 1 || !Number.isFinite(w.cost[n])) continue;
      const score = traffic(X[n], Y[n], Z[n] - FEET).near - Math.hypot(X[n] - x, Y[n] - y) * 0.05;
      if (score > most && !all.some((o, k) => k !== i && Math.hypot(o.at(-1)[0] - X[n], o.at(-1)[1] - Y[n]) < 90) && !besideOne(X[n], Y[n], Z[n] - FEET) && !byDoorway([X[n], Y[n], Z[n]]) && from.every((a) => inSight(a, [X[n], Y[n], Z[n] - FEET]))) { most = score; best = n; }
    }
    if (best !== null) all[i] = line(w.back, best);
    const { near } = best === null ? now : traffic(X[best], Y[best], Z[best] - FEET), stays = near > 24 || left < 4;
    if (!stays) left--;
    if (best !== null || !stays) console.log(`  ${p.name}, spot ${i} at ${x} ${y}: ${now.many} ways at ${Math.round(now.near)}${best === null ? '' : `, now ${X[best]} ${Y[best]} at ${Math.round(near)}`}${stays ? '' : ', taken out'}`);
    return stays ? [all[i]] : [];
  });
}
// ---- seats: the way ends beside the chair, its last point is [x, y, floor, the direction one faces]
const SEATS = !gif ? { 'Cafétéria': 14, 'Restaurant': 30, 'Bibliothèque': 14, 'Salle 218': 12, 'Salle 221': 12 } : { 'Restaurant U': 48, 'Bibliothèque': 14, 'Salles de TD': 18 }; // how many at most, 26 in a lecture theatre
const spin = (e) => Number(String(e.angles ?? '0 0 0').split(' ')[1]) || 0, spot = (e) => String(e.origin).split(/[ ,]/).map(Number);
const chairs = map.entities.filter((e) => e.kind === 'seat').map((e) => [...spot(e), spin(e) - 90]);
for (const e of map.entities.filter((e) => e.kind === 'canteen')) { // tables for eight: client/objects/canteen.js
  const [x, y, z] = spot(e);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) chairs.push([x + (i - 1.5) * 26.5, y + s * 21, z, s > 0 ? 270 : 90]);
}
const closest = (w, [x, y, z], reach) => { // the position one can walk to that is nearest to a point
  let best = -1, least = reach;
  for (let n = 0; n < N; n++) if (Math.abs(X[n] - x) < reach && Math.abs(Y[n] - y) < reach && Math.abs(Z[n] - FEET - z) < 20 && Number.isFinite(w.cost[n])) { const d = Math.hypot(X[n] - x, Y[n] - y); if (d < least) { least = d; best = n; } }
  return best;
};
const taken = new Set(), round = (v) => Math.round(v * 10) / 10;
for (const p of ok) {
  const [, x0, y0, x1, y1] = PLACED.find(([name]) => name === p.name), floor = Z[p.hub] - FEET, amphi = p.name.startsWith('Amphi'), w = ways(p.hub);
  // a chair may be close to somebody on the other side of a wall
  const behindWall = (n, [x, y, z]) => world.sets[0].trace([X[n], Y[n], Z[n] + 24], [x, y, z + FEET + 24], null).fraction < 1;
  const all = chairs.filter((c) => !taken.has(c) && c[0] > x0 && c[0] < x1 && c[1] > y0 && c[1] < y1 && Math.abs(c[2] - floor) < (amphi ? 130 : 20)), found = [];
  // those of before, as long as the chair is there and one can walk to it
  const own = (before.places[drawn(p.name)]?.seats ?? []).map((way) => [way, all.find((c) => round(c[0]) === way.at(-1)[0] && round(c[1]) === way.at(-1)[1] && c[2] === way.at(-1)[2])]);
  for (const [way, c] of own) if (c && same(way[0], p.out[0][0]) && holds(way.slice(0, -1))) { taken.add(c); found.push(way); all.splice(all.indexOf(c), 1); }
  while (all.length && found.length < (SEATS[p.name] ?? (amphi ? 26 : 8))) {
    const [c] = all.splice(Math.floor(r() * all.length), 1), n = closest(w, c, 46);
    if (n < 0 || w.cost[n] > 160 + (Math.hypot(X[n] - X[p.hub], Y[n] - Y[p.hub]) / G) * 5 || behindWall(n, c)) continue;
    taken.add(c);
    found.push([...line(w.back, n), [round(c[0]), round(c[1]), c[2], ((c[3] % 360) + 360) % 360]]);
  }
  if (found.length) p.seats = found;
}

// ---- the self-service: along the trays, from the cash desk (the first one served) back to the tables
const straightLine = (points) => { // checked step by step
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8);
    for (let j = 0; j <= k; j++) if (ground(a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k, a[2] + FEET) === null) throw new Error('something stands in the queue, near ' + a);
  }
  for (const [x, y, z] of points) out.push([x, y, z, 16]);
  return out;
};
function selfService() {
  const self = ok.find((p) => p.name === 'Self du RU'), dining = ok.find((p) => p.name === 'Restaurant U'), w = ways(dining.hub);
  const QUEUE = [[-196, -466, 17], [352, -466, 17], [352, -700, 17]];
  const queue = { line: straightLine(QUEUE), in: line(w.back, closest(w, QUEUE.at(-1), 24)), out: line(w.back, closest(w, [-272, -496, 17], 24)).reverse() };
  const kitchen = ways(self.hub); // behind the counter, facing who comes; and at the cash desk
  self.posts = [[-60, -326, 17, 270], [170, -326, 17, 270], [-240, -372, 17, 300]].map((q) => { const n = closest(kitchen, q, 40); if (n < 0) throw new Error('no way to the kitchen'); return [...line(kitchen.back, n), q]; });
  return queue;
}
const queue = gif ? selfService() : undefined; // in Rennes nobody queues yet

fs.writeFileSync(file, `{"places":[\n${ok.map((p) => JSON.stringify({ name: p.name, spots: p.out, seats: p.seats, posts: p.posts })).join(',\n')}],\n${queue ? `"queue":${JSON.stringify(queue)},\n` : ''}"routes":{\n${Object.entries(routes).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}}}\n`);
console.log(ok.map((p) => `${p.name} (${p.out.length}${p.seats ? ' and ' + p.seats.length + ' seats' : ''})`).join(', '));
console.log(Object.keys(routes).length, 'ways,', (fs.statSync(file).size / 1024).toFixed(0), 'KB');
