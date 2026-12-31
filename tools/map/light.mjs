// Lightmap baker: direct light of the "light" entities, glow of the sky, and what surfaces send back to each other
// (global illumination), traced against the world's brushes. The direct light of the sun (light_environment) is left
// out, only its bounces are kept: the client adds it, with sharp shadows (client/render/sun.js).
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { World } from '../../shared/collision.js';
import { crown } from '../../shared/trees.js';
import { FACE_INTS, FACE_FLOATS, CONTENTS } from '../../shared/mapdata.js';

// Response fitted on the lightmaps of the original map: they held direct light only.
export const TONE = { scale: 30.5, gamma: 0.49 };
const BOUNCE = 0.75; // strength of the bounced light, which the original did not have
const CELL = 32, RAYS = 384, REACH = 24000, FAR_LIGHT = 1400;

const lightsOf = (map) => map.entities.filter((e) => e.classname === 'light').map((e) => {
  const c = (e._light || e.light || '255 255 255 200').split(/\s+/).map(Number);
  const [r, g, b, i = 200] = c.length >= 3 ? c : [255, 255, 255, c[0]];
  return { o: e.origin.split(/\s+/).map(Number), c: [r, g, b].map((x) => (x / 255) * i) };
});

// light_environment: angles "pitch yaw 0" the light travels along, _light the sun, _sky the glow of the sky.
const sunOf = (map) => {
  const e = map.entities.find((x) => x.classname === 'light_environment');
  if (!e) return null;
  const [pitch, yaw] = e.angles.split(/\s+/).map((x) => (Number(x) * Math.PI) / 180);
  const rgb = (s) => { const [r, g, b, i] = s.split(/\s+/).map(Number); return [r, g, b].map((x) => ((x / 255) * i) / 1e4); };
  return { to: [-Math.cos(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch)], sun: rgb(e._light), sky: rgb(e._sky) };
};

// Leaves are drawn by the client: here each env_tree is an ellipsoid that lets part of the sun through.
const LEAK = 0.22;
const crownsOf = (map) => map.entities.filter((e) => e.classname === 'env_tree').map((e) => {
  const [x, y, z] = e.origin.split(/\s+/).map(Number), { r, z0, z1 } = crown(e.kind, Number(e.height));
  return { o: [x, y, z + (z0 + z1) / 2], r: [r, r, (z1 - z0) / 2] };
});

export async function bake(map, textures, { bounces = 4, threads = Math.min(20, os.availableParallelism()), linear = false } = {}) {
  const n = map.lighting.length;
  const total = new Float32Array(new SharedArrayBuffer(n * 4)); // everything that arrives
  const last = new Float32Array(new SharedArrayBuffer(n * 4)); // what the latest pass added
  const numFaces = map.faceInts.length / FACE_INTS;
  const order = Array.from({ length: numFaces }, (_, i) => i).filter((i) => map.faceInts[i * FACE_INTS + 3] >= 0);
  const refl = map.textures.map((t) => textures[t.name].reflect || [0.5, 0.5, 0.5]);
  const workers = Array.from({ length: threads }, (_, k) => new Worker(new URL(import.meta.url), { workerData: { map, refl, total, last, faces: order.filter((_, i) => i % threads === k) } }));
  const pass = (msg) => Promise.all(workers.map((w) => new Promise((ok, ko) => {
    w.once('message', ok); w.once('error', ko); w.postMessage(msg);
  })));
  for (let b = 0; b <= bounces; b++) {
    const grid = b ? radiosity(map, refl, last) : null;
    const done = await pass({ bounce: b, grid });
    // workers hand back their own luxels so that a pass never reads what it is writing
    for (const list of done) for (const { ofs, data, sun } of list) for (let i = 0; i < data.length; i++) { last[ofs + i] = data[i] + (sun?.[i] ?? 0); total[ofs + i] += data[i]; }
  }
  await Promise.all(workers.map((w) => w.terminate()));
  if (linear) return total;
  for (let i = 0; i < n; i++) map.lighting[i] = tone(total[i]);
  lightLeaves(map);
  return total;
}

