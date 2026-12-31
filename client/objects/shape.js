// Tools that every object of the library is modelled with: rounded boxes and cushions (block), bent tubes (tube), turned
// shapes (turn), free surfaces (sheet). An improvement here improves all the objects.
import { PALETTE } from '../render/details.js';
import { Numbers } from '../render/numbers.js';

export const TAU = Math.PI * 2;
const EDGE = 1.2; // the widest rounded edge that a phone draws with fewer points
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// One of a list, at random.
export const pick = (r, list) => list[Math.floor(r() * list.length)];
// Moves a shape around (x, y) and turns it by a.
export const at = (x, y, a) => ([p, q, z]) => [x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a), z];

// Whether bend() keeps flat what is flat: it only moves and turns the box from a to b, or slants it.
function keepsFlat(bend, a, b) {
  const p = (i, j, k) => bend([i, j, k].map((t, m) => a[m] + ((b[m] - a[m]) * t) / 2)), o = p(0, 0, 0), sides = [p(2, 0, 0), p(0, 2, 0), p(0, 0, 2)];
  for (let n = 0; n < 27; n++) {
    const t = [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9)];
    if (p(...t).some((x, m) => Math.abs(x - o[m] - sides.reduce((sum, side, k) => sum + ((side[m] - o[m]) * t[k]) / 2, 0)) > 1e-3)) return false;
  }
  return true;
}

// One object being modelled, around the origin: one list of triangles per material.
export class Mesher {
  // coarse: 0 all the triangles, 1 fewer, for phones, 2 as few as possible (sharp edges), for low quality, 3 fewer still (afar), for
  // what is far away on a phone: see afar in index.js
  constructor(coarse) { const n = Number(coarse) || 0; this.batches = new Map(); this.coarse = Math.min(2, n); this.afar = n > 2; this.z = 0; this.breaks = []; }

  // Said for whoever sits there: see whatIsOn in index.js. Nothing is modelled.
  note() {}

  // What follows is modelled from this height.
  raise(z) { this.z += z; }

  // What draw() models can be broken by a bullet: see ../render/fragile.js. Upright on [x, y, z], r wide on each side of its
  // middle and h high. look: what its pieces look like.
  fragile([x, y, z], r, h, look, draw) {
    const before = new Map(Array.from(this.batches, ([k, b]) => [k, b.idx.length]));
    draw();
    const parts = Array.from(this.batches, ([k, b]) => ({ material: k, from: before.get(k) ?? 0, to: b.idx.length })).filter((p) => p.to > p.from);
    this.breaks.push({ base: [x, z + this.z, -y], h, r, look, parts });
  }

  // material: a colour of the palette (number), or the name of one of the materials of world.js
  use(material) {
    const plain = typeof material === 'number', key = plain ? 'palette' : material;
    let b = this.batches.get(key);
    if (!b) this.batches.set(key, b = { material: key, pos: new Numbers(), nrm: new Numbers(), uv: new Numbers(), idx: new Numbers(Uint32Array) });
    this.b = b;
    this.color = plain ? (material + 0.5) / PALETTE.length : null;
  }

  vertex(p, n, uv = [0, 0]) {
    const { b } = this;
    if (!(n[0] * n[0] + n[1] * n[1] + n[2] * n[2] > 0.01)) n = [0, 0, 1]; // tip of a shape: no direction of its own
    b.pos.push(p[0], p[2] + this.z, -p[1]);
    b.nrm.push(n[0], n[2], -n[1]);
    if (this.color === null) b.uv.push(uv[0], uv[1]); else b.uv.push(this.color, 0.5);
    return b.pos.length / 3 - 1;
  }

