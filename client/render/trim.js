// Trims: what a real building has at the edges of its walls, and what boxes with textures lack. They are found by rule in the
// compiled map: where a wall meets a floor, a ceiling or a roof, where a front has windows, where a slab meets the lawn.
// Nothing can be bumped into: they stick out of the walls by some three units at most. Everything is in map units.
// They come by squares of the map, those of the rooms apart from those of the fronts. Each has two versions: from close by,
// and from afar in a few flat faces.
import { FACE_INTS, FACE_FLOATS } from '/shared/mapdata.js';
import { baseTextureName, isSky, isTransparentName } from './textures.js';
import { PALETTE } from './details.js';
import { Numbers } from './memory.js';
import { inSchool, inShowcase } from './area.js';
import { inSports } from './interior.js';
import { FRONT, PAINTED, fronts, pointOn, shapes } from './fronts.js';

export const STONE = new Set(['coping', 'nosing', 'kerb', 'plinth', 'shaft']); // colours that have the grain of concrete
const COLOR = Object.fromEntries(PALETTE.map((p, i) => [p[3], i]));
const SQUARE = 1600; // side of the squares
const DEEP = 5; // how far behind the front the glass of its windows is

// How the windows of each texture are made. foot and head: heights of the dark panels under and over the glass; rails: heights
// of the bars across, from the foot or, below zero, from the head; between: what is between two panes that do not touch.
const SCHOOL = { frame: 'bronze', post: 0.9, foot: 13, head: 16, rails: [[11, 3.4, 'aluminium'], [-17, 3.4, 'aluminium']], transom: 56, sill: 'coping', blinds: 0.16 };
const FLATS = { frame: 'slate', post: 1.2, foot: 2, head: 2, rails: [], sill: 'slate', blinds: 0.4 };
const STYLES = {
  facade: SCHOOL,
  vitres_nord: { ...SCHOOL, foot: 23, head: 16, rails: [[21, 7, 'cornice'], [-21, 7, 'cornice']], transom: 0, sill: null },
  rez2_win: FLATS, rez2_bay: FLATS, rez2_side: FLATS,
  rez1_facade: { ...FLATS, frame: 'joinery', sill: 'coping', between: 'panel' }, rez1_end: { ...FLATS, frame: 'joinery', sill: 'coping' },
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const heightOn = ({ pts, n }, x, y) => pts[0][2] - (n[0] * (x - pts[0][0]) + n[1] * (y - pts[0][1])) / n[2]; // of a floor, at a point
const GROUND = new Set(['grass', 'red_concrete', 'asphalt', 'path_dirt', 'pave_rose', 'kerb', 'ren_pave', 'ren_step']);
const FLOORS = new Set(['lab_floor', 'tnnl_crt1b', 'tk_fabricblu', 'bib_wood', 'bib_table', 'ikgrndte', 'inox', 'janet_stage', 'poly_floor', 'carrelage', 'ren_floor', 'ren_carpet', 'ren_lino']), CEILINGS = new Set(['core_urban_027', 'flat_ceiling', 'poly_ceiling', 'ren_ceiling']); // of rooms
// Inside the school: the painted walls, those whose panels stand on a pale skirting, and what people walk on there. The gym, the
// kitchens and the lecture theatre have floors of their own.
const PLASTER = new Set(['fifties_wall03', 'generic99', 'murblanc', 'lab1_skr3', 'c3a2a_tnk1b', 'bib_yellow', 'logo', 'logoblak', 'ren_wall']), PANELS = new Set(['murrouge', 'murorange', 'murvert', 'bib_panel']);
const WALKED = new Set(['tnnl_crt1b', 'tk_fabricblu', 'ikgrndte', 'ren_floor', 'ren_carpet', 'ren_lino']), STEPS = new Set(['kerb', 'ren_step']);
const SLABS = new Set(['track_red', 'court_green', 'court_tennis', 'court_basket', 'sand', 'asphalt']), COURTS = new Set(['court_tennis', 'court_basket']); // slabs that stand in a lawn, and on the green of the courts
const close = (a, b, d = 0.3) => Math.abs(a - b) < d;

// The faces of the map: walls, floors, ceilings. a0, a1: ends of a wall along the way it runs; out: where its plane is.
function readFaces(map) {
  const { faceInts: I, faceFloats: F, verts } = map, { firstface, numfaces } = map.models[0], walls = [], floors = [], ceilings = [];
  const names = map.textures.map((t) => (isSky(t.name) || isTransparentName(t.name) || ['bark', 'treeline', 'hedge', 'hedge_red'].includes(t.name) ? null : baseTextureName(t.name)));
  for (let fi = firstface; fi < firstface + numfaces; fi++) {
    const o = fi * FACE_INTS, q = fi * FACE_FLOATS, name = names[I[o + 2]], count = I[o + 1], up = F[q + 2];
    if (!name || (Math.abs(up) > 0.1 && Math.abs(up) < 0.9)) continue;
    const pts = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], n = [F[q], F[q + 1], up];
    for (let k = I[o] * 3; k < (I[o] + count) * 3; k += 3) {
      const p = [verts[k], verts[k + 1], verts[k + 2]];
      for (let c = 0; c < 3; c++) { if (p[c] < lo[c]) lo[c] = p[c]; if (p[c] > hi[c]) hi[c] = p[c]; }
      pts.push(p);
    }
    const f = { fi, name, n, pts, lo, hi };
    if (Math.abs(up) > 0.1) { (up > 0 ? floors : ceilings).push(f); continue; }
    f.along = [-n[1], n[0], 0];
    f.out = dot(pts[0], n);
    const at = pts.map((p) => dot(p, f.along)), { width, height } = map.textures[I[o + 2]];
    f.a0 = Math.min(...at); f.a1 = Math.max(...at);
    let area = 0;
    for (let k = 0; k < count; k++) { const j = (k + 1) % count; area += at[k] * pts[j][2] - at[j] * pts[k][2]; }
    f.square = Math.abs(Math.abs(area) / 2 - (f.a1 - f.a0) * (hi[2] - lo[2])) < 0.5;
    if (PAINTED[name]) Object.assign(f, { s: [...F.subarray(q + 3, q + 7)], t: [...F.subarray(q + 7, q + 11)], tile: [width, height] });
    walls.push(f);
  }
  return { walls, floors, ceilings };
}

