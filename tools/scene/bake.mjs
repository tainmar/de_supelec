// The light of the campus, computed by Blender (Cycles) on what the browser draws:
//   npm run light, for this and what the floors reflect (probes.mjs). MAP=rennes npm run light: the campus of Rennes
//   node tools/scene/bake.mjs [folder to keep the scene in]   → client/assets/light/ (rennes/ in it), client/render/fine-print.js
// BLENDER: where it is, if it is not in the PATH. SAMPLES: rays per sample of light, 2048 by default.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { alone } from '../check/heavy.mjs';
import { writeJoins } from './joins.mjs';
import { writePrint } from './print.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), HERE = path.join(ROOT, 'tools/scene');
registerHooks({ resolve: (name, context, next) => next(name.startsWith('/shared/') ? new URL(`../..${name}`, import.meta.url).href : name, context) });
const { parseMap, FACE_INTS, FACE_FLOATS } = await import('../../shared/mapdata.js');
const { World } = await import('../../shared/collision.js');
const { fineLayout, finePoints, WIDTH } = await import('../../client/render/fine-layout.js'), { areaOf } = await import('../../client/render/area.js'), { MAPS } = await import('../../shared/maps.js');
globalThis.Path2D ??= class {}; // textures.js draws with it, in a browser
const { trims } = await import('../../client/render/trim.js');

const id = process.env.MAP ?? 'campus', map = parseMap(fs.readFileSync(path.join(ROOT, `maps/${MAPS[id].file}.dsm`))), { faceInts: I, faceFloats: F, verts } = map;
const { faces, height, print } = fineLayout(map), points = finePoints(areaOf(map)), [nx, ny, nz] = points.map((a) => a.length);

// Tells whether something of trim.js covers a point of a wall that looks towards n.
function covered() {
  const SIDE = 16, OUT = 4, cubes = new Map(), key = (x, y, z) => ((Math.floor(x / SIDE) + 4096) * 8192 + Math.floor(y / SIDE) + 4096) * 512 + Math.floor(z / SIDE) + 64;
  for (const { pos, idx, afar } of trims(map).squares) for (let i = afar; i < idx.length; i += 3) {
    const t = [0, 1, 2].map((k) => pos.subarray(idx[i + k] * 3, idx[i + k] * 3 + 3)), [lo, hi] = [Math.min, Math.max].map((most) => [0, 1, 2].map((c) => most(t[0][c], t[1][c], t[2][c])));
    for (let x = Math.floor(lo[0] / SIDE) * SIDE; x <= hi[0]; x += SIDE) for (let y = Math.floor(lo[1] / SIDE) * SIDE; y <= hi[1]; y += SIDE) for (let z = Math.floor(lo[2] / SIDE) * SIDE; z <= hi[2]; z += SIDE) {
      const k = key(x, y, z);
      if (cubes.has(k)) cubes.get(k).push(t); else cubes.set(k, [t]);
    }
  }
  const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const before = (p, n, [a, b, c]) => { // the triangle is ahead of p, by less than OUT
    const e = less(b, a), f = less(c, a), h = cross(n, f), det = dot(e, h);
    if (Math.abs(det) < 1e-6) return false;
    const s = less(p, a), u = dot(s, h) / det, q = cross(s, e), v = dot(n, q) / det, d = dot(f, q) / det;
    return u >= 0 && v >= 0 && u + v <= 1 && d > 0.1 && d < OUT;
  };
  return (p, n) => [...new Set([0, OUT].map((d) => key(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d)))].some((k) => cubes.get(k)?.some((t) => before(p, n, t)));
}

