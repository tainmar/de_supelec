// The bodies with fewer triangles, for people seen from further away:
//   node tools/characters/lighter.mjs [police1 …]        (after build.mjs, and before fold.mjs; twenty seconds)
// Adds them to each .glb of client/assets/models/players/, or to those named. Nothing moves and no vertex is added: a lighter body only leaves some
// of them out, so it is another list of triangles over the vertices that the graphics card already has.
// Edges are collapsed one by one, starting with those that change the shape least (Garland and Heckbert, Surface Simplification
// Using Quadric Error Metrics, 1997).
import './node-three.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { read } from './fold.mjs';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/assets/models/players');
// Triangles: from near by, the head as it is and 1500 for the rest; then for all of it.
export const LEVELS = [{ rest: 1500 }, 2500, 600], POLICE = [{ rest: 900 }, 1800, 500]; // the police are the heaviest files
const FACE = 25, HAND = 4; // how much more a mistake costs on the head, and on the fingers

class Heap {
  constructor() { this.a = []; }
  push(x) {
    const { a } = this;
    let i = a.push(x) - 1;
    for (let p; i > 0 && a[p = (i - 1) >> 1].cost > x.cost; i = p) a[i] = a[p];
    a[i] = x;
  }
  pop() {
    const { a } = this, top = a[0], x = a.pop();
    if (!a.length) return top;
    let i = 0;
    for (let c; (c = 2 * i + 1) < a.length; i = c) {
      if (c + 1 < a.length && a[c + 1].cost < a[c].cost) c++;
      if (a[c].cost >= x.cost) break;
      a[i] = a[c];
    }
    a[i] = x;
    return top;
  }
}

// Squared distance to planes: [xx, xy, xz, xw, yy, yz, yw, zz, zw, ww]
const plane = ([x, y, z], w, k) => [x * x, x * y, x * z, x * w, y * y, y * z, y * w, z * z, z * w, w * w].map((v) => v * k);
const far = (q, [x, y, z]) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// What nobody can see: the inside of the mouth, the lining of the clothes. It would come through once what covers it is
// simpler. Pictures from everywhere around, in which each triangle leaves its number.
// Taken from near enough: an eye has to be larger than a point of the picture. of: the triangles that are looked at, which fill it.
function hidden(at, list, of = () => true) {
  const SIZE = 700, VIEWS = 80, seen = new Uint32Array(list.length), looked = list.filter(of).flat(), box = [0, 1, 2].map((k) => { let low = Infinity, high = -Infinity; for (const v of looked) { low = Math.min(low, at[v][k]); high = Math.max(high, at[v][k]); } return [low, high]; });
  const middle = box.map(([a, b]) => (a + b) / 2), scale = SIZE / Math.hypot(...box.map(([a, b]) => b - a));
  for (let n = 0; n < VIEWS; n++) {
    const z = 1 - (2 * n + 1) / VIEWS, r = Math.sqrt(1 - z * z), a = n * 2.399963, eye = [r * Math.cos(a), r * Math.sin(a), z];
    const right = cross(eye, Math.abs(z) < 0.9 ? [0, 0, 1] : [1, 0, 0]).map((v, _, all) => v / Math.hypot(...all)), up = cross(right, eye);
    const depth = new Float32Array(SIZE * SIZE).fill(-Infinity), who = new Int32Array(SIZE * SIZE).fill(-1);
    const flat = at.map((p) => { const d = sub(p, middle); return [dot(d, right) * scale + SIZE / 2, dot(d, up) * scale + SIZE / 2, dot(d, eye)]; });
    list.forEach((f, i) => {
      const [a, b, c] = f.map((v) => flat[v]), area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (!area) return;
      const [x0, x1] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])], [y0, y1] = [Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])];
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(SIZE - 1, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(SIZE - 1, x1); x++) {
        const px = Math.min(x1, Math.max(x0, x + 0.5)), py = Math.min(y1, Math.max(y0, y + 0.5));
        const u = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / area, v = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / area;
        if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
        const d = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]), at = y * SIZE + x;
        if (d > depth[at]) { depth[at] = d; who[at] = i; }
      }
    });
    for (const i of new Set(who)) if (i >= 0) seen[i]++;
  }
  return list.map((f, i) => of(f) && seen[i] < 2);
}

