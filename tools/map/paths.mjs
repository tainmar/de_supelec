// Computes where the people of the campus walk, from the collisions of the compiled map:
//   node tools/map/paths.mjs
// Writes maps/campus.paths.json: for each place, a few spots where one can stand, and the way from each spot to the
// middle of the place and from there to the middle of every other place. Points are [x, y, floor, free space around].
// To run again when walls, doors or furniture move: test/people.test.mjs tells when the paths no longer fit the map.
import fs from 'node:fs';
import { parseMap } from '../../shared/mapdata.js';
import { MAPS } from '../../shared/maps.js';
import { World } from '../../shared/collision.js';
import { PLACES } from '../../shared/places.js';
import { mulberry32 as rng } from '../../shared/sim.js';

const G = 16, STEP = 18, FEET = 36;
// Nobody goes there: passages rather than places, or locked away from the people.
const SKIP = new Set(['Escalier du RU', 'Sous-sol', 'Aile est', 'Aile ouest', 'Bureaux', 'Salles est', 'Terrain de sport']);
const MAX_SPOTS = 7;

const map = parseMap(fs.readFileSync(new URL(`../../maps/${MAPS.campus.file}.dsm`, import.meta.url)));
const world = new World(map);

// ---- every standing position of a grid that is reached by walking, without a jump
const X = [], Y = [], Z = [], ids = new Map(), links = [];
const column = (x, y) => (x / G + 2048) * 4096 + (y / G + 2048);
const drop = (x, y, z, far) => { const t = world.playerTrace([x, y, z], [x, y, z - far], 0); return t.startsolid || t.fraction === 1 ? null : t.endpos[2]; };
const node = (x, y, z) => {
  const c = column(x, y), here = ids.get(c);
  if (here) for (const n of here) if (Math.abs(Z[n] - z) < 8) return n;
  const n = X.push(x) - 1;
  Y.push(y); Z.push(z); links.push(-1, -1, -1, -1);
  if (here) here.push(n); else ids.set(c, [n]);
  return n;
};
const DIRS = [[G, 0], [0, G], [-G, 0], [0, -G]];
for (const s of [...world.spawns[1], ...world.spawns[2]]) {
  const x = Math.round(s.origin[0] / G) * G, y = Math.round(s.origin[1] / G) * G;
  const z = drop(x, y, s.origin[2] + 1, 200);
  if (z !== null) node(x, y, z);
}
for (let n = 0; n < X.length; n++) {
  for (let d = 0; d < 4; d++) {
    if (links[n * 4 + d] >= 0) continue;
    const x = X[n] + DIRS[d][0], y = Y[n] + DIRS[d][1];
    for (const up of [0.1, STEP]) {
      const from = [X[n], Y[n], Z[n] + up];
      if (up > 1 && world.playerTrace([X[n], Y[n], Z[n]], from, 0).fraction < 1) break;
      if (world.playerTrace(from, [x, y, from[2]], 0).fraction < 1) continue;
      const z = drop(x, y, from[2], up + STEP);
      if (z === null) break;
      const m = node(x, y, z);
      links[n * 4 + d] = m;
      break;
    }
  }
}
const N = X.length;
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
for (const [name, x0, y0, x1, y1, low = -1e9, high = 1e9] of PLACES) {
  if (SKIP.has(name) || places.some((p) => p.name === name)) continue;
  const all = [];
  for (let n = 0; n < N; n++) if (X[n] > x0 && X[n] < x1 && Y[n] > y0 && Y[n] < y1 && Z[n] - FEET >= low && Z[n] - FEET <= high) all.push(n);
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
// Room for a body on the floor, up to a step above or below z. Lifted less under a low lintel.
const stands = (x, y, z) => [19, 9, 1].some((up) => { const t = world.playerTrace([x, y, z + up], [x, y, z - 22], 0); return !t.startsolid && t.fraction < 1; });
// The grid is coarse: the same with the body itself, close to the walls.
function bodyFits(a, b) {
  const k = Math.ceil(Math.hypot(X[b] - X[a], Y[b] - Y[a]) / 8);
  for (let i = 1, h = Z[a]; i < k; i++) {
    const x = X[a] + ((X[b] - X[a]) * i) / k, y = Y[a] + ((Y[b] - Y[a]) * i) / k, n = at(x, y, h);
    h = Z[n];
    if (space[n] < 4 && !stands(x, y, h)) return false;
  }
  return true;
}
const wide = (n) => Math.max(0, space[n]) * G; // free on each side, beyond the body
function line(back, to) {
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
    for (let m = 1; m < k; m++) floor.push(Z[at(X[a] + ((X[b] - X[a]) * m) / k, Y[a] + ((Y[b] - Y[a]) * m) / k, floor[m - 1])]);
    floor[k] = Z[b];
    const bend = (from, to) => { // the point furthest from a straight slope, then the same on each side of it
      let most = 9, worst = -1;
      for (let m = from + 1; m < to; m++) { const off = Math.abs(floor[m] - floor[from] - ((floor[to] - floor[from]) * (m - from)) / (to - from)); if (off > most) { most = off; worst = m; } }
      if (worst < 0) return;
      bend(from, worst);
      const x = X[a] + ((X[b] - X[a]) * worst) / k, y = Y[a] + ((Y[b] - Y[a]) * worst) / k;
      out.push([Math.round(x), Math.round(y), floor[worst], wide(at(x, y, floor[worst]))]);
      bend(worst, to);
    };
    bend(0, k);
    out.push(point(b));
    i = j;
  }
  return out.reverse().map(([x, y, z, free]) => [x, y, Math.round(z - FEET), free]);
}

const ok = [], routes = {};
for (const p of places) {
  const w = ways(p.hub);
  if (ok.length && !Number.isFinite(w.cost[ok[0].hub])) { console.log('  cut off:', p.name); continue; }
  // not those one has to leave the place to reach
  p.spots = p.spots.filter((n) => w.cost[n] < 120 + (Math.hypot(X[n] - X[p.hub], Y[n] - Y[p.hub]) / G) * 5);
  p.out = p.spots.map((n) => line(w.back, n)); // from the middle to the spot
  ok.forEach((q, i) => { routes[`${i}-${ok.length}`] = line(w.back, q.hub).reverse(); });
  ok.push(p);
}
const file = new URL('../../maps/campus.paths.json', import.meta.url);
fs.writeFileSync(file, `{"places":[\n${ok.map((p) => JSON.stringify({ name: p.name, spots: p.out })).join(',\n')}],\n"routes":{\n${Object.entries(routes).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}}}\n`);
console.log(ok.map((p) => `${p.name} (${p.out.length})`).join(', '));
console.log(Object.keys(routes).length, 'ways,', (fs.statSync(file).size / 1024).toFixed(0), 'KB');
