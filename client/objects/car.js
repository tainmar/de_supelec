// The cars of the students, around 2010: small, old, bought for next to nothing. Their front is on the side of +x.
//
// MODELS holds the shape of each: its outline from above, its profiles from the front, the side and the rear, its panes.
// CARS holds what life did to each one: a wing from the scrapyard, a dent, a lost hubcap. What they are painted with is
// at the end of the file: one file less to ask for on a phone.
import { rng, TAU } from './shape.js';
import { paper } from '../render/memory.js';

// Smooth curve through [x, y] points, without going beyond them.
function curve(list) {
  const n = list.length, d = list.slice(1).map(([x, y], i) => (y - list[i][1]) / (x - list[i][0]));
  const m = list.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])));
  return (x) => {
    if (x <= list[0][0]) return list[0][1];
    if (x >= list[n - 1][0]) return list[n - 1][1];
    let i = 0; while (x > list[i + 1][0]) i++;
    const h = list[i + 1][0] - list[i][0], t = (x - list[i][0]) / h, s = 1 - t;
    return list[i][1] * (1 + 2 * t) * s * s + m[i] * h * t * s * s + list[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * s;
  };
}
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const clamp = (v) => Math.max(0, Math.min(1, v));

// In inches, the origin in the middle, on the ground.
//   front, back: where the bumpers end; from: where the outline from above starts to round off, and how square it stays
//   wheels: the axles; R: radius of a tyre; belt: height of the shoulder along the car
//   nose, tail: how far back the front and the rear are at each height; side: the same for the doors
//   cowl: [x at the side, x in the middle, height in the middle] of the foot of the windscreen; bonnet: how much it bulges
//   roof: [front, rear, half width], and roofZ its height along it; doors: x of the joints; panes: [foot from, to, top from, to]
//   along the side, in shares of it, and how much the foot climbs at the rear; bumper: [bottom, top at the front, top at the rear]
//   flap: [x, z] of that of the tank; post: black between the panes; wiper: 1 when a single one sweeps the windscreen
export const MODELS = {
  twingo: {
    front: 67.6, back: -67.6, W: 32, from: [46, -52], square: [2.9, 3.6], wheels: [44.6, -47.7], R: 10.6,
    belt: [[-68, 36], [-40, 36.2], [10, 35.4], [38, 34], [54, 30.5], [68, 27]],
    nose: [[8, 3.5], [11, 1], [15, 0], [20, 0.2], [21.2, 1.6], [25, 2.6], [31, 6]], tail: [[9, 3], [13, 0.4], [19, 0], [20.4, 1.6], [30, 2.6], [38, 3.8]],
    side: [[7, 3], [10, 1.2], [17, 0.2], [24, 0], [31, 0.8], [38, 2.6]],
    cowl: [33, 43, 36.2], bonnet: 1.2, roof: [2, -58, 23.5], roofZ: [[0, 52.6], [0.35, 54.6], [0.75, 54], [1, 51.8]], crown: 1.4,
    doors: [29, -20], panes: [[0.07, 0.5, 0.03, 0.49], [0.545, 0.93, 0.535, 0.86]], bumper: [8.5, 20.6, 20], plastic: 'gommegrise', strip: 18,
    lamp: { dome: [57, 21.2, 28.8, 6.8, 5.6] }, rear: ['twingoTail', 21, 28.6, 27, 36], flap: [-49, 29.5], wiper: 1, plateY: [15, 26], grille: [['black', 10, 23.4, 24.6]], cap: 'cap', vents: true, handle: 28,
  },
  golf: {
    front: 78.5, back: -78.5, W: 33, from: [48, -56], square: [3.4, 3.9], wheels: [46.4, -50.6], R: 11.4,
    belt: [[-79, 36], [-50, 36.6], [0, 35.8], [32, 35], [60, 32], [79, 29]],
    nose: [[8, 4], [11, 1.2], [15, 0], [20.4, 0.2], [21.6, 2.4], [27, 3], [32, 6]], tail: [[9, 3.4], [13, 0.6], [20, 0], [21.4, 2.2], [30, 3], [38, 4.6]],
    side: [[7, 3], [10, 1.4], [16, 0.3], [23, 0], [30, 0.5], [38, 2.6]],
    cowl: [27, 35, 38], bonnet: 0.8, roof: [-1, -61, 23.6], roofZ: [[0, 53], [0.35, 55], [0.75, 54.4], [1, 52]], crown: 1.3,
    doors: [23, -19, -46], panes: [[0.07, 0.445, 0.04, 0.45], [0.47, 0.8, 0.475, 0.74]], bumper: [8.5, 20.8, 20.8], plastic: 'plastique', strip: 20,
    lamp: { box: ['golfLamp', 13, 27.5, 22.6, 28.8] }, rear: ['golfTail', 20.5, 29.4, 23, 36], flap: [-54.5, 30.5], post: true, plateY: [15, 28.6], grille: [['golfGrille', 12.4, 23.2, 28.4], ['black', 20, 10.8, 13.6]], cap: 'capStar', handle: 30.5,
  },
  206: {
    front: 75.4, back: -75.4, W: 32.5, from: [38, -46], square: [2.5, 2.8], wheels: [47.9, -48.2], R: 11.3,
    belt: [[-76, 39], [-40, 39], [0, 36.4], [32, 34.2], [56, 31], [66, 28], [76, 24]],
    nose: [[8, 5], [11, 1.8], [15, 0.2], [19, 0], [22, 1.6], [26, 5.6], [31, 11]], tail: [[9, 5], [13, 1.4], [19, 0], [24, 0.8], [31, 2.4], [40, 7]],
    side: [[7, 3.6], [10, 1.6], [16, 0.2], [22, 0], [29, 0.8], [40, 3.8]],
    cowl: [30, 43, 36.6], bonnet: 2, roof: [-4, -53, 22], roofZ: [[0, 53.4], [0.3, 56.2], [0.65, 54.6], [1, 50]], crown: 1.8,
    doors: [25, -22], panes: [[0.08, 0.52, 0.05, 0.52], [0.565, 0.96, 0.555, 0.78, 0.34]], bumper: [8.5, 0, 0], plastic: 'plastique', strip: 18.5,
    lamp: { cat: ['lamp206', 12.5, 27, 6.6] }, rear: ['tail206', 16, 28, 25.4, 38.4], flap: [-43, 30.5], post: true, plateY: [16.6, 27.5], grille: [['mouth', 15, 10.6, 14.8], ['black', 9, 20.8, 22.2]], cap: 'capStar', handle: 30.5,
  },
  super5: {
    front: 70.7, back: -70.7, W: 31, from: [46, -50], square: [4.6, 4.8], wheels: [45.4, -49.4], R: 10.6,
    belt: [[-71, 34.4], [0, 34], [34, 33.4], [60, 31], [71, 29.4]],
    nose: [[8, 3.4], [11, 0.6], [14, 0], [19, 0.2], [20.4, 2.6], [29, 3.6], [32, 5]], tail: [[9, 3], [13, 0.4], [18, 0], [19.4, 2.6], [30, 3.6], [36, 5]],
    side: [[7, 2.6], [10, 1], [16, 0.2], [23, 0], [30, 0.7], [36, 2]],
    cowl: [28, 33, 35.4], bonnet: 0.4, roof: [2, -49, 23.6], roofZ: [[0, 51.4], [0.35, 53.2], [0.75, 52.8], [1, 51]], crown: 1,
    doors: [25, -21], panes: [[0.06, 0.5, 0.04, 0.51], [0.545, 0.84, 0.555, 0.8]], bumper: [8.5, 20, 19], plastic: 'plastique', strip: 18,
    lamp: { box: ['boxLamp', 14, 26, 21.4, 29] }, rear: ['boxTail', 21.5, 27, 21, 34], flap: [-52, 28.5], plateY: [14.4, 25], grille: [['boxGrille', 13, 22, 28.6]], cap: 'cap', handle: 29,
  },
};