// geometry: position, uv, skinIndex, skinWeight, index. targets: numbers of triangles, from the most to the least.
// head: the number of its bone. It is where one looks first. hands: those of the hands and the fingers.
export function lighter({ attributes: { position: P, uv: U, skinIndex: I, skinWeight: W }, index }, targets, head = -1, hands = []) {
  const n = P.count, at = Array.from({ length: n }, (_, v) => [P.getX(v), P.getY(v), P.getZ(v)]);
  // vertices of the same place, on both sides of a seam of the picture, move together
  const place = new Int32Array(n), wedges = [], known = new Map();
  for (let v = 0; v < n; v++) {
    const key = at[v].map((x) => Math.round(x * 500)).join();
    if (!known.has(key)) { known.set(key, wedges.length); wedges.push([]); }
    wedges[place[v] = known.get(key)].push(v);
  }
  const here = wedges.map((w) => at[w[0]]);
  const size = Math.max(...[0, 1, 2].map((k) => Math.max(...here.map((p) => p[k])) - Math.min(...here.map((p) => p[k]))));
  // how much each bone holds a place
  const held = wedges.map(([v]) => { const m = new Map(); for (const g of ['getX', 'getY', 'getZ', 'getW']) if (W[g](v) > 0) m.set(I[g](v), (m.get(I[g](v)) ?? 0) + W[g](v)); return m; });
  const apart = (a, b) => { let d = 0; for (const [bone, w] of held[a]) d += Math.abs(w - (held[b].get(bone) ?? 0)); for (const [bone, w] of held[b]) if (!held[a].has(bone)) d += w; return d / 2; };

  const faces = [], around = wedges.map(() => new Set());
  for (let i = 0; i < index.count; i += 3) {
    const f = [index.getX(i), index.getX(i + 1), index.getX(i + 2)], [a, b, c] = f.map((v) => place[v]);
    if (a === b || b === c || a === c) continue;
    for (const p of [a, b, c]) around[p].add(faces.length);
    faces.push(f);
  }
  const headed = (p) => (held[p].get(head) ?? 0) > 0.5, ofHead = (f) => f.filter((v) => headed(place[v])).length > 1;
  const near = head < 0 ? [] : hidden(at, faces, ofHead);
  hidden(at, faces, (f) => !ofHead(f) || head < 0).forEach((h, f) => { if (h || near[f]) { for (const v of faces[f]) around[place[v]].delete(f); faces[f] = null; } });
  let left = faces.filter(Boolean).length;
  const normal = ([a, b, c]) => cross(sub(at[b], at[a]), sub(at[c], at[a]));
  const quadrics = wedges.map(() => new Array(10).fill(0));
  const add = (p, q) => { for (let k = 0; k < 10; k++) quadrics[p][k] += q[k]; };
  const edges = new Map();
  for (const f of faces.filter(Boolean)) {
    const m = normal(f), area = Math.hypot(...m) || 1e-9, unit = m.map((x) => x / area);
    for (const v of f) add(place[v], plane(unit, -dot(unit, at[v]), area));
    for (let k = 0; k < 3; k++) {
      const a = f[k], b = f[(k + 1) % 3], key = [place[a], place[b]].sort((x, y) => x - y).join();
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push({ a, b, unit });
    }
  }
  // Open edges (sleeves, hair) and seams of the picture hold their line, the first ones more
  for (const list of edges.values()) {
    const { a, b, unit } = list[0], other = list[1];
    const open = list.length === 1, seam = other && !([a, b].includes(other.a) && [a, b].includes(other.b));
    if (!open && !seam) continue;
    const along = sub(at[b], at[a]), side = cross(along, unit), l = Math.hypot(...side) || 1e-9, d = side.map((x) => x / l);
    for (const v of [a, b]) add(place[v], plane(d, -dot(d, at[v]), dot(along, along) * (open ? 4 : 1)));
  }

  // What the picture shows must stay in its place too, or faces smear: along each triangle the place in the picture is a
  // slope, and leaving it costs like leaving the surface (Hoppe, New Quadric Metric for Simplifying Meshes with Appearance
  // Attributes, 1999). For each vertex: a quadric, what goes with u and with v, and the area.
  const PICTURE = size * 0.5, uv = (v) => [U.getX(v) * PICTURE, U.getY(v) * PICTURE], drawn = Array.from({ length: n }, () => new Array(19).fill(0));
  for (const f of faces.filter(Boolean)) {
    const [a, b, c] = f, e = sub(at[b], at[a]), g = sub(at[c], at[a]), m = cross(e, g), mm = dot(m, m);
    if (mm < 1e-12) continue;
    const area = Math.sqrt(mm), x = cross(g, m), y = cross(m, e), [ua, ub, uc] = f.map(uv);
    for (const k of [0, 1]) {
      const slope = [0, 1, 2].map((i) => (x[i] * (ub[k] - ua[k]) + y[i] * (uc[k] - ua[k])) / mm), base = ua[k] - dot(slope, at[a]);
      const q = plane(slope, base, area);
      for (const v of f) {
        for (let i = 0; i < 10; i++) drawn[v][i] += q[i];
        for (let i = 0; i < 4; i++) drawn[v][10 + 4 * k + i] += area * (i < 3 ? slope[i] : base);
        drawn[v][18] += area / 2;
      }
    }
  }
  const smear = (d, p, w) => { const [u, v] = uv(w); return Math.max(0, far(d, p) - 2 * u * (dot(d.slice(10, 13), p) + d[13]) - 2 * v * (dot(d.slice(14, 17), p) + d[17]) + (u * u + v * v) * d[18]); };

  const stamp = new Int32Array(wedges.length), gone = new Uint8Array(wedges.length), heap = new Heap();
  const beside = (p) => { const s = new Set(); for (const f of around[p]) for (const v of faces[f]) if (place[v] !== p) s.add(place[v]); return s; };
  // Which vertex of the place q takes over from each one of p: the one it shares an edge with, or the nearest in the picture.
  const heirs = (p, q) => {
    const to = new Map(), used = new Set();
    for (const f of around[p]) for (const v of faces[f]) if (place[v] === p) used.add(v);
    for (const f of around[p]) { const v = faces[f].find((x) => place[x] === p), w = faces[f].find((x) => place[x] === q); if (w !== undefined && !to.has(v)) to.set(v, w); }
    const reach = [...to].reduce((m, [v, w]) => Math.max(m, Math.hypot(U.getX(v) - U.getX(w), U.getY(v) - U.getY(w))), 0);
    for (const v of used) if (!to.has(v)) {
      let best = null, least = reach * 2 + 0.004;
      for (const w of wedges[q]) { const d = Math.hypot(U.getX(v) - U.getX(w), U.getY(v) - U.getY(w)); if (d < least) { least = d; best = w; } }
      if (best === null) return null;
      to.set(v, best);
    }
    return to;
  };
  let whole = typeof targets[0] === 'object'; // the head stays as it is
  const offer = (p, q) => {
    if (whole && (headed(p) || headed(q))) return;
    const to = heirs(p, q);
    if (!to) return;
    let sum = far(quadrics[p], here[q]) + far(quadrics[q], here[q]);
    for (const [v, w] of to) sum += smear(drawn[v], here[q], w) + smear(drawn[w], here[q], w);
    const gap = sub(here[p], here[q]), long = dot(gap, gap);
    // two places that different bones hold go apart when the body moves
    const cost = Math.max(0, sum) + long * long * 1e-3 / size + long * size * 0.02 * apart(p, q) ** 2;
    const dear = 1 + (FACE - 1) * (held[p].get(head) ?? 0) + (HAND - 1) * hands.reduce((s, b) => s + (held[p].get(b) ?? 0), 0);
    heap.push({ cost: cost * dear, p, q, sp: stamp[p], sq: stamp[q] });
  };
  for (let p = 0; p < wedges.length; p++) for (const q of beside(p)) offer(p, q);

  const collapse = (p, q) => {
    const to = heirs(p, q);
    if (!to) return false;
    const moved = [];
    for (const f of around[p]) {
      if (faces[f].some((v) => place[v] === q)) continue;
      const then = faces[f].map((v) => to.get(v) ?? v), a = normal(faces[f]), b = normal(then), la = Math.hypot(...a), lb = Math.hypot(...b);
      if (lb < 1e-9 || dot(a, b) < 0.25 * la * lb) return false; // turned over, or flat
      moved.push([f, then]);
    }
    const near = beside(p);
    for (const f of [...around[p]]) if (faces[f].some((v) => place[v] === q)) { for (const v of faces[f]) around[place[v]].delete(f); faces[f] = null; left--; }
    for (const [f, then] of moved) { faces[f] = then; around[q].add(f); }
    around[p].clear();
    gone[p] = 1;
    add(q, quadrics[p]);
    for (const [v, w] of to) for (let k = 0; k < 19; k++) drawn[w][k] += drawn[v][k];
    stamp[q]++;
    for (const r of beside(q)) { offer(q, r); offer(r, q); }
    for (const r of near) if (r !== q && !gone[r]) for (const s of beside(r)) if (s === q) offer(r, s);
    return true;
  };

  return targets.map((target) => {
    let most = target;
    if (typeof target === 'object') most = target.rest + faces.filter((f) => f && f.some((v) => headed(place[v]))).length;
    else if (whole) { whole = false; for (let p = 0; p < wedges.length; p++) if (!gone[p]) for (const q of beside(p)) if (headed(p) || headed(q)) offer(p, q); }
    while (left > most && heap.a.length) {
      const { p, q, sp, sq } = heap.pop();
      if (gone[p] || gone[q] || sp !== stamp[p] || sq !== stamp[q]) continue;
      collapse(p, q);
    }
    return Uint16Array.from(faces.filter(Boolean).flat());
  });
}

