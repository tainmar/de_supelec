// The fronts: where the windows that textures.js paints fall on the walls of the map, and what is left of a wall once they are
// cut out of it. trim.js puts true ones in their place. Everything is in map units; a is a length along a wall.

// top, high: the band they fill, in shares of a tile. wide: one pane after another, each about so wide; or panes: those of a
// tile, [left, width] in shares of it. alone: they are holes in the wall, and not a strip from one end to the other.
export const PAINTED = {
  facade: { top: 0, high: 0.44, wide: 58 },
  vitres_nord: { top: 0, high: 1, wide: 73 },
  rez2_win: { top: 0.16, high: 0.56, wide: 41 }, rez2_bay: { top: 0.16, high: 0.56, wide: 72 },
  rez2_side: { top: 0.16, high: 0.56, panes: [[0.16, 0.68]], alone: true },
  rez1_facade: { top: 0.24, high: 0.4, panes: [[0.05, 0.27], [0.36, 0.1], [0.54, 0.27], [0.85, 0.1]] },
  rez1_end: { top: 0.24, high: 0.36, panes: [[0.47, 0.06]], alone: true },
};
const LEAST = 16.5, LOW = 17; // narrower, it is the edge of an opening; lower, what is left of a window behind a roof
const ROUND = 12, RADIUS = 2.5; // the least width of a wall whose edges are rounded, and how much
export const FRONT = new Set([...Object.keys(PAINTED), 'rez_white', 'acrotere', 'ren_white']); // walls that are outdoors, or nearly all

const along = (w, p) => w.along[0] * p[0] + w.along[1] * p[1];
export const pointOn = (w, a, z, out = 0) => [w.along[0] * a + w.n[0] * (w.out + out), w.along[1] * a + w.n[1] * (w.out + out), z];

// What is left of a polygon where f(point) > 0.
function clip(pts, f) {
  const out = [];
  pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length], a = f(p), b = f(q);
    if (a >= 0) out.push(p);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) out.push(p.map((v, c) => v + (q[c] - v) * a / (a - b)));
  });
  return out;
}
const bounds = (w, pts) => { const at = pts.map((p) => along(w, p)), up = pts.map((p) => p[2]); return { a0: Math.min(...at), a1: Math.max(...at), z0: Math.min(...up), z1: Math.max(...up) }; };

// The windows painted on a wall: { a0, a1, z0, z1: the part that is there, foot, head: from where to where it would be, panes }.
function paintedOn(w) {
  const { top, high, panes, alone } = PAINTED[w.name], { s, t } = w, [tw, th] = w.tile, list = [];
  const x = w.n[0] * w.out, y = w.n[1] * w.out, su = s[0] * w.along[0] + s[1] * w.along[1], s0 = s[0] * x + s[1] * y + s[3], t0 = t[0] * x + t[1] * y + t[3] - top * th;
  if (Math.abs(t[2] + 1) > 0.05 || Math.abs(su) < 0.1) return list; // they are upright and at their size everywhere
  const spots = [];
  if (panes) {
    const ends = [w.a0, w.a1].map((a) => (a * su + s0) / tw);
    for (let i = Math.floor(Math.min(...ends)); i < Math.max(...ends); i++) for (const [l, wide] of panes) {
      const [p, q] = [l, l + wide].map((v) => ((v + i) * tw - s0) / su).sort((a, b) => a - b), a0 = Math.max(p, w.a0), a1 = Math.min(q, w.a1);
      if (a1 - a0 > 6) spots.push([a0, a1]);
    }
    spots.sort((a, b) => a[0] - b[0]);
  }
  for (let head = t0 - Math.ceil((t0 - w.hi[2]) / th) * th + th; head > w.lo[2] + 1; head -= th) {
    const foot = head - high * th, z0 = Math.max(foot, w.lo[2]), z1 = Math.min(head, w.hi[2]);
    if (z1 - z0 < 1) continue;
    let [least, most] = [w.a0, w.a1];
    if (!w.square) for (const z of [z0 + 0.1, z1 - 0.1]) { // the ground cuts it at an angle: what is whole
      const b = bounds(w, clip(clip(w.pts, (p) => p[2] - z), (p) => z + 0.05 - p[2]));
      least = Math.max(least, b.a0); most = Math.min(most, b.a1);
    }
    for (const [l, r] of alone ? spots : [[w.a0, w.a1]]) {
      const a0 = Math.max(l, least), a1 = Math.min(r, most);
      if (a1 - a0 > 1) list.push({ w, a0, a1, z0, z1, foot, head, panes: alone ? [[l, r]] : spots });
    }
  }
  return list;
}

