// Computes where the players of the computer walk in a match, from the collisions of the compiled maps:
//   node tools/map/ways.mjs [ecole]
// Writes maps/<map>.ways.json for each map of a match: points as [x, y, middle of a body], the points one walks to straight ahead
// from each, and for each bomb site the points from where one plants. Every place where one can walk is within a straight walk of a
// point. No jump, no ladder: where only those lead, the computer does not go.
// To run again after `npm run map`: test/ways.test.mjs tells when the ways no longer fit the map.
import fs from 'node:fs';
import { parseMap } from '../../shared/mapdata.js';
import { MAPS } from '../../shared/maps.js';
import { World } from '../../shared/collision.js';
import { walkable } from './walkable.mjs';

const REACH = 9; // steps of the grid around a point
const ROOMY = 4; // as many free steps around are enough
const STEP = 18;

// Whether a body walks straight from a to b: over steps, never over an edge it could not climb again.
export function walks(world, a, b) {
  const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
  let [x, y, z] = a;
  for (let i = 1; i <= k; i++) {
    const tx = a[0] + ((b[0] - a[0]) * i) / k, ty = a[1] + ((b[1] - a[1]) * i) / k;
    let next = null;
    for (const up of [0.1, 9, STEP]) {
      if (up > 1 && world.playerTrace([x, y, z], [x, y, z + up], 0).fraction < 1) break;
      if (world.playerTrace([x, y, z + up], [tx, ty, z + up], 0).fraction < 1) continue;
      const t = world.playerTrace([tx, ty, z + up], [tx, ty, z - STEP - 2], 0);
      if (!t.startsolid && t.fraction < 1 && t.normal[2] >= 0.7) next = t.endpos[2];
      break;
    }
    if (next === null) return false;
    [x, y, z] = [tx, ty, next];
  }
  return Math.abs(z - b[2]) < STEP;
}

export function waysOf(world) {
  const { X, Y, Z, links } = walkable(world), N = X.length;
  const at = (n) => [X[n], Y[n], Z[n]];
  // the grid is coarse, and does not see all that is between two of its places
  for (let n = 0; n < N; n++) for (let d = 0; d < 4; d++) { const m = links[n * 4 + d]; if (m >= 0 && !walks(world, at(n), at(m))) links[n * 4 + d] = -1; }
  const both = (n, d) => { const m = links[n * 4 + d]; return m >= 0 && links[m * 4 + ((d + 2) % 4)] === n ? m : -1; };
  const far = (a, b) => Math.hypot(X[a] - X[b], Y[a] - Y[b], Z[a] - Z[b]);

  // what one reaches from the spawns and comes back from
  const home = new Uint8Array(N), queue = [0];
  home[0] = 1;
  for (let i = 0; i < queue.length; i++) for (let d = 0; d < 4; d++) { const m = both(queue[i], d); if (m >= 0 && !home[m]) { home[m] = 1; queue.push(m); } }

  // free steps around each
  const space = new Uint8Array(N).fill(ROOMY);
  let ring = queue.filter((n) => [0, 1, 2, 3].some((d) => both(n, d) < 0));
  for (const n of ring) space[n] = 0;
  for (let k = 1; k < ROOMY; k++) {
    const next = [];
    for (const n of ring) for (let d = 0; d < 4; d++) { const m = both(n, d); if (m >= 0 && space[m] > k) { space[m] = k; next.push(m); } }
    ring = next;
  }

  // points, in the middle of the places first, each with what is within a straight walk of it
  const points = [], owner = new Int32Array(N).fill(-1);
  const add = (n) => {
    const id = points.push(n) - 1, steps = new Map([[n, 0]]), todo = [n];
    for (let i = 0; i < todo.length; i++) {
      const m = todo[i];
      if (owner[m] < 0 || m === n) { if (m === n || (walks(world, at(n), at(m)) && walks(world, at(m), at(n)))) owner[m] = id; else continue; }
      if (steps.get(m) < REACH) for (let d = 0; d < 4; d++) { const o = both(m, d); if (o >= 0 && !steps.has(o)) { steps.set(o, steps.get(m) + 1); todo.push(o); } }
    }
    return id;
  };
  for (let s = ROOMY; s >= 0; s--) for (const n of queue) if (space[n] === s && owner[n] < 0) add(n);

  // where the surroundings of two points touch, one goes from one to the other: straight ahead, or by that place
  const touch = new Map();
  for (const n of queue) for (let d = 0; d < 2; d++) {
    const m = both(n, d);
    if (m < 0 || owner[m] === owner[n]) continue;
    const a = owner[n], b = owner[m], key = a < b ? `${a} ${b}` : `${b} ${a}`;
    const cost = far(points[a], n) + far(points[b], m) + (ROOMY - Math.min(space[n], space[m])) * 24;
    if (!(touch.get(key)?.cost <= cost)) touch.set(key, { cost, a, b, n, m });
  }
  const ways = points.map(() => new Set());
  const link = (a, b) => { ways[a].add(b); ways[b].add(a); };
  const point = (n) => { let id = points.indexOf(n); if (id < 0) { id = points.push(n) - 1; ways.push(new Set()); } return id; };
  for (const { a, b, n, m } of [...touch.values()].sort((p, q) => p.cost - q.cost)) {
    if (walks(world, at(points[a]), at(points[b])) && walks(world, at(points[b]), at(points[a]))) { link(a, b); continue; }
    if ([...ways[a]].some((c) => ways[c].has(b))) continue; // a third one leads there
    const p = point(n), q = point(m);
    if (p !== a) link(a, p);
    link(p, q);
    if (q !== b) link(q, b);
  }

  const sites = world.bombTargets.map((site) => {
    const inside = points.flatMap((n, i) => (world.inBombTarget(at(n)) === site ? [i] : []));
    return inside;
  });
  return { points: points.map((n) => at(n).map((v) => Math.ceil(v * 10) / 10)), // never into the floor
    ways: ways.map((w) => [...w].sort((a, b) => a - b)), sites };
}

if (process.argv[1]?.endsWith('ways.mjs')) {
  for (const [id, { file, stroll }] of Object.entries(MAPS)) {
    if (stroll || (process.argv[2] && process.argv[2] !== id)) continue;
    const ways = waysOf(new World(parseMap(fs.readFileSync(new URL(`../../maps/${file}.dsm`, import.meta.url)))));
    fs.writeFileSync(new URL(`../../maps/${id}.ways.json`, import.meta.url), JSON.stringify(ways) + '\n');
    console.log(id, ways.points.length, 'points,', ways.ways.flat().length / 2, 'ways, sites of', ways.sites.map((s) => s.length).join(' and '), 'points');
  }
}