// Beside the whole body, in its file: a list of all their triangles, and where each level is in it.
function join(file, levels) {
  const b = Buffer.from(read(file)), long = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + long)), old = json.extras?.lighter;
  let bin = b.subarray(28 + long);
  if (old) { bin = bin.subarray(0, json.bufferViews[old.view].byteOffset); json.bufferViews.length = old.view; }
  const pad = (x, by, n = 4) => Buffer.concat([x, Buffer.alloc((n - x.length % n) % n, by)]);
  bin = pad(bin, 0);
  let start = 0;
  const lists = Buffer.concat(levels.map((l) => Buffer.from(l.buffer)));
  delete json.extras;
  if (levels.length) json.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: lists.length });
  if (levels.length) json.extras = { lighter: { view: json.bufferViews.length - 1, levels: levels.map((l) => { const at = [start, l.length]; start += l.length; return at; }) } };
  bin = pad(Buffer.concat([bin, lists]), 0);
  json.buffers[0].byteLength = bin.length;
  const text = pad(Buffer.from(JSON.stringify(json)), ' '), part = (type, x) => { const h = Buffer.alloc(8); h.writeUInt32LE(x.length); h.write(type, 4, 'latin1'); return Buffer.concat([h, x]); };
  const body = Buffer.concat([part('JSON', text), part('BIN\0', bin)]), head = Buffer.alloc(12);
  head.write('glTF', 'latin1'); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body.length, 8);
  fs.writeFileSync(file, Buffer.concat([head, body]));
}

async function all(only) {
  for (const name of fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !/^(moves|gestures)/.test(f) && (!only.length || only.includes(f.slice(0, -4)))).sort()) {
    const file = path.join(DIR, name), { scene } = await new GLTFLoader().parseAsync(read(file), '');
    const { geometry, skeleton } = scene.getObjectByProperty('isSkinnedMesh', true);
    const bones = skeleton.bones.map((b) => b.name), hands = [...bones.keys()].filter((i) => /Hand|Finger/.test(bones[i])), levels = lighter(geometry, /^police/.test(name) ? POLICE : LEVELS, bones.indexOf('Bip01_Head'), hands);
    join(file, levels);
    console.log(name, [geometry.index.count, ...levels.map((l) => l.length)].map((v) => v / 3).join(' > '), 'triangles');
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await all(process.argv.slice(2));