// Horizontal faces, by squares of the map.
class Spread {
  constructor(faces, cell = 128) {
    Object.assign(this, { cell, cells: new Map() });
    for (const f of faces) for (let i = Math.floor(f.lo[0] / cell); i <= Math.floor(f.hi[0] / cell); i++) for (let j = Math.floor(f.lo[1] / cell); j <= Math.floor(f.hi[1] / cell); j++) {
      const key = i * 4096 + j, list = this.cells.get(key);
      if (list) list.push(f); else this.cells.set(key, [f]);
    }
  }
  // The nearest one that a point is on, between two heights.
  over(x, y, z, reach, least = z - reach, most = z + reach) {
    let best = null, height = 0;
    for (const f of this.cells.get(Math.floor(x / this.cell) * 4096 + Math.floor(y / this.cell)) ?? []) {
      if (f.hi[2] <= least || f.lo[2] >= most || x < f.lo[0] - 0.01 || x > f.hi[0] + 0.01 || y < f.lo[1] - 0.01 || y > f.hi[1] + 0.01) continue;
      const { pts, n } = f, h = pts[0][2] - (n[0] * (x - pts[0][0]) + n[1] * (y - pts[0][1])) / n[2];
      let on = h > least && h < most && (!best || Math.abs(height - z) > Math.abs(h - z));
      for (let k = 0; on && k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; on = ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) * n[2] > -0.05; }
      if (on) { best = f; height = h; }
    }
    return best;
  }
}

// Section of a moulding: [out, up, radius] points, from below the outside to above the inside. Gives [out, up, normal] by strips.
// far: its points from afar, when they are not simply those without their roundness.
function section(points, far = points.map(([o, u]) => [o, u])) {
  const strips = (list) => {
    const out = [], dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    for (let i = 0; i + 1 < list.length; i++) {
      const [a, b] = [list[i], list[i + 1]], d = dir(a, b), n = [d[1], -d[0]], ra = i ? a[2] ?? 0 : 0, rb = i + 2 < list.length ? b[2] ?? 0 : 0;
      out.push([[a[0] + d[0] * ra, a[1] + d[1] * ra, ...n], [b[0] - d[0] * rb, b[1] - d[1] * rb, ...n]]);
      if (!rb) continue;
      const e = dir(b, list[i + 2]), m = [e[1], -e[0]], from = [b[0] - d[0] * rb, b[1] - d[1] * rb], to = [b[0] + e[0] * rb, b[1] + e[1] * rb], steps = 2;
      let last = [...from, ...n];
      for (let k = 1; k <= steps; k++) {
        const t = k / steps, u = 1 - t, q = [0, 1].map((c) => from[c] * u * u + b[c] * 2 * u * t + to[c] * t * t), s = [0, 1].map((c) => n[c] * u + m[c] * t), l = Math.hypot(...s);
        const next = [...q, s[0] / l, s[1] / l];
        out.push([last, next]);
        last = next;
      }
    }
    return out;
  };
  return [strips(points), far && strips(far)];
}

const SKIRTING = section([[0, 0], [1, 0], [1, 3.6, 0.7], [0, 3.8]], [[1, 0], [1, 3.6], [0, 3.8]]), PANEL_SKIRTING = section([[0, 0], [1, 0], [1, 5.1, 0.7], [0, 5.3]], [[1, 0], [1, 5.1], [0, 5.3]]);
const PLINTH = section([[0, 0], [1.3, 0], [1.3, 5.6, 0.7], [0, 6.2]], [[1.3, 0], [1.3, 5.6], [0, 6.2]]);
const SOCLE = section([[0, 0], [0.9, 0], [0.9, 9, 0.5], [0, 9.5]], [[0.9, 0], [0.9, 9], [0, 9.5]]);
const CORNICE = section([[0, -2.4], [1.5, -0.8, 0.5], [1.5, 0]], [[0, -2.4], [1.5, 0]]);
const COPING = section([[0, -4.4], [2.7, -4.8, 0.3], [2.7, 2.6, 0.9], [-11, 3.6, 0.6], [-11, 0]], [[0, -4.8], [2.7, -4.8], [2.7, 2.6], [-11, 3.6]]);
const CAP = section([[0, -0.3], [2.7, -0.3, 0.3], [2.7, 2.6, 0.9], [-11, 3.6, 0.6], [-11, 0]], [[0, -0.3], [2.7, -0.3], [2.7, 2.6], [-11, 3.6]]); // a coping that leaves the sign under it in sight
const LEDGE = section([[0, -2.6], [2, -2.6, 0.3], [2, 0.3, 0.8], [-9, 0.9]], [[2, -2.6], [2, 0.3], [-9, 0.9]]);
const DRIP = section([[-3, 0], [-3, -0.9], [1, -0.9, 0.4], [1, 2.4, 0.8], [0, 2.8]], [[-3, -0.9], [1, -0.9], [1, 2.4], [0, 2.8]]);
const NOSING = section([[0, -3.6], [0.6, -2.8], [0.6, 0.35, 0.8], [-3.6, 0.35], [-3.6, 0]], [[0.6, -3.6], [0.6, 0.35], [-3.6, 0.35]]);
const CAPITAL = section([[0, -7], [0.6, -7, 0.3], [0.6, -5.4, 0.3], [0, -5.4], [0, -3], [1.6, -3, 0.4], [1.6, 0]], [[0, -3], [1.6, -3], [1.6, 0]]);
// round the glass: as deep from afar, or the windows of a whole front would change at once when one comes closer
const HEAD = section([[-DEEP, 0], [-DEEP, -2.2], [-0.3, -2.2], [-0.3, 0], [0.05, 0]], [[-DEEP, -2.2], [-0.3, -2.2], [-0.3, 0]]), TRANSOM = section([[-DEEP, 0], [-2.6, 0], [-2.6, 1.3], [-DEEP, 1.3], [-DEEP, 0]], [[-2.6, 0], [-2.6, 1.3]]);
const SILL = section([[0, -2], [2.4, -2, 0.3], [2.4, -0.2, 0.7], [-DEEP - 0.5, 1.1]], [[0, -2], [2.4, -2], [2.4, -0.2], [-DEEP - 0.5, 1.1]]), FLOOR = section([[0, 0], [-DEEP - 0.5, 0.4]]);
const BAR = {};
const bar = (h) => BAR[h] ??= section([[-DEEP, 0], [0.7, 0, 0.7], [0.7, h, 0.7], [-DEEP, h], [-DEEP, 0]], [[-DEEP, 0], [0.7, 0], [0.7, h], [-DEEP, h]]);

const [CLOSE, ALWAYS, AFAR] = [0, 1, 2]; // when a face is drawn