// paint; other: parts from the scrapyard, of another colour (bonnet, wing, door, hatch, with the side it is on);
// dents: [side, x, z, how wide, how deep]; bare: wheels without their hubcap, 0 and 1 at the front, 2 and 3 at the rear, right then left;
// rust: patches along the sill, [side, x, z, how long, how high]; arches: around a wheel, [side, wheel, from, to] in half turns from the rear; novice: the red A of who has just passed the test, at the rear on the left as the law wants it: [how far to the left, above the plate, how crooked], or 'pane'
export const CARS = {
  'twingo coriandre': { model: 'twingo', paint: 'coriandre', plate: 0, novice: [13, 4.4, 0.15], bare: [1], dents: [[1, -34, 26, 9, 1.8]], rust: [[1, -61, 21.6, 6.5, 1.9], [-1, -24, 9.6, 9.5, 1.8]], sticker: true, arches: [[1, 1, 0.45, 0.95], [-1, 1, 0.5, 0.9]] },
  'twingo indien': { model: 'twingo', paint: 'indien', plate: 1, novice: 'pane', other: { bonnet: 'coriandre' }, bare: [2, 3], dents: [[-1, 6, 23, 12, 1.6]], arches: [[-1, 1, 0.4, 0.95], [1, 0, 0.1, 0.5]] },
  'twingo outremer': { model: 'twingo', paint: 'outremer', plate: 2, novice: [14, 5.2, -0.2], bare: [0], dents: [[1, 10, 21, 9, 1.4]], tape: [1, 62], rust: [[1, -24, 9.4, 8.6, 1.6]], sticker: true, arches: [[1, 1, 0.5, 0.95]] },
  'golf rouge': { model: 'golf', paint: 'rouge', plate: 3, other: { wing: ['appret', 1] }, bare: [0, 2], dents: [[-1, -8, 25, 13, 1.9]], rust: [[1, 5, 9.4, 15.6, 1.9]], arches: [[-1, 1, 0.35, 0.97], [1, 1, 0.45, 0.95]] },
  'golf sapin': { model: 'golf', paint: 'sapin', plate: 4, novice: [13.2, 4.6, 0.3], other: { door: ['bordeaux', -1] }, bare: [3], dents: [[1, -30, 24, 10, 1.7]], sticker: true, arches: [[1, 1, 0.4, 0.95]] },
  'golf blanche': { model: 'golf', paint: 'blanc', plate: 5, novice: [13, 3.4, -0.12], bare: [0, 1, 2, 3], dents: [[1, 2, 22, 12, 1.8]], tape: [-1, 66], rust: [[-1, 12, 9.6, 18.2, 2.1]], arches: [[1, 1, 0.3, 0.97], [-1, 1, 0.4, 0.97], [-1, 0, 0.05, 0.6]] },
  '206 grise': { model: '206', paint: 'gris', plate: 6, novice: [12.6, 4.6, 0.1], other: { wing: ['noir', -1] }, bare: [2], dents: [[1, -30, 25, 11, 1.7]], arches: [[1, 1, 0.6, 0.95]] },
  '206 recife': { model: '206', paint: 'recife', plate: 7, novice: [13.4, 4.8, 0.18], bare: [1], dents: [[-1, 4, 22, 12, 1.7]], tape: [1, 66], sticker: true },
  '206 bordeaux': { model: '206', paint: 'bordeaux', plate: 8, novice: [13.6, 4, -0.25], other: { hatch: 'gris' }, bare: [0, 3], dents: [[1, 8, 24, 10, 1.6]] },
  'super5 beige': { model: 'super5', paint: 'beige', plate: 9, novice: [13.4, 4.6, 0.2], bare: [0, 1], dents: [[1, -8, 22, 10, 1.7]], rust: [[-1, 0, 9.4, 19.5, 2.2]], sticker: true, arches: [[1, 1, 0.25, 0.97], [-1, 1, 0.4, 0.97], [1, 0, 0.05, 0.6]] },
  'super5 turquoise': { model: 'super5', paint: 'turquoise', plate: 10, other: { door: ['blanc', 1] }, bare: [3], dents: [[-1, -26, 24, 9, 1.6]], arches: [[-1, 1, 0.35, 0.97], [1, 0, 0.05, 0.5]] },
};

// Surfaces of one car: their points are shared, so that the paint bends smoothly from one to the next.
class Skin {
  constructor(m) { this.m = m; this.faces = []; this.points = new Map(); this.groups = new Map(); }

  // rows of points; look(i, j): [tile, uv(p, i, j), what it is smooth with] of the square after point i of row j. axle: [x, y, z] that it faces, for what is around a wheel; the rest faces outwards
  grid(rows, look, axle = null) {
    let turn = 0;
    const list = [], add = (tri, at, tile) => {
      const [a, b, c] = tri, u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (Math.hypot(...n) < 1e-4) return;
      turn += axle ? n[0] * (axle[0] - a[0]) + n[2] * (axle[2] - a[2]) : n[0] * (a[0] - Math.max(-30, Math.min(30, a[0]))) + n[1] * a[1] + n[2] * (a[2] - 22) * 0.7;
      list.push({ tri, at, n, tile });
    };
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < rows[j].length; i++) {
      const tile = look(i, j);
      if (!tile) continue;
      const at = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], p = at.map(([x, y]) => rows[y][x]);
      const split = Math.hypot(...p[0].map((v, k) => v - p[2][k])) < Math.hypot(...p[1].map((v, k) => v - p[3][k])) ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
      for (const t of split) add(t.map((q) => p[q]), t.map((q) => at[q]), tile);
    }
    const s = turn < 0 ? -1 : 1, group = (name) => { if (!this.groups.has(name)) this.groups.set(name, this.groups.size); return this.groups.get(name); };
    for (const f of list) {
      if (s < 0) { f.tri = [f.tri[0], f.tri[2], f.tri[1]]; f.at = [f.at[0], f.at[2], f.at[1]]; f.n = f.n.map((v) => -v); }
      f.points = f.tri.map((p) => {
        const key = ((group(f.tile[2]) * 16384 + Math.round(p[0] * 50) + 8192) * 16384 + Math.round(p[1] * 50) + 8192) * 8192 + Math.round(p[2] * 50) + 100;
        let point = this.points.get(key);
        if (!point) this.points.set(key, point = { n: [0, 0, 0], made: [] });
        for (let k = 0; k < 3; k++) point.n[k] += f.n[k];
        return point;
      });
      this.faces.push(f);
    }
  }

  done() {
    const { m } = this;
    m.use('cars');
    for (const { tri, at, tile: [name, uv], points } of this.faces) for (let q = 0; q < 3; q++) {
      const [u, v] = carUV(name, ...uv(tri[q], ...at[q])), { n, made } = points[q], l = Math.hypot(...n) || 1;
      let known = made.find((k) => Math.abs(k.u - u) + Math.abs(k.v - v) < 1e-4);
      if (!known) made.push(known = { u, v, i: m.vertex(tri[q], n.map((x) => x / l), [u, v]) });
      m.b.idx.push(known.i);
    }
  }
}

