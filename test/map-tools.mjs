// Shared by the tests of the compiled maps: where a player can go, walking through way points, looking for holes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { parseMap, FACE_INTS, FACE_FLOATS } from '../shared/mapdata.js';
import { MAPS } from '../shared/maps.js';
import { World, DIST_EPSILON } from '../shared/collision.js';
import { BTN } from '../shared/constants.js';
import { newPlayerState, playerMove, moveFromButtons } from '../shared/pmove.js';
import { build, faceLight, readSources } from '../tools/map/compile.mjs';

export function openMap(id) {
  const map = parseMap(fs.readFileSync(new URL(`../maps/${MAPS[id].file}.dsm`, import.meta.url)));
  return { id, map, world: new World(map) };
}

export function assertUpToDate({ id, map }) {
  const textures = JSON.parse(fs.readFileSync(new URL('../maps/textures.json', import.meta.url), 'utf8'));
  const fresh = build(readSources(id), textures, MAPS[id]);
  // not assert.deepEqual: on buffers this large, writing out the differences takes tens of gigabytes
  const stale = ['planes', 'brushes', 'verts', 'faceInts', 'faceFloats'].filter((k) => !Buffer.from(map[k].buffer).equals(Buffer.from(fresh[k].buffer)));
  if (!isDeepStrictEqual(map.entities, fresh.entities)) stale.push('entities');
  const lighting = map.lighting ?? fs.readFileSync(new URL(`../maps/${MAPS[id].file}.light`, import.meta.url)); // apart for the campus
  if (lighting.length !== fresh.lighting.length) stale.push('lighting');
  else if (!Buffer.from(map.faceLight).equals(Buffer.from(faceLight({ faceInts: map.faceInts, lighting })))) stale.push('faceLight');
  assert.equal(stale.join(', '), '', 'the compiled map differs from its sources: run npm run map');
}

let seed = 7;
const rnd = (a, b) => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return a + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a); };

// Everywhere a player can walk, climb or drop to from the spawns, on a coarse grid of standing positions.
export function reachable({ world }, G = 16) {
  const key = (x, y, z) => `${x},${y},${Math.round(z / 8)}`;
  const seen = new Map(), queue = [];
  const drop = (x, y, z) => { const t = world.playerTrace([x, y, z], [x, y, z - 400], 0); return t.startsolid || t.fraction === 1 ? null : t.endpos[2]; };
  const push = (x, y, z) => { const g = drop(x, y, z); if (g === null) return; const k = key(x, y, g); if (!seen.has(k)) { seen.set(k, [x, y, g]); queue.push([x, y, g]); } };
  for (const s of [...world.spawns[1], ...world.spawns[2]]) push(Math.round(s.origin[0] / G) * G, Math.round(s.origin[1] / G) * G, s.origin[2] + 1);
  while (queue.length) {
    const [x, y, z] = queue.pop();
    for (const [dx, dy] of [[G, 0], [-G, 0], [0, G], [0, -G]]) for (const up of [0.1, 18, 44]) {
      const a = [x, y, z + up];
      if (world.playerTrace([x, y, z], a, 0).fraction < 1) break;
      if (world.playerTrace(a, [x + dx, y + dy, a[2]], 0).fraction === 1) { push(x + dx, y + dy, a[2]); break; }
    }
  }
  return [...seen.values()];
}

// Walks a player through way points with the game's own movement code.
export function stroll({ world }, ...points) {
  const ps = newPlayerState();
  ps.origin = [...points[0]];
  for (const p of points.slice(1)) {
    let n = 0;
    while (Math.hypot(p[0] - ps.origin[0], p[1] - ps.origin[1]) > 12 && n++ < 1500) {
      const yaw = (Math.atan2(p[1] - ps.origin[1], p[0] - ps.origin[0]) * 180) / Math.PI;
      playerMove(ps, { buttons: BTN.FORWARD, ...moveFromButtons(BTN.FORWARD, 250), pitch: 0, yaw }, world, { maxspeed: 250 });
    }
    assert.ok(n < 1500, `stuck at ${ps.origin.map(Math.round)} on the way to ${p}`);
  }
  return ps.origin[2] - 36;
}
export const near = (a, b, what = 'height') => assert.ok(Math.abs(a - b) < 4, `${what}: ${a}, expected ${b}`);

