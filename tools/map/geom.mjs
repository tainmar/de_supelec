// Convex solids as lists of planes. A side is { n, d } with the solid on n·p <= d (n points outwards).
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const BIG = 16384;

// Large square on a plane, counter-clockwise seen from the normal's side.
export function baseWinding({ n, d }, far = BIG) {
  const ax = Math.abs(n[2]) > 0.7 ? [1, 0, 0] : [0, 0, 1];
  const u = norm(cross(ax, n)), v = cross(n, u);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [0, 1, 2].map((k) => n[k] * d + (u[k] * a + v[k] * b) * far));
}

// Part of a polygon with n·p <= d (keep = 1) or >= d (keep = -1). null when nothing is left.
export function clip(w, n, d, keep = 1, eps = 0.01) {
  const s = w.map((p) => (dot(n, p) - d) * keep);
  if (s.every((x) => x <= eps)) return w;
  if (!s.some((x) => x < -eps)) return null;
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const j = (i + 1) % w.length, a = s[i], b = s[j];
    if (a <= eps) out.push(w[i]);
    if ((a > eps && b < -eps) || (a < -eps && b > eps)) {
      const f = a / (a - b);
      out.push([0, 1, 2].map((k) => (n[k] === 1 || n[k] === -1 ? d * n[k] : w[i][k] + f * (w[j][k] - w[i][k]))));
    }
  }
  return out.length >= 3 ? out : null;
}

export function area(w) {
  let x = 0, y = 0, z = 0;
  for (let i = 1; i < w.length - 1; i++) {
    const c = cross(sub(w[i], w[0]), sub(w[i + 1], w[0]));
    x += c[0]; y += c[1]; z += c[2];
  }
  return Math.hypot(x, y, z) / 2;
}

export function centre(w) {
  const c = [0, 0, 0];
  for (const p of w) for (let k = 0; k < 3; k++) c[k] += p[k] / w.length;
  return c;
}

export function bounds(points) {
  const mins = [Infinity, Infinity, Infinity], maxs = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let k = 0; k < 3; k++) { mins[k] = Math.min(mins[k], p[k]); maxs[k] = Math.max(maxs[k], p[k]); }
  return { mins, maxs };
}

// Computes the winding of every side and drops the useless ones. Returns null for an empty solid.
export function solid(sides) {
  const uniq = [];
  for (const s of sides) {
    const same = uniq.find((o) => dot(o.n, s.n) > 0.99999 && Math.abs(o.d - s.d) < 0.02);
    if (!same) uniq.push(s);
  }
  const farthest = Math.max(...sides.flatMap((s) => (s.p ?? []).flat().map(Math.abs))), far = farthest < BIG ? BIG : farthest * 2; // Rennes stands far from the origin
  const out = [];
  for (const s of uniq) {
    let w = baseWinding(s, far);
    for (const o of uniq) {
      if (o === s) continue;
      w = clip(w, o.n, o.d, 1, 0.001);
      if (!w) break;
    }
    if (w && area(w) > 0.02) out.push({ ...s, w });
  }
  if (out.length < 4) return null;
  const b = bounds(out.flatMap((s) => s.w));
  if (!b.mins.every(Number.isFinite) || b.maxs.some((x, k) => x - b.mins[k] < 0.05)) return null;
  return { sides: out, ...b };
}

export function volume(s) {
  const o = s.sides[0].w[0];
  let v = 0;
  for (const f of s.sides) v += area(f.w) * (f.d - dot(f.n, o)) / 3;
  return v;
}

export const boxSides = (mins, maxs) => [0, 1, 2].flatMap((k) => {
  const n = [0, 0, 0], m = [0, 0, 0];
  n[k] = 1; m[k] = -1;
  return [{ n, d: maxs[k] }, { n: m, d: -mins[k] }];
});
