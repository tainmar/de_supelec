// From parsed .map entities to the brushes, planes and visible polygons of the compiled map.
import { dot, cross, norm, clip, area, solid, sub, bounds, boxSides } from './geom.mjs';

const NODRAW = new Set(['null', 'clip', 'aaatrigger', 'origin', 'hint', 'skip']);
export const CLIP = -8, SKY = -6, SOLID = -2;

export function toSolid(b, file) {
  const s = solid(b.sides);
  if (!s) throw new Error(`${file}:${b.line}: brosse vide ou ouverte`);
  const names = b.sides.map((x) => x.tex.toLowerCase());
  s.contents = names.includes('sky') ? SKY : names.every((n) => n === 'clip') ? CLIP : SOLID;
  return s;
}

// Extra planes so that a box sliding past an edge stops where the box really touches it:
// one per axis, and one per edge crossed with each axis.
export function bevels(s) {
  const pts = s.sides.flatMap((x) => x.w);
  const out = [], have = (n) => [...s.sides, ...out].some((o) => dot(o.n, n) > 0.99999);
  const add = (n) => {
    if (have(n)) return;
    const d = Math.max(...pts.map((p) => dot(n, p)));
    out.push({ n, d });
  };
  for (let k = 0; k < 3; k++) for (const e of [1, -1]) { const n = [0, 0, 0]; n[k] = e; add(n); }
  if (s.sides.every((x) => x.n.some((c) => Math.abs(c) === 1))) return out;
  for (const f of s.sides) for (let i = 0; i < f.w.length; i++) {
    const e = sub(f.w[(i + 1) % f.w.length], f.w[i]);
    if (Math.hypot(...e) < 0.1) continue;
    const u = norm(e);
    if (u.some((c) => Math.abs(c) > 0.9999)) continue;
    for (let k = 0; k < 3; k++) for (const sg of [1, -1]) {
      const a = [0, 0, 0]; a[k] = sg;
      const c = cross(u, a);
      if (Math.hypot(...c) < 0.01) continue;
      const n = norm(c), d = dot(n, f.w[i]);
      if (pts.every((p) => dot(n, p) <= d + 0.02)) add(n); // only where the whole brush lies behind
    }
  }
  return out;
}

const overlap = (a, b, e = 0.01) => { for (let k = 0; k < 3; k++) if (a.mins[k] > b.maxs[k] + e || b.mins[k] > a.maxs[k] + e) return false; return true; };

function subtract(w, b) { // parts of polygon w outside brush b
  const sides = b.sides.concat(boxSides(b.mins, b.maxs)); // the box bounds sharp wedges, whose sides alone hardly do
  let rest = w;
  for (const s of sides) { rest = clip(rest, s.n, s.d); if (!rest) return [w]; }
  if (area(rest) < 0.05) return [w];
  const out = [];
  rest = w;
  for (const s of sides) {
    if (!rest.some((p) => dot(s.n, p) > s.d + 0.01)) continue; // nothing on the outer side
    const o = clip(rest, s.n, s.d, -1);
    if (o && area(o) > 0.05) out.push(o);
    rest = clip(rest, s.n, s.d) || rest;
  }
  return out;
}

// Visible polygons of a list of brushes: every drawn side minus what the other brushes cover.
// Detail brushes (furniture) do not cut the walls and floors they stand on, which would only shred them.
export function visibleFaces(solids) {
  const faces = [];
  const order = solids.map((_, i) => i).sort((a, b) => solids[a].mins[0] - solids[b].mins[0]);
  solids.forEach((a, i) => {
    if (a.contents === CLIP) return;
    const near = [];
    for (const j of order) {
      if (solids[j].mins[0] > a.maxs[0] + 0.01) break;
      if (j !== i && solids[j].contents !== CLIP && (a.detail || !solids[j].detail) && overlap(a, solids[j])) near.push(j);
    }
    for (const s of a.sides) {
      if (NODRAW.has(s.tex.toLowerCase())) continue;
      let parts = [s.w];
      for (const j of near) {
        const b = solids[j];
        // two brushes sharing the same surface: the first one that shows it draws it
        const twin = b.sides.find((o) => dot(o.n, s.n) > 0.9999 && Math.abs(o.d - s.d) < 0.02);
        if (twin && (j > i || NODRAW.has(twin.tex.toLowerCase()))) continue;
        parts = parts.flatMap((w) => subtract(w, b));
        if (!parts.length) break;
      }
      const S = [...s.u.slice(0, 3).map((x) => x / s.su), s.u[3]], T = [...s.v.slice(0, 3).map((x) => x / s.sv), s.v[3]];
      for (const w of parts) faces.push({ n: s.n, d: s.d, tex: s.tex, s: S, t: T, w });
    }
  });
  return faces;
}