function car(m, r, look) {
  const life = CARS[look] ?? CARS['twingo coriandre'], S = MODELS[life.model], skin = new Skin(m), fine = m.coarse === 0, plain = m.coarse > 1, { afar } = m; // afar: 38 metres away, on a phone
  const { front, back, W, from: [xa, xb], square: [na, nb], wheels, R, bumper } = S, belt = curve(S.belt), nose = curve(S.nose), tail = curve(S.tail), flank = curve(S.side), roofZ = curve(S.roofZ), arch = R + 1.9;
  const wide = (x) => (x > xa ? W * (1 - Math.min(1, (x - xa) / (front - xa)) ** na) ** (1 / na) : x < xb ? W * (1 - Math.min(1, (x - xb) / (back - xb)) ** nb) ** (1 / nb) : W);
  const end = (y, e) => { const [a, f, n] = e > 0 ? [xa, front, na] : [xb, back, nb]; return a + (f - a) * (1 - Math.min(1, Math.abs(y) / W) ** n) ** (1 / n); };
  // The body under the panes, s: its side. at: [x, y] on the outline from above, z: height, more: how far under the surface.
  const body = ([x, y], z, s, more = 0) => {
    const e = x > xa ? 1 : x < xb ? -1 : 0, [a, f, n] = e > 0 ? [xa, front, na] : [xb, back, nb];
    const nx = e ? e * (Math.abs((x - a) / (f - a))) ** (n - 1) / Math.abs(f - a) : 0, ny = e ? (Math.abs(y) / W) ** (n - 1) / W : 1, l = Math.hypot(nx, ny) || 1, p = (nx / l) ** 2;
    let d = more + p * (e > 0 ? nose(z) : tail(z)) + (1 - p) * flank(z);
    if (p < 0.6) {
      for (const c of wheels) d -= 0.75 * Math.exp(-(((Math.hypot(x - c, z - R) - arch) / 2.6) ** 2));
      for (const [side, dx, dz, q, deep] of life.dents ?? []) if (side === s) d += deep * Math.exp(-(((x - dx) / q) ** 2) - ((z - dz) / (q * 0.55)) ** 2);
    }
    return [x - (nx / l) * d, s * (y - (ny / l) * d), z];
  };
  // From the bottom of the sides, over the wheels
  const foot = (x) => { let z = x > xa + 6 || x < xb - 6 ? bumper[0] : 8; for (const c of wheels) if (Math.abs(x - c) < arch) z = Math.max(z, R + Math.sqrt(arch * arch - (x - c) ** 2)); return z; };

  // Where the outline is cut: along the side from the rear corner to the front one, then across each end.
  const corner = (e) => { const [a, f, n] = e > 0 ? [xa, front, na] : [xb, back, nb]; let x = a; for (let i = 0; i < 400 && (Math.abs((x - a) / (f - a)) ** (n - 1)) / Math.abs(f - a) < (wide(x) / W) ** (n - 1) / W; i++) x += (f - a) / 400; return x; };
  const xf = Math.max(corner(1), wheels[0] + arch + 0.6), xr = Math.min(corner(-1), wheels[1] - arch - 0.6), // never within an arch
    steps = afar ? 4 : plain ? 6 : fine ? 14 : 10, cuts = new Set([xf, xr, S.cowl[0], ...S.doors, S.wheels[0] - arch - 0.02, S.wheels[1] + arch + 0.02]);
  for (const c of wheels) for (let i = 0; i <= steps; i++) { const x = c - arch * Math.cos((i / steps) * Math.PI); if (x < xf - 0.5 && x > xr + 0.5) cuts.add(x); }
  for (let gap = afar ? 26 : plain ? 10 : fine ? 4 : 8, list = [...cuts].sort((a, b) => a - b), i = 0; i + 1 < list.length; i++) for (let k = 1, n = Math.round((list[i + 1] - list[i]) / gap); k < n; k++) cuts.add(list[i] + ((list[i + 1] - list[i]) * k) / n);
  const sides = [...cuts].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.015), nEnd = afar ? 3 : plain ? 5 : fine ? 9 : 6;
  const across = (e) => { const yc = wide(e > 0 ? xf : xr); return Array.from({ length: nEnd }, (_, i) => { const y = yc * Math.sin((i / nEnd) * Math.PI / 2) ** 0.9; return [end(y, e), y]; }); };
  const ring = [...across(-1), ...sides.map((x) => [x, wide(x)]), ...across(1).reverse()], first = nEnd, last = nEnd + sides.length - 1, cowl = first + sides.indexOf(S.cowl[0]);
  const levels = [...new Set([8, bumper[1] ? 15 : 13.5, bumper[1] || 21, (bumper[1] || 21) + 0.9, 28, ...(afar ? [] : [11, 19, 24.5, 31.5]), ...(fine ? [9.5, 13, 17, 22.6, 26, 30, 33.5] : [])])].sort((a, b) => a - b), roll = 1.7;

  const colorAt = (x, s) => { const { other = {} } = life; if (other.wing?.[1] === s && x > S.doors[0] && x < xf) return other.wing[0]; if (other.door?.[1] === s && x < S.doors[0] && x > S.doors[1]) return other.door[0]; if (other.hatch && x < xr) return other.hatch; return life.paint; };
  const sideUV = ([x, , z]) => [(x + 80) / 160, (z - 7) / 60], topUV = ([x, y, z]) => [(x + 80) / 160, 0.6 + 0.4 * clamp((y + 32) / 64 + (z - 40) * 0.004)];
  const coons = (c0, c1, d0, d1) => d0.map((_, j) => c0.map((_, i) => { // the surface between four edges
    const share = (l, k) => { const a = l[0], b = l.at(-1), n = Math.hypot(...b.map((v, q) => v - a[q])) || 1; return clamp(Math.hypot(...l[k].map((v, q) => v - a[q])) / n); }, u = share(c0, i), v = share(d1, j);
    return [0, 1, 2].map((k) => (1 - v) * c0[i][k] + v * c1[i][k] + (1 - u) * d0[j][k] + u * d1[j][k] - (1 - u) * ((1 - v) * c0[0][k] + v * c1[0][k]) - u * ((1 - v) * c0.at(-1)[k] + v * c1.at(-1)[k]));
  }));
  const range = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

  // the panes stand on the shoulder and lean towards the roof
  const [rf, rb, rw] = S.roof, rim = (s) => (p) => { const z = belt(p[0]), q = body(p, z, s, roll); return [q[0], q[1], z + roll]; };
  const roofAt = (along, over) => { // along the side, 0 at the windscreen and 1 at the rear; then across the rear, 1 at the corner and 0 in the middle
    const x = rf + (rb - rf) * along, z = roofZ(along);
    return over === undefined ? [x, rw * (1 - 0.05 * (2 * along - 1) ** 2), z] : [x - 2.2 * (1 - over * over), rw * 0.95 * over, z + S.crown * 0.5 * (1 - over * over)];
  };
  const pane = (s) => { const edges = new Map(); return (k, over, t) => { // k: along the side, over: across the rear, t: from the shoulder to the roof
    const x = S.cowl[0] + (xr - S.cowl[0]) * k, name = over === undefined ? k : 9 + over;
    let two = edges.get(name);
    if (!two) edges.set(name, two = [rim(s)(over === undefined ? [x, wide(x)] : [end(wide(xr) * over, -1), wide(xr) * over]), roofAt(k, over)]);
    const [a, b] = two, swell = 1.1 * Math.sin(t * Math.PI) * clamp(k * 9);
    return [a[0] + (b[0] - a[0]) * t - (over === undefined ? 0 : swell), a[1] + (s * b[1] - a[1]) * t + (over === undefined ? s * swell : 0), a[2] + (b[2] - a[2]) * t];
  }; };

  const screen = {}; // places on the windscreen, as it is drawn: u from the middle to the pillar, v upwards
  for (const s of [-1, 1]) {
    const edge = rim(s), glassAt = pane(s), tub = levels.map((z) => ring.map((p) => body(p, Math.max(foot(p[0]), Math.min(belt(p[0]), z)), s)));
    tub.push(ring.map((p) => body(p, Math.max(foot(p[0]), belt(p[0])), s)));
    const lip = ring.map(edge);
    if (!plain) tub.push(ring.map((p, i) => { const a = tub.at(-1)[i], b = lip[i]; return [a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3, a[2] + (b[2] - a[2]) * 0.7]; }));
    tub.push(lip);
    skin.grid(tub, (i, j) => {
      const x = (ring[i][0] + ring[i + 1][0]) / 2, top = levels[j + 1] ?? 40, e = x > wheels[0] + arch * 0.7 ? 1 : x < wheels[1] - arch * 0.7 ? 2 : 0;
      if (e && bumper[e] && top <= bumper[1] + 0.95) return [S.plastic, sideUV, 'bumper'];
      if (!bumper[1] && e === 2 && top <= 13.5) return [S.plastic, sideUV, 'bumper'];
      if (top <= 11 && !e && S.plastic === 'gommegrise') return [S.plastic, sideUV, 'sill'];
      return [colorAt(x, s), sideUV, 'paint'];
    });

    // bonnet, windscreen, roof
    const mid = (l) => [l[0], 0, l[2]], sill = range(nEnd, (u) => { const a = lip[cowl], w = Math.sin(u * Math.PI / 2) ** 0.9; return [S.cowl[1] + (a[0] - S.cowl[1]) * w * w, a[1] * w, S.cowl[2] + (a[2] - S.cowl[2]) * w * w]; });
    const fore = lip.slice(last).reverse(), long = lip.slice(cowl, last + 1).reverse(), tip = mid(fore[0]), ridge = long.map((p) => { const t = clamp((p[0] - long[0][0]) / (long.at(-1)[0] - long[0][0])); return [tip[0] + (S.cowl[1] - tip[0]) * t, 0, tip[2] + (S.cowl[2] - tip[2]) * (t + 0.22 * Math.sin(t * Math.PI)) + S.bonnet * Math.sin(t * Math.PI)]; });
    skin.grid(coons(fore, sill, ridge, long), () => [life.other?.bonnet ?? life.paint, topUV, 'paint']);
    const brow = range(nEnd, (u) => { const a = roofAt(0), w = Math.sin(u * Math.PI / 2) ** 0.9; return [a[0] + 2.6 * (1 - w * w), s * a[1] * w, a[2] + S.crown * 0.6 * (1 - w * w)]; }), glassRows = range(plain ? 2 : 4, (t) => sill.map((p, i) => { const q = mix(p, brow[i], t), b = Math.sin(t * Math.PI) * 0.9 * (1 - (i / nEnd) ** 4); return [q[0] + b * 0.6, q[1], q[2] + b * 0.7]; }));
    const n = glassRows.length - 1, paned = nEnd - 1;
    skin.grid(glassRows, (i, j) => (i < paned ? ['windscreen', (p, a, b) => [0.5 + 0.5 * (sill[a][1] / sill[paned][1]) * s, b / n], 'glass'] : null));
    // its pillar, as wide as a hand
    skin.grid(glassRows.map((row) => row.slice(paned)), () => [colorAt(S.doors[0] - 1, 0), topUV, 'paint']);
    const along = ring.slice(0, cowl + 1).map(([x, y], i) => (i < first ? [1, y / wide(xr)] : [(x - S.cowl[0]) / (xr - S.cowl[0]), undefined])), house = [0, ...(afar ? [0.5] : plain ? [0.35, 0.65] : [0.25, 0.5, 0.75]), 0.93, 1].map((t) => along.map(([k, over]) => glassAt(k, over, t)));
    skin.grid(house, (i) => [i < first ? life.other?.hatch ?? life.paint : life.paint, topUV, 'paint']);
    const eaves = house.at(-1), rail = eaves.slice(first).reverse(), aft = eaves.slice(0, first + 1), top = rail.map((p, i) => { const a = mix(brow[0], aft[0], clamp((p[0] - rail[0][0]) / (rail.at(-1)[0] - rail[0][0]))); return [a[0], 0, p[2] + S.crown]; });
    top[0] = brow[0]; top[top.length - 1] = aft[0];
    const roof = coons(brow, aft, top, rail);
    skin.grid(roof, () => [life.paint, topUV, 'paint']);
    // the strips that hide how the roof is joined to the sides
    if (!afar) skin.grid(roof.slice(plain ? 0 : 1).map((row) => [0.3, 0.8].map((k) => { const p = mix(row[nEnd - 1], row[nEnd], k); return [p[0], p[1], p[2] + 0.4]; })), () => ['black', () => [0.5, 0.5], 'strip' + s]);
    screen[s] = (u, v) => { const a = Math.min(nEnd - 1, Math.floor(u * nEnd)), b = Math.min(n - 1, Math.floor(v * n)); return mix(mix(glassRows[b][a], glassRows[b][a + 1], u * nEnd - a), mix(glassRows[b + 1][a], glassRows[b + 1][a + 1], u * nEnd - a), v * n - b); };

    // What lies on a surface, a hair above it: f(u, v) gives its points.
    const lay = (f, nu, nv, tile, out = 0.14, group = tile, uv = (u, v) => [u, v]) => {
      if (afar) { if (['black', 'rust', 'chrome'].includes(tile)) return; nu = Math.ceil(nu / 2); nv = Math.ceil(nv / 2); out = Math.max(out, 0.6); }
      const at = range(nv, (v) => range(nu, (u) => f(u, v)));
      const lift = (i, j) => {
        const p = at[j][i], a = at[j][Math.min(nu, i + 1)], b = at[j][Math.max(0, i - 1)], c = at[Math.min(nv, j + 1)][i], d = at[Math.max(0, j - 1)][i], x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
        const q = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...q);
        if (l < 1e-6) return [p[0], p[1] + s * out, p[2]]; // the middle of a patch of rust
        const to = (Math.sign(q[0] * (p[0] - Math.max(-30, Math.min(30, p[0]))) + q[1] * p[1] + q[2] * (p[2] - 22) * 0.7) || 1) * out / l;
        return [p[0] + q[0] * to, p[1] + q[1] * to, p[2] + q[2] * to];
      };
      skin.grid(at.map((row, j) => row.map((_, i) => lift(i, j))), () => [tile, (p, i, j) => uv(i / nu, j / nv), `${group} ${s} ${out}`]);
    };
    const flankAt = (x, z) => body([x, wide(x)], z, s), endAt = (e) => (y, z) => body([end(y, e), Math.abs(y)], z, s * (Math.sign(y) || 1));
    const n1 = plain ? 1 : fine ? 5 : 3;

    // panes of the doors, and that of the hatch
    S.panes.forEach(([a, b, c, d, climb = 0], i) => lay((u, v) => glassAt((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v, undefined, 0.05 + 0.84 * v + climb * u * u * (1 - v)), plain && !climb ? 3 : 6, plain && !climb ? 3 : 4, i ? 'rearSide' : 'door', climb ? 0.6 : 0.4, 'pane' + i, (u, v) => [1 - u, v]));
    if (s > 0) { const other = pane(-1); lay((u, v) => (u < 0.5 ? other : glassAt)(1, Math.abs(2 * u - 1) * 0.86, 0.06 + 0.8 * v), plain ? 8 : 12, plain ? 3 : 4, 'hatch', 0.5); }

    if (S.post && !afar) { const [[, a, , b], [c, , d]] = S.panes, under = 0.006; lay((u, v) => glassAt((a - under + (c - a + 2 * under) * u) * (1 - v) + (b - under + (d - b + 2 * under) * u) * v, undefined, 0.05 + 0.84 * v), 1, plain ? 3 : 4, 'black', 0.3, 'post'); }

    // joints of the doors, of the hatch and of the bonnet
    const thin = plain ? 0.42 : 0.3, joint = (f, n, wide = thin) => lay((u, v) => f(v, (u - 0.5) * wide), 1, n, 'black', plain ? 0.4 : 0.1, 'joint');
    S.doors.forEach((x, i) => { const low = Math.max(foot(x) + 0.4, i === 2 ? foot(x) : 9.6); joint((t, d) => flankAt(x + d - (i === 0 ? 1.2 * (1 - t) : 0), low + (belt(x) - low) * t), plain ? 3 : 7); });
    joint((t, d) => flankAt(S.doors[0] + (S.doors.at(-1) + (S.doors.length > 2 ? 10 : 0) - S.doors[0]) * t, 9.6 + d), plain ? 3 : 8);
    if (!afar) joint((t, d) => endAt(-1)(wide(xr) * t, (bumper[2] || 21) + 1.6 + d), 5);
    if (!afar && !bumper[2]) joint((t, d) => flankAt(xr + (S.wheels[1] - arch - xr) * t, 22.6 + d), 3); // painted like the body, the bumper of the 206 goes round to the wheel
    if (s < 0 && !afar) { // the flap of the tank
      const [x, z] = S.flap, q = 3.3;
      for (const e of [-1, 1]) { joint((t, d) => flankAt(x + e * q + d, z + (q - 0.9) * (2 * t - 1)), 2, 0.24); joint((t, d) => flankAt(x + (q - 0.9) * (2 * t - 1), z + e * q + d), 2, 0.24); for (const f of [-1, 1]) joint((t, d) => flankAt(x + e * (q - 0.9 * t + d), z + f * (q - 0.9 * (1 - t) + d)), 1, 0.2); }
    }
    if (!afar) lay((u, v) => flankAt(S.doors[0] + 3.4 + 2.6 * u, S.handle - 2.6 + 1.3 * v), 1, 1, 'amber', plain ? 0.35 : 0.2, 'repeater');
    joint((t, d) => { const k = cowl + 1 + t * (last - cowl - 1), a = Math.floor(k), p = mix(ring[a], ring[Math.min(last, a + 1)], k - a), q = rim(s)(p); return [q[0], q[1] - s * (0.5 + d), q[2] + 0.1]; }, plain ? 4 : 10);

    // bumping strip along the doors, handles
    lay((u, v) => flankAt(S.wheels[1] + arch + 2.5 + (S.wheels[0] - S.wheels[1] - 2 * arch - 5) * u, S.strip - 0.9 + 1.8 * v), plain ? 4 : 12, 1, S.plastic, 0.42, 'strip', (u, v) => [u, 0.5 + v * 0.1]);
    for (const x of S.doors.slice(1)) lay((u, v) => flankAt(x + 2.4 + 6.4 * u, S.handle - 1.2 + 2.4 * v), 1, 1, 'handle', 0.3, 'handle' + x);

    // rust, tape, sticker
    for (const [side, wheel, a, b] of life.arches ?? []) if (side === s) lay((u, v) => { const t = Math.PI * (a + (b - a) * u), q = arch + 0.1 + v * Math.sin(clamp(u) * Math.PI) ** 0.5 * (plain ? 1.8 + 0.4 * Math.sin(u * 7 + wheel) : 1.7 + 0.9 * Math.sin(u * 19 + wheel)); return flankAt(wheels[wheel] - q * Math.cos(t), R + q * Math.sin(t)); }, plain ? 9 : 16, 1, 'rust', plain ? 0.3 : 0.12, 'arch' + wheel);
    for (const [side, x, z, a, b] of life.rust ?? []) if (side === s) lay((u, v) => { const t = u * TAU, q = v * (0.72 + 0.28 * Math.sin(t * 3 + x) * Math.cos(t * 2)); return flankAt(x + Math.cos(t) * a * q, Math.max(foot(x) + 0.1, z + Math.sin(t) * b * q)); }, plain ? 9 : 13, 1, 'rust', plain ? 0.3 : 0.12);
    if (life.tape?.[0] === s) for (const [a, b] of [[0, 0.5], [3.2, -0.6]]) lay((u, v) => flankAt(life.tape[1] - a + 1.8 * v + b * u, 12 + (bumper[1] ? 12 : 8) * u), 3, 1, 'tape', 0.35, 'tape' + a);

    // lamps
    const { lamp } = S;
    if (lamp.box) { const [tile, y0, y1, z0, z1] = lamp.box; lay((u, v) => endAt(1)(y0 + (y1 - y0) * u, z0 + (z1 - z0) * v), n1 + 2, plain ? 2 : 3, tile, 0.5); }
    if (lamp.cat) { // the eye of a cat: it starts across the front, and ends in a point along the wing
      const [tile, y0, z, high] = lamp.cat, yc = wide(xf);
      lay((u, v) => {
        const y = y0 + (yc - y0) * (u / 0.5), x = xf - ((u - 0.5) / 0.5) * 15, p = u < 0.5 ? [end(y, 1), y] : [x, wide(x)], top = Math.min(belt(p[0]) + 0.3, z + 7.5 * u);
        return body(p, top - high * (1 - u ** 2.4) * (0.55 + 0.45 * Math.min(1, u * 3)) * (1 - v), s);
      }, plain ? 8 : 12, plain ? 2 : 4, tile, 0.45);
    }
    if (lamp.dome) { // the eyes of a frog, on the edge of the bonnet
      const [x, y, z, a, b] = lamp.dome, k = afar ? [6, 2] : plain ? [16, 4] : fine ? [24, 7] : [18, 5];
      const dome = (grow) => (u, v) => { const t = u * TAU, q = v * Math.PI / 2; return [x + 3 * Math.sin(q) * 1 + a * 0.75 * Math.cos(t) * Math.cos(q) * grow, s * (y + a * Math.sin(t) * Math.cos(q) * grow), z + b * 0.62 * Math.sin(q) * grow - a * 0.52 * Math.cos(t) * Math.cos(q)]; };
      const rows = range(k[1], (v) => range(k[0], (u) => dome(1)(u, v)));
      skin.grid(rows, () => ['roundLamp', (p, i, j) => { const t = (i / k[0]) * TAU, q = 0.48 * Math.cos((j / k[1]) * Math.PI / 2); return [0.5 + Math.sin(t) * q, 0.5 - Math.cos(t) * q]; }, 'lamp']);
      // the bodywork rises around it
      skin.grid([[0.96, 0.5], [1.07, 0.45], [1.16, -0.9], [1.2, -3.6]].map(([grow, out]) => range(k[0], (u) => { const p = dome(grow)(u, 0); return [p[0] + out, p[1], p[2] + out * 0.8]; })), () => [life.paint, () => [0.5, 0.8], 'eyelid']);
    }
    const [tile, y0, y1, z0, z1] = S.rear;
    const climbs = life.model === '206', inner = (v) => (climbs ? y0 + 8.5 * v ** 1.4 : y0), wraps = (v) => (climbs ? 3 + 8 * v * v : 5.5);
    if (tile === 'twingoTail') lay((u, v) => endAt(-1)(y0 + (y1 - y0) * u, z0 + (z1 - z0) * v), n1 + 1, plain ? 2 : 4, tile, 0.45);
    else { // around the corner, where the outline is cut too
      const nr = plain ? 2 : 4, ns = plain ? 2 : 3, k = nr / (nr + ns), yc = wide(xr);
      lay((u, v) => { const z = z0 + (z1 - z0) * v, x = xr + wraps(v) * (u - k) / (1 - k); return u <= k ? endAt(-1)(inner(v) + (yc - inner(v)) * (u / k), z) : body([x, wide(x)], z, s); },
        nr + ns, plain ? 2 : 4, tile, afar ? 1 : 0.45, tile, (u, v) => [u <= k ? 0.8 * u / k : 0.8 + 0.2 * (u - k) / (1 - k), v]);
    }
    lay((u, v) => endAt(1)(15 + 8 * u, 11.2 + 3 * v), 3, 1, afar ? 'black' : 'fog', 0.35);

    // mirror
    const mx = S.doors[0] - 4.5, my = Math.abs(rim(1)([mx, wide(mx)])[1]) - 0.6, mz = belt(mx) + 2.2, shell = (x) => range(afar ? 4 : plain ? 8 : 12, (u) => { const t = u * TAU, c = Math.cos(t), z = Math.sin(t), q = 1 / Math.max(Math.abs(c) ** 0.6, Math.abs(z) ** 0.6, 0.8); return [mx + x, s * (my + 4.8 + 3.7 * c * Math.min(1, q)), mz + 2.7 + 2.5 * z * Math.min(1, q)]; });
    const small = (rows, c, tile) => skin.grid(rows.map((row, j) => row.map((p) => [p[0], s * (my + 4.8) + (p[1] - s * (my + 4.8)) * c[j], mz + 2.7 + (p[2] - mz - 2.7) * c[j]])), () => [tile, () => [0.5, 0.7], 'mirror' + tile]);
    small([shell(-1.4), shell(0.8), shell(2.6), shell(3)], [1, 1, 0.7, 0], S.plastic); small([shell(-1.4), shell(-1.4)], [0.0, 0.95], 'chrome');
  }

  // across the middle: grilles, plates, wipers
  const span = (e, w, z0, z1, tile, out, n = plain ? 4 : 8, lean = 0) => {
    const rows = range(plain ? 2 : 3, (v) => range(n, (u) => { const y = w * (2 * u - 1), z = z0 + (z1 - z0) * v + lean * (u - 0.5), p = body([end(y, e), Math.abs(y)], z, Math.sign(y) || 1); return [p[0] + e * out, p[1], p[2]]; }));
    skin.grid(rows, () => [tile, (p, i, j) => [e > 0 ? i / n : 1 - i / n, j / (rows.length - 1)], tile + e]);
  };
  for (const [tile, w, z0, z1] of S.grille) span(1, w, z0, z1, tile, 0.45);
  // flat, and seldom straight
  const plate = (e, z, tile) => { const x = (e > 0 ? body([front, 0], z, 1) : body([back, 0], z, 1))[0] + e * 0.75, lean = (r() - 0.5) * 0.9; skin.grid([0, 1].map((v) => [-1, 1].map((u) => [x, u * 9.6, z - 2 + 4 * v + lean * u])), () => [tile, (p, i, j) => [e > 0 ? i : 1 - i, j], tile]); };
  plate(1, S.plateY[0] + 1, 'front' + life.plate); plate(-1, S.plateY[1], 'rear' + life.plate);

  if (!afar) span(-1, 9.4, S.plateY[1] + 2.7, S.plateY[1] + 4, 'plastique', plain ? 0.55 : 0.4, 2); // what lights the plate

  // Each of its points lies on what it is stuck on.
  if (life.novice) {
    const pane0 = pane(1), [y, up, turn] = life.novice === 'pane' ? [0.6, 0, -0.1] : life.novice, n = afar ? 8 : plain ? 16 : 24, q = 2.95, long = Math.hypot(...pane0(1, 0.6, 1).map((v, k) => v - pane0(1, 0.6, 0)[k]));
    const on = life.novice === 'pane' ? (a, b) => { const p = pane0(1, y + a / wide(xr), 0.3 + b / long); return [p[0] - 0.85, p[1], p[2] + 0.1]; } : (a, b) => { const p = body([end(y + a, -1), y + a], S.plateY[1] + up + b, 1); return [p[0] - (afar ? 0.9 : 0.5), p[1], p[2]]; };
    skin.grid([0, 1].map((v) => range(n, (u) => on(Math.sin(u * TAU) * q * v, Math.cos(u * TAU) * q * v))), () => ['novice', (p, i, j) => { const t = (i / n) * TAU + turn; return [0.5 - Math.sin(t) * j * 0.48, 0.5 + Math.cos(t) * j * 0.48]; }, 'novice']);
  }
  if (life.sticker) skin.grid([0, 1].map((v) => range(2, (u) => { const y = 10 + 7.4 * u, p = body([end(y, -1), y], S.plateY[1] + 2.4 + 3.2 * v, -1); return [p[0] - (afar ? 0.9 : 0.5), p[1], p[2]]; })), () => ['sticker', (p, i, j) => [i / 2, j], 'sticker']);
  if (S.vents) for (let i = 0; i < 3; i++) skin.grid([0, 1].map((v) => [0, 1].map((u) => { const x = 52 + i * 1.7 + v * 0.9, t = (x - S.cowl[1]) / (62 - S.cowl[1]); return [x, 5 + u * 7, S.cowl[2] + (28.9 - S.cowl[2]) * t + 0.9 + 2 * Math.sin(t * Math.PI) * 0.5]; })), () => ['black', () => [0.5, 0.5], 'vent' + i]);

  // under it all
  skin.grid([-1, 1].map((s) => [back + 7, front - 7].map((x) => [x, s * (W - 4), 8.4])), () => ['dessous', () => [0.5, 0.5], 'under']);
  // wheels, in the dark of their arches
  const turns = afar ? 8 : plain ? 16 : fine ? 28 : 20;
  for (const [i, x] of wheels.entries()) for (const [j, s] of [-1, 1].entries()) {
    const y = W - 1.7, circle = (q, d) => range(turns, (u) => [x + Math.cos(u * TAU) * q, s * (y + d), R + Math.sin(u * TAU) * q]);
    skin.grid([circle(R, -6.5), circle(R, -0.7), circle(R - 0.8, 0), circle(R - 3.5, 0.25)], () => ['black', () => [0.5, 0.5], 'tyre' + i + s]);
    const cap = life.bare?.includes(i * 2 + j) ? 'steel' : S.cap, dish = [[R - 3.4, 0.25], [R - 4.1, cap === 'steel' ? -1.6 : 0.5], [R * 0.3, cap === 'steel' ? -0.6 : 0.8], [0, cap === 'steel' ? 0 : 0.9]];
    skin.grid(dish.map(([q, d]) => circle(q, d)), () => [cap, (p) => [0.5 + 0.49 * (p[0] - x) / (R - 3.4), 0.5 + 0.49 * (p[2] - R) / (R - 3.4)], 'rim' + i + s]);
    const well = (d) => range(steps, (u) => { const a = x - arch * Math.cos(u * Math.PI), b = body([a, wide(a)], foot(a), s); return [b[0], b[1] - s * d, b[2] + 0.02]; });
    skin.grid([well(0), well(9)], () => ['dessous', () => [0.5, 0.5], 'well' + i + s], [x, 0, R]);
    skin.grid([well(9), range(steps, (u) => [x - arch * Math.cos(u * Math.PI), s * (W - 11), 7])], () => ['dessous', () => [0.5, 0.5], 'back' + i + s]);
  }
  skin.done();
  m.use('cars');
  const line = (points, q) => { const { uv } = m.b, from = uv.length; m.sweep(points, q, 4); for (let k = from; k < uv.length; k += 2) uv.list.set(carUV('black', 0.5, 0.5), k); };
  line([[rf - 6, 8, roofZ(0.15) + S.crown], [rf - 15, 8, roofZ(0.2) + S.crown + 11]], afar ? 0.3 : 0.14);
  line([[back + 9, -14, 9], [back + 1.2, -14, 8.6]], 0.9);
  if (afar) return;
  const arm = (place, out, points) => line(points.map(([u, v], i) => { const p = place(u, v), lift = i ? 1 : 0.4; return [p[0] + out[0] * lift, p[1], p[2] + out[1] * lift]; }), 0.34);
  const glass = (u, v) => screen[u < 0 ? -1 : 1](Math.min(1, Math.abs(u)), v), sweep = (...list) => arm(glass, [0.5, 0.75], list);
  if (S.wiper === 1) { sweep([-0.1, 0], [-0.3, 0.09], [-0.5, 0.12]); sweep([-0.8, 0.07], [-0.5, 0.12], [-0.2, 0.15], [0.08, 0.15]); } else for (const u of [-0.62, 0.12]) { sweep([u, 0], [u + 0.2, 0.09], [u + 0.34, 0.1]); sweep([u + 0.06, 0.12], [u + 0.34, 0.1], [u + 0.62, 0.07]); }
  const behind = pane(1), other = pane(-1); arm((u, v) => (u < 0 ? other : behind)(1, Math.abs(u), v), [-1, 0.3], [[0, 0.02], [-0.16, 0.12], [-0.58, 0.14]]);
}