// Whatever a player looks at is drawn: rays from the places in walk, in every direction.
export function assertNoHole({ map, world }, walk, rays = 60000, towards = null) {
  const byPlane = new Map(), m = map.models[0];
  for (let f = m.firstface; f < m.firstface + m.numfaces; f++) {
    const o = f * FACE_FLOATS, n = [...map.faceFloats.subarray(o, o + 3)], v = map.faceInts[f * FACE_INTS];
    const w = Array.from({ length: map.faceInts[f * FACE_INTS + 1] }, (_, i) => [...map.verts.subarray((v + i) * 3, (v + i) * 3 + 3)]);
    const k = Math.round(n[0] * w[0][0] + n[1] * w[0][1] + n[2] * w[0][2]);
    for (const q of [k - 1, k, k + 1]) { if (!byPlane.has(q)) byPlane.set(q, []); byPlane.get(q).push({ n, w }); }
  }
  const drawn = (p, n) => (byPlane.get(Math.round(p[0] * n[0] + p[1] * n[1] + p[2] * n[2])) || []).some((f) => {
    if (f.n[0] * n[0] + f.n[1] * n[1] + f.n[2] * n[2] < 0.999) return false;
    return f.w.every((a, i) => {
      const b = f.w[(i + 1) % f.w.length], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], l = Math.hypot(...e);
      return l < 3 || ((e[1] * r[2] - e[2] * r[1]) * n[0] + (e[2] * r[0] - e[0] * r[2]) * n[1] + (e[0] * r[1] - e[1] * r[0]) * n[2]) / l > -0.3;
    });
  });
  // furniture and cars: invisible blocks here, drawn by client/objects
  const wide = { car: 93, counter: 90, oven: 120, cafeFitout: 190, range: 88, trayReturn: 78, coopebar: 108 }; // the largest: how far they reach from their middle
  const tall = { board: 98, oven: 142, range: 109 }; // the tallest: the flue of the oven goes up to the ceiling, the range has its hood
  const props = map.entities.filter((e) => e.classname === 'env_prop').map((e) => ({ at: e.origin.split(' ').map(Number), reach: wide[e.kind] ?? 70, top: tall[e.kind] ?? 95 }));
  const furniture = (p) => props.some(({ at, reach, top }) => Math.hypot(p[0] - at[0], p[1] - at[1]) < reach && p[2] > at[2] - 1 && p[2] < at[2] + top);
  const holes = [];
  for (let i = 0; i < rays; i++) {
    const p = walk[Math.floor(rnd(0, walk.length))], eye = [p[0], p[1], p[2] + 28];
    let a = rnd(0, Math.PI * 2), z = rnd(-1, 1), c = Math.sqrt(1 - z * z);
    if (towards) { const [x, y, h] = eye.map((v, k) => rnd(towards[0][k], towards[1][k]) - v), l = Math.hypot(x, y, h); a = Math.atan2(y, x); z = h / l; c = Math.hypot(x, y) / l; }
    const t = world.sets[0].trace(eye, [eye[0] + Math.cos(a) * c * 24000, eye[1] + Math.sin(a) * c * 24000, eye[2] + z * 24000], null);
    // the trace stops a hair before the surface; along a wall that hair is long, so go to the surface itself
    const d = [Math.cos(a) * c, Math.sin(a) * c, z], along = DIST_EPSILON / -(d[0] * t.normal[0] + d[1] * t.normal[1] + d[2] * t.normal[2]);
    const hit = t.endpos.map((v, k) => v + d[k] * along);
    if (t.fraction === 1 || !drawn(hit, t.normal) && !furniture(hit)) holes.push(`${eye.map(Math.round)} -> ${t.fraction === 1 ? 'outside' : t.endpos.map(Math.round)}`);
  }
  assert.deepEqual(holes.slice(0, 20), [], `${holes.length} rays see through`);
}

// The corners beside the lecture theatres by the south entrance: lawn up to the wall, and nothing over it but the sky.
export function assertBareCorners({ map, world }) {
  const lawns = Array.from({ length: map.models[0].numfaces }, (_, i) => map.models[0].firstface + i).filter((f) => map.textures[map.faceInts[f * FACE_INTS + 2]].name === 'grass').map((f) => { const n = [...map.faceFloats.subarray(f * FACE_FLOATS, f * FACE_FLOATS + 3)], v = map.faceInts[f * FACE_INTS] * 3; return { n, out: n[0] * map.verts[v] + n[1] * map.verts[v + 1] + n[2] * map.verts[v + 2] }; });
  const line = (x0, x1, y0, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 40); return Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); };
  for (const [name, points, wall] of [
    ['south of the Mesny theatre', [...line(-1840, -1117, -1823, -1823), ...line(-1117, -1117, -1840, -2100)], [[-1856, -2110, 190], [-1095, -1801, 460]]],
    ['north of the Mesny theatre', [...line(-1840, -1540, -1038, -1038), ...line(-1541, -1541, -1020, -820)], [[-1856, -1060, 190], [-1496, -820, 460]]],
    ['south of the Boucherot theatre', [...line(1215, 1960, -1823, -1823), ...line(1215, 1215, -1840, -2100)], [[1193, -2110, 190], [1991, -1801, 460]]],
  ]) {
    const eyes = points.map(([x, y]) => {
      const down = world.playerTrace([x, y, 340], [x, y, 0], 0), feet = down.endpos[2] - 36, up = world.sets[0].trace([x, y, feet + 1], [x, y, 3000], null);
      assert.ok(!down.startsolid && lawns.some((n) => [[x, y], [x + 15.9, y], [x - 15.9, y], [x, y + 15.9], [x, y - 15.9]].some(([a, b]) => Math.abs(n.out - n.n[0] * a - n.n[1] * b - n.n[2] * feet) < 1)), `${name}, at ${Math.round(x)} ${Math.round(y)} one stands at ${Math.round(feet)}, not on the lawn`);
      assert.ok(up.fraction === 1 || up.endpos[2] > 1100, `${name}, at ${Math.round(x)} ${Math.round(y)} there is a roof at ${Math.round(up.endpos[2])}`);
      return down.endpos;
    });
    assertNoHole({ map, world }, eyes, 3000, wall);
  }
}