// The edges of a door that opens are buried in its frame where the map draws it: they take the light of its two sides.
export function lightLeaves(map) {
  const { faceInts: I, faceFloats: F, lighting: L } = map;
  for (const e of map.entities) if (e.pivot) {
    const m = map.models[Number(e.model.slice(1))], faces = Array.from({ length: m.numfaces }, (_, i) => m.firstface + i);
    const luxels = (f) => { const o = f * FACE_INTS; return [I[o + 3], I[o + 4] * I[o + 5]]; }, sum = [0, 0, 0];
    const normal = (f) => F.subarray(f * FACE_FLOATS, f * FACE_FLOATS + 3), [x, y] = normal(faces.reduce((a, b) => (luxels(b)[1] > luxels(a)[1] ? b : a))); // the largest, however the door is turned
    const isSide = (f) => Math.abs(normal(f)[0] * x + normal(f)[1] * y) > 0.9;
    let count = 0;
    for (const f of faces.filter(isSide)) { const [at, k] = luxels(f); for (let i = 0; i < k * 3; i++) sum[i % 3] += L[at + i]; count += k; }
    for (const f of faces.filter((x) => !isSide(x))) { const [at, k] = luxels(f); for (let i = 0; i < k * 3; i++) L[at + i] = Math.round(sum[i % 3] / count); }
  }
}

export const tone = (x) => Math.max(0, Math.min(255, Math.round(255 * Math.pow(TONE.scale * x, TONE.gamma))));

// Position of a luxel on its face's plane.
function luxel(F, f, i, j) {
  const o = f * FACE_FLOATS, n = [F[o], F[o + 1], F[o + 2]];
  return { n, ua: [11, 12, 13].findIndex((k) => F[o + k] !== 0), va: [15, 16, 17].findIndex((k) => F[o + k] !== 0), o, i, j };
}
function place(map, f, i, j, d) {
  const F = map.faceFloats, { n, ua, va, o } = luxel(F, f, i, j), ax = 3 - ua - va, p = [0, 0, 0];
  p[ua] = (i - F[o + 14]) / F[o + 11 + ua]; p[va] = (j - F[o + 18]) / F[o + 15 + va];
  p[ax] = (d - n[ua] * p[ua] - n[va] * p[va]) / n[ax];
  return p;
}
const planeD = (map, f) => { const v = map.faceInts[f * FACE_INTS] * 3, o = f * FACE_FLOATS; return map.faceFloats[o] * map.verts[v] + map.faceFloats[o + 1] * map.verts[v + 1] + map.faceFloats[o + 2] * map.verts[v + 2]; };

// Bounced light varies slowly: average it between neighbouring samples, to hide the few rays it is made of.
function soften(data, w, h) {
  const tmp = new Float32Array(data.length), K = [0.375, 0.25, 0.0625];
  for (let pass = 0; pass < 3; pass++) for (const [from, to, sx, sy] of [[data, tmp, 1, 0], [tmp, data, 0, 1]]) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += K[Math.abs(k)] * from[(Math.min(h - 1, Math.max(0, j + k * sy)) * w + Math.min(w - 1, Math.max(0, i + k * sx))) * 3 + c];
    to[(j * w + i) * 3 + c] = sum;
  }
}

const side = (n) => { const a = n.map(Math.abs), k = a.indexOf(Math.max(...a)); return k * 2 + (n[k] < 0 ? 1 : 0); };
const cellKey = (p, s) => ((Math.floor(p[0] / CELL) + 512) * 1024 + Math.floor(p[1] / CELL) + 512) * 1024 * 8 + (Math.floor(p[2] / CELL) + 64) * 8 + s;