export default {
  car: { name: 'Voiture d’étudiant', on: 'floor', afar: 1500, looks: Object.keys(CARS), draw: car },
};

// What the cars of the car park are painted with, on one picture: a tile of paint per colour, already faded and dulled by the sun
// and dirty along the bottom, then lamps, grilles, panes with the seats behind them, wheels and number plates.
// A second picture says how rough and how metallic each of these is, as the palette of ../render/details.js does.

const SHEET = [1024, 512];
// Paint: colour, how matt it has become, metal.
export const PAINTS = {
  coriandre: ['#44762f', 0.7, 0], indien: ['#b98a12', 0.7, 0], outremer: ['#272e74', 0.69, 0], rouge: ['#8a2018', 0.76, 0], sapin: ['#23423a', 0.68, 0.04], blanc: ['#c2bfb3', 0.72, 0], gris: ['#73797e', 0.7, 0.14], recife: ['#1b4c68', 0.68, 0.06],
  noir: ['#1b1c20', 0.69, 0], bordeaux: ['#4a121d', 0.69, 0.04], beige: ['#998866', 0.76, 0], turquoise: ['#1f6c69', 0.71, 0], appret: ['#77787a', 0.8, 0], plastique: ['#2c2d2f', 0.62, 0], gommegrise: ['#393b3e', 0.66, 0], dessous: ['#0c0c0d', 0.95, 0],
};
// Roughness of the panes. Any smoother, a phone reads them in the sharp panorama, whose few pixels draw stair steps along the trees.
export const PANE = 0.21;
// Only numbers with an O or an I, which the plates of the time never had: they belong to nobody.
export const PLATES = ['42 OHM 91', '201 GIF 91', '404 OUI 78', '314 PIO 91', '8086 IO 92', '110 BOF 94', '220 OIE 91', '1664 OI 67', '13 PIF 13', '56 KIO 29', '99 LOL 59'];
const areas = {
  door: [0, 256, 192, 64], rearSide: [192, 256, 128, 64], windscreen: [320, 256, 192, 96], hatch: [512, 256, 160, 80],
  cap: [672, 256, 112, 112], capStar: [784, 256, 112, 112], steel: [896, 256, 112, 112],
  golfLamp: [0, 324, 96, 52], lamp206: [100, 324, 112, 52], boxLamp: [216, 324, 48, 48], roundLamp: [268, 324, 48, 48],
  golfTail: [0, 384, 48, 64], tail206: [52, 384, 48, 64], twingoTail: [104, 384, 48, 48], boxTail: [156, 384, 32, 72],
  golfGrille: [208, 384, 160, 32], boxGrille: [208, 420, 160, 36], mouth: [208, 460, 160, 44],
  handle: [672, 369, 56, 14], amber: [732, 369, 24, 14], fog: [760, 369, 56, 14],
  novice: [0, 456, 48, 48], sticker: [52, 456, 80, 32], tape: [140, 464, 16, 16], chrome: [160, 464, 16, 16], rust: [180, 464, 16, 16], black: [140, 488, 16, 16],
};
Object.keys(PAINTS).forEach((name, i) => { areas[name] = [(i % 8) * 128, Math.floor(i / 8) * 128, 128, 128]; });
PLATES.forEach((_, i) => { for (const back of [0, 1]) { const n = i * 2 + back; areas[(back ? 'rear' : 'front') + i] = [384 + (n % 5) * 128, 384 + Math.floor(n / 5) * 25, 126, 23]; } });