// The same windows, with those that the map cuts in several walls of one plane made whole again.
function whole(pieces) {
  const ends = [...new Set(pieces.flatMap((p) => [p.a0, p.a1].map((a) => Math.round(a * 50) / 50)))].sort((a, b) => a - b), out = [];
  for (let i = 0; i + 1 < ends.length; i++) {
    const middle = (ends[i] + ends[i + 1]) / 2, here = pieces.filter((p) => p.a0 < middle && p.a1 > middle), last = out.at(-1);
    if (!here.length || ends[i + 1] - ends[i] < 0.1) continue;
    const z0 = Math.min(...here.map((p) => p.z0)), z1 = Math.max(...here.map((p) => p.z1));
    if (last && ends[i] - last.a1 < 0.1 && last.z0 === z0 && last.z1 === z1 && last.w.name === here[0].w.name) { last.a1 = ends[i + 1]; last.from.push(...here); } else out.push({ ...here[0], a0: ends[i], a1: ends[i + 1], z0, z1, from: here });
  }
  return out;
}

// The parts of a wall outside of these windows: { a0, a1, z0, z1 }, and pts for one that is not a rectangle.
export function cutOut(w, holes) {
  let rest = [w.square ? { a0: w.a0, a1: w.a1, z0: w.lo[2], z1: w.hi[2] } : { ...bounds(w, w.pts), pts: w.pts }];
  for (const h of holes) rest = rest.flatMap((r) => {
    if (h.a0 >= r.a1 || h.a1 <= r.a0 || h.z0 >= r.z1 || h.z1 <= r.z0) return [r];
    const z0 = Math.max(r.z0, h.z0), z1 = Math.min(r.z1, h.z1);
    if (!r.pts) return [{ ...r, z1: z0 }, { ...r, z0: z1 }, { ...r, z0, z1, a1: h.a0 }, { ...r, z0, z1, a0: h.a1 }];
    const beside = clip(clip(r.pts, (p) => p[2] - z0), (p) => z1 - p[2]);
    return [clip(r.pts, (p) => z0 - p[2]), clip(r.pts, (p) => p[2] - z1), clip(beside, (p) => h.a0 - along(w, p)), clip(beside, (p) => along(w, p) - h.a1)].filter((pts) => pts.length > 2).map((pts) => ({ ...bounds(w, pts), pts }));
  }).filter((r) => r.a1 - r.a0 > 0.2 && r.z1 - r.z0 > 0.2);
  return rest;
}

// What to draw of a piece: polygons of [point, where it falls on the texture, normal].
export function shapes(w, piece) {
  const { a0, a1, z0, z1, ends } = piece, inner = { ...piece, a0: a0 + (ends[0] ? RADIUS : 0), a1: a1 - (ends[1] ? RADIUS : 0) };
  const list = [outline(w, inner).map((p) => [p, p, w.n])];
  ends.forEach((m, end) => {
    if (!m) return;
    const c = w.n[0] * m[0] + w.n[1] * m[1], back = RADIUS * (1 / c - 1) / Math.tan(Math.acos(c)), a = end ? inner.a1 : inner.a0;
    const edge = (z) => { const p = pointOn(w, end ? a1 : a0, z); return [[p[0] - m[0] * back, p[1] - m[1] * back, z], p, m]; }, line = (z) => { const p = pointOn(w, a, z); return [p, p, w.n]; };
    list.push(end ? [line(z0), edge(z0), edge(z1), line(z1)] : [edge(z0), line(z0), line(z1), edge(z1)]);
    if (z0 > w.lo[2] + 0.01) return;
    const at = pointOn(w, end ? a1 : a0, z0), sharp = [at, at, w.n]; // the ground stops at the sharp edge: its foot closes the hole
    list.push(end ? [line(z0), sharp, edge(z0)] : [sharp, line(z0), edge(z0)]);
  });
  return list;
}

// The corners of a piece, with those that the map puts on its sides to meet the walls beside it.
function outline(w, { a0, a1, z0, z1, pts }) {
  if (pts) return pts;
  const list = [[a0, z0], [a1, z0], [a1, z1], [a0, z1]];
  if (w.pts.length === 4) return list.map(([a, z]) => pointOn(w, a, z));
  const more = w.pts.map((p) => [along(w, p), p[2]]), on = (v, u) => Math.abs(v - u) < 0.02, between = (v, lo, hi) => v > lo + 0.02 && v < hi - 0.02;
  const sides = [more.filter(([a, z]) => on(z, z0) && between(a, a0, a1)).sort((p, q) => p[0] - q[0]), more.filter(([a, z]) => on(a, a1) && between(z, z0, z1)).sort((p, q) => p[1] - q[1]), more.filter(([a, z]) => on(z, z1) && between(a, a0, a1)).sort((p, q) => q[0] - p[0]), more.filter(([a, z]) => on(a, a0) && between(z, z0, z1)).sort((p, q) => q[1] - p[1])];
  return list.flatMap((p, k) => [p, ...sides[k]]).map(([a, z]) => pointOn(w, a, z));
}