// Light leaving the surfaces, averaged in small cells of space (one value per facing direction).
function radiosity(map, refl, last) {
  const acc = new Map(), I = map.faceInts, world = map.models[0];
  for (let f = world.firstface; f < world.firstface + world.numfaces; f++) {
    const ofs = I[f * FACE_INTS + 3], w = I[f * FACE_INTS + 4], h = I[f * FACE_INTS + 5];
    if (ofs < 0) continue;
    const o = f * FACE_FLOATS, n = [map.faceFloats[o], map.faceFloats[o + 1], map.faceFloats[o + 2]], s = side(n), d = planeD(map, f), r = refl[I[f * FACE_INTS + 2]];
    const cells = Math.round(1 / Math.max(...map.faceFloats.subarray(o + 11, o + 14)) / CELL), steps = cells > 1 ? Array.from({ length: cells }, (_, k) => (k + 0.5) / cells - 0.5) : [0];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const q = ofs + (j * w + i) * 3;
      for (const di of steps) for (const dj of steps) { // a coarse sample fills every cell it covers
        const k = cellKey(place(map, f, i + di, j + dj, d), s);
        let a = acc.get(k);
        if (!a) acc.set(k, a = [0, 0, 0, 0]);
        for (let c = 0; c < 3; c++) a[c] += last[q + c] * r[c];
        a[3]++;
      }
    }
  }
  for (const a of acc.values()) for (let c = 0; c < 3; c++) a[c] /= a[3];
  return { keys: Float64Array.from(acc.keys()), light: Float32Array.from([...acc.values()].flatMap((a) => a.slice(0, 3))) };
}