// Place in the picture of (u, v) of a tile, v upwards. A little inside, away from its neighbours.
export function carUV(name, u, v) {
  const [x, y, w, h] = areas[name], e = w > 100 && h > 100 ? 4 : 1;
  const [W, H] = SHEET;
  return [(x + e + Math.max(0, Math.min(1, u)) * (w - 2 * e)) / W, 1 - (y + e + (1 - Math.max(0, Math.min(1, v))) * (h - 2 * e)) / H];
}

// [colours, roughness and metal]: two canvases, the second one half as large.
export function carSheets() {
  const [W, H] = SHEET;
  const [c, k] = [1, 2].map((s) => { const x = paper(W / s, H / s); x.scale(1 / s, 1 / s); return x; });
  const r = rng(2010), matt = (rough, metal = 0) => `rgb(128,${Math.round(metal * 255)},${Math.round(rough * 255)})`;
  // draw(w, h) in both pictures: ink(colour, rough, metal) sets the colour of what follows in each
  const both = (f) => { f(c); f(k); }, ink = (color, rough, metal) => { c.fillStyle = c.strokeStyle = color; k.fillStyle = k.strokeStyle = matt(rough, metal); };
  const paint = (name, draw) => {
    const [x, y, w, h] = areas[name];
    both((g) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); });
    draw(w, h);
    both((g) => g.restore());
  };
  const rect = (x, y, w, h) => both((g) => g.fillRect(x, y, w, h));
  const round = (x, y, w, h, q) => both((g) => { g.beginPath(); g.roundRect(x, y, w, h, q); g.fill(); });
  const oval = (x, y, a, b = a, from = 0, to = TAU) => both((g) => { g.beginPath(); g.ellipse(x, y, a, b, 0, from, to); g.fill(); });
  both((g) => { g.lineCap = 'round'; });
  ink('#111', 0.6); rect(0, 0, W, H);

  for (const [name, [color, rough, metal]] of Object.entries(PAINTS)) paint(name, (w, h) => {
    ink(color, rough, metal); rect(0, 0, w, h);
    // the top half of the tile is what looks at the sky: bleached in clouds
    const faded = name === 'dessous' ? 0 : name === 'rouge' ? 0.18 : 0.11;
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = r() * h * 0.5, q = 5 + r() * 15, g = c.createRadialGradient(x, y, 0, x, y, q);
      g.addColorStop(0, `rgba(255,236,218,${faded})`); g.addColorStop(1, 'rgba(255,236,218,0)');
      c.fillStyle = g; c.fillRect(x - q, y - q, 2 * q, 2 * q);
    }
    if (name === 'dessous') return;
    for (let i = 0; i < 34; i++) { ink(`rgba(60,50,36,${0.05 + r() * 0.1})`, rough); c.fillRect(r() * w, h * (0.45 + r() * 0.15), 0.35 + r() * 0.4, h * 0.2 * (0.4 + r())); } // runs under the windows
    // dust and mud from the road, thicker and thicker towards the sill
    const low = name === 'plastique' || name === 'gommegrise' ? 0.35 : 1, mud = c.createLinearGradient(0, h * 0.62, 0, h); mud.addColorStop(0, 'rgba(124,108,84,0)'); mud.addColorStop(0.55, `rgba(118,102,80,${0.22 * low})`); mud.addColorStop(1, `rgba(92,79,62,${0.8 * low})`);
    c.fillStyle = mud; c.fillRect(0, h * 0.6, w, h * 0.4);
    const dull = k.createLinearGradient(0, h * 0.6, 0, h); dull.addColorStop(0, `rgba(128,0,217,0)`); dull.addColorStop(1, 'rgba(128,0,217,1)');
    k.fillStyle = dull; k.fillRect(0, h * 0.6, w, h * 0.4);
    for (let i = 0; i < 340; i++) { c.fillStyle = `rgba(96,82,62,${0.12 + r() * 0.3})`; const y = h * (1 - r() ** 1.7 * 0.36); c.fillRect(r() * w, y, 0.4 + r() * 0.5, 0.7 + r() * 1.6); }
  });

  // scratches of a life of parking by ear
  for (const name of ['plastique', 'gommegrise']) paint(name, (w, h) => { for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(170,166,156,${0.1 + r() * 0.3})`; c.fillRect(r() * w, h * (0.72 + r() * 0.2), 2 + r() * 9, 0.7); } });

  // panes: black rubber around, the inside of the car behind
  const pane = (name, inside) => paint(name, (w, h) => {
    ink('#0b0b0c', 0.6); rect(0, 0, w, h);
    ink('#1a2023', PANE); round(4, 4, w - 8, h - 8, 9);
    both((g) => { g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 9); g.clip(); });
    const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0f1315'); sky.addColorStop(1, '#2b3234'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
    inside(w, h);
    const dust = c.createLinearGradient(0, h * 0.6, 0, h); dust.addColorStop(0, 'rgba(170,158,134,0)'); dust.addColorStop(1, 'rgba(170,158,134,.3)'); c.fillStyle = dust; c.fillRect(0, 0, w, h);
  });
  const seat = (x, w, h, a) => { c.fillStyle = '#454a50'; c.beginPath(); c.roundRect(x - 9 * a, h * 0.3, 18 * a, h * 0.2, 4); c.fill(); c.fillStyle = '#3a3e44'; c.beginPath(); c.roundRect(x - 17 * a, h * 0.54, 34 * a, h, 8); c.fill(); };
  pane('door', (w, h) => { seat(w * 0.36, w, h, 1); c.strokeStyle = '#08090a'; c.lineWidth = 3; c.beginPath(); c.ellipse(w * 0.72, h * 0.82, 5, 17, 0.35, 0, TAU); c.stroke(); });
  pane('rearSide', (w, h) => { seat(w * 0.45, w, h, 1); });
  pane('windscreen', (w, h) => {
    seat(w * 0.28, w, h, 1.15); seat(w * 0.72, w, h, 1.15);
    c.strokeStyle = '#08090a'; c.lineWidth = 3.5; c.beginPath(); c.ellipse(w * 0.72, h * 0.93, 21, 17, 0, 0, TAU); c.stroke();
    c.fillStyle = '#15181a'; c.fillRect(0, h * 0.86, w, h); c.fillStyle = '#0a0b0c'; c.beginPath(); c.roundRect(w / 2 - 14, h * 0.09, 28, 9, 4); c.fill();
    c.fillStyle = '#d8d4c4'; c.fillRect(w * 0.12, h * 0.8, 9, 7); c.fillStyle = '#4c9a56'; c.fillRect(w * 0.18, h * 0.8, 7, 7); // insurance and roadworthiness
    c.fillStyle = '#e8e4d8'; c.fillRect(w * 0.44, h * 0.84, 24, 5); // notes of a lecture, on the dashboard
    c.strokeStyle = 'rgba(190,180,160,.13)'; c.lineWidth = 13; for (const x of [0.3, 0.66]) { c.beginPath(); c.arc(w * x, h * 1.04, h * 0.62, Math.PI * 1.12, Math.PI * 1.85); c.stroke(); } // wipers
  });
  pane('hatch', (w, h) => { seat(w * 0.27, w, h, 1); seat(w * 0.73, w, h, 1); c.strokeStyle = 'rgba(120,70,40,.4)'; c.lineWidth = 0.8; for (let i = 1; i < 9; i++) { c.beginPath(); c.moveTo(6, i * h / 9); c.lineTo(w - 6, i * h / 9); c.stroke(); } });

  const wheel = (name, draw) => paint(name, (w) => { both((g) => g.translate(w / 2, w / 2)); ink('#131314', 0.9); oval(0, 0, w); draw(w / 2 - 2); });
  const spokes = (n, q, a, b, wide) => { for (let i = 0; i < n; i++) both((g) => { g.save(); g.rotate((i / n) * TAU); g.beginPath(); g.moveTo(-wide, -a * q); g.lineTo(wide, -a * q); g.lineTo(wide * 1.5, -b * q); g.lineTo(-wide * 1.5, -b * q); g.fill(); g.restore(); }); };
  wheel('cap', (q) => { ink('#9b9d9e', 0.5, 0.1); oval(0, 0, q); ink('#808384', 0.55, 0.1); oval(0, 0, q * 0.8); ink('#1c1d1e', 0.8); for (let i = 0; i < 12; i++) oval(Math.cos(i / 12 * TAU) * q * 0.74, Math.sin(i / 12 * TAU) * q * 0.74, 4.6); ink('#a4a6a7', 0.45, 0.1); oval(0, 0, q * 0.5); ink('#6c6f71', 0.5); oval(0, 0, q * 0.17); });
  wheel('capStar', (q) => { ink('#a2a4a6', 0.45, 0.1); oval(0, 0, q); ink('#1e1f20', 0.8); spokes(7, q, 0.4, 0.84, 5); ink('#b0b2b3', 0.4, 0.1); oval(0, 0, q * 0.32); ink('#77797b', 0.5); oval(0, 0, q * 0.14); });
  wheel('steel', (q) => { ink('#2a2a2b', 0.7, 0.1); oval(0, 0, q); ink('#3a3a3b', 0.65, 0.1); oval(0, 0, q * 0.82); ink('#0c0c0c', 0.9); for (let i = 0; i < 8; i++) oval(Math.cos(i / 8 * TAU) * q * 0.62, Math.sin(i / 8 * TAU) * q * 0.62, 5.5); ink('#5b3a24', 0.9); oval(0, 0, q * 0.36); ink('#343230', 0.8); oval(0, 0, q * 0.27); ink('#6d4328', 0.9); for (let i = 0; i < 4; i++) oval(Math.cos(i / 4 * TAU + 0.5) * q * 0.2, Math.sin(i / 4 * TAU + 0.5) * q * 0.2, 3); });
  for (const name of ['cap', 'capStar']) paint(name, (w, h) => { for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(48,38,28,${0.1 + r() * 0.16})`; c.beginPath(); c.arc(r() * w, r() * h, 1 + r() * 6, 0, TAU); c.fill(); } });

  // lamps: bright bowls in a dark housing, behind a glass yellowed by the years. Their outer side is on the right.
  const shade = (x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color)); return g; };
  const glass = (w, h) => { c.fillStyle = shade(0, 0, 0, h, 'rgba(255,250,232,.3)', 'rgba(206,178,96,.1)', 'rgba(20,18,12,.28)'); c.fillRect(0, 0, w, h); };
  const rubber = (w, h, wide) => { ink('#101112', 0.6); both((g) => { g.lineWidth = wide; g.strokeRect(0, 0, w, h); }); };
  const lamp = (name, housing, draw) => paint(name, (w, h) => { ink(housing, 0.2); rect(0, 0, w, h); draw(w, h); glass(w, h); });
  const reflector = (x, y, q) => {
    ink('#1f2325', 0.2); oval(x, y, q);
    const bowl = c.createRadialGradient(x, y + q * 0.5, q * 0.1, x, y, q * 0.9); bowl.addColorStop(0, '#d2cfc0'); bowl.addColorStop(0.45, '#6f777b'); bowl.addColorStop(0.8, '#a4aaac'); bowl.addColorStop(1, '#3c4346');
    c.fillStyle = bowl; c.beginPath(); c.arc(x, y, q * 0.88, 0, TAU); c.fill();
    c.fillStyle = 'rgba(30,35,38,.75)'; c.beginPath(); c.arc(x, y, q * 0.17, 0, TAU); c.fill(); // the cap of the bulb
  };
  const flutes = (w, h, x0 = 0) => { c.strokeStyle = 'rgba(255,255,255,.13)'; c.lineWidth = 0.8; for (let x = x0; x < w; x += 4) { c.beginPath(); c.moveTo(x, 2); c.lineTo(x, h - 2); c.stroke(); } };
  lamp('golfLamp', '#555d61', (w, h) => { reflector(w * 0.21, h / 2, h * 0.36); reflector(w * 0.57, h / 2, h * 0.42); ink('#a85f12', 0.2); rect(w * 0.82, 0, w, h); ink('#101112', 0.5); rect(w * 0.805, 0, 2, h); flutes(w * 0.8, h); rubber(w, h, 5); });
  lamp('lamp206', '#4b5357', (w, h) => { reflector(w * 0.22, h * 0.52, h * 0.38); reflector(w * 0.5, h * 0.5, h * 0.36); ink('#b0661a', 0.2); oval(w * 0.75, h * 0.5, 9, 14); rubber(w, h, 3.5); });
  lamp('boxLamp', '#555d61', (w, h) => { reflector(w / 2, h / 2, h * 0.42); flutes(w, h); rubber(w, h, 5); });
  lamp('roundLamp', '#596165', (w, h) => { reflector(w / 2, h * 0.44, h * 0.31); ink('#a35c14', 0.2); rect(0, h * 0.78, w, h); ink('#15171a', 0.4); rect(0, h * 0.765, w, 1.2); flutes(w, h * 0.77); });
  paint('fog', (w, h) => { ink('#0b0b0c', 0.8); rect(0, 0, w, h); ink('#54595b', 0.25); oval(w * 0.66, h / 2, 9, 5.6); ink('#8d8f8a', 0.2); oval(w * 0.66, h / 2, 6.5, 3.8); ink('#1c1d1f', 0.7); for (let i = 1; i < 4; i++) rect(2, i * h / 4, w * 0.44, 1); });
  paint('amber', (w, h) => { ink('#a45c12', 0.2); rect(0, 0, w, h); c.fillStyle = shade(0, 0, 0, h, 'rgba(255,220,150,.35)', 'rgba(60,20,0,.3)'); c.fillRect(0, 0, w, h); rubber(w, h, 2); });
  // the dark hollow for the fingers, the bar that one pulls, the lock
  paint('handle', (w, h) => { ink('#131415', 0.65); rect(0, 0, w, h); ink('#060606', 0.9); round(4, 6, w * 0.66, h - 8, 3); ink('#35373a', 0.5); round(3, 2.5, w * 0.7, 4.5, 2); ink('#8b8e90', 0.35, 0.3); oval(w * 0.87, h / 2, 2.6); });

  // rear lamps: [x, y, width, height, colour] in shares of the glass, its outer side on the right; then its ribs, its seams and the light it catches
  const tail = (name, parts) => paint(name, (w, h) => {
    ink('#3a0a0d', 0.2); rect(0, 0, w, h);
    for (const [x, y, a, b, color] of parts) { ink(color, 0.18); rect(x * w + 0.7, y * h + 0.7, a * w - 1.4, b * h - 1.4); }
    c.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 3; y < h; y += 3) c.fillRect(0, y, w, 1);
    c.fillStyle = shade(0, 0, 0, h, 'rgba(255,235,215,.24)', 'rgba(255,235,215,0)', 'rgba(10,0,0,.32)'); c.fillRect(0, 0, w, h);
    rubber(w, h, 4);
  });
  const RED = '#8c1319', AMBER = '#a05713', CLEAR = '#a19d92';
  tail('golfTail', [[0, 0, 0.42, 0.44, RED], [0.42, 0, 0.58, 0.44, AMBER], [0, 0.44, 0.42, 0.56, CLEAR], [0.42, 0.44, 0.58, 0.56, RED]]);
  tail('tail206', [[0, 0, 1, 0.4, RED], [0, 0.4, 0.5, 0.24, CLEAR], [0.5, 0.4, 0.5, 0.24, AMBER], [0, 0.64, 1, 0.36, RED]]);
  tail('twingoTail', [[0, 0, 1, 0.34, AMBER], [0, 0.34, 1, 0.4, RED], [0, 0.74, 1, 0.26, CLEAR]]);
  tail('boxTail', [[0, 0, 1, 0.3, AMBER], [0, 0.3, 1, 0.48, RED], [0, 0.78, 1, 0.22, CLEAR]]);

  const slats = (name, n, badge) => paint(name, (w, h) => { ink('#0b0b0c', 0.8); rect(0, 0, w, h); ink('#2f3032', 0.5); for (let i = 0; i < n; i++) rect(2, (i + 0.4) * h / n, w - 4, h / n * 0.36); if (badge) { ink('#c3c7c9', 0.25, 0.7); oval(w / 2, h / 2, h * 0.36); ink('#3b3e41', 0.4); oval(w / 2, h / 2, h * 0.24); } });
  slats('golfGrille', 4, true); slats('boxGrille', 5, false); slats('mouth', 3, false);

  PLATES.forEach((text, i) => { for (const back of [0, 1]) paint((back ? 'rear' : 'front') + i, (w, h) => {
    ink(back ? '#d8ac25' : '#dedcd2', 0.45); rect(0, 0, w, h); ink('#1c1c1e', 0.5); both((g) => { g.lineWidth = 1; g.strokeRect(1.5, 1.5, w - 3, h - 3); });
    c.font = 'bold 19px "DejaVu Sans Condensed", "Arial Narrow", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 1, w - 10);
    const mud = c.createLinearGradient(0, 0, 0, h); mud.addColorStop(0.4, 'rgba(96,80,58,0)'); mud.addColorStop(1, 'rgba(96,80,58,.45)'); c.fillStyle = mud; c.fillRect(0, 0, w, h);
  }); });
  paint('novice', (w, h) => { ink('#e9e7df', 0.5); rect(0, 0, w, h); ink('#8f8d86', 0.5); both((g) => { g.lineWidth = 1.5; g.beginPath(); g.arc(w / 2, h / 2, w * 0.455, 0, TAU); g.stroke(); }); ink('#b8141a', 0.5); c.font = 'bold 41px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A', w / 2, h / 2 + 2); });
  paint('sticker', (w, h) => { ink('#e4e0d4', 0.6); rect(0, 0, w, h); ink('#b6421e', 0.6); rect(0, h * 0.68, w, h); c.font = 'bold 17px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#22314f'; c.fillText('SUPÉLEC', w / 2, h * 0.38, w - 6); });
  for (const [name, color, rough, metal] of [['tape', '#8b8d8c', 0.5, 0.2], ['chrome', '#b8bcbe', 0.22, 0.8], ['rust', '#6b3a1e', 0.95, 0], ['black', '#0d0d0e', 0.7, 0]]) paint(name, (w, h) => { ink(color, rough, metal); rect(0, 0, w, h); });
  paint('rust', (w, h) => { for (let i = 0; i < 60; i++) { c.fillStyle = r() < 0.5 ? 'rgba(150,84,38,.5)' : 'rgba(48,26,16,.5)'; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } });
  return [c.canvas, k.canvas];
}