// Every sample of light is a tiny square, that Blender lights as if it were white: four corners (axes of the map), in the
// order that makes it look away from the wall. What is buried in another wall has none, or a smaller one. So has what is
// under a trim: it is in the dark, which would show around the trim. It takes after the rest of its face (finish.py).
// open: for each one of the walls and floors, 1 if there is only the sky above.
const PARTS = Array.from({ length: 16 }, (_, i) => [i % 4, i >> 2]);
function squares(share, of) {
  const whole = new World(map), world = whole.sets[0], pixels = [], corners = [], open = [], under = covered();
  const buried = (p) => world.trace(p, [p[0], p[1], p[2] + 0.01], null).startsolid;
  const add = (pixel, square) => { pixels.push(pixel); for (const p of square) corners.push(p[0], p[1], p[2]); };
  for (const { fi, x, y, w, h, k } of [...faces.values()].filter((_, i) => i % of === share)) {
    const o = fi * FACE_FLOATS, q = fi * FACE_INTS, n = F.subarray(o, o + 3), count = I[q + 1], V = verts.subarray(I[q] * 3, (I[q] + count) * 3), d = n[0] * V[0] + n[1] * V[1] + n[2] * V[2];
    // the plane of the face, seen along one of the axes
    const ua = [0, 1, 2].find((a) => F[o + 11 + a]), va = [0, 1, 2].find((a) => F[o + 15 + a]), ax = 3 - ua - va, su = 1 / (k * F[o + 11 + ua]), sv = 1 / (k * F[o + 15 + va]), u0 = -F[o + 14] / F[o + 11 + ua], v0 = -F[o + 18] / F[o + 15 + va];
    let area = 0;
    for (let i = 0; i < count; i++) { const a = i * 3, b = ((i + 1) % count) * 3; area += V[a + ua] * V[b + va] - V[b + ua] * V[a + va]; }
    const sides = Array.from({ length: count }, (_, i) => { // [a, b, c]: a u + b v + c is the distance to a side, inside
      const a = i * 3, b = ((i + 1) % count) * 3, du = V[b + ua] - V[a + ua], dv = V[b + va] - V[a + va], l = Math.hypot(du, dv) * Math.sign(area) || 1;
      return [-dv / l, du / l, (dv * V[a + ua] - du * V[a + va]) / l];
    });
    const inside = (u, v) => { for (let pass = 0; pass < 2; pass++) for (const [a, b, c] of sides) { const off = a * u + b * v + c; if (off < 0.3) { u += a * (0.3 - off); v += b * (0.3 - off); } } return [u, v]; };
    const at = ([u, v], out) => { const p = [0, 0, 0]; p[ua] = u; p[va] = v; p[ax] = (d - n[ua] * u - n[va] * v) / n[ax]; return [p[0] + n[0] * out, p[1] + n[1] * out, p[2] + n[2] * out]; };
    const up = n[2] > 0.5 ? [0, 0, 1] : [n[0] * 0.7, n[1] * 0.7, n[2] * 0.7 + 0.7]; // where the sky is, for a floor or a wall
    const [e, f, g] = [[0, 0], [su, 0], [0, sv]].map((c) => at(c, 0)), s1 = f.map((c, a) => c - e[a]), s2 = g.map((c, a) => c - e[a]);
    const turn = (s1[1] * s2[2] - s1[2] * s2[1]) * n[0] + (s1[2] * s2[0] - s1[0] * s2[2]) * n[1] + (s1[0] * s2[1] - s1[1] * s2[0]) * n[2] > 0;
    const take = (shown) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const cu = u0 + i * su, cv = v0 + j * sv, free = [[-1, -1], [1, -1], [1, 1], [-1, 1]].filter(([a, b]) => !buried(at(inside(cu + a * su / 4, cv + b * sv / 4), 0.8)));
      if (!free.length) continue;
      const [a0, a1] = [Math.min(...free.map((c) => c[0])), Math.max(...free.map((c) => c[0]))], [b0, b1] = [Math.min(...free.map((c) => c[1])), Math.max(...free.map((c) => c[1]))];
      const edge = (c) => (c < 0 ? -0.45 : 0.45);
      let [l, r, lo, hi] = [a0 < 0 ? edge(-1) : 0.05, a1 > 0 ? edge(1) : -0.05, b0 < 0 ? edge(-1) : 0.05, b1 > 0 ? edge(1) : -0.05];
      const parts = PARTS.filter(([a, b]) => shown(at(inside(cu + (l + (r - l) * (a + 0.5) / 4) * su, cv + (lo + (hi - lo) * (b + 0.5) / 4) * sv), 0)));
      if (!parts.length) continue;
      const [x0, y0] = [0, 1].map((k) => Math.min(...parts.map((c) => c[k])) / 4), [x1, y1] = [0, 1].map((k) => (Math.max(...parts.map((c) => c[k])) + 1) / 4);
      [l, r, lo, hi] = [l + (r - l) * x0, l + (r - l) * x1, lo + (hi - lo) * y0, lo + (hi - lo) * y1];
      let four = [[l, lo], [r, lo], [r, hi], [l, hi]].map(([a, b]) => inside(cu + a * su, cv + b * sv));
      // over the edge of the face it shrinks, but never to nothing: along the edge, its corners fall in line
      const size = Math.abs((four[2][0] - four[0][0]) * (four[3][1] - four[1][1]) - (four[2][1] - four[0][1]) * (four[3][0] - four[1][0]));
      if (size < 0.5) { const [u, v] = inside(cu + (l + r) / 2 * su, cv + (lo + hi) / 2 * sv), s = Math.sign(su) * 0.15, t = Math.sign(sv) * 0.15; four = [[u - s, v - t], [u + s, v - t], [u + s, v + t], [u - s, v + t]]; }
      if (!turn) four.reverse();
      add((y + j) * WIDTH + x + i, four.map((p) => at(p, 0.3)));
      const eye = at(inside(cu + (l + r) / 2 * su, cv + (lo + hi) / 2 * sv), 4);
      open.push(whole.traceLine(eye, eye.map((c, a) => c + up[a] * 8000)).sky ? 1 : 0);
    } };
    const before = pixels.length;
    take((p) => !under(p, n));
    if (pixels.length === before) take(() => true); // nobody sees this face
  }
  // then the points in the air, each seen from six sides
  for (let i = share; i < nx * ny * nz; i += of) {
    const p = [points[0][i % nx], points[1][Math.floor(i / nx) % ny], points[2][Math.floor(i / nx / ny)]];
    if (buried(p)) continue;
    for (let s = 0; s < 6; s++) {
      const a = s >> 1, u = (a + 1) % 3, v = (a + 2) % 3, sign = s % 2 ? -1 : 1;
      add(height * WIDTH + i * 6 + s, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [...p]; q[u] += i * 0.5; q[v] += j * 0.5 * sign; return q; }));
    }
  }
  return { pixels: Uint32Array.from(pixels), corners: Float32Array.from(corners), open: Uint8Array.from(open) };
}