if (!isMainThread && workerData?.refl) {
  const { map, faces } = workerData;
  const world = new World(map).sets[0];
  const lights = lightsOf(map), env = sunOf(map), crowns = env ? crownsOf(map) : [];
  const shade = (p, near) => near.some(({ o, r }) => { // does the ray towards the sun cross one of these crowns?
    let a = 0, b = 0, c = -1;
    for (let k = 0; k < 3; k++) { const q = (p[k] - o[k]) / r[k], v = env.to[k] / r[k]; a += v * v; b += q * v; c += q * q; }
    return b * b > a * c && (b < 0 || c < 0);
  }) ? LEAK : 1;
  const dirs = Array.from({ length: RAYS }, (_, i) => { // cosine-weighted hemisphere
    const u = (i + 0.5) / RAYS, a = i * 2.399963;
    return [Math.sqrt(u) * Math.cos(a), Math.sqrt(u) * Math.sin(a), Math.sqrt(1 - u)];
  });
  const free = (a, b) => { const t = world.trace(a, b, null); return t.fraction === 1 && !t.startsolid; };
  const off = (p, n, k = 1) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];

  const nearestIn = (poly, n, c, p) => { // closest point of a convex polygon, kept a little inside
    let q = p;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...e) || 1;
      const m = [(e[1] * n[2] - e[2] * n[1]) / l, (e[2] * n[0] - e[0] * n[2]) / l, (e[0] * n[1] - e[1] * n[0]) / l]; // outwards
      const x = (q[0] - a[0]) * m[0] + (q[1] - a[1]) * m[1] + (q[2] - a[2]) * m[2];
      if (x > -0.5) q = off(q, m, -x - 0.5);
    }
    return [0, 1, 2].map((k) => q[k] + (c[k] - q[k]) * 0.002);
  };

  const seen = new Map(); // face -> what each ray of each luxel meets: a cell, the sky (SKY) or nothing (NONE)
  const SKY = -1, NONE = -2;
  let cells = null; // key of a cell -> its rank, the same for all the bounces
  const spots = new Map(); // face -> sample points
  const samples = (f) => {
    if (spots.has(f)) return spots.get(f);
    const I = map.faceInts, o = f * FACE_INTS, n = [...map.faceFloats.subarray(f * FACE_FLOATS, f * FACE_FLOATS + 3)], d = planeD(map, f);
    const poly = Array.from({ length: I[o + 1] }, (_, k) => [...map.verts.subarray((I[o] + k) * 3, (I[o] + k) * 3 + 3)]);
    const c = [0, 1, 2].map((k) => poly.reduce((t, p) => t + p[k], 0) / poly.length);
    const out = [];
    for (let j = 0; j < I[o + 5]; j++) for (let i = 0; i < I[o + 4]; i++) {
      const pts = [];
      for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25]]) {
        const p = place(map, f, i + a, j + b, d), q = nearestIn(poly, n, c, p);
        pts.push(off(free(off(q, n), off(p, n)) ? p : q, n));
      }
      out.push(pts);
    }
    spots.set(f, { n, out });
    return spots.get(f);
  };

  parentPort.on('message', ({ bounce, grid }) => {
    const res = [];
    if (grid) cells ??= new Map(Array.from(grid.keys, (k, i) => [k, i]));
    for (const f of faces) {
      const { n, out } = samples(f);
      const data = new Float32Array(out.length * 3);
      let sun = null;
      if (!bounce) {
        const facing = env ? env.to[0] * n[0] + env.to[1] * n[1] + env.to[2] * n[2] : 0;
        const c0 = out[out.length >> 1][0], size = Math.max(...out.map((pts) => Math.hypot(pts[0][0] - c0[0], pts[0][1] - c0[1], pts[0][2] - c0[2])));
        const near = facing > 0 ? crowns.filter(({ o, r }) => { // crowns whose shadow can reach this face
          const v = [o[0] - c0[0], o[1] - c0[1], o[2] - c0[2]], t = v[0] * env.to[0] + v[1] * env.to[1] + v[2] * env.to[2];
          return Math.hypot(v[0] - env.to[0] * t, v[1] - env.to[1] * t, v[2] - env.to[2] * t) < size + Math.max(...r);
        }) : [];
        if (facing > 0) sun = new Float32Array(data.length);
        if (facing > 0) out.forEach((pts, k) => {
          for (const p of pts) {
            const t = world.trace(p, off(p, env.to, 24000), null);
            if (t.fraction < 1 && !t.startsolid && t.contents === CONTENTS.SKY) for (let c = 0, lit = shade(p, near); c < 3; c++) sun[k * 3 + c] += (env.sun[c] * facing * lit) / 4;
          }
        });
        const p0 = out[0][0], reach = lights.filter((l) => (l.o[0] - p0[0]) * n[0] + (l.o[1] - p0[1]) * n[1] + (l.o[2] - p0[2]) * n[2] > 0);
        out.forEach((pts, k) => {
          for (const p of pts) for (const l of reach) {
            const v = [l.o[0] - p[0], l.o[1] - p[1], l.o[2] - p[2]], d2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
            if (d2 > FAR_LIGHT * FAR_LIGHT) continue;
            const cos = (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / Math.sqrt(d2);
            if (cos <= 0 || !free(p, l.o)) continue;
            const e = cos / Math.max(d2, 64) / 4;
            for (let c = 0; c < 3; c++) data[k * 3 + c] += l.c[c] * e;
          }
        });
      } else {
        let hits = seen.get(f);
        if (!hits) {
          seen.set(f, hits = new Int32Array(out.length * RAYS).fill(NONE));
          const a = Math.abs(n[2]) > 0.7 ? [1, 0, 0] : [0, 0, 1];
          const u = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]], l = Math.hypot(...u);
          for (let c = 0; c < 3; c++) u[c] /= l;
          const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
          const rays = dirs.map((h) => [0, 1, 2].map((c) => (u[c] * h[0] + v[c] * h[1] + n[c] * h[2]) * REACH));
          out.forEach((pts, k) => {
            const p = [0, 1, 2].map((c) => (pts[0][c] + pts[2][c]) / 2);
            rays.forEach((r, i) => {
              const t = world.trace(p, [p[0] + r[0], p[1] + r[1], p[2] + r[2]], null);
              if (t.fraction === 1 || t.startsolid) return;
              hits[k * RAYS + i] = t.contents === CONTENTS.SKY ? SKY : cells.get(cellKey(off(t.endpos, t.normal, -0.06), side(t.normal))) ?? NONE;
            });
          });
        }
        for (let q = 0; q < hits.length; q++) {
          const h = hits[q], k = Math.floor(q / RAYS) * 3;
          if (h >= 0) for (let c = 0; c < 3; c++) data[k + c] += (grid.light[h * 3 + c] * BOUNCE) / RAYS;
          else if (h === SKY && env && bounce === 1) for (let c = 0; c < 3; c++) data[k + c] += env.sky[c] / RAYS;
        }
      }
      if (bounce) soften(data, map.faceInts[f * FACE_INTS + 4], map.faceInts[f * FACE_INTS + 5]);
      res.push({ ofs: map.faceInts[f * FACE_INTS + 3], data, sun });
    }
    parentPort.postMessage(res);
  });
}