// What the map lacks: { squares, left, outside, banks, joins }. A square is { inside, pos, nrm, color: row of PALETTE, face: the one it holds to, for each
// corner, and idx, whose first `afar` numbers are for afar, the last `close` for close by, and those between for both }.
// left: number of a face -> what is drawn of it, { edge: see fronts.js, polygons }. outside: numbers of the faces of the fronts
// that are outdoors: they use the same textures as some rooms. banks: number of a face of lawn -> the corners, four by four, of the
// grass that climbs from it to the edge of a slab. It is drawn with the lawn itself, whose photo and light it has.
// joins: the same for a slab, which climbs to a higher one or goes on to the next.
export function trims(map) {
  const { walls, floors, ceilings } = readFaces(map), ground = new Spread(floors), above = new Spread(ceilings), byFace = new Map(walls.map((w) => [w.fi, w]));
  const { list: glazed, left } = fronts(walls.filter((w) => FRONT.has(w.name)), (x, y, z) => !!above.over(x, y, z, 0.6));
  const near = (f) => inShowcase(f.lo, f.hi), squares = new Map(), banks = new Map(), joins = new Map();
  // Whether what a face looks at is outdoors.
  const outdoors = ({ lo, hi, n }) => {
    const [x, y, z] = [0, 1, 2].map((c) => (lo[c] + hi[c]) / 2 + n[c] * 8), floor = ground.over(x, y, z, 0, -Infinity, z)?.name;
    return GROUND.has(floor) || (!FLOORS.has(floor) && !CEILINGS.has(above.over(x, y, z, 0, z, Infinity)?.name));
  };
  const outside = new Set([...walls, ...floors, ...ceilings].filter((f) => (FRONT.has(f.name) || f.name === 'flat_wall') && outdoors(f)).map((f) => f.fi)), outer = walls.filter((w) => FRONT.has(w.name) && outside.has(w.fi));
  // Whether a wall carries a sign that comes up to its top, at the height z.
  const signs = walls.filter((w) => w.name.startsWith('sign_'));
  const signed = (w, z) => signs.some((s) => dot(s.n, w.n) > 0.99 && s.out > w.out && s.out < w.out + 4 && s.lo[2] < z && s.hi[2] > z - 6 && s.a0 < w.a1 && s.a1 > w.a0);
  // The thickness of a sign, which is not a roof.
  const edgeOfSign = (w) => w.a1 - w.a0 < 6 && signs.some((s) => [0, 1, 2].every((c) => w.lo[c] < s.hi[c] + 0.5 && w.hi[c] > s.lo[c] - 0.5));
  let to, tone, inside = false, when = ALWAYS, seed = 3;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // Where the next faces go: the square of this point.
  const at = ([x, y]) => {
    const key = `${inside} ${Math.floor(x / SQUARE)} ${Math.floor(y / SQUARE)}`;
    if (!squares.has(key)) squares.set(key, { inside, pos: new Numbers(), nrm: new Numbers(), color: new Numbers(Uint8Array), face: new Numbers(Uint32Array), idx: [0, 1, 2].map(() => new Numbers(Uint32Array)) });
    to = squares.get(key);
  };
  const vertex = (fi, p, n) => { const l = Math.hypot(n[0], n[1], n[2]) || 1; to.pos.push(p[0], p[1], p[2]); to.nrm.push(n[0] / l, n[1] / l, n[2] / l); to.color.push(tone); to.face.push(fi); return to.face.length - 1; };
  const quad = (fi, [p, q, r, s], [i, j, k, l]) => { const a = vertex(fi, p, i), b = vertex(fi, q, j), c = vertex(fi, r, k), d = vertex(fi, s, l); to.idx[when].push(a, b, c, a, c, d); };
  const flat = (fi, corners, n) => quad(fi, corners, [n, n, n, n]);
  const use = (color) => { tone = COLOR[color]; };

  // Parts of the edge at height z of a wall that touch one of these faces: ahead of the wall by off, or behind it.
  function touching(w, z, spread, off, reach, filter = null) {
    const parts = [], steps = Math.max(1, Math.round((w.a1 - w.a0) / 8)), long = w.a1 - w.a0;
    const hit = (a) => { const [x, y] = pointOn(w, a, z, off), f = spread.over(x, y, z, reach); return f && (!filter || filter(f, x, y)) ? f.lo[2] : null; };
    const edge = (a, b, was) => { for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (hit(m) === was) a = m; else b = m; } return b; }; // where it changes
    let open = null;
    for (let i = 0; i <= steps; i++) {
      const h = i < steps ? hit(w.a0 + long * (i + 0.5) / steps) : null, was = open ? open.z : null;
      if (h === was) continue;
      const a = i === 0 ? w.a0 : i === steps ? w.a1 : edge(w.a0 + long * (i - 0.5) / steps, w.a0 + long * (i + 0.5) / steps, was);
      if (open) parts.push({ fi: w.fi, n: w.n, a: pointOn(w, open.a, open.z), b: pointOn(w, a, open.z) });
      open = h === null ? null : { a, z: h };
    }
    return parts;
  }
  // Edges end to end, in the order they are walked with the wall on the left.
  function chains(edges) {
    const key = (p) => `${Math.round(p[0] + 0.137)} ${Math.round(p[1] + 0.137)} ${Math.round(p[2] / 2 + 0.137)}`, from = new Map(), into = new Map(), left = new Set(edges), list = [];
    for (const e of edges) for (const [m, p] of [[from, e.a], [into, e.b]]) { const k = key(p); if (m.has(k)) m.get(k).push(e); else m.set(k, [e]); }
    const next = (m, p, e) => (m.get(key(p)) ?? []).find((o) => left.has(o) && dot(o.n, e.n) > -0.9);
    for (const first of edges) {
      if (!left.delete(first)) continue;
      const chain = [first];
      for (let e; (e = next(from, chain.at(-1).b, chain.at(-1))); left.delete(e)) chain.push(e);
      for (let e; (e = next(into, chain[0].a, chain[0])); left.delete(e)) chain.unshift(e);
      list.push({ edges: chain, closed: chain.length > 2 && key(chain.at(-1).b) === key(chain[0].a) });
    }
    return list;
  }
  // Draws a section along edges, mitred where they turn. Those that are round share their normals. capped: closed at both ends.
  function run(edges, shape, capped = true) {
    for (const { edges: chain, closed } of chains(edges)) chain.forEach((e, i) => {
      const before = chain[i - 1] ?? (closed ? chain.at(-1) : null), after = chain[i + 1] ?? (closed ? chain[0] : null);
      const mitre = (o) => { if (!o) return e.n; const k = 1 + dot(e.n, o.n); return e.n.map((v, c) => (v + o.n[c]) / k); };
      const m0 = mitre(before), m1 = mitre(after), long = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), cuts = Math.max(1, Math.round(long / SQUARE));
      const most = long / 2 / Math.max(0.01, ...[m0, m1].map((m) => Math.abs(m[1] * e.n[0] - m[0] * e.n[1]))); // the two ends of a short edge must not cross
      const spot = (t, [o, u]) => { const m = t ? (t === 1 ? m1 : e.n) : m0, d = Math.max(-most, Math.min(o, most)); return [e.a[0] + (e.b[0] - e.a[0]) * t + m[0] * d, e.a[1] + (e.b[1] - e.a[1]) * t + m[1] * d, e.a[2] + (e.b[2] - e.a[2]) * t + u]; };
      const turn = (t, [, , x, z]) => { const m = !e.round || (t > 0 && t < 1) ? e.n : t ? m1 : m0; return [m[0] * x, m[1] * x, z]; };
      shape.forEach((strips, far) => {
        when = far ? AFAR : CLOSE;
        for (let k = 0; strips && k < cuts; k++) {
          const [s, t] = [k / cuts, (k + 1) / cuts];
          at([e.a[0] + (e.b[0] - e.a[0]) * (s + t) / 2, e.a[1] + (e.b[1] - e.a[1]) * (s + t) / 2]);
          for (const [p, q] of strips) quad(e.fi, [spot(s, p), spot(t, p), spot(t, q), spot(s, q)], [turn(s, p), turn(t, p), turn(t, q), turn(s, q)]);
          for (const [end, other] of [[0, before], [1, after]]) if (capped && !far && !other && (end ? k === cuts - 1 : !k)) {
            const n = [-e.n[1], e.n[0], 0].map((v) => v * (end ? 1 : -1)), ring = [strips[0][0], ...strips.map(([, q]) => q)].map((q) => vertex(e.fi, spot(end, q), n));
            for (let j = 1; j + 1 < ring.length; j++) to.idx[when].push(...(end ? [ring[0], ring[j + 1], ring[j]] : [ring[0], ring[j], ring[j + 1]]));
          }
        }
      });
    });
    when = ALWAYS;
  }
  // An upright bar against a wall: from a - half to a + half along it, from d0 to d1 out of it. From afar, without its bevels.
  // through: seen from the room too, through the pane.
  function post(w, a, half, z0, z1, d0, d1, through = false) {
    const p = (s, z, d) => pointOn(w, s, z, d), c = Math.min(half * 0.5, 0.5), back = w.along.map((v) => -v);
    at(p(a, z0, 0));
    if (!through) { // its front and its sides
      when = AFAR;
      flat(w.fi, [p(a - half, z0, d1), p(a + half, z0, d1), p(a + half, z1, d1), p(a - half, z1, d1)], w.n);
      flat(w.fi, [p(a + half, z0, d1), p(a + half, z0, d0), p(a + half, z1, d0), p(a + half, z1, d1)], w.along);
      flat(w.fi, [p(a - half, z0, d0), p(a - half, z0, d1), p(a - half, z1, d1), p(a - half, z1, d0)], back);
    }
    when = through ? ALWAYS : CLOSE;
    flat(w.fi, [p(a - half + c, z0, d1), p(a + half - c, z0, d1), p(a + half - c, z1, d1), p(a - half + c, z1, d1)], w.n);
    quad(w.fi, [p(a + half - c, z0, d1), p(a + half, z0, d1 - c), p(a + half, z1, d1 - c), p(a + half - c, z1, d1)], [w.n, w.along, w.along, w.n]);
    quad(w.fi, [p(a - half, z0, d1 - c), p(a - half + c, z0, d1), p(a - half + c, z1, d1), p(a - half, z1, d1 - c)], [back, w.n, w.n, back]);
    flat(w.fi, [p(a + half, z0, d1 - c), p(a + half, z0, d0), p(a + half, z1, d0), p(a + half, z1, d1 - c)], w.along);
    flat(w.fi, [p(a - half, z0, d0), p(a - half, z0, d1 - c), p(a - half, z1, d1 - c), p(a - half, z1, d0)], back);
    if (through) flat(w.fi, [p(a + half, z0, d0), p(a - half, z0, d0), p(a - half, z1, d0), p(a + half, z1, d0)], w.n.map((v) => -v));
    when = ALWAYS;
  }

  windows();
  roofs();
  rooms();
  steps();
  lawns();
  for (const [key, { inside, idx: [close, both, afar], ...lists }] of squares) {
    const idx = new Uint32Array(afar.length + both.length + close.length);
    idx.set(afar.done()); idx.set(both.done(), afar.length); idx.set(close.done(), afar.length + both.length);
    squares.set(key, { inside, idx, afar: afar.length, close: close.length, ...Object.fromEntries(Object.entries(lists).map(([name, list]) => [name, list.done()])) });
  }
  return { outside, banks, joins, squares: [...squares.values()], left: new Map([...left].map(([fi, pieces]) => [fi, pieces.map((p) => ({ edge: p.edge, polygons: shapes(byFace.get(fi), p) }))])) };

  // ---- the fronts

  // Windows in one plane, side by side: those drawn on the front, and true openings between what stands under and over them.
  function windows() {
    const lines = glazed.map((g) => ({ ...g, style: STYLES[g.w.name], glass: true })), strips = new Map(), planes = new Map();
    const planeOf = (w) => [...w.n, w.out].map((v) => Math.round(v * 4)).join();
    for (const w of walls) if (w.name === 'facade') { const key = planeOf(w); if (!planes.has(key)) planes.set(key, []); planes.get(key).push(w); }
    for (const w of walls) if (w.name === 'c1a4_silo2b' || w.name === 'fifties_wall03') planes.get(planeOf(w))?.push(w); // under the canopies, a front goes on in bare or painted concrete
    const { high } = PAINTED.facade, frames = new Spread(floors.filter((f) => f.name === 'black'));
    for (const plane of planes.values()) for (const under of plane) for (const over of plane) {
      const z0 = under.hi[2], z1 = over.lo[2], end = Math.min(under.a1, over.a1);
      if (!close(z1 - z0, high * plane[0].tile[1])) continue;
      // one opening after another, between the piers
      const piers = plane.filter((w) => w.lo[2] < z1 - 1 && w.hi[2] > z0 + 1).sort((v, w) => v.a0 - w.a0);
      let a0 = Math.max(under.a0, over.a0);
      for (const pier of [...piers, { a0: end, a1: end }]) {
        const a1 = Math.min(pier.a0, end), from = a0;
        a0 = Math.max(a0, pier.a1);
        if (a1 - from <= 40) continue;
        // in another wall than a front, only beside a pier that is one: the others are between two rooms
        if (under.name !== 'facade' && !piers.some((p) => p.name === 'facade' && (close(p.a1, from, 1) || close(p.a0, a1, 1)))) continue;
        // the map has already put a frame in some of them
        if ([6, 10, 14, 18, 22, 26, 30].some((d) => frames.over(...pointOn(under, (from + a1) / 2, 0, -d).slice(0, 2), z0 + 2, 6))) continue;
        const count = Math.max(1, Math.round((a1 - from) / PAINTED.facade.wide));
        lines.push({ w: under, a0: from, a1, z0, z1, foot: z0, head: z1, style: SCHOOL, glass: false, panes: Array.from({ length: count }, (_, i) => [i, i + 1].map((k) => from + (a1 - from) * k / count)) });
      }
    }
    // each bar, along all the windows that it can follow without a break
    const add = (color, shape, { w, a0, a1 }, z) => {
      if (!strips.has(shape)) strips.set(shape, new Map());
      const colors = strips.get(shape);
      if (!colors.has(color)) colors.set(color, []);
      colors.get(color).push({ fi: w.fi, n: w.n, a: pointOn(w, a0, z), b: pointOn(w, a1, z) });
    };
    for (const l of lines) {
      const { style, z0, z1, foot, head } = l;
      add(style.frame, HEAD, l, z1);
      if (style.transom && foot + style.transom < z1 - 4 && foot + style.transom > z0 + 4) add(style.frame, TRANSOM, l, foot + style.transom);
      for (const [from, tall, color] of style.rails) { const z = (from < 0 ? head : foot) + from; if (z > z0 && z + tall < z1) add(color, bar(tall), l, z); }
      if (style.sill && close(z0, foot)) add(style.sill, SILL, l, z0); else add(style.frame, FLOOR, l, z0);
    }
    for (const [shape, colors] of strips) for (const [color, edges] of colors) { use(color); run(edges, shape, shape !== HEAD && shape !== TRANSOM && shape !== FLOOR); }
    for (const { w, a0, a1, z0, z1, foot, head, panes, style, glass } of lines) {
      const p = (a, z, d) => pointOn(w, a, z, d), pane = (l, r, b, t, d, n = w.n) => { if (t - b > 0.5) flat(w.fi, [p(l, b, d), p(r, b, d), p(r, t, d), p(l, t, d)], n); };
      use(style.frame);
      for (const a of [a0, a1]) post(w, a + (a === a0 ? 0.9 : -0.9), 1.5, z0, z1, -DEEP, 0.3, !glass);
      panes.forEach(([l, r], i) => {
        if (r < a1 - 2) post(w, r, style.post, z0, z1, -DEEP, -0.6, !glass);
        if (l > a0 + 2 && !(i && close(panes[i - 1][1], l))) post(w, l, style.post, z0, z1, -DEEP, -0.6, !glass);
      });
      if (!glass) continue;
      if (style.between) { // panels between the panes, as far out as their frames
        use(style.between);
        let from = a0;
        for (const [l, r] of [...panes, [a1, a1]]) { if (l - from > 2) { at(p(from, 0, 0)); pane(from, l, z0, z1, -1.4); } from = r; }
      }
      const low = Math.max(z0, foot + style.foot), top = Math.min(z1, head - style.head);
      for (const [l, r] of panes) {
        at(p((l + r) / 2, 0, 0));
        // no pane is quite upright, nor quite clean: their reflections break from one to the next
        const lean = () => { const u = (rnd() - 0.5) * 0.03, v = (rnd() - 0.5) * 0.03; return [w.n[0] + w.along[0] * u, w.n[1] + w.along[1] * u, v]; };
        const cut = style.transom ? foot + style.transom : low + (top - low) * (0.35 + rnd() * 0.5), blind = rnd() < style.blinds;
        const lower = blind && style.transom ? 'blind' : 'glazing';
        use('spandrel'); pane(l, r, z0, low, 0.6 - DEEP); pane(l, r, top, z1, 0.6 - DEEP);
        if (style.transom || blind) {
          const upper = !style.transom || rnd() < style.blinds ? 'blind' : 'glazing';
          use(upper); pane(l, r, cut, top, 0.6 - DEEP, lean());
          use(lower); pane(l, r, low, cut, 0.6 - DEEP, lean());
        } else { use('glazing'); pane(l, r, low, top, 0.6 - DEEP, lean()); }
      }
    }
  }

  // Copings along the roofs, sills on what is narrower, and the edge of what hangs over: a drip that stands out under the fascia.
  function roofs() {
    const roof = (f) => f.name.startsWith('roof_') || Math.min(f.hi[0] - f.lo[0], f.hi[1] - f.lo[1]) > 30;
    const tops = outer.filter((w) => !edgeOfSign(w)).filter((w) => w.hi[2] - w.lo[2] > 8 || !GROUND.has(ground.over(...pointOn(w, (w.a0 + w.a1) / 2, 0, 4).slice(0, 2), w.lo[2], 3)?.name)); // but for the thresholds
    use('coping');
    for (const { edges } of chains(tops.flatMap((w) => touching(w, w.hi[2], ground, -1.5, 0.5, roof)))) run(edges, edges.some((e) => signed(byFace.get(e.fi), e.a[2])) ? CAP : COPING);
    run(tops.flatMap((w) => touching(w, w.hi[2], ground, -1.5, 0.5, (f) => !roof(f) && f.name === 'rez_white')), LEDGE);
    run(outer.flatMap((w) => (w.a1 - w.a0 > 30 ? touching(w, w.lo[2], above, -1.5, 0.5, (f) => FRONT.has(f.name) || near(w)) : [])), DRIP);
    run(outer.filter((w) => w.name === 'facade' || w.name === 'rez_white').flatMap((w) => touching(w, w.hi[2], above, 1.5, 0.6, (f) => FRONT.has(f.name) || near(w))), CORNICE);
  }

  // Skirting where a wall meets a floor, a cornice where it meets a ceiling, and the casings of the doorways.
  function rooms() {
    const school = walls.filter((w) => inSchool(w.lo[0]) && !inSports(w.lo, w.hi, w.n)), foot = (names, on) => school.filter((w) => names.has(w.name) && w.hi[2] - w.lo[2] > 30).flatMap((w) => touching(w, w.lo[2], ground, 1.5, 1.6, on));
    const walked = (f) => WALKED.has(f.name), wide = (f) => Math.min(f.hi[0] - f.lo[0], f.hi[1] - f.lo[1]) > 40;
    inside = true;
    use('skirting'); run(foot(PLASTER, walked), SKIRTING);
    use('cornice'); run(foot(PANELS, walked), PANEL_SKIRTING);
    run(school.filter((w) => PLASTER.has(w.name)).flatMap((w) => touching(w, w.hi[2], above, 1.5, 0.6, (f) => ['core_urban_027', 'fifties_wall03', 'ren_ceiling'].includes(f.name) && wide(f))), CORNICE);
    inside = false;
    use('plinth'); run(outer.filter((w) => w.name === 'facade' && w.hi[2] - w.lo[2] > 30).flatMap((w) => touching(w, w.lo[2], ground, 1.5, 1.6, (f) => GROUND.has(f.name) && f.name !== 'grass')), PLINTH);
    // at the halls of residence, the foot of a wall may be a strip of its own: under a door, nothing stands on it
    const plane = (w) => [...w.n, w.out].map((v) => Math.round(v * 4)).join(), standing = new Map();
    for (const w of walls) if (w.name === 'rez_white' || w.name === 'flat_wall') { const key = `${plane(w)} ${Math.round(w.lo[2])}`; if (!standing.has(key)) standing.set(key, []); standing.get(key).push(w); }
    run(outer.filter((w) => w.name === 'rez_white' && !inSchool(w.hi[0])).flatMap((w) => {
      const over = w.hi[2] - w.lo[2] > 30 ? null : standing.get(`${plane(w)} ${Math.round(w.hi[2])}`) ?? [];
      return touching(w, w.lo[2], ground, 1.5, 1.6, (f, x, y) => { const a = w.along[0] * x + w.along[1] * y; return GROUND.has(f.name) && (!over || over.some((o) => o.a0 < a && o.a1 > a)); });
    }), SOCLE);

    // round posts: a shaft around the eight sides of the map, its foot and its head
    for (const { edges, closed } of chains(foot(new Set(['rez_white']), (f) => f.lo[2] > 230))) {
      if (!closed || edges.length < 6) continue;
      const c = [0, 1].map((k) => edges.reduce((t, e) => t + e.a[k], 0) / edges.length), r = Math.max(...edges.map((e) => Math.hypot(e.a[0] - c[0], e.a[1] - c[1]))) + 0.3, z0 = edges[0].a[2], z1 = byFace.get(edges[0].fi).hi[2], N = 24;
      const spot = (i, z) => { const t = i / N * Math.PI * 2; return [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, z]; };
      const ring = (z) => Array.from({ length: N }, (_, i) => { const t = (i + 0.5) / N * Math.PI * 2, n = [Math.cos(t), Math.sin(t), 0]; return { fi: edges.reduce((p, q) => (dot(q.n, n) > dot(p.n, n) ? q : p)).fi, n, a: spot(i, z), b: spot((i + 1) % N, z), round: true }; });
      use('shaft'); run(ring(z0), section([[0, 0], [0, z1 - z0 - 0.1]])); run(ring(z1), CAPITAL);
      use('plinth'); run(ring(z0), PLINTH);
    }

    // doorways: the underside of a lintel, as thick as the wall, unlike the one of a sign
    use('doorway');
    inside = true;
    for (const f of ceilings) {
      const { lo, hi } = f, thin = hi[0] - lo[0] < hi[1] - lo[1] ? 0 : 1, long = 1 - thin, width = hi[long] - lo[long];
      if (hi[thin] - lo[thin] < 4 || hi[thin] - lo[thin] > 20 || width < 35 || width > 130 || !(near(f) || (PLASTER.has(f.name) && inSchool(lo[0])))) continue;
      for (const w of walls) {
        if (Math.abs(w.n[thin]) < 0.9 || !close(w.lo[2], lo[2], 0.5) || !close(w.out, w.n[thin] * (w.n[thin] > 0 ? hi : lo)[thin], 1.2)) continue;
        const ends = [lo[long], hi[long]].map((v) => v * w.along[long]).sort((p, q) => p - q);
        if (w.a0 > ends[0] + 1 || w.a1 < ends[1] - 1) continue;
        const floor = ground.over(...pointOn(w, (ends[0] + ends[1]) / 2, 0, 2).slice(0, 2), lo[2] - 105, 26);
        if (!floor || !WALKED.has(floor.name)) continue;
        for (const [a, half, z0, z1] of [[ends[0] - 1.4, 1.6, floor.lo[2], lo[2] + 3], [ends[1] + 1.4, 1.6, floor.lo[2], lo[2] + 3], [(ends[0] + ends[1]) / 2, width / 2, lo[2] - 0.2, lo[2] + 3]]) {
          post(w, a, half, z0, z1, 0, 1.4);
          const c = Math.min(half * 0.5, 0.5);
          flat(w.fi, [pointOn(w, a - half + c, z1, 1.4), pointOn(w, a + half - c, z1, 1.4), pointOn(w, a + half, z1), pointOn(w, a - half, z1)], [0, 0, 1]);
        }
      }
    }
    inside = false;
  }

  // Pale nosings, and the stringer that climbs along the wall at each end of the steps.
  function steps() {
    const edges = walls.filter((w) => STEPS.has(w.name) && w.hi[2] - w.lo[2] < 12).flatMap((w) => touching(w, w.hi[2], ground, -1.5, 0.5));
    use('nosing'); run(edges, NOSING);
    use('kerb');
    const flights = new Map();
    for (const e of edges) { const key = [...e.n, Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])].map(Math.round).join(); if (!flights.has(key)) flights.set(key, []); flights.get(key).push(e); }
    for (const flight of flights.values()) {
      if (flight.length < 3) continue;
      flight.sort((p, q) => p.a[2] - q.a[2]);
      const first = flight[0], last = flight.at(-1), n = first.n;
      for (const end of ['a', 'b']) {
        const [p, q] = [first[end], last[end]], in_ = [-n[1], n[0], 0].map((v) => v * (end === 'a' ? 1 : -1)), wall = walls.find((w) => dot(w.n, in_) > 0.9 && close(w.out, dot(p, w.n), 1) && w.hi[2] > q[2] + 5 && w.a0 < dot(p, w.along) + 1 && w.a1 > dot(p, w.along) - 1);
        if (!wall) continue;
        const T = 1.3, to_ = ([x, y, z], up, d) => [x + in_[0] * d, y + in_[1] * d, z + up], top = 5.6, slope = [n[0] * (q[2] - p[2]), n[1] * (q[2] - p[2]), Math.hypot(q[0] - p[0], q[1] - p[1])], l = Math.hypot(...slope), up = slope.map((v) => v / l);
        const face = [to_(p, -7.4, T), to_(q, -7.4, T), to_(q, top, T), to_(p, top, T)], ledge = [to_(p, top, T), to_(q, top, T), to_(q, top + 0.6, 0), to_(p, top + 0.6, 0)], front = [to_(p, -7.4, 0), to_(p, -7.4, T), to_(p, top, T), to_(p, top + 0.6, 0)];
        const turn = end === 'a' ? (c) => c : (c) => [...c].reverse();
        at(p);
        flat(wall.fi, turn(face), in_); flat(wall.fi, turn(ledge), up); flat(wall.fi, turn(front), n);
      }
    }
  }

  // Along the lawns, earth and grass that have crept over the concrete, and weeds where nobody walks.
  function lawns() {
    const lawn = (f) => f.name === 'grass', paved = new Spread(floors.filter((f) => !lawn(f))), edgesOf = (slab, least, beside = lawn) => floors.filter(slab).flatMap(({ fi, pts }) => pts.flatMap((p, k) => {
      const q = pts[(k + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < least) return [];
      const n = [(q[1] - p[1]) / l, (p[0] - q[0]) / l, 0], along = [-n[1], n[0], 0], w = { fi, n, along, out: dot(p, n), a0: dot(p, along), a1: dot(q, along) }, z = (p[2] + q[2]) / 2;
      const slope = (v) => { const t = (dot(v, along) - w.a0) / l; return [v[0], v[1], p[2] + (q[2] - p[2]) * t]; };
      return touching(w, z, ground, 2, 3 + Math.abs(q[2] - p[2]) / 2, (f, x, y) => beside(f) && (beside !== lawn || ground.over(x + n[0] * 14, y + n[1] * 14, z, 60)?.name === 'grass' && !paved.over(x, y, slope([x, y, 0])[2], 8))).map((e) => ({ ...e, a: slope(e.a), b: slope(e.b) }));
    }));
    const edges = edgesOf((f) => f.name === 'red_concrete', 8);
    for (const e of edges) creep(e);
    for (const e of edgesOf((f) => SLABS.has(f.name), 1)) bank(e);
    for (const e of edgesOf((f) => COURTS.has(f.name), 16, (f) => f.name === 'court_green')) bank(e, null, 'court_green', joins);
    mend(floors.filter((f) => f.name === 'red_concrete'));

    // weeds: thick along the kerbs and the walls, where the mower does not go
    const fronts = outer.filter((w) => w.name === 'facade').flatMap((w) => touching(w, w.lo[2], ground, 2, 1, lawn));
    const feet = walls.filter((w) => w.name === 'kerb' && near(w)).flatMap((w) => touching(w, w.lo[2], ground, 1.5, 0.6, (f) => f.name === 'red_concrete'));
    when = CLOSE;
    for (const e of edges) { sow(e, 7, -3.5, 0, 5.5); sow(e, 16, -8, 0, 3); scatter(e, 60); }
    for (const e of fronts) sow(e, 9, 1.2, 0, 7);
    for (const e of feet) sow(e, 46, 0.5, 0, 3.4);
    when = ALWAYS;
  }
  // A low bank of earth whose edge wanders: no mower follows a ruler. It rises out of the lawn, not out of the concrete: beside
  // a path higher than the grass, it would stand over it like a brown wall.
  function creep({ fi, n, a, b }) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), spot = (t, d, up) => [a[0] + (b[0] - a[0]) * t + n[0] * d, a[1] + (b[1] - a[1]) * t + n[1] * d, a[2] + (b[2] - a[2]) * t + up];
    const low = []; // the part that is higher than its lawn, up to where we are
    let wide = 3, drift = 0;
    // as high over the lawn, however low it is, as it would be over a lawn level with the concrete, and never higher than that
    const lawn = (t, d) => { const [x, y, z] = spot(t, d, 0), f = ground.over(x, y, z, 60, z - 60, z + 3); return f ? heightOn(f, x, y) - z : -99; };
    const top = (t) => Math.min(0.9, lawn(t, 4) + 0.9);
    const steps = Math.max(1, Math.round(long / ([0.1, 0.5, 0.9].every((t) => top(t) < 0.06) ? 24 : 13))); // the thin strip along a raised path wanders too little to show shorter pieces
    use('soil');
    for (let i = 0; i < steps; i++) {
      const [s, t] = [i / steps, (i + 1) / steps], was = wide;
      drift = drift * 0.8 + (rnd() - 0.5) * 3.2;
      const [hs, ht] = [top(s), top(t)], inner = [-n[0] * 0.3, -n[1] * 0.3, 1], raised = Math.min(hs, ht) < 0.06;
      // up the side of a raised path, the earth hardly climbs: a wide tongue of it, seen from far, makes teeth
      const wander = drift * 1.6 + (rnd() - 0.5) * 3;
      wide = i === steps - 1 ? 3 : raised ? Math.min(3, Math.max(0.3, 1.3 + wander * 0.5)) : Math.min(13, Math.max(0.6, 4 + wander));
      at(spot(s, 0, 0));
      if (Math.min(hs, ht) >= 0.06) quad(fi, [spot(t, 4, ht), spot(t, -wide, 0.06), spot(s, -was, 0.06), spot(s, 4, hs)], [[0, 0, 1], inner, inner, [0, 0, 1]]);
      else {
        // a lawn lower than the concrete: the earth stops at its edge, and grass goes down to the lawn. In earth it would be a
        // brown ribbon that follows a ruler; without it, the side of the slab is a black line wherever it is in the shade
        const edge = (h, w) => Math.max(0.06, 0.06 + (h - 0.06) * w / (w + 4));
        quad(fi, [spot(t, 0, edge(ht, wide)), spot(t, -wide, 0.06), spot(s, -was, 0.06), spot(s, 0, edge(hs, was))], [[0, 0, 1], inner, inner, [0, 0, 1]]);
        if (!low.length) low.push([s, edge(hs, was)]);
        low.push([t, edge(ht, wide)]);
        if (i < steps - 1) continue;
      }
      bank({ n, a, b }, low.splice(0));
    }
  }
  // Grass from the lawn up to the edge of a slab, whose side would be a black line wherever it is in the shade. tops: where along
  // the edge, from 0 to 1, and how high over it. In as few faces as the slope of the lawn allows.
  function bank({ n, a, b }, tops = null, from = 'grass', into = banks) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.round(long / 13)), spot = (t, d) => [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * t + n[c] * d);
    tops ??= Array.from({ length: steps + 1 }, (_, i) => [i / steps, 0.06]);
    const foot = (t) => { const [x, y, z] = spot(Math.min(0.999, Math.max(0.001, t)), 2), f = ground.over(x, y, z, 60, z - 60, z + 3); return f ? { fi: f.fi, foot: heightOn(f, x, y) - z + 0.1 } : { foot: NaN }; };
    const list = tops.map(([t, up]) => ({ t, up, ...foot(t) })); // fi: the face of lawn, which has its own piece of the light
    const between = (p, q, r) => ['up', 'foot'].every((k) => Math.abs(p[k] + (r[k] - p[k]) * (q.t - p.t) / (r.t - p.t) - q[k]) < 0.05);
    for (let i = 0, j; i + 1 < list.length; i = j) {
      for (j = i + 1; j + 1 < list.length && list[j + 1].fi === list[i].fi && list.slice(i + 1, j + 1).every((q) => between(list[i], q, list[j + 1]));) j++;
      const [p, q] = [list[i], list[j]], [x, y, z] = spot((p.t + q.t) / 2, 2), lawn = ground.over(x, y, z, 60, z - 60, z + 3);
      if (lawn?.name !== from || !(Math.min(p.foot, q.foot) > -12)) continue; // further down, it is not the lawn beside the slab
      if (!into.has(lawn.fi)) into.set(lawn.fi, []);
      const [s, e] = [p.t ? p.t : -2 / long, q.t === 1 ? 1 + 2 / long : q.t]; // round the corner, to meet the grass of the next edge
      into.get(lawn.fi).push(...[[e, 2, q.foot], [q.t, 0, q.up], [p.t, 0, p.up], [s, 2, p.foot]].map(([t, d, up]) => { const c = spot(t, d); return [c[0], c[1], c[2] + up]; }));
    }
  }
  // Two slabs of a path that do not quite meet: the lawn would show through the slit. One of them goes on to the other.
  function mend(slabs) {
    const all = new Spread(slabs), done = [], WIDE = 6;
    for (const { fi, pts } of slabs) pts.forEach((p, k) => {
      const q = pts[(k + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), steps = Math.max(1, Math.round(l / 13)), n = [(q[1] - p[1]) / l, (p[0] - q[0]) / l];
      if (l < 8) return;
      const spot = (t, d) => [p[0] + (q[0] - p[0]) * t + n[0] * d, p[1] + (q[1] - p[1]) * t + n[1] * d, p[2] + (q[2] - p[2]) * t];
      const gap = (i) => { for (let d = 0.25; d <= WIDE; d += 0.25) { const at = spot(Math.min(0.99, Math.max(0.01, i / steps)), d); if (all.over(...at, 0.05)) return d; } return Infinity; };
      const wide = []; // the whole side of a slab, or nothing
      for (let i = 0; i <= steps; i++) { const d = gap(i); if (d > WIDE) return; wide.push(d); }
      const [first, last] = [wide[0], wide.at(-1)];
      const middle = spot(0.5, Math.max(...wide) / 4);
      if (Math.max(...wide) < 0.5 || wide.some((d, i) => Math.abs(d - first - (last - first) * i / steps) > 0.5) || ground.over(...middle, WIDE)?.name !== 'grass' || done.some((m) => Math.hypot(m[0] - middle[0], m[1] - middle[1]) < WIDE)) return;
      done.push(middle);
      joins.set(fi, [...joins.get(fi) ?? [], spot(0, 0), spot(0, first), spot(1, last), spot(1, 0)]); // one face: cut in two, it would leave pinholes along the slab
    });
  }
  // Dead leaves that the wind left on the concrete, more of them by its edge.
  function scatter({ n, a, b }, every) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = rnd() * every; s < long; s += every * (0.2 + rnd() * 1.6)) {
      const t = s / long, d = -4 - rnd() ** 2.2 * 90, turn = rnd() * Math.PI, size = 1.3 + rnd() * 1.4, c = Math.cos(turn) * size, q = Math.sin(turn) * size;
      const [x, y] = [a[0] + (b[0] - a[0]) * t + n[0] * d, a[1] + (b[1] - a[1]) * t + n[1] * d], slab = ground.over(x, y, a[2] + (b[2] - a[2]) * t, 1.5);
      if (slab?.name !== 'red_concrete') continue;
      const z = heightOn(slab, x, y); // the slab it lies on, which may be the next one
      at([x, y]); use(['terracotta', 'straw', 'crust', 'card'][Math.floor(rnd() * 4)]);
      flat(slab.fi, [[x - c, y - q, z + 0.25], [x + q * 0.45, y - c * 0.45, z + 0.3 + rnd() * 0.5], [x + c, y + q, z + 0.25 + rnd() * 0.9], [x - q * 0.45, y + c * 0.45, z + 0.3]], [0, 0, 1]);
    }
  }
  // Tufts along an edge, one every so many units more or less, out of it by d. Fewer of them away from the forecourt.
  function sow({ fi, n, a, b }, every, d, up, tall) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!inShowcase(a, b)) every *= 6;
    for (let s = rnd() * every; s < long; s += every * (0.3 + rnd() * 1.4)) {
      const t = s / long, x = a[0] + (b[0] - a[0]) * t + n[0] * (d + rnd() * 1.5), y = a[1] + (b[1] - a[1]) * t + n[1] * (d + rnd() * 1.5), z = a[2] + (b[2] - a[2]) * t + up, size = tall * (0.5 + rnd() * 0.8), blades = 3 + Math.floor(rnd() * 3);
      at([x, y]);
      for (let i = 0; i < blades; i++) {
        const turn = rnd() * Math.PI * 2, c = Math.cos(turn), q = Math.sin(turn), lean = size * (0.15 + rnd() * 0.5), h = size * (0.6 + rnd() * 0.5), w = 0.22 + rnd() * 0.25, root = [x + (rnd() - 0.5) * 3, y + (rnd() - 0.5) * 3, z];
        use(rnd() < 0.55 ? 'weed' : rnd() < 0.6 ? 'weed2' : 'straw');
        const spot = (k, side) => [root[0] + c * lean * k * k - q * w * side * (1 - k * 0.6), root[1] + q * lean * k * k + c * w * side * (1 - k * 0.6), root[2] + h * k];
        const v = [spot(0, -1), spot(0, 1), spot(0.55, 1), spot(0.55, -1), spot(1, 0)].map((p) => vertex(fi, p, [c * 0.3, q * 0.3, 0.9]));
        for (const [i0, i1, i2] of [[0, 1, 2], [0, 2, 3], [3, 2, 4]]) to.idx[when].push(v[i0], v[i1], v[i2], v[i0], v[i2], v[i1]);
      }
    }
  }
}