// The walls of the fronts without their windows. walls: { fi, name, n, along, out, a0, a1, lo, hi, pts, square, s, t, tile };
// under(x, y, z): whether a ceiling starts there. Returns the windows, and what is left of each wall: number of its face ->
// pieces, with edge: the height of the sill or the roof from which the rain runs down on it, and ends: on each side, where it
// meets another wall around a corner, the way that corner looks.
export function fronts(walls, under) {
  const strips = new Map(), list = [], holes = new Map(), left = new Map(), planes = new Map();
  const keyOf = (w) => `${Math.round(w.n[0] * 4)} ${Math.round(w.n[1] * 4)} ${Math.round(w.out * 4)}`;
  for (const w of walls) for (const p of PAINTED[w.name] ? paintedOn(w) : []) {
    const key = `${keyOf(w)} ${Math.round(p.foot)}`;
    if (!strips.has(key)) strips.set(key, []);
    strips.get(key).push(p);
  }
  for (const pieces of strips.values()) for (const win of whole(pieces)) {
    const { wide, alone } = PAINTED[win.w.name], long = win.a1 - win.a0;
    if (long < (alone ? 6 : win.w.name === 'facade' ? LEAST : 2) || win.z1 - win.z0 < LOW) continue;
    const count = Math.max(1, Math.round(long / wide)), panes = wide ? Array.from({ length: count }, (_, i) => [i, i + 1].map((k) => win.a0 + long * k / count)) : [];
    for (const [l, r] of win.from.flatMap((p) => p.panes).sort((a, b) => a[0] - b[0])) {
      if (r < win.a0 || l > win.a1) continue;
      if (panes.length && l - panes.at(-1)[1] < 0.1) panes.at(-1)[1] = Math.max(r, panes.at(-1)[1]); else panes.push([l, r]);
    }
    list.push({ ...win, panes });
    for (const { w } of win.from) { if (!holes.has(w.fi)) holes.set(w.fi, []); holes.get(w.fi).push(win); }
  }
  for (const w of walls) left.set(w, cutOut(w, holes.get(w.fi) ?? []));
  corners(left);
  for (const [w, pieces] of left) for (const p of pieces) {
    const key = `${keyOf(w)} ${Math.round(p.z0)}`;
    if (!planes.has(key)) planes.set(key, []);
    planes.get(key).push(p);
  }
  for (const [w, pieces] of left) for (const p of pieces) {
    const a = (p.a0 + p.a1) / 2;
    let z = p.z1;
    for (let q; (q = planes.get(`${keyOf(w)} ${Math.round(z)}`)?.find((o) => o.a0 < a && o.a1 > a && o.z1 > z + 0.1)); z = q.z1);
    const [x, y] = pointOn(w, a, z, 1.5);
    p.edge = under(x, y, z) ? null : z;
  }
  return { list, left: new Map([...left].map(([w, pieces]) => [w.fi, pieces])) };
}

// Upright edges where two walls turn away from each other. Both have to be cut at the same heights to be rounded together.
function corners(left) {
  const edges = new Map(), sides = [];
  for (const [w, pieces] of left) for (const p of pieces) {
    p.ends = [null, null];
    if (p.pts || w.a1 - w.a0 < ROUND) continue;
    for (const end of [0, 1]) sides.push({ w, p, end });
  }
  const placeOf = ({ w, p, end }) => { const [x, y] = pointOn(w, end ? p.a1 : p.a0, 0); return Math.round(x * 2 + 0.137) * 65536 + Math.round(y * 2 + 0.137); };
  const put = (e) => { e.key ??= placeOf(e); if (!edges.has(e.key)) edges.set(e.key, []); edges.get(e.key).push(e); };
  sides.forEach(put);
  const away = (e, o) => (o.w.along[0] * e.w.n[0] + o.w.along[1] * e.w.n[1]) * (o.end ? -1 : 1) < -0.3;
  // Cutting one side of a piece cuts the other too, where it may meet yet another wall.
  for (const e of sides) { // grows as pieces are cut
    const at = edges.get(e.key).flatMap((o) => (away(e, o) && away(o, e) ? [o.p.z0, o.p.z1] : [])).find((z) => z > e.p.z0 + 0.5 && z < e.p.z1 - 0.5);
    if (at === undefined) continue;
    const { w, p } = e, over = { ...p, z0: at, ends: [null, null] };
    p.z1 = at;
    left.get(w).push(over);
    for (const end of [0, 1]) { const more = { w, p: over, end }; sides.push(more); put(more); }
    // those met before may have to be cut there too
    for (const end of [0, 1]) for (const o of edges.get(placeOf({ w, p, end }))) if (o.w !== w && o.p.z0 < at - 0.5 && o.p.z1 > at + 0.5) sides.push(o);
    sides.push(e);
  }
  for (const list of edges.values()) if (list.length > 1) for (const e of list) for (const o of list) {
    if (e.p.ends[e.end] || o.p.ends[o.end] || Math.abs(o.p.z0 - e.p.z0) > 0.5 || Math.abs(o.p.z1 - e.p.z1) > 0.5 || !away(e, o) || !away(o, e)) continue;
    const m = [0, 1].map((c) => e.w.n[c] + o.w.n[c]), l = Math.hypot(...m);
    e.p.ends[e.end] = o.p.ends[o.end] = [m[0] / l, m[1] / l, 0];
  }
}
