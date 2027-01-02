// Computes what can be seen of the campus from each place where one can stand, so that a phone draws nothing else:
//   npm run sight, or MAP=rennes npm run sight for the campus of Rennes
// Writes client/assets/sight.bin.gz or sight-rennes.bin.gz, read by client/render/sight.js. To run again when walls or doors move, after compiling:
// test/sight.test.mjs tells. No graphics card needed, but all the cores for a few minutes. Counter-Strike does the same with
// its maps.
//
// Space is cut in boxes. From many points of each box where eyes can be, rays leave in all directions and mark the boxes
// they cross, until a wall stops them; then others are aimed at each box not seen yet, or small ones far away would be
// missed. Doors are taken for open, and nobody hides behind furniture or trees.
import fs from 'node:fs';
import os from 'node:os';
import { gzipSync } from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseMap, isPane, FACE_INTS, FACE_FLOATS } from '../../shared/mapdata.js';
import { MAPS } from '../../shared/maps.js';
import { World } from '../../shared/collision.js';
import { walkable } from './walkable.mjs';

const RAYS = Number(process.env.RAYS ?? 1024), POINTS = Number(process.env.POINTS ?? 48); // a quarter of the points in the open, where a step changes little
const AIMED = Number(process.env.AIMED ?? 24), TARGETS = 32; // then rays aimed at what has not been seen, and how many places to aim at in each box
const ROWS = 1500;
const EYES = [28, 46, 64, 92, 122]; // above the feet: crouching, standing, jumping, on a table
const TURNS = Number(process.env.TURNS ?? 6); // from how many sides the camera looks at the player, at each position

// ---- the walls, as triangles in a tree of boxes: [box of a node (6), first triangle or left child, count or 0]
function wallsOf(map) {
  const { faceInts: I, faceFloats: F, verts: V, textures, models } = map, tri = [], m = models[0];
  for (let f = m.firstface; f < m.firstface + m.numfaces; f++) {
    const o = f * FACE_INTS, name = textures[I[o + 2]].name;
    if (name.startsWith('{')) continue; // leaves and wire: one sees through
    const p = (k) => [...V.subarray((I[o] + k) * 3, (I[o] + k) * 3 + 3)], n = F.subarray(f * FACE_FLOATS, f * FACE_FLOATS + 3), a = p(0);
    if (name.toLowerCase() === 'sky' && isPane(Array.from({ length: I[o + 1] }, (_, k) => p(k)))) continue; // a window
    for (let k = 1; k + 1 < I[o + 1]; k++) { const b = p(k), c = p(k + 1); tri.push([...a, ...b.map((v, i) => v - a[i]), ...c.map((v, i) => v - a[i]), ...n]); }
  }
  const nodes = [], sorted = [], none = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const grow = (q, o) => { for (let k = 0; k < 3; k++) { if (o[k] < q[k]) q[k] = o[k]; if (o[k + 3] > q[k + 3]) q[k + 3] = o[k + 3]; } return q; };
  const half = (q) => { const [x, y, z] = [q[3] - q[0], q[4] - q[1], q[5] - q[2]]; return x < 0 ? 0 : x * y + y * z + z * x; };
  const items = tri.map((t) => { const q = none(); for (let k = 0; k < 3; k++) { q[k] = Math.min(t[k], t[k] + t[k + 3], t[k] + t[k + 6]); q[k + 3] = Math.max(t[k], t[k] + t[k + 3], t[k] + t[k + 6]); } return { t, q }; });
  const build = (list) => {
    const at = nodes.length, b = list.reduce((q, i) => grow(q, i.q), none());
    nodes.push([...b, 0, 0]);
    // cut where rays have the least to test on each side: sixteen slices along each axis
    let best = half(b) * list.length, cut = null;
    for (let k = 0; k < 3 && list.length > 2; k++) {
      const mid = (i) => i.q[k] + i.q[k + 3], lo = Math.min(...list.map(mid)), hi = Math.max(...list.map(mid)), slice = (i) => Math.min(15, Math.floor((mid(i) - lo) / (hi - lo) * 16));
      if (hi - lo < 1e-6) continue;
      const bins = Array.from({ length: 16 }, () => [none(), 0]);
      for (const i of list) { const g = bins[slice(i)]; grow(g[0], i.q); g[1]++; }
      for (let c = 1; c < 16; c++) {
        const [l, r] = [bins.slice(0, c), bins.slice(c)].map((side) => half(side.reduce((q, g) => grow(q, g[0]), none())) * side.reduce((t, g) => t + g[1], 0));
        if (l + r + half(b) < best) { best = l + r + half(b); cut = (i) => slice(i) < c; }
      }
    }
    if (!cut) { nodes[at][6] = sorted.length; nodes[at][7] = list.length; sorted.push(...list.map((i) => i.t)); return at; }
    build(list.filter(cut));
    nodes[at][6] = build(list.filter((i) => !cut(i))); // the other child follows its parent
    return at;
  };
  build(items);
  return { nodes: Float32Array.from(nodes.flat()), tris: Float32Array.from(sorted.flat()) };
}