const near = (a, b, e = 0.02) => Math.abs(a[0] - b[0]) < e && Math.abs(a[1] - b[1]) < e && Math.abs(a[2] - b[2]) < e;
const MAX = 1600; // longest side of a merged polygon

function join(a, b, n) {
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const p = a[i], q = a[(i + 1) % a.length];
    if (!near(p, b[(j + 1) % b.length]) || !near(q, b[j])) continue;
    const w = [];
    for (let k = 1; k <= a.length; k++) w.push(a[(i + k) % a.length]); // q ... p
    for (let k = 2; k < b.length; k++) w.push(b[(j + k) % b.length]);
    const out = [];
    for (let k = 0; k < w.length; k++) {
      const u = norm(sub(w[k], w[(k + w.length - 1) % w.length])), v = norm(sub(w[(k + 1) % w.length], w[k]));
      const t = dot(cross(u, v), n);
      if (t < -0.0005) return null;
      if (t > 0.0005) out.push(w[k]);
    }
    const { mins, maxs } = bounds(out);
    if (out.length < 3 || maxs.some((x, k) => x - mins[k] > MAX)) return null;
    return out;
  }
  return null;
}

// Joins neighbouring polygons of the same surface back into larger convex ones.
export function mergeFaces(faces) {
  const groups = new Map();
  for (const f of faces) {
    const k = [f.tex, ...f.n.map((x) => x.toFixed(3)), f.d.toFixed(1), ...f.s.map((x) => x.toFixed(3)), ...f.t.map((x) => x.toFixed(3))].join();
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  const out = [];
  for (const g of groups.values()) {
    for (let i = 0; i < g.length; i++) {
      for (let j = 0; g[i] && j < g.length; j++) {
        if (j === i || !g[j]) continue;
        const w = join(g[i].w, g[j].w, g[i].n);
        if (w) { g[i] = { ...g[i], w }; g[j] = null; j = -1; }
      }
    }
    out.push(...g.filter(Boolean));
  }
  return out;
}

// Adds to each polygon the corners of its neighbours that lie on its edges: no cracks between them.
export function fixJunctions(faces) {
  const C = 64, grid = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  for (const f of faces) for (const p of f.w) {
    const k = key(...p.map((x) => Math.floor(x / C)));
    if (!grid.has(k)) grid.set(k, []);
    const l = grid.get(k);
    if (!l.some((q) => near(p, q))) l.push(p);
  }
  for (const f of faces) {
    const w = [];
    for (let i = 0; i < f.w.length; i++) {
      const a = f.w[i], b = f.w[(i + 1) % f.w.length], e = sub(b, a), len = Math.hypot(...e), u = norm(e), on = [];
      const lo = a.map((x, k) => Math.floor((Math.min(x, b[k]) - 0.1) / C)), hi = a.map((x, k) => Math.floor((Math.max(x, b[k]) + 0.1) / C));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const p of grid.get(key(x, y, z)) || []) {
        const r = sub(p, a), t = dot(r, u);
        if (t < 0.05 || t > len - 0.05) continue;
        if (Math.hypot(r[0] - u[0] * t, r[1] - u[1] * t, r[2] - u[2] * t) < 0.05) on.push([t, p]);
      }
      w.push(a, ...on.sort((p, q) => p[0] - q[0]).map((x) => x[1]).filter((p, k, l) => !k || !near(p, l[k - 1])));
    }
    f.w = w;
  }
  return faces;
}