if (!isMainThread) {
  parentPort.postMessage(squares(workerData.share, workerData.of));
} else {
  const folder = process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), 'scene-'));
  execFileSync(process.execPath, [path.join(HERE, 'export.mjs'), folder], { stdio: 'inherit' });
  const of = Math.max(1, Math.min(16, os.availableParallelism() - 2)), rows = height + Math.ceil((nx * ny * nz * 6) / WIDTH);
  const parts = await Promise.all(Array.from({ length: of }, (_, share) => new Promise((ok, ko) => { const w = new Worker(new URL(import.meta.url), { workerData: { share, of } }); w.once('message', ok); w.once('error', ko); })));
  for (const name of ['pixels', 'corners', 'open']) { const file = fs.openSync(path.join(folder, `${name}.bin`), 'w'); for (const p of parts) fs.writeSync(file, Buffer.from(p[name].buffer)); fs.closeSync(file); }
  writeJoins(folder, { faces, height, WIDTH }, new World(map).sets[0]);
  const { sun, sunlight } = JSON.parse(fs.readFileSync(path.join(folder, 'scene.json'))), out = path.join(ROOT, 'client/assets/light', id === 'campus' ? '' : id); // the sun: axes of three.js
  fs.mkdirSync(out, { recursive: true });
  const facing = [...faces.keys()].map((fi) => { const n = F.subarray(fi * FACE_FLOATS, fi * FACE_FLOATS + 3); return (n[0] * sun[0] - n[1] * sun[2] + n[2] * sun[1]) * Math.max(...sunlight); });
  fs.writeFileSync(path.join(folder, 'plan.json'), JSON.stringify({ width: WIDTH, height, rows, points: [nx, ny, nz], faces: [...faces.values()].map(({ x, y, w, h, e, sharp }) => [x, y, w, h, e, sharp ? 1 : 0]), facing, outdoor: [...faces.values()].map(({ outdoor }) => (outdoor ? 1 : 0)), samples: Number(process.env.SAMPLES ?? 2048), out }));
  console.log(`${faces.size} faces, ${parts.reduce((t, p) => t + p.pixels.length, 0)} samples of light, picture of ${WIDTH} x ${height}`);
  await alone(() => execFileSync(process.env.BLENDER ?? 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(HERE, 'bake.py'), '--', HERE, folder], { stdio: 'inherit' }));
  await writePrint(id, { print });
  process.exit(0);
}