// How far a ray goes before a wall that faces it, at most far.
function reach({ nodes: N, tris: T }, stack, x, y, z, dx, dy, dz, far) {
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  let top = 0;
  stack[top++] = 0;
  while (top) {
    const n = stack[--top] * 8;
    let a = (N[n] - x) * ix, b = (N[n + 3] - x) * ix, lo = Math.min(a, b), hi = Math.max(a, b);
    a = (N[n + 1] - y) * iy; b = (N[n + 4] - y) * iy; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    a = (N[n + 2] - z) * iz; b = (N[n + 5] - z) * iz; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    if (hi < Math.max(lo, 0) - 1e-3 || lo > far) continue;
    const count = N[n + 7];
    if (!count) { // the nearest child first
      const l = n + 8, r = N[n + 6] * 8, near = (N[l] + N[l + 3] - N[r] - N[r + 3]) * dx + (N[l + 1] + N[l + 4] - N[r + 1] - N[r + 4]) * dy + (N[l + 2] + N[l + 5] - N[r + 2] - N[r + 5]) * dz < 0;
      stack[top++] = (near ? r : l) / 8; stack[top++] = (near ? l : r) / 8;
      continue;
    }
    for (let t = N[n + 6] * 12, end = t + count * 12; t < end; t += 12) {
      if (dx * T[t + 9] + dy * T[t + 10] + dz * T[t + 11] >= 0) continue; // from behind
      const ax = T[t + 3], ay = T[t + 4], az = T[t + 5], bx = T[t + 6], by = T[t + 7], bz = T[t + 8];
      const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz;
      if (Math.abs(det) < 1e-9) continue;
      const sx = x - T[t], sy = y - T[t + 1], sz = z - T[t + 2], u = (sx * px + sy * py + sz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const d = (bx * qx + by * qy + bz * qz) / det;
      if (d > 0 && d < far) far = d;
    }
  }
  return far;
}

// Places on the walls of each box, spread over their surface: [x, y, z, normal] each.
function targetsOf({ tris: T }, { from, size, n, number, count }) {
  const lists = Array.from({ length: count }, () => []), seen = new Uint32Array(count);
  let seed = 7;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let t = 0; t < T.length; t += 12) {
    const a = T.subarray(t + 3, t + 6), b = T.subarray(t + 6, t + 9), area = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2;
    for (let i = Math.ceil(area / 600); i > 0; i--) {
      let u = rnd(), v = rnd();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const p = [0, 1, 2].map((k) => T[t + k] + a[k] * u + b[k] * v + T[t + 9 + k] * 0.1), [x, y, z] = p.map((q, k) => Math.min(n[k] - 1, Math.floor((q - from[k]) / size[k]))), at = number[x + n[0] * (y + n[1] * z)];
      if (at < 0) continue;
      const slot = seen[at]++ < TARGETS ? seen[at] - 1 : Math.floor(rnd() * seen[at]); // the same chance for all
      if (slot < TARGETS) lists[at][slot] = [...p, T[t + 9], T[t + 10], T[t + 11]];
    }
  }
  return lists;
}