  // Smooth surface through at(u, v), u and v from 0 to 1. Its front is on the side of du x dv.
  sheet(at, nu, nv, { both = false, uv = null } = {}) {
    const e = 1e-3, idx = this.b.idx;
    if (this.coarse) { const far = this.afar ? 0.5 : 1; nu = Math.max(1, Math.round(nu * far * (this.coarse > 1 ? 0.4 : 0.6))); nv = Math.max(1, Math.round(nv * far * (this.coarse > 1 ? 0.35 : 0.5))); }
    for (const back of both ? [1, -1] : [1]) {
      const first = this.b.pos.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = at(u, v), q = at(u + e, v), o = at(u - e, v), r = at(u, v + e), t = at(u, v - e);
        const a = q.map((x, k) => x - o[k]), c = r.map((x, k) => x - t[k]), n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], l = Math.hypot(...n) * back || 1;
        this.vertex(p, n.map((x) => x / l), uv ? uv(u, v) : [p[0], p[1] + p[2]]);
        if (i < nu && j < nv) { const k = first + j * (nu + 1) + i, w = nu + 1; if (back > 0) idx.push(k, k + 1, k + w + 1, k, k + w + 1, k + w); else idx.push(k, k + w + 1, k + 1, k, k + w, k + w + 1); }
      }
    }
  }

  // Box with rounded edges of radius r (0: sharp, 12 triangles). swell: how much its faces bulge, [x, y, z]; bend(p) moves each point.
  // hidden: the faces nobody can see, left out: '-z' underneath, '+y' at the back...
  block([x0, y0, z0], [x1, y1, z1], r = 0.6, { swell = null, bend = null, fine = 2, grain = 0, hidden = [] } = {}) {
    const mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], half = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], idx = this.b.idx;
    r = this.coarse > 1 ? 0 : Math.min(r, ...half);
    if (this.coarse) fine = 1;
    const flat = !swell && (!bend || keepsFlat(bend, [x0, y0, z0], [x1, y1, z1]));
    const cuts = half.map((h) => {
      const list = [];
      for (let i = 0; i <= fine; i++) list.push(-h + r * (1 - Math.tan((Math.PI / 4) * (1 - i / fine))));
      const inner = h - r, n = !flat ? Math.max(2, Math.min(9, Math.round(inner / (this.coarse > 1 ? 8 : 4)))) : 1;
      for (let i = 1; i < n; i++) list.push(-inner + (2 * inner * i) / n);
      for (let i = fine; i >= 0; i--) list.push(h - r * (1 - Math.tan((Math.PI / 4) * (1 - i / fine))));
      return list.filter((x, i) => !i || x - list[i - 1] > 1e-4);
    });
    // On a phone, thin rounded edges go straight from corner to corner: half the points. Only the corners stick out, by a fifth of r.
    // Their long edges are lit as if they went on forever: with the light of a corner at each end, a lamp would draw a line along them.
    const lean = this.coarse === 1 && flat && r > 1e-3 && r <= EDGE, long = half.indexOf(Math.max(...half));
    const put = (q) => {
      const inside = q.map((x, k) => Math.max(-(half[k] - r), Math.min(half[k] - r, x))), d = q.map((x, k) => x - inside[k]), l = Math.hypot(...d) * (lean && d.every(Boolean) ? Math.sqrt(2 / 3) : 1) || 1;
      const p = inside.map((x, k) => x + (d[k] / l) * r);
      if (swell) for (let k = 0; k < 3; k++) { const a = (k + 1) % 3, b = (k + 2) % 3; p[k] += (p[k] / half[k]) * swell[k] * (1 - (p[a] / half[a]) ** 2) * (1 - (p[b] / half[b]) ** 2); }
      const w = p.map((x, k) => x + mid[k]);
      return bend ? bend(w) : w;
    };
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
      if (hidden.includes((s < 0 ? '-' : '+') + 'xyz'[k])) continue;
      const a = (k + 1) % 3, b = (k + 2) % 3, A = cuts[a], B = cuts[b], first = this.b.pos.length / 3, e = 1e-3 * Math.max(...half);
      const at = (u, v) => { const q = [0, 0, 0]; q[k] = half[k] * s; q[a] = u; q[b] = v; return put(q); };
      const I = A.length - 1, J = B.length - 1, kept = [];
      for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
        if (lean && (i % I === 0) !== (j % J === 0)) continue;
        const p = at(A[i], B[j]);
        let n;
        if (!swell && !bend) {
          const q = [0, 0, 0]; q[k] = half[k] * s; q[a] = A[i]; q[b] = B[j];
          const d = q.map((x, m) => x - Math.max(-(half[m] - r), Math.min(half[m] - r, x)));
          if (lean && k !== long && d.every(Boolean)) d[long] = 0;
          const l = Math.hypot(...d) || 1;
          n = r ? d.map((x) => x / l) : [0, 1, 2].map((m) => (m === k ? s : 0));
        } else {
          const P = at(A[i] + e, B[j]), Q = at(A[i] - e, B[j]), R = at(A[i], B[j] + e), T = at(A[i], B[j] - e), x = P.map((v, m) => v - Q[m]), y = R.map((v, m) => v - T[m]);
          n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
          const l = (Math.hypot(...n) || 1) * s;
          n = n.map((v) => v / l);
        }
        // grain: axis along which the wood runs
        const other = [0, 1, 2].filter((m) => m !== k && m !== grain);
        this.vertex(p, n, k === grain ? [p[a], p[b]] : [p[grain], p[other[0]] + k * 17]);
        if (lean) kept[j * A.length + i] = this.b.pos.length / 3 - 1;
        else if (i + 1 < A.length && j + 1 < B.length) { const o = first + j * A.length + i, w = A.length; if (s > 0) idx.push(o, o + 1, o + w + 1, o, o + w + 1, o + w); else idx.push(o, o + w + 1, o + 1, o, o + w, o + w + 1); }
      }
      if (lean) {
        const c = (i, j) => kept[j * A.length + i], tri = (p, q, t) => { if (p !== q && q !== t && t !== p) if (s > 0) idx.push(p, q, t); else idx.push(p, t, q); };
        const out = [c(0, 0), c(I, 0), c(I, J), c(0, J)], inner = [c(1, 1), c(I - 1, 1), c(I - 1, J - 1), c(1, J - 1)];
        for (const [p, q, t, u] of [inner, ...out.map((p, n) => [p, out[(n + 1) % 4], inner[(n + 1) % 4], inner[n]])]) { tri(p, q, t); tri(p, t, u); }
      }
    }
  }

  // Round tube through points, its corners rounded off.
  tube(points, r, sides = 8, corner = 2.5) {
    if (this.coarse) sides = this.afar ? 3 : this.coarse > 1 ? 4 : 5;
    const steps = this.coarse > 1 ? 1 : 4, path = [points[0]];
    for (let i = 1; i + 1 < points.length; i++) {
      const [a, b, c] = [points[i - 1], points[i], points[i + 1]], la = Math.hypot(...a.map((x, k) => x - b[k])), lc = Math.hypot(...c.map((x, k) => x - b[k])), q = Math.min(corner, la / 2, lc / 2);
      const from = b.map((x, k) => x + ((a[k] - x) / la) * q), to = b.map((x, k) => x + ((c[k] - x) / lc) * q);
      for (let t = 0; t <= steps; t++) { const w = t / steps; path.push(b.map((x, k) => from[k] * (1 - w) ** 2 + x * 2 * w * (1 - w) + to[k] * w * w)); }
    }
    path.push(points.at(-1));
    this.sweep(path, r, sides);
  }

  // The same through every point of a path as it is, for what is curved everywhere. r: its radius, or that at each point.
  sweep(path, r, sides) {
    if (this.afar && Math.max(...[r].flat()) < 0.3) return; // a thread
    const first = this.b.pos.length / 3, idx = this.b.idx, unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let side = null;
    path.forEach((p, i) => {
      const d = unit(path[Math.min(i + 1, path.length - 1)].map((x, k) => x - path[Math.max(i - 1, 0)][k]));
      side ??= unit(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
      const dot = side[0] * d[0] + side[1] * d[1] + side[2] * d[2];
      side = unit(side.map((x, k) => x - d[k] * dot));
      const up = cross(d, side);
      for (let k = 0; k <= sides; k++) { const a = (k / sides) * TAU, n = side.map((x, m) => x * Math.cos(a) + up[m] * Math.sin(a)); this.vertex(p.map((x, m) => x + n[m] * (r[i] ?? r)), n, [k, i]); }
      if (i) for (let k = 0; k < sides; k++) { const o = first + (i - 1) * (sides + 1) + k, w = sides + 1; idx.push(o, o + 1, o + w + 1, o, o + w + 1, o + w); }
    });
  }

  // Turned shape: profile of [radius, height] around an axis through c. axis: 2 upright, 1 lying along y, 0 along x.
  turn(c, profile, sides = 20, axis = 2) {
    if (this.coarse) sides = Math.max(5, Math.ceil(sides * (this.afar ? 0.25 : this.coarse > 1 ? 0.4 : 0.6)));
    const first = this.b.pos.length / 3, idx = this.b.idx, N = profile.length;
    profile.forEach(([r, h], i) => {
      const [r0, h0] = profile[Math.max(0, i - 1)], [r1, h1] = profile[Math.min(N - 1, i + 1)], l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, nh = -(r1 - r0) / l;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * TAU, x = Math.cos(a), y = Math.sin(a);
        if (axis === 2) this.vertex([c[0] + x * r, c[1] + y * r, c[2] + h], [x * nr, y * nr, nh], [k, h]);
        else if (axis) this.vertex([c[0] + y * r, c[1] + h, c[2] + x * r], [y * nr, nh, x * nr], [k, h]);
        else this.vertex([c[0] + h, c[1] + x * r, c[2] + y * r], [nh, x * nr, y * nr], [k, h]);
        if (i && k < sides) {
          const o = first + (i - 1) * (sides + 1) + k, w = sides + 1;
          if (profile[i - 1][0]) idx.push(o, o + 1, o + w + 1); // on the axis, one of the two triangles has no surface
          if (r) idx.push(o, o + w + 1, o + w);
        }
      }
    });
  }
}