if (!isMainThread) {
  const { walls, boxes, eyes, targets } = workerData, { from, size, n, number } = boxes, stack = new Int32Array(256);
  const dirs = Array.from({ length: RAYS }, (_, i) => { const w = 1 - 2 * (i + 0.5) / RAYS, a = i * 2.399963, r = Math.sqrt(1 - w * w); return [r * Math.cos(a), r * Math.sin(a), w]; });
  // Marks the boxes along a ray, as far as it goes.
  const cross = (seen, x, y, z, dx, dy, dz, far) => {
    let i = Math.floor((x - from[0]) / size[0]), j = Math.floor((y - from[1]) / size[1]), h = Math.floor((z - from[2]) / size[2]);
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sh = dz > 0 ? 1 : -1;
    let ti = (from[0] + (i + (dx > 0)) * size[0] - x) / dx, tj = (from[1] + (j + (dy > 0)) * size[1] - y) / dy, th = (from[2] + (h + (dz > 0)) * size[2] - z) / dz;
    while (i >= 0 && j >= 0 && h >= 0 && i < n[0] && j < n[1]) {
      if (h === n[2] - 1 && sh > 0) th = Infinity;
      const at = number[i + n[0] * (j + n[1] * h)];
      if (at >= 0) seen[at >> 3] |= 1 << (at & 7);
      const t = Math.min(ti, tj, th);
      if (t > far) break;
      if (t === ti) { i += si; ti += size[0] / Math.abs(dx); } else if (t === tj) { j += sj; tj += size[1] / Math.abs(dy); } else { h += sh; th += size[2] / Math.abs(dz); }
    }
  };
  parentPort.on('message', (cell) => {
    if (cell === null) return parentPort.close();
    const seen = new Uint8Array(Math.ceil(boxes.count / 8)), list = eyes.get(cell);
    list.forEach(([x, y, z], k) => {
      const turn = k * 0.7548777 % 1 * Math.PI * 2, c = Math.cos(turn), s = Math.sin(turn), tilt = k * 0.5698403 % 1 * Math.PI * 2, ct = Math.cos(tilt), st = Math.sin(tilt);
      for (const [a, b, w] of dirs) {
        const p = a * c - b * s, q = a * s + b * c, dx = p || 1e-9, dy = q * ct - w * st || 1e-9, dz = q * st + w * ct || 1e-9;
        cross(seen, x, y, z, dx, dy, dz, reach(walls, stack, x, y, z, dx, dy, dz, 30000) + 0.5);
      }
    });
    targets.forEach((places, at) => {
      for (let k = 0, aimed = 0; k < AIMED * 3 && aimed < AIMED && places.length && !(seen[at >> 3] >> (at & 7) & 1); k++) {
        const [x, y, z] = list[(k * 7 + at) % list.length], [tx, ty, tz, nx, ny, nz] = places[(k * 5 + (k / TARGETS | 0)) % places.length], far = Math.hypot(tx - x, ty - y, tz - z), dx = (tx - x) / far || 1e-9, dy = (ty - y) / far || 1e-9, dz = (tz - z) / far || 1e-9;
        if (nx * dx + ny * dy + nz * dz >= 0) continue; // its back
        aimed++;
        if (reach(walls, stack, x, y, z, dx, dy, dz, far) >= far - 0.5) cross(seen, x, y, z, dx, dy, dz, far);
      }
    });
    parentPort.postMessage({ cell, seen });
  });
} else {
  registerHooks({ resolve: (name, context, next) => next(name.startsWith('/shared/') ? new URL(`../..${name}`, import.meta.url).href : name, context) });
  const { boxesOf, sightPrint, sightFile } = await import('../../client/render/sight.js'), id = process.env.MAP ?? 'campus', name = sightFile(id);
  const { ChaseCamera } = await import('../../client/chase.js');
  const t0 = Date.now(), s = () => `${((Date.now() - t0) / 1000).toFixed(1)} s`;
  const map = parseMap(fs.readFileSync(new URL(`../../maps/${MAPS[id].file}.dsm`, import.meta.url))), world = new World(map), solid = world.sets[0];
  const boxes = boxesOf(map), { from, size, n, number } = boxes, bytes = Math.ceil(boxes.count / 8);
  const at = (p) => { const [i, j, h] = p.map((v, k) => Math.min(n[k] - 1, Math.floor((v - from[k]) / size[k]))); return i + n[0] * (j + n[1] * h); };

  // points where eyes can be, by box: well apart, and none inside a wall
  const all = new Map(), { X, Y, Z } = walkable(world), chase = new ChaseCamera();
  const add = (p) => { const k = at(p); if (!all.has(k)) all.set(k, []); all.get(k).push(p); };
  for (let i = 0; i < X.length; i++) {
    for (const up of EYES) {
      const p = [X[i] + 0.37, Y[i] + 0.41, Z[i] - 36 + up];
      if (up > 64 && solid.trace([p[0], p[1], Z[i]], p, null).fraction < 1) break;
      add(p);
    }
    // the camera behind the player goes where nobody stands: over a table, a wall, a drop. As far as it can, or on its way
    for (let k = 0; k < TURNS; k++) {
      const n = i * TURNS + k, part = (step) => n * step % 1, eye = [X[i] + 0.37, Y[i] + 0.41, Z[i] + 28];
      chase.reset();
      const p = chase.place(world, eye, part(0.7548777) * 60 - 20, (k + part(0.5698403)) * 360 / TURNS, 1e9, part(0.8191725)), way = k % 3 ? 1 : part(0.6710436);
      add(p.map((v, c) => eye[c] + (v - eye[c]) * way));
    }
  }
  const eyes = new Map([...all].map(([k, list]) => { // each one as far as possible from those already chosen
    const best = list.map(() => Infinity), chosen = [list[0]];
    const open = solid.trace(list[0], [list[0][0], list[0][1], 1500], null).fraction === 1, most = Math.min(open ? POINTS / 4 : POINTS, list.length);
    while (chosen.length < most) {
      const [x, y, z] = chosen.at(-1);
      let far = 0;
      list.forEach((p, i) => { best[i] = Math.min(best[i], (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2); if (best[i] > best[far]) far = i; });
      if (!best[far]) break;
      chosen.push(list[far]);
    }
    return [k, chosen];
  }));
  const cells = [...eyes.keys()].sort((a, b) => a - b), rows = new Map(), walls = wallsOf(map), targets = targetsOf(walls, boxes);
  console.log(`${X.length} positions, ${cells.length} boxes with eyes, ${boxes.count} with something to see (${s()})`);
  const todo = [...cells];
  await Promise.all(Array.from({ length: os.availableParallelism() }, () => new Promise((ok, ko) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { walls, boxes, eyes, targets } }), next = () => w.postMessage(todo.pop() ?? null);
    w.on('message', ({ cell, seen }) => { rows.set(cell, seen); next(); }); w.on('error', ko); w.on('exit', ok);
    next();
  })));
  // who is seen sees
  const has = (row, c) => { const k = number[c]; return k < 0 || row[k >> 3] >> (k & 7) & 1; };
  let more = 0, sum = 0;
  for (const a of cells) for (const b of cells) if (number[b] >= 0 && has(rows.get(a), b) && !has(rows.get(b), a)) { rows.get(b)[number[a] >> 3] |= 1 << (number[a] & 7); more++; }
  for (const c of cells) for (const v of rows.get(c)) sum += v.toString(2).replaceAll('0', '').length;
  // Places side by side that see almost the same are given all that one or the other sees, until few enough are left.
  const words = (row) => { const w = new Uint32Array(Math.ceil(bytes / 4)); new Uint8Array(w.buffer).set(row); return w; };
  const bits = (v) => { v -= v >>> 1 & 0x55555555; v = (v & 0x33333333) + (v >>> 2 & 0x33333333); return Math.imul(v + (v >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24; };
  const groups = new Map(cells.map((c) => { const row = words(rows.get(c)); return [c, { cells: [c], row, size: row.reduce((t, v) => t + bits(v), 0), near: new Set() }]; }));
  const beside = [1, n[0], n[0] * n[1]];
  for (const c of cells) for (const d of beside) if (groups.has(c + d)) { groups.get(c).near.add(c + d); groups.get(c + d).near.add(c); }
  const cost = (a, b) => { let both = 0; for (let k = 0; k < a.row.length; k++) both += bits(a.row[k] | b.row[k]); return (both / a.size - 1) * a.cells.length + (both / b.size - 1) * b.cells.length; };
  const pairs = [], offer = (a, b) => pairs.push([cost(groups.get(a), groups.get(b)), a, b, groups.get(a), groups.get(b)]);
  for (const [a, { near }] of groups) for (const b of near) if (a < b) offer(a, b);
  pairs.sort((p, q) => q[0] - p[0]);
  const insert = (p) => { let lo = 0, hi = pairs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (pairs[m][0] > p[0]) lo = m + 1; else hi = m; } pairs.splice(lo, 0, p); };
  while (groups.size > ROWS && pairs.length) {
    const [, a, b, ga, gb] = pairs.pop();
    if (groups.get(a) !== ga || groups.get(b) !== gb) continue; // one of them has grown since
    const row = ga.row.map((v, k) => v | gb.row[k]), near = new Set([...ga.near, ...gb.near]);
    near.delete(a); near.delete(b); groups.delete(b);
    groups.set(a, { cells: [...ga.cells, ...gb.cells], row, size: row.reduce((t, v) => t + bits(v), 0), near });
    for (const c of near) { const g = { ...groups.get(c), near: new Set(groups.get(c).near) }; g.near.delete(b); g.near.add(a); groups.get(c).near = g.near; insert([cost(groups.get(a), groups.get(c)), a, c, groups.get(a), groups.get(c)]); }
  }
  const list = [...groups.values()].sort((a, b) => a.cells[0] - b.cells[0]);
  const wide = list.reduce((t, g) => t + g.size * g.cells.length, 0);

  // the file: see the constructor of Sight
  const out = Buffer.alloc(12 + cells.length * 4 + list.length * bytes), places = list.flatMap((g, i) => g.cells.map((c) => [c, i]));
  [cells.length, list.length, sightPrint(map)].forEach((v, k) => out.writeUInt32LE(v, k * 4));
  places.forEach(([c, i], k) => { out.writeUInt16LE(c, 12 + k * 2); out.writeUInt16LE(i, 12 + (places.length + k) * 2); });
  list.forEach((g, i) => { const row = new Uint8Array(g.row.buffer), before = i ? new Uint8Array(list[i - 1].row.buffer) : null; for (let k = 0; k < bytes; k++) out[12 + cells.length * 4 + i * bytes + k] = row[k] ^ (before ? before[k] : 0); });
  const small = gzipSync(out, { level: 9 });
  fs.writeFileSync(process.env.OUT ?? new URL(`../../client/assets/${name}`, import.meta.url), small);
  console.log(`client/assets/${name} : ${(small.length / 1024).toFixed(0)} KB, ${(out.length / 1024).toFixed(0)} KB unpacked; ${more} more seen the other way; boxes seen from each: ${(sum / cells.length).toFixed(0)}, ${(wide / cells.length).toFixed(0)} with those beside it, of ${boxes.count} (${s()})`);
}
