// « La fosse », the hall of the practical work in power electronics: benches with their rack of instruments, machines coupled
// two by two, loads, cabinets, converters, and leads everywhere. Whoever works at a bench is on the side of -y.
import { TAU, at, pick } from './shape.js';
import { C, WHITE, DARK, STEEL, RUBBER, RED } from './colors.js';

const LEADS = ['leadRed', 'black', 'leadBlue', 'leadRed', 'black', 'leadGreen', 'leadBlue', 'leadYellow'];

// ---------- Small flat pieces, at the price of a few triangles ----------

// Where a face is: gives the place of [across, up, out of the face]. a turns it on itself.
const face = (origin, u, v, o) => (a = 0) => { const c = Math.cos(a), s = Math.sin(a); return ([p, q, h = 0]) => origin.map((x, k) => x + u[k] * (p * c - q * s) + v[k] * (p * s + q * c) + o[k] * h); };
const front = (x, y, z, a) => face([x, y, z], [1, 0, 0], [0, 0, 1], [0, -1, 0])(a);
const rear = (x, y, z, a) => face([x, y, z], [-1, 0, 0], [0, 0, 1], [0, 1, 0])(a);
const flat = (x, y, z, a) => face([x, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1])(a);
const side = (x, y, z, s) => face([x, y, z], [0, s, 0], [0, 0, 1], [s, 0, 0])(0); // s: 1 towards +x, -1 towards -x
// Another face on this one, its middle at (u, v).
const on = (put, u, v, o = 0, a = 0) => { const turned = at(u, v, a); return ([p, q, h = 0]) => put(turned([p, q, o + h])); };

// a, b, c, d: its corners, anticlockwise for whoever sees it.
function quad(m, a, b, c, d) {
  const p = c.map((x, k) => x - a[k]), q = d.map((x, k) => x - b[k]), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n) || 1;
  const [i] = [a, b, c, d].map((x) => m.vertex(x, n.map((v) => v / l), [x[0], x[1] + x[2]]));
  m.b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
}
// The same with any number of corners.
function fan(m, ring) {
  const [a, b, c] = ring, p = b.map((x, k) => x - a[k]), q = c.map((x, k) => x - a[k]), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n) || 1;
  const [i] = ring.map((x) => m.vertex(x, n.map((v) => v / l), [x[0], x[1] + x[2]]));
  for (let k = 2; k < ring.length; k++) m.b.idx.push(i, i + k - 1, i + k);
}
const rect = (m, put, u0, v0, u1, v1, o = 0) => quad(m, put([u0, v0, o]), put([u1, v0, o]), put([u1, v1, o]), put([u0, v1, o]));

// Plate w x h, t thick, its edges cut by c; the smallest ones only in high quality.
function plate(m, put, w, h, t, c = 0.4) {
  const W = w / 2, H = h / 2, e = m.coarse > 1 || (m.coarse && t - c > 0.01 && Math.min(w, h) < 4) ? 0 : Math.min(c, t);
  rect(m, put, -W + e, -H + e, W - e, H - e, t);
  if (m.coarse > 1 && t < 1) return;
  for (const [a, b, d, f] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
    if (t - e > 0.01) quad(m, put([a * W, b * H, 0]), put([d * W, f * H, 0]), put([d * W, f * H, t - e]), put([a * W, b * H, t - e]));
    if (e) quad(m, put([a * W, b * H, t - e]), put([d * W, f * H, t - e]), put([d * (W - e), f * (H - e), t]), put([a * (W - e), b * (H - e), t]));
  }
}

// Round stud: a terminal, a lamp, a knob.
function stud(m, put, r, t, sides = 10) {
  if (m.coarse > 1) { rect(m, put, -r * 0.8, -r * 0.8, r * 0.8, r * 0.8, t); return; }
  if (m.coarse) sides = Math.ceil(sides * 0.6);
  const p = (i, k, h) => { const a = ((i + 0.5) / sides - 0.25) * TAU; return put([Math.cos(a) * r * k, Math.sin(a) * r * k, h]); };
  for (let i = 0; i < sides; i++) quad(m, p(i, 1, 0), p(i + 1, 1, 0), p(i + 1, 0.86, t), p(i, 0.86, t));
  fan(m, Array.from({ length: sides }, (_, i) => p(i, 0.86, t)));
}

// Line w wide drawn on a face, through points [u, v].
function stroke(m, put, points, w, o = 0.04) {
  for (let i = 1; i < points.length; i++) {
    const [[a, b], [c, d]] = [points[i - 1], points[i]], l = Math.hypot(c - a, d - b) || 1, p = (-(d - b) / l) * w * 0.5, q = ((c - a) / l) * w * 0.5;
    quad(m, put([a - p, b - q, o]), put([c - p, d - q, o]), put([c + p, d + q, o]), put([a + p, b + q, o]));
  }
}

// Beam along an axis (0 x, 1 y, 2 z), its long edges cut by c. ends: whether one can see the first and the second.
function bar(m, lo, hi, axis = 2, c = 0.3, ends = [1, 1]) {
  const a = (axis + 1) % 3, b = (axis + 2) % 3, [a0, a1, b0, b1] = [lo[a], hi[a], lo[b], hi[b]];
  if (m.coarse > 1) c = 0;
  const ring = [[a0 + c, b0, 0, -1], [a1 - c, b0, 0, -1], [a1, b0 + c, 1, 0], [a1, b1 - c, 1, 0], [a1 - c, b1, 0, 1], [a0 + c, b1, 0, 1], [a0, b1 - c, -1, 0], [a0, b0 + c, -1, 0]];
  const put = ([u, v], h) => { const p = [0, 0, 0]; p[a] = u; p[b] = v; p[axis] = h; return p; }, uv = (p) => [p[axis], p[a] + p[b]], { idx } = m.b;
  const first = m.b.pos.length / 3;
  for (const h of [lo[axis], hi[axis]]) for (const q of ring) { const p = put(q, h); m.vertex(p, put([q[2], q[3]], 0), uv(p)); }
  for (let i = 0; i < 8; i += c ? 1 : 2) { const j = (i + 1) % 8; idx.push(first + i, first + j, first + 8 + j, first + i, first + 8 + j, first + 8 + i); }
  const corners = c ? ring : ring.filter((_, i) => i % 2 === 0);
  ends.forEach((seen, e) => {
    if (!seen) return;
    const o = m.b.pos.length / 3;
    for (const q of corners) { const p = put(q, e ? hi[axis] : lo[axis]); m.vertex(p, put([0, 0], e ? 1 : -1), [p[a], p[b]]); }
    for (let i = 2; i < corners.length; i++) if (e) idx.push(o, o + i - 1, o + i); else idx.push(o, o + i, o + i - 1);
  });
}

// ---------- Leads ----------

const add = (p, q, k = 1) => p.map((x, i) => x + q[i] * k);
const UP = [0, 0, 1], OUT = [0, -1, 0];

// Banana lead from a to b, which hangs by sag near each of them and lies on what is at the height rest. out, end: where its
// plugs point; free: the second lies there, plugged into nothing; away: to go round what is in between; plug: 0 for a wire
// that is soldered.
function lead(m, r, color, a, b, { out = OUT, end = out, sag = 5, rest = -1e3, free = false, thick = 0.22, plug = 1.7, away = [0, 0, 0] } = {}) {
  m.use(C[color]);
  const n = [18, plug ? 8 : 6, 4][m.coarse], far = Math.hypot(...a.map((x, k) => x - b[k])), k = 1.2 + far * 0.2, A = add(a, out, plug), B = add(b, end, plug), [s0, s1] = [sag].flat().length > 1 ? sag : [sag, sag];
  const pull = (p, to, sag) => add(add(p, to, k), [(r() - 0.5) * far * 0.5, (r() - 0.5) * far * 0.15, -sag * (0.7 + r() * 0.6)]);
  const P = [A, add(pull(A, out, s0), away), pull(B, end, free && rest > -1e3 ? 8 : s1), B]; // a free end lies along the table for a while
  const curve = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3], p = [0, 1, 2].map((q) => P.reduce((s, c, j) => s + c[q] * w[j], 0)); p[2] = Math.max(p[2], rest + thick); return p; });
  if (m.coarse > 1 || !plug) { m.sweep(curve, thick, m.coarse ? 3 : 6); return; }
  const wire = m.coarse ? curve.slice(1, -1) : curve; // the plugs narrow at once, or over the first stretch of the lead
  m.sweep([a, A, ...wire, B, b, ...(free ? [add(b, end, -0.05)] : [])], [0.4, 0.38, ...wire.map(() => thick), 0.38, free ? 0.3 : 0.4, 0.02], m.coarse ? 3 : 7);
}

// One left in loops on a table, around (x, y).
function coil(m, r, color, x, y, z, size = 5, n = [34, 17, 7][m.coarse]) {
  m.use(C[color]);
  const turns = 1.3 + r() * 0.8, a0 = r() * TAU, squash = 0.4 + r() * 0.4, t0 = r() * 3;
  const path = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + t * turns * TAU, R = size * (0.75 + 0.35 * Math.sin(a * 0.7 + t0)); return at(x, y, t0)([Math.cos(a) * R + t * 3, Math.sin(a) * R * squash, z + 0.2 + 0.35 * t]); });
  m.sweep(path, path.map((_, i) => (m.coarse < 2 && (i < 2 || i > n - 2) ? 0.36 : 0.22)), [6, 3, 3][m.coarse]);
}

// Terminal on a face; gives the place where a plug goes in.
function terminal(m, put, u, v, color) { m.use(C[color]); stud(m, on(put, u, v), 0.55, 0.8, 8); return put([u, v, 0.8]); }

// Socket of the mains, on its cream plate.
function socket(m, put, u, v, w = 3.6) { m.use(C.skirting); plate(m, on(put, u, v), w, w, 0.5, 0.2); m.use(C.kerb); stud(m, on(put, u, v, 0.5), w * 0.33, 0.06, 12); m.use(C.black); for (const s of [-1, 1]) rect(m, put, u + s * w * 0.14 - 0.17, v - 0.17, u + s * w * 0.14 + 0.17, v + 0.17, 0.62); }

// Label with something written on it.
function label(m, put, w, h, o = 0.05, ink = 'black') { m.use(C.paper); rect(m, put, -w / 2, -h / 2, w / 2, h / 2, o); if (m.coarse < 2) { m.use(C[ink]); stroke(m, put, [[-w * 0.36, h * 0.02], [w * 0.3, h * 0.02]], h * 0.3, o + 0.03); } }

// ---------- Instruments of the racks: each one gives its terminals ----------

// Figures h high, of the two that take the fewest strokes.
const figures = (m, r, put, n, h, w) => { for (let i = 0; i < n; i++) stroke(m, on(put, i * h * 1.15, 0), r() < 0.5 ? [[-0.35 * h, h / 2], [0.35 * h, h / 2], [-0.07 * h, -h / 2]] : [[0.1 * h, h / 2], [0.1 * h, -h / 2]], w); };

// Scale and needle in a window w wide, which points at t (0 to 1).
function dial(m, put, w, h, t, letter) {
  const arc = (k, q) => { const a = Math.PI * (0.83 - 0.66 * k); return [Math.cos(a) * w * 0.44 * q, -h * 0.42 + Math.sin(a) * h * 0.72 * q]; }, n = m.coarse ? 5 : 12;
  m.use(C.black); rect(m, put, -w / 2 - 0.25, -h / 2 - 0.25, w / 2 + 0.25, h / 2 + 0.25, 0.03);
  m.use(C.paper); rect(m, put, -w / 2, -h / 2, w / 2, h / 2, 0.07);
  m.use(C.black); stroke(m, put, Array.from({ length: n + 1 }, (_, i) => arc(i / n, 1)), 0.34, 0.11);
  if (m.coarse < 2) stroke(m, put, letter, 0.17, 0.11);
  stroke(m, put, [arc(t, 0.12), arc(t, 1.12)], 0.17, 0.14);
}
const V = [[-0.45, -0.5], [0, -1.35], [0.45, -0.5]], A = [[-0.45, -1.35], [0, -0.5], [0.45, -1.35]];

// Large turquoise voltmeter.
function volt(m, r, put) {
  const color = C[r() < 0.75 ? 'labTurquoise' : 'labFaded'];
  m.use(color); plate(m, put, 14.4, 17, 5, 0.35); plate(m, on(put, 0, 1.7, 5), 9.8, 10.4, 0.9, 0.3);
  dial(m, on(put, 0, 3.6, 5.9), 7.4, 4.4, 0.05 + r() * r() * 0.9, r() < 0.7 ? V : A);
  m.use(C.black); stud(m, on(put, 0, -1.4, 5.9), 0.35, 0.3, 6);
  m.use(C.book2); rect(m, put, -5.6, -7.4, 5.6, -6.2, 5.04);
  return [-4.6, -1.6, 1.6, 4.6].map((u, i) => terminal(m, on(put, 0, 0, 5), u, -5.2, ['black', 'leadGreen', 'black', 'leadRed'][i]));
}

// Black galvanometer on a plywood panel, its terminals behind a sill of plexiglass.
function galvanometer(m, r, put) {
  m.use(C.black); plate(m, on(put, 0, 2.4), 8.6, 11, 4.2, 0.7);
  dial(m, on(put, 0, 4.6, 4.2), 6.8, 3.6, 0.1 + r() * 0.8, A);
  m.use(C.leadRed); figures(m, r, on(put, 1.2, -0.6, 4.2), 2, 1.4, 0.22); // somebody numbered them
  const ends = [-3.6, 3.6].map((u) => terminal(m, put, u, -5.6, 'paper'));
  m.use('coolerGlass'); rect(m, put, -6.4, -7.4, 6.4, -1.4, 5.4);
  for (const s of [-1, 1]) { const [v0, v1] = s > 0 ? [-7.4, -1.4] : [-1.4, -7.4]; quad(m, put([s * 6.4, v0, 0]), put([s * 6.4, v1, 0]), put([s * 6.4, v1, 5.4]), put([s * 6.4, v0, 5.4])); }
  m.use(C.lens); stroke(m, put, [[-6.4, -1.4], [6.4, -1.4]], 0.16, 5.42); stroke(m, put, [[-6.4, -7.4], [6.4, -7.4]], 0.16, 5.42);
  return ends;
}

// Cream case: a square dial with a cross on the left, relays behind glass on the right.
function relay(m, r, put) {
  m.use(WHITE); plate(m, on(put, 0, 1.4), 15, 13.4, 6.4, 0.7);
  const f = on(put, 0, 1.9, 6.4);
  m.use(C.black); rect(m, f, -6.6, -4.6, 6.6, 4.6, 0.04);
  m.use(C.paper); rect(m, f, -6.2, -4.2, 1.2, 4.2, 0.08);
  m.use(C.black); const a = Math.PI / 2 + (r() - 0.5) * 1.2; stroke(m, f, [[-2.5 - Math.cos(a) * 1, -Math.sin(a) * 1], [-2.5 + Math.cos(a) * 3, Math.sin(a) * 3]], 0.2, 0.14); for (const u of [-5, -2.5, 0]) stroke(m, f, [[u, 3.1], [u, 3.8]], 0.18, 0.12); for (const u of [-5.2, 0.2]) stroke(m, f, [[u - 0.4, 0], [u + 0.4, 0]], 0.18, 0.12);
  m.use(C.book4); for (const v of [-2.6, 0, 2.6]) plate(m, on(f, 3.6, v, 0.04), 1.6, 1.5, 0.5, 0.2);
  m.use(C.labSteel); plate(m, on(put, 0, -7), 14, 3, 5.4, 0.2);
  return [-4, -1, 3.4].map((u, i) => terminal(m, on(put, 0, 0, 5.4), u, -7, ['leadRed', 'black', 'leadBlue'][i]));
}

// Power supply or generator: a display, knobs.
function supply(m, r, put) {
  m.use(C.machineGrey); plate(m, on(put, 0, -1.2), 15, 11, 7, 0.5);
  const f = on(put, 0, -1.2, 7);
  m.use(C.labFrame); rect(m, f, -7, 4, 7, 5, 0.04);
  m.use(C.black); rect(m, f, -6.2, 0.4, 1.6, 3.4, 0.05); m.use(C.leadRed); figures(m, r, on(f, -5.2, 1.9, 0.05), 4, 1.7, 0.26);
  m.use(C.black); for (const [u, v] of [[4.4, 2], [2.2, -2.6], [5.2, -2.6]]) { const p = on(f, u, v); stud(m, p, 0.95, 0.9, 10); }
  m.use(C.paper); for (const [u, v] of [[4.4, 2], [2.2, -2.6], [5.2, -2.6]]) stroke(m, on(f, u, v, 0.9, r() * TAU), [[0, 0], [0, 0.8]], 0.2);
  return [-5.6, -3.4, -1.2].map((u, i) => terminal(m, f, u, -3, ['leadRed', 'black', 'leadGreen'][i]));
}

// Small box with a blue lid full of terminals, left on top of something. Its leads leave upwards.
function terminals(m, put, w = 6, h = 4.6, t = 3) {
  m.use(C.labSteel); plate(m, put, w, h, t, 0.1); m.use(C.leadBlue); plate(m, on(put, 0, 0, t), w + 0.4, h + 0.4, 0.4, 0.15);
  return [[-0.32, 0.2], [0, 0.2], [0.32, 0.2], [-0.16, -0.24], [0.2, -0.24]].map(([u, v], i) => terminal(m, on(put, 0, 0, t + 0.4), u * w, v * h, i % 2 ? 'black' : 'book2'));
}

// ---------- What is left on a table ----------

function sheetOfPaper(m, r, x, y, z, a) {
  const f = flat(x, y, z, a), up = 0.15 + r() * 0.5;
  m.use(C.paper); quad(m, f([-4.1, -5.8, 0.04]), f([4.1, -5.8, 0.04]), f([4.1, 3.6, 0.04]), f([-4.1, 3.6, 0.04])); quad(m, f([-4.1, 3.6, 0.04]), f([4.1, 3.6, 0.04]), f([4.1, 5.8, up]), f([-4.1, 5.8, up * r()]));
  m.use(C.labSteel);
  const curve = r() < 0.4, rows = m.coarse > 1 ? 2 : 6;
  for (let i = 0; i < rows; i++) if (!curve || i > 2) stroke(m, f, [[-3.2, 3 - i * 1.3], [0.6 + r() * 2.6, 3 - i * 1.3]], m.coarse > 1 ? 0.6 : 0.28, 0.08);
  if (curve) { m.use(C.book2); stroke(m, f, Array.from({ length: 8 }, (_, i) => [-3 + i * 0.86, 1.3 + Math.sin(i * 1.1) * 1.5]), 0.16, 0.09); m.use(C.black); stroke(m, f, [[-3.2, 3.2], [-3.2, -0.4], [3.4, -0.4]], 0.12, 0.09); }
}

function calculator(m, x, y, z, a, color = 'leadBlue') {
  const f = flat(x, y, z, a);
  m.use(C[color]); plate(m, f, 3.6, 7, 0.7, 0.2); m.use(C.slate); rect(m, f, -1.55, -3.2, 1.55, 3.2, 0.74); m.use(C.weed2); rect(m, f, -1.2, 1.6, 1.2, 2.8, 0.78);
  m.use(C.paper); for (let j = 0; j < 5; j++) for (let i = 0; i < (m.coarse > 1 ? 1 : 4); i++) rect(m, f, -1.25 + i * 0.66, 0.5 - j * 0.75, m.coarse > 1 ? 1.25 : -0.8 + i * 0.66, 0.95 - j * 0.75, 0.78);
}

function pencilCase(m, r, x, y, z, a) {
  const p = at(x, y, a);
  m.use(C[pick(r, ['terracotta', 'book5', 'book3'])]); m.sweep([[-4.2, 0], [-3.7, 0.1], [-1.5, 0.2], [1.8, 0], [3.8, -0.1], [4.3, 0]].map(([u, v]) => p([u, v, z + 1.1])), [0.3, 1, 1.3, 1.25, 1, 0.3], [10, 6, 4][m.coarse]);
  m.use(C.black); const f = flat(...p([0.2, 0, z + 2.2]), a); rect(m, f, -2.6, -0.5, 2.4, 0.55, m.coarse ? 0 : 0.2);
  for (const [u, k] of [[0.3, 'leadYellow'], [-0.2, 'leadRed']]) { m.use(C[k]); m.sweep([p([-2, u, z + 2.45]), p([3.4, u * 0.4 + (r() - 0.5), z + 2.9])], 0.22, 4); }
}

function pen(m, x, y, z, a, color) { const p = at(x, y, a); m.use(C[color]); m.sweep([p([0, 0, z + 0.2]), p([4.6, 0, z + 0.2]), p([5.4, 0, z + 0.2])], [0.2, 0.2, 0.04], [6, 4, 3][m.coarse]); }

// Plexiglass case w x d x h: panes, and the light on its edges.
function plexi(m, x0, y0, z0, x1, y1, z1) {
  m.use('coolerGlass');
  const w = (x1 - x0) / 2, d = (y1 - y0) / 2, h = (z1 - z0) / 2, x = x0 + w, y = y0 + d, z = z0 + h;
  rect(m, front(x, y0, z), -w, -h, w, h); rect(m, rear(x, y1, z), -w, -h, w, h); rect(m, side(x1, y, z, 1), -d, -h, d, h); rect(m, side(x0, y, z, -1), -d, -h, d, h); rect(m, flat(x, y, z1), -w, -d, w, d);
  m.use(C.lens);
  const e = 0.13;
  for (const p of [x0, x1]) { for (const q of [y0, y1]) bar(m, [p - e, q - e, z0], [p + e, q + e, z1 + e], 2, 0); bar(m, [p - e, y0, z1 - e], [p + e, y1, z1 + e], 1, 0, [0, 0]); }
  for (const q of [y0, y1]) bar(m, [x0, q - e, z1 - e], [x1, q + e, z1 + e], 0, 0, [0, 0]);
}

// ---------- The bench ----------

const KITS = { volts: [volt, volt, galvanometer, galvanometer], mixte: [relay, volt, galvanometer, supply], amperes: [galvanometer, supply, volt, galvanometer] };
const PLY = ['beech', 'beech', C.crust, C.card];

// 72 x 36, its top at 34, its rack up to 60. look: the instruments of the rack; "machines": no rack, a gutter for the leads.
function labbench(m, r, look = 'volts') {
  const W = 36, D = 18, T = 34, rack = KITS[look];
  m.use(C.labFrame);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) bar(m, [s * 33.4 - 1.2, t * 15.4 - 1.2, 0], [s * 33.4 + 1.2, t * 15.4 + 1.2, 31.8], 2, 0.3, [0, 0]);
    bar(m, [s * 33.4 - 0.9, -14.2, 28.6], [s * 33.4 + 0.9, 14.2, 31.6], 1, 0.25, [0, 0]); bar(m, [s * 33.4 - 0.9, -14.2, 6.4], [s * 33.4 + 0.9, 14.2, 8.6], 1, 0.25, [0, 0]);
  }
  bar(m, [-32.4, -16.3, 28.6], [32.4, -14.6, 31.6], 0, 0.25, [0, 0]); bar(m, [-32.4, 14.6, 28.6], [32.4, 16.3, 31.6], 0, 0.25, [0, 0]);
  m.use(C.labBeige); m.block([-32.6, -8, 7], [32.6, 15, 8.2], 0); m.block([-32.4, 14, 8.2], [32.4, 14.6, 28.8], 0, { hidden: ['-z', '+z', '-x', '+x'] });
  m.use('beech'); m.block([-W, -D, 31.8], [W, D, T], 0.55, { fine: 1 });
  m.use(C.aluminium); if (r() < 0.6) rect(m, flat(-28 + r() * 4, -12, T, 0.03), -3, -0.9, 3, 0.9, 0.025); // the number of the inventory
  m.use(C.crust); for (let i = 0; i < 5; i++) { const u = -26 + r() * 50, v = -15 + r() * 14, a = r() * TAU, l = 1 + r() * 4; stroke(m, flat(u, v, T), [[0, 0], [Math.cos(a) * l, Math.sin(a) * l]], 0.1 + r() * 0.1, 0.03); } // scratches
  below(m, r);
  if (!rack) { gutter(m, r, T); return; }

  slots(m, front(0, -17.7, 30.1), 66, 3.2, 24);
  const steel = C[pick(r, ['labFrame', 'labSteel', 'labBeige'])], order = r() < 0.5 ? rack : rack.toReversed(), ends = [];
  m.use(steel);
  for (let i = 0; i < 5; i++) { const x = -34.9 + i * 17.45; bar(m, [x - 0.9, 11.6, T], [x + 0.9, 14.4, 59.6 + (i % 4 ? 0 : 0.8)], 2, 0.25, [0, 1]); }
  bar(m, [-34, 12, 58.4], [34, 14, 59.8], 0, 0.2, [0, 0]); bar(m, [-34, 12, 40.8], [34, 14, 42.4], 0, 0.2, [0, 0]);
  order.forEach((draw, i) => {
    const x = -26.2 + i * 17.45, tilt = (r() - 0.5) * 0.02;
    m.use(PLY[Math.floor(r() * 4)]); m.block([x - 7.9, 12.6, 42.2], [x + 7.9, 13.4, 58.6], 0, { grain: r() < 0.5 ? 2 : 0, hidden: ['-x', '+x', '-z', '+z'] });
    ends.push(...draw(m, r, front(x, 12.6, 50.6 + (r() - 0.5) * 0.5, tilt)));
  });
  m.use(C.skirting); const strip = on(front(34.6, 11.6, 48 - r() * 5), 0, 0, 0, (r() - 0.5) * 0.04); plate(m, strip, 2.6, 12, 1.6, 0.2); m.use(C.black); for (const v of [-4, 0, 4]) rect(m, strip, -0.8, v - 0.9, 0.8, v + 0.9, 1.63);
  lead(m, r, 'skirting', strip([0, -4, 1.6]), [31 - r() * 6, 15, 35], { end: UP, sag: 5, rest: T, plug: 0 });
  // the wooden board with the sockets, not as long as the rack
  const from = -30 + r() * 8, to = from + 34 + r() * 12;
  m.use('beech'); m.block([from, 12.2, T], [to, 13.2, 40.6], 0, { hidden: ['-z'] });
  for (let i = 0; i < 3; i++) socket(m, front(from + 5 + i * (9 + r() * 3), 12.2, 37.4), 0, 0);
  if (r() < 0.5) { m.use(C.cheese); rect(m, front(-17.45 + 17.45 * Math.floor(r() * 3), 11.6, 52 + r() * 5, (r() - 0.5) * 0.2), -1.5, -1.5, 1.5, 1.5, 0.08); }
  leadsOfRack(m, r, ends, T);
  for (let i = 0, n = 1 + Math.floor(r() * 2.6); i < n; i++) sheetOfPaper(m, r, -20 + i * 11 + r() * 8, -9 + r() * 5, T, (r() - 0.5) * 0.9);
  const x = 12 + r() * 6;
  if (r() < 0.6) calculator(m, x, -10 + r() * 4, T, 0.2 + r() * 0.5, pick(r, ['leadBlue', 'slate', 'labTurquoise']));
  if (r() < 0.6) pencilCase(m, r, x + 9, -9 + r() * 4, T, r() * 1.4 - 0.5);
  pen(m, -4 + r() * 14, -13 + r() * 3, T, r() * TAU, pick(r, ['leadBlue', 'black', 'leadGreen']));
}

// Slotted angle, screwed along an edge: two rows of holes.
function slots(m, put, w, h, n) {
  m.use(C.labSteel); plate(m, put, w, h, 0.4, 0.1);
  m.use(C.black); const s = w / n; if (m.coarse < 2) for (const v of [-0.24, 0.24]) for (let i = 0; i < n; i++) rect(m, put, -w / 2 + (i + (v < 0 ? 0.2 : 0.35)) * s, v * h - 0.27, -w / 2 + (i + (v < 0 ? 0.7 : 0.85)) * s, v * h + 0.27, 0.45);
  else rect(m, put, -w / 2 + 1, -0.2, w / 2 - 1, 0.2, 0.45);
}

// Two slotted angles along the front of the bench of the machines, and the leads left between them.
function gutter(m, r, T) {
  for (const [y, h] of [[-16.6, 2.2], [-12.2, 2.6]]) { slots(m, front(0, y, T + h / 2), 66, h, 26); m.use(C.labSteel); rect(m, rear(0, y, T + h / 2), -33, -h / 2, 33, h / 2); }
  m.use(C.slate); rect(m, flat(0, -14.4, T), -33, -2.2, 33, 2.2, 0.08);
  for (let i = 0, n = 3 + Math.floor(r() * 2); i < n; i++) { const x = -26 + i * 15 + r() * 6; lead(m, r, pick(r, LEADS), [x, -14.6, T + 0.5], [x + 12 + r() * 10, -14 + r(), T + 0.5], { out: [1, 0, 0.1], end: [-1, 0.1, 0.1], sag: -1.5 - r() * 2, rest: T, free: true }); }
  coil(m, r, pick(r, LEADS), 24 + r() * 5, 9, T, 4);
}

// Forgotten on the shelf under the top.
function below(m, r) {
  const k = r(), x = -18 + r() * 30;
  if (k < 0.4) { m.use(C[pick(r, ['machineGreen', 'slate', 'machineBlue'])]); bar(m, [x - 9, -4, 8.2], [x + 9, 9, 19], 0, 1.2); m.use(C.paper); rect(m, front(x, -4, 14), -3, -1, 3, 1, 0.06); m.use(C.black); for (const u of [-6.5, 6.5]) stud(m, front(x + u, -4, 14), 1.1, 1, 9); }
  else if (k < 0.7) { m.use(C.card); bar(m, [x - 8, -5, 8.2], [x + 7, 8, 17 + r() * 4], 2, 0.1, [0, 1]); }
  if (k > 0.3) coil(m, r, pick(r, LEADS), x + (x > 0 ? -22 : 20), -1, 8.2, 5);
}

// Everything is plugged into everything: between the instruments, down to a small box on the table, up to the one on the rack.
function leadsOfRack(m, r, ends, T) {
  const x = -10 + r() * 22, y = 2 + r() * 3, a = (r() - 0.5) * 0.6, put = flat(x, y, T, a), top = -20 + r() * 40;
  m.use(C.kerb); plate(m, put, 9, 6, 3.2, 0.3); m.use(C.book1); plate(m, on(put, 1.5, 0.5, 3.2), 3, 1.6, 0.5, 0.2); m.use(C.leadBlue); plate(m, on(put, -2.4, 0.6, 3.2), 1.8, 1.8, 0.7, 0.2);
  const box = [-3, -1, 1, 3].map((u) => put([u, -3, 1.6])), dir = [Math.sin(a), -Math.cos(a), 0], high = terminals(m, flat(top, 13, 59.8, (r() - 0.5) * 0.4));
  // the next free terminal, not far from x
  const free = [...ends], take = (near) => { free.sort((p, q) => Math.abs(p[0] - near) - Math.abs(q[0] - near)); return free.splice(Math.floor(r() * Math.min(3, free.length)), 1)[0]; };
  for (let i = 0; i < 2; i++) lead(m, r, pick(r, LEADS), high[i], take(top + (i ? 9 : -9)), { out: UP, end: OUT, sag: [0, 8 + r() * 6], away: [0, -7, 0] });
  for (const p of box) lead(m, r, pick(r, LEADS), take(p[0] + (r() - 0.5) * 50), p, { end: dir, sag: 5 + r() * 5, rest: T });
  for (let i = 0; i < 2 && free.length > 1; i++) { const from = take(-30 + i * 60); lead(m, r, pick(r, LEADS), from, take(from[0]), { sag: 5 + r() * 9, rest: T }); }
  lead(m, r, pick(r, LEADS), high[3], [top + (r() < 0.5 ? -9 : 9), 16, 44], { out: UP, end: UP, sag: -4, free: true }); // behind the rack
  if (r() < 0.6) coil(m, r, pick(r, LEADS), x + (x > 0 ? -16 : 15), 4, T, 4.5);
}

// ---------- The machines ----------

// Around the axis of a machine: the face at the angle a above the front.
const around = (x, z, R, a) => face([x, -Math.cos(a) * R, z + Math.sin(a) * R], [1, 0, 0], [0, Math.sin(a), Math.cos(a)], [0, -Math.cos(a), Math.sin(a)])(0);

// One machine from x0 to x1. Gives the terminals of its box.
function machine(m, r, x0, x1, z, R, color, { ribs = 0, lid = 'leadBlue', eye = false }) {
  const mid = (x0 + x1) / 2, e = 5.2, sides = 18;
  m.use(C[color]);
  const turned = (profile) => m.turn([0, 0, z], profile, sides, 0);
  turned([[1.5, x0 - 1.3], [R * 0.76, x0 - 1], [R * 0.86, x0 + 0.1]]); turned([[R * 0.86, x1 - 0.1], [R * 0.76, x1 + 0.6], [1.5, x1 + 0.9]]);
  turned(ribs < 0 ? [[R, x0 + e], [R, mid - 3], [R + 0.7, mid - 2.8], [R + 0.7, mid - 1.6], [R, mid - 1.4], [R, x1 - e]] : [[R, x0 + e], [R, x1 - e]]);
  for (const x of [x0, x1 - e]) bar(m, [x, -R - 0.3, z - R - 0.3], [x + e, R + 0.3, z + R + 0.3], 0, R * 0.52);
  if (ribs > 0) for (let i = 0, n = m.coarse ? 8 : 17; i < n; i++) plate(m, around(mid, z, R - 0.1, -0.5 + (i / (n - 1)) * (Math.PI + 1)), x1 - x0 - e * 2, 0.5, 1, 0);
  for (const s of [-1, 1]) m.block([mid + s * (x1 - x0) * 0.3 - 1.6, -R - 0.6, z - R - 1], [mid + s * (x1 - x0) * 0.3 + 1.6, R + 0.6, z - R + 1.2], 0, { hidden: ['-z'] });
  // the air goes in and out through louvres
  m.use(C.slate);
  for (const x of [x0, x1 - e]) for (const put of [front(x + e / 2, -R - 0.3, z), rear(x + e / 2, R + 0.3, z)]) for (let i = 0, n = m.coarse > 1 ? 2 : 5; i < n; i++) rect(m, put, -e * 0.32, (i - (n - 1) / 2) * 0.95 - 0.22, e * 0.32, (i - (n - 1) / 2) * 0.95 + 0.22, 0.05);
  label(m, around(mid + (r() - 0.5) * 3, z, R, 0.5), 3.4 + r() * 1.4, 1.3, 1.05 * (ribs > 0) + 0.12);
  if (eye) { m.use(C.labSteel); m.sweep(Array.from({ length: 7 }, (_, i) => { const a = -0.4 + (i / 6) * (Math.PI + 0.8); return [mid + Math.cos(a) * 1.1 - 4.6, 0, z + R + 1 + Math.sin(a) * 1.1]; }), 0.3, 4); }
  const box = flat(mid + 0.6, (r() - 0.5) * 0.8, z + R - 0.6, (r() - 0.5) * 0.05);
  m.use(C[color]); plate(m, box, 7.4, 6, 2.6, 0.2); m.use(lid === 'white' ? WHITE : C[lid]); plate(m, on(box, 0, 0, 2.6), 7.8, 6.4, 0.5, 0.2);
  return [[-2.6, 1.4], [0, 1.5], [2.6, 1.3], [-1.4, -1.5], [1.5, -1.4]].map(([u, v], i) => terminal(m, on(box, 0, 0, 3.1), u, v, ['leadRed', 'black', 'leadYellow', 'leadBlue', 'leadGreen'][i]));
}

const PAIRS = {
  bleu: { base: 'book2', guard: 'shellBlue', left: ['machineBlue', { lid: 'white' }], right: ['machineBlue', { lid: 'white', eye: true }] },
  vert: { base: 'machineGrey', guard: 'machineGreen', left: ['machineGreen', { ribs: 1 }], right: ['machineGreen', { ribs: 1 }] },
  gris: { base: 'labSteel', guard: 'labSteel', left: ['machineGreen', { ribs: 1 }], right: ['machineGrey', { ribs: -1, eye: true }] },
};

// Two machines coupled shaft to shaft on a steel base, 60 x 16. look: their colours.
function labmotors(m, r, look = 'bleu') {
  const { base, guard, left, right } = PAIRS[look], R = 5.1, z = 9.9;
  m.use(C[base]);
  bar(m, [-30, -7.4, 0], [30, 7.4, 0.7], 0, 0.15); bar(m, [-29.6, -6.2, 0.7], [29.6, 6.2, 3], 0, 0, [1, 1]); bar(m, [-30, -7.4, 2.8], [30, 7.4, 3.6], 0, 0.2);
  m.use(STEEL); m.turn([0, 0, z], [[1, -8], [1, 6.4]], 10, 0);
  m.use(C[guard]); bar(m, [-5.4, -4.6, 3.6], [3.6, 4.6, z + 4.4], 0, 1.7);
  const a = machine(m, r, -26.6, -7.2, z, R, ...left), b = machine(m, r, 5.6, 25.4, z, R, ...right);
  m.use(C.black); m.turn([27, 0, z], [[0, -1], [1.7, -0.8], [1.8, 3.2], [0, 3.4]], 16, 0); // it measures the speed
  // leads: from one machine to the other, over the front, and down on the bench
  const colors = r() < 0.5 ? ['leadRed', 'black', 'leadBlue'] : ['leadBlue', 'leadRed', 'black'], y = -9;
  lead(m, r, colors[0], a[3], b[4], { out: UP, end: UP, sag: 11 + r() * 5 });
  lead(m, r, colors[1], a[4], [-30 + r() * 10, y, 0.3], { out: UP, end: [0.9, 0.1, 0.1], sag: 0, rest: 0, free: true, away: [0, -9, 0] });
  lead(m, r, colors[2], b[3], [10 + r() * 14, y - 1, 0.3], { out: UP, end: [-0.9, 0.1, 0.1], sag: 0, rest: 0, free: true, away: [0, -9, 0] });
  if (r() < 0.6) lead(m, r, pick(r, LEADS), b[1], [4 + r() * 8, 8.8, 0.3], { out: UP, end: [0.8, 0, 0.1], sag: 0, rest: 0, free: true, away: [0, 9, 0] });
  if (r() < 0.5) lead(m, r, 'leadGreen', a[0], a[2], { out: UP, sag: -2 });
}

// ---------- Loads, cabinets, converters ----------

function castor(m, x, y, a) {
  const p = at(x, y, a);
  m.use(C.labSteel); plate(m, flat(x, y, 2.4, a), 1.8, 2.2, 1.6, 0);
  m.use(RUBBER); const n = [12, 7, 5][m.coarse], c = (i, s) => { const t = (i / n) * TAU; return p([Math.cos(t) * 1.7 - 0.7, s * 0.55, 1.7 + Math.sin(t) * 1.7]); };
  for (let i = 0; i < n; i++) quad(m, c(i, 1), c(i + 1, 1), c(i + 1, -1), c(i, -1));
  for (const s of [-1, 1]) fan(m, Array.from({ length: n }, (_, i) => c(s < 0 ? i : n - i, s)));
}

// Load cabinet on castors, 20 x 24 x 44. look: "cadrans", "cables" (more leads, papers on top), "dos" (its plain back to the front).
function labload(m, r, look = 'cadrans') {
  const blue = C.labBlue, W = 9.8, D = 11.6, back = look === 'dos';
  for (const x of [-7.6, 7.6]) for (const y of [-9, 9]) castor(m, x, y, r() * TAU);
  m.use(blue); bar(m, [-W, -D, 4], [W, D, 42.6], 2, 0.5, [1, 0]);
  bar(m, [-W - 0.3, -D - 0.3, 42.4], [W + 0.3, D + 0.3, 43.6], 1, 0.35);
  // vent of the top, and those of the sides
  m.use(C.book2); const lid = flat(0, 0, 43.6);
  for (let j = 0; j < (m.coarse > 1 ? 3 : 9); j++) for (const u of [-4, 4]) rect(m, lid, u - 3.4, -8.4 + j * (m.coarse > 1 ? 7 : 2.05), u + 3.4, -8.4 + j * (m.coarse > 1 ? 7 : 2.05) + (m.coarse > 1 ? 3 : 1), 0.05);
  const f = back ? rear(0, D, 0) : front(0, -D, 0);
  const plain = back ? front(0, -D, 0) : rear(0, D, 0);
  m.use(C.slate); rect(m, plain, 3, 28, 6.6, 32, 0.06); m.use(C.aluminium); stroke(m, plain, [[3.5, 30.8], [6.1, 30.8]], 0.3, 0.1); stroke(m, plain, [[3.5, 29.4], [5.4, 29.4]], 0.3, 0.1);
  // screws of the panels, one of them lost
  m.use(C.lens); for (const put of [f, plain]) for (const s of [-1, 1]) for (const v of [7, 18, 29, 40]) if (m.coarse < 2 && r() < 0.93) rect(m, put, s * 9 - 0.2, v - 0.2, s * 9 + 0.2, v + 0.2, 0.06);
  // paint knocked off at the corners
  m.use(C.labSteel); for (let i = 0; i < 4; i++) { const s = r() < 0.5 ? -1 : 1, v = 4.2 + r() * 4, u = s * (8.6 + r() * 0.3); stroke(m, i % 2 ? f : plain, [[u, v], [u + (r() - 0.5) * 0.4, v + 0.5 + r() * 1.2]], 0.2 + r() * 0.3, 0.05); }
  for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) {
    const u = -5.9 + i * 5.9, v = 37.4 - j * 5, s = j === 4 ? 2.6 : 3.4, turned = [0, 0, 0, 0, 0, 0.8, -0.8, 1.57][Math.floor(r() * 8)];
    m.use(C.nosing); if (m.coarse < 2) stroke(m, f, [[u - 1.3, v + 2.45], [u + 1.3, v + 2.45]], 0.7, 0.05);
    m.use(C.panel); plate(m, on(f, u, v), s, s, 0.35, 0.35);
    m.use(C.black); plate(m, on(f, u, v, 0.35, turned), 0.8, 2.3, 1.3, m.coarse ? 0 : 0.25);
  }
  m.use(C.paper); for (let i = 0; i < 3; i++) rect(m, f, -7.9 + i * 5.9, 11, -3.9 + i * 5.9, 14, 0.05);
  if (m.coarse < 2) { m.use(C.labSteel); for (let i = 0; i < 3; i++) for (const v of [12, 13.1]) stroke(m, f, [[-7.4 + i * 5.9, v], [-5.6 + i * 5.9 + r(), v]], 0.22, 0.08); }
  m.use(C.paper); rect(m, f, -8, 7.8, 8, 9.8, 0.05);
  const rows = [10.4, 6.6].map((v) => [-7, -2.5, 0.9, 5.2, 7.6].map((u) => { m.use(C.black); stud(m, on(f, u, v), 0.42, 0.7, 6); return f([u, v, 0.7]); })), out = back ? [0, 1, 0] : OUT;
  const colors = look === 'cables' || r() < 0.4 ? ['leadRed', 'leadRed', 'black', 'leadGreen'] : ['black', 'black', 'black', 'leadYellow'];
  lead(m, r, colors[0], rows[0][0], rows[0][1], { out, sag: 2.2 }); lead(m, r, colors[1], rows[0][2], rows[0][3], { out, sag: 2.4 }); lead(m, r, colors[2], rows[1][1], rows[1][2], { out, sag: 2 });
  if (look === 'cables') {
    for (let i = 0; i < 3; i++) lead(m, r, pick(r, LEADS), rows[i % 2][[4, 3, 0][i]], [(i < 2 ? 12 : -12) + r() * 2, -D - 3 + i * 3, 0.4], { out, end: [i < 2 ? 0.2 : -0.2, 0.3, 1], sag: 3, rest: 0, free: true });
    sheetOfPaper(m, r, 1, -3, 43.7, 1.3 + r() * 0.5);
  }
}

// Electrical cabinet, 24 x 14 x 50, to hang on a partition behind it (+y): height is that of its foot.
function labcabinet(m, r) {
  const W = 12, D = 7, f = front(0, -D, 0);
  m.use(C.labBeige); bar(m, [-W, -D, 0], [W, D, 49.4], 2, 0.35, [1, 0]); bar(m, [-W - 0.25, -D - 1.2, 49.2], [W + 0.25, D, 50], 0, 0.2);
  // the door, its lamps and its handles
  const door = on(f, -0.4, 34.4); plate(m, door, 22, 28, 1, 0.25);
  const p = on(door, 0, 0, 1), lamps = ['leadRed', r() < 0.5 ? 'leadYellow' : 'leadRed', 'paper'];
  m.use(C.labFrame); for (const v of [-10, 10]) bar(m, [11, -D - 1.1, 34.4 + v - 1.2], [12.3, -D, 34.4 + v + 1.2], 2, 0); // hinges
  for (let i = 0; i < 3; i++) { const u = -5 + i * 5; m.use(C.lens); stud(m, on(p, u, 7), 1.2, 0.4, 11); m.use(C[lamps[i]]); stud(m, on(p, u, 7, 0.4), 0.9, 0.9, 11); label(m, on(p, u, 9.4), 2.2, 0.8, 0.05, i ? 'black' : 'leadRed'); }
  for (let i = 0; i < 4; i++) { const u = -7.2 + i * 4.8; m.use(C.lens); stud(m, on(p, u, 1), 1, 0.4, 10); m.use(C.black); plate(m, on(p, u, 1, 0.4, r() < 0.7 ? 0 : 0.8), 0.7, 1.9, 1.1, 0.2); }
  m.use(C.black); stud(m, on(p, -1, -4), 0.6, 0.3, 7); m.use(C.leadBlue); rect(m, p, 6, -12.6, 10, -10.4, 0.05); m.use(C.paper); stroke(m, p, [[6.6, -11.5], [9.4, -11.5]], 0.5, 0.09);
  // the fuses, in a dark opening under the door
  m.use(C.black); rect(m, f, -10.6, 11, 10.6, 19.4, 0.05);
  for (let i = 0; i < 9; i++) { const u = -9 + i * 2.2; if (i === 6 && r() < 0.5) continue; m.use(C.slate); plate(m, on(f, u, 15.2 + (r() - 0.5) * 0.3, 0.05), 1.5, 6.6, 0.9, 0.3); m.use(C.labSteel); rect(m, f, u - 0.35, 13.4, u + 0.35, 14.6, 0.99); }
  // the terminals of the room, on their cream trunking
  m.use(C.skirting); plate(m, on(f, 0, 5), 23, 8, 2.4, 0.3); m.use(C.labBlue); plate(m, on(f, 1.6, 5, 2.4), 18, 6, 0.4, 0.15);
  m.use(C.black); for (let i = 0; i < 8; i++) for (const v of [3.5, 6.5]) { const c = on(f, -5.4 + i * 2, v, 2.8); rect(m, c, -0.5, -0.5, 0.5, 0.5, 0.05); }
  const plugs = [0, 1, 3].map((i) => f([-5.4 + i * 4, i % 2 ? 3.5 : 6.5, 2.85]));
  lead(m, r, 'leadRed', plugs[0], plugs[1], { sag: 3 }); if (r() < 0.6) lead(m, r, 'leadBlue', plugs[2], [8 + r() * 3, -D - 4, -7 - r() * 4], { end: UP, sag: 1, free: true });
  // the socket of the network on its side, and that of the mains
  const s = r() < 0.5 ? 1 : -1, wall = side(s * W, 0, 0, s), out = [s, 0, 0];
  m.use(WHITE); plate(m, on(wall, 0, 27), 5.4, 4, 1.4, 0.3); m.use(C.nosing); rect(m, wall, -1.2, 25.9, 1.2, 28.1, 1.45); socket(m, wall, -s * 2, 5);
  lead(m, r, 'leadYellow', wall([0, 27, 1.4]), wall([-s * 3, -9, 1]), { out: [s * 0.6, 0, -0.6], end: UP, sag: 6, free: true, thick: 0.22 });
  lead(m, r, 'skirting', wall([-s * 2, 5, 0.6]), wall([s * 1.4, -11, 0.6]), { out, end: UP, sag: 2, free: true, thick: 0.24 });
  m.use(C.terracotta); rect(m, wall, 2, 43, 5, 45, 0.05); // an old label
}

// Converter, 16 x 14 x 26. look: "condensateurs" and "cartes" in a case of plexiglass, or "radiateur", its fins outside.
function labconverter(m, r, look = 'condensateurs') {
  const X = 8, Y = 7, f = front(0, -Y, 0);
  if (look === 'radiateur') {
    m.use(C.nosing); bar(m, [-X, -4, 0], [X, 6.6, 26], 2, 0.4, [0, 1]);
    m.use(C.slate); rect(m, front(0, -4, 13), -6.6, -10.4, 6.6, 12, 0.05); rect(m, rear(0, 6.6, 13), -6.6, -10.4, 6.6, 12, 0.05);
    m.use(C.labSteel); for (const [put, t] of [[front(0, -4, 13.8), 2.8], [rear(0, 6.6, 13.8), 0.5]]) for (let i = 0, n = [15, 11, 5][m.coarse]; i < n; i++) { const u = -6.2 + (i / (n - 1)) * 12.4; rect(m, put, u - 0.25, -11, u + 0.25, 11, t); for (const s of [-1, 1]) if (m.coarse < 2 && t > 1) quad(m, ...[[u + s * 0.25, -11, s > 0 ? t : 0], [u + s * 0.25, -11, s > 0 ? 0 : t], [u + s * 0.25, 11, s > 0 ? 0 : t], [u + s * 0.25, 11, s > 0 ? t : 0]].map((q) => put(q))); }
    m.use(C.slate); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) if (m.coarse < 2) stud(m, front(s * 7.3, -4, 3.4 + i * 3.8), 0.25, 0.04, 6);
    label(m, front(0, -4.02, 1.3), 5, 1.2);
    const p = [-3.4, 0.4].map((u, i) => terminal(m, flat(u, 1, 26), 0, 0, i ? 'black' : 'leadRed')), way = r() < 0.5 ? -1 : 1;
    lead(m, r, 'leadRed', p[0], [way * (10 + r() * 2), -10 - r() * 3, 0.3], { out: UP, end: [0, 1, 0.05], sag: -1, rest: 0, free: true, away: [way * 7, 0, 0] });
    lead(m, r, 'black', p[1], [way * (12 + r() * 3), -6 - r() * 4, 0.3], { out: UP, end: [way * 0.2, 1, 0.05], sag: -1, rest: 0, free: true, away: [way * 7, 0, 0] });
    return;
  }
  const caps = look === 'condensateurs';
  m.use(C.skirting); bar(m, [-X, -Y, 0], [X, Y, 5.6], 0, 0.3); m.use(C.labBlue); plate(m, on(f, 0, 2.8), 14.6, 4.8, 0.4, 0.15);
  const ends = [[-5.4, 1.8, 'leadBlue'], [-2.2, 1.8, 'leadGreen'], [1, 1.8, 'black'], [4.6, 1.8, 'leadRed'], [-5.4, 4, 'leadRed']].map(([u, v, c]) => terminal(m, on(f, 0, 0, 0.4), u, v, c));
  // inside, an aluminium plate carries everything
  m.use(C.aluminium); m.block([-6.6, 0.4, 5.6], [6.8, 1, 23.6], 0);
  m.use(C.book3); m.block([-6.8, 4, 6.4], [6.4, 4.3, 22], 0); if (!caps) m.block([-6.4, -4, 7], [1.6, -3.7, 21.6], 0);
  if (caps) for (let i = 0; i < 3; i++) {
    const z = 9.3 + i * 5.6, x = -5.4 + r() * 0.8;
    m.use(C.black); m.turn([x, -2.9, z], [[0, 0], [2.5, 0.1], [2.6, 9], [2.3, 9.4], [0, 9.4]], 16, 0);
    m.use(WHITE); m.turn([x + 9.4, -2.9, z], [[1, 0], [1, 0.8], [0, 1.2]], 9, 0);
  } else {
    m.use(C.labSteel); bar(m, [2.6, -4.6, 7], [6, -0.2, 14.6], 2, 0.2); m.use(C.book4); plate(m, front(-2.6, -4, 17), 4.6, 3.4, 1.2, 0.2);
    m.use(C.black); for (const [u, v] of [[-4.6, 9], [-1, 9.4], [-4.4, 12.6], [-1.2, 13]]) plate(m, front(u, -4, v), 2.2, 1.8, 0.8, 0.2);
  }
  m.use(WHITE); for (let i = 0; i < 4; i++) plate(m, rear(-4 + (i % 2) * 6, 4.3, 9 + Math.floor(i / 2) * 7), 3.6, 4.6, 1, 0.2);
  if (caps) for (let i = 0; i < 3; i++) lead(m, r, i % 2 ? 'black' : 'leadRed', [5, -3, 9.3 + i * 5.6], [2 + r() * 3, -5.8, 6 + r()], { out: [0.7, -0.7, 0], end: UP, sag: 2, plug: 0 });
  else for (let i = 0; i < 5; i++) lead(m, r, LEADS[(i * 3) % 8], [-5 + i * 2.2, -4.7, 8 + r() * 12], [4 - i * 1.6 + r() * 2, -4.7, 8 + r() * 13], { sag: 2, out: [r() - 0.5, -0.25, 0.4], plug: 0 });
  plexi(m, -X + 0.2, -Y + 0.2, 5.6, X - 0.2, Y - 0.2, 25.8);
  m.use(C.leadBlue); if (m.coarse < 2) for (const s of [-1, 1]) for (const v of [7, 24.6]) stud(m, front(s * 6.8, -Y + 0.2, v), 0.75, 0.5, 8);
  const top = [[-3.6, 'leadRed'], [-1.2, 'black'], [1.4, 'leadGreen']].slice(0, caps ? 2 : 3), way = r() < 0.5 ? -1 : 1;
  for (const [i, [u, c]] of top.entries()) lead(m, r, c, terminal(m, flat(u, 2, 25.9), 0, 0, 'black'), [way * (10 + i * 1.6 + r()), -11 + i * 2 + r() * 2, 0.3], { out: UP, end: [0, 1, 0.05], sag: -1, rest: 0, free: true, away: [way * 7, 0, 0] });
  for (let i = 0; i < 2; i++) lead(m, r, ['leadBlue', 'leadRed'][i], ends[i * 3], [-6 + i * 12 + r() * 5, -13 - r() * 3, 0.4], { end: [r() - 0.5, -0.8, 0.2], sag: 1, rest: 0, free: true });
}

// ---------- Computer, stool, trolley ----------

// Tower and flat screen, 34 x 20 x 18. look: what is on the screen, "eteint" when it is off.
function labpc(m, r, look = 'courbe') {
  const s = r() < 0.5 ? 1 : -1, x = -s * 4.6, yaw = (r() - 0.5) * 0.24, turned = at(x, 2, yaw), keep = m.vertex;
  // tower: grey sides, black front
  const X = s * 13, tilt = at(X, 1, (r() - 0.5) * 0.12);
  m.vertex = function (p, n, uv) { return keep.call(this, tilt(p), n, uv); };
  m.use(C.labSteel); bar(m, [-3.5, -8.2, 0.3], [3.5, 9, 17.4], 1, 0.4); const f = front(0, -8.2, 0);
  m.use(C.black); plate(m, on(f, 0, 8.85), 6.7, 16.7, 0.7, 0.35);
  const g = on(f, 0, 0, 0.7); m.use(C.slate); rect(m, g, -2.9, 13, 2.9, 14.6, 0.04); rect(m, g, -2.9, 10.9, 2.9, 12.4, 0.04); if (m.coarse < 2) for (let i = 0; i < 7; i++) rect(m, g, -2.8 + i * 0.86, 1.2, -2.45 + i * 0.86, 8, 0.04);
  label(m, on(g, -0.2, 11.65, 0.04), 3.4, 1.1); m.use(C.leadGreen); if (look !== 'eteint') rect(m, g, 2, 9.1, 2.4, 9.5, 0.05);
  delete m.vertex;
  if (r() < 0.6) sheetOfPaper(m, r, X, 0, 17.4, 0.1 + r() * 0.3);
  // screen: grey frame on a black foot
  m.vertex = function (p, n, uv) { return keep.call(this, turned(p), [n[0] * Math.cos(yaw) - n[1] * Math.sin(yaw), n[0] * Math.sin(yaw) + n[1] * Math.cos(yaw), n[2]], uv); };
  m.use(C.black); m.turn([0, 2, 0], [[5, 0], [5, 0.4], [1.6, 1]], 16); bar(m, [-1.6, 1.4, 0.8], [1.6, 3, 8], 2, 0.3, [0, 0]);
  const lean = (z) => (z - 3.6) * 0.07, tip = front(0, 0, 0), p = ([u, v, o]) => { const q = tip([u, v, o]); q[1] += lean(q[2]); return q; };
  const case_ = on(p, 0, 10.4), D = [[-8.4, -7], [8.4, -7], [8.4, 7], [-8.4, 7]];
  m.use(C.labSteel); plate(m, case_, 16.8, 14, 1, 0.35);
  m.use(C.black); quad(m, ...D.toReversed().map(([u, v]) => case_([u, v, 0]))); plate(m, ([u, v, o = 0]) => case_([-u, v, -o]), 13, 10.6, 1.6, 0.8); // its back
  const w = 7.4, h = 5.6, glass = on(case_, 0, 0.35, 1);
  if (look === 'eteint') { m.use(C.paintBlack); rect(m, glass, -w, -h, w, h, 0.05); }
  else {
    m.use('screen'); rect(m, glass, -w, -h, w, h, 0.05);
    if (look === 'courbe') {
      m.use(DARK); rect(m, glass, -w + 0.7, -h + 0.9, w - 0.7, h - 1.4, 0.08);
      m.use(C.labSteel); for (const v of [-2.4, 0, 2.2]) stroke(m, glass, [[-6.4, v], [6.4, v]], 0.05, 0.1);
      const n = [40, 22, 9][m.coarse], t0 = r() * 3;
      for (const [c, k] of [['leadYellow', 0], ['leadGreen', 2.1]]) { m.use(C[c]); stroke(m, glass, Array.from({ length: n }, (_, i) => { const t = (i / (n - 1)) * 12.4, a = t * 1.05 + k + t0; return [t - 6.2, -0.3 + (k ? Math.sin(a) * 2.6 : Math.max(-0.4, Math.sin(a) * 3.2))]; }), 0.24, 0.12); }
    } else {
      m.use(C.paper); rect(m, glass, -w, h - 1.1, w, h, 0.08); m.use(C.book2);
      const box = (u, v) => stroke(m, glass, [[u - 0.9, v - 0.7], [u + 0.9, v - 0.7], [u + 0.9, v + 0.7], [u - 0.9, v + 0.7], [u - 0.9, v - 0.7]], 0.14, 0.09);
      for (const u of [-3.6, 0, 3.6]) box(u, 0.8); box(0, -2.6); for (const u of [-5.4, -2.7, 0.9]) stroke(m, glass, [[u, 0.8], [u + 1.8, 0.8]], 0.14, 0.09); stroke(m, glass, [[4.5, 0.8], [5.6, 0.8], [5.6, -2.6], [0.9, -2.6]], 0.14, 0.09); stroke(m, glass, [[-0.9, -2.6], [-5.4, -2.6], [-5.4, 0.8]], 0.14, 0.09);
    }
  }
  // keyboard and mouse
  const kb = flat(-0.6, -7, 0, (r() - 0.5) * 0.12); m.use(C.black); plate(m, kb, 17, 5.8, 0.8, 0.3);
  m.use(C.slate); for (let j = 0; j < 5; j++) for (let i = 0, n = [15, 15, 1][m.coarse]; i < n; i++) { const l = 16 / n, u = -8 + i * l; if (n > 1 && i === 11) continue; rect(m, kb, u + 0.1, -2.3 + j * 0.95, u + l - 0.1, -1.55 + j * 0.95, 0.86); }
  m.use(C.black); m.sweep([[10.4, -9, 0.5], [10.5, -8.4, 0.5], [10.6, -6.6, 0.55], [10.7, -5.4, 0.5]], [0.3, 1, 1.05, 0.3], [9, 6, 4][m.coarse]);
  m.sweep([[10.7, -5.4, 0.4], [10.2, -2.6, 0.15], [7, 3, 0.15], [5, 6, 0.15]], 0.11, 3);
  delete m.vertex;
}

function labstool(m, r) {
  m.use('beech'); m.turn([0, 0, 18], [[5.8, 0], [6.8, 0.5], [6.4, 1.2], [0, 1]], 30); m.use(C.nosing);
  const a0 = r() * TAU, leg = (a, k, z) => [Math.cos(a) * k, Math.sin(a) * k, z], n = [16, 9, 6][m.coarse];
  for (let i = 0; i < 4; i++) { const a = a0 + (i / 4) * TAU; m.sweep([leg(a, 1, 17.6), leg(a, 4, 17.6), leg(a, 5.3, 16.6), leg(a, 5.8, 14.6), leg(a, 7.4, 0.9)], 0.5, [8, 5, 3][m.coarse]); m.use(RUBBER); m.sweep([leg(a, 7.38, 1.2), leg(a, 7.5, 0)], 0.62, [8, 5, 3][m.coarse]); m.use(C.nosing); }
  m.sweep(Array.from({ length: n + 1 }, (_, i) => leg((i / n) * TAU, 6.7, 6.4)), 0.34, [7, 4, 3][m.coarse]);
}

// Trolley of chromed tubes, 20 x 30, a large power supply on top. look: what is on the lower tray, "bobine" or "rheostats".
function labtrolley(m, r, look = 'rheostats') {
  const X = 9.2, Y = 14, tray = (z) => { m.use(C.labTurquoise); bar(m, [-X - 0.9, -Y - 0.9, z - 1], [X + 0.9, Y + 0.9, z], 2, 1.4); m.use(C.nosing); bar(m, [-X - 0.4, -Y - 0.4, z - 0.4], [X + 0.4, Y + 0.4, z + 0.5], 2, 1.2, [0, 1]); m.use(C.book3); rect(m, flat(0, 0, z), -X + 1, -Y + 1, X - 1, Y - 1, 0.55); };
  tray(8); tray(28);
  m.use(STEEL); const n = [10, 6, 4][m.coarse];
  for (const y of [-Y, Y]) m.tube([[-X, y, 3.4], [-X, y, 34.6], [X, y, 34.6], [X, y, 3.4]], 0.62, n + 2, 3.4);
  for (const x of [-X, X]) for (const y of [-Y, Y]) castor(m, x, y, r() * TAU);
  // the supply, a thinner one on it
  const put = flat(0, 1, 28.55, (r() - 0.5) * 0.06), box = (w, d, z0, z1, a) => { const p = on(put, 0, 0, z0, a); m.use(C.machineGrey); plate(m, p, w, d, z1 - z0, 0.2); return ([u, v, o = 0]) => p([u, -d / 2 - o, v]); };
  const f = box(17, 22, 0, 9, 0), g = box(17.6, 20, 9.1, 11.6, (r() - 0.5) * 0.12);
  m.use(C.nosing); plate(m, on(f, 0, 4.5), 18, 8.8, 0.4, 0.1); plate(m, on(g, 0, 1.25), 18.4, 2.4, 0.4, 0.1);
  m.use(C.labSteel); for (const u of [-3.6, 1.2]) rect(m, f, u - 1.3, 6, u + 1.3, 7.2, 0.45); m.use(C.black); for (const u of [-3.4, 1.4]) stud(m, on(f, u, 3, 0.4), 0.6, 0.7, 8);
  const ends = [['leadRed', 4.4], ['black', 5.9], ['leadBlue', 7.4]].map(([c, u]) => terminal(m, on(f, 0, 0, 0.4), u, 2.8, c)); m.use(C.leadRed); stud(m, on(f, 7.4, 7, 0.4), 0.35, 0.3, 6);
  m.use(C.slate); rect(m, g, -0.6, 0.7, 4.4, 1.9, 0.45); if (m.coarse < 2) for (let i = 0; i < 3; i++) stroke(m, g, [[-6.2, 0.6 + i * 0.6], [-2.4, 0.6 + i * 0.6]], 0.22, 0.45); m.use(C.lens); for (const u of [-1.6, 6]) stud(m, on(g, u, 1.25, 0.4), 0.55, 0.6, 8);
  // the cable, thrown on it
  const top = 28.55 + 11.7; coil(m, r, 'black', 1, 2, top, 6.4); lead(m, r, 'leadBlue', [-4 + r(), -5, top + 0.2], [-3 + r(), -10.6, top - 5], { out: [0, -1, 0.1], end: UP, sag: -1, free: true, thick: 0.24 });
  lead(m, r, 'leadRed', ends[0], [9, -16, 21], { end: UP, sag: 2, free: true }); lead(m, r, 'black', [8.8, 10, 34], [10, 14.6, 0.5], { out: [1, 0, 0], end: UP, sag: 3, rest: 0, free: true });
  m.raise(8.55);
  if (look === 'bobine') {
    m.use(C.crust); m.turn([-2, 3, 0], [[2.4, 0.4], [6, 0.5], [6, 6.6], [2.4, 6.7]], 18); m.use(C.black); for (const z of [0, 6.7]) m.turn([-2, 3, z], [[1.8, 0], [6.8, 0], [6.8, 0.5], [1.8, 0.5]], 18); m.use(C.labSteel); bar(m, [-3.4, 1.6, 0], [-0.6, 4.4, 9.4], 2, 0.2, [0, 1]);
    lead(m, r, 'leadYellow', [3, -1.6, 4], [5, -9, 0.3], { sag: 2, rest: 0, free: true, end: [0.6, -0.5, 0.2] });
  } else for (const [i, y] of [-7, 6].entries()) {
    // old rheostats: a row of coils between two brass bars
    const turn = (r() - 0.5) * 0.5, p = at(-0.6 + r() * 1.4, y, turn);
    const c = flat(...p([0, 0, 0]), turn), b = ([u0, v0, h0], [u1, v1, h1]) => plate(m, on(c, (u0 + u1) / 2, (v0 + v1) / 2, h0), u1 - u0, v1 - v0, h1 - h0, 0);
    m.use(C.black); for (let k = 0; k < 4; k++) b([-6.4 + k * 3.3, -1.7, 0.3], [-3.8 + k * 3.3, 1.7, 3.4]);
    m.use(C.book4); b([-7, -2.2, 1.4 + i], [7, -1.8, 2.2 + i]); for (let k = 0; k < 5; k++) b([-6.9 + k * 3.3, -0.7, 0], [-6.5 + k * 3.3, 0.7, 4.3]);
  }
  if (r() < 0.7) { sheetOfPaper(m, r, 2, -0.5, 0, 0.5 + r()); lead(m, r, 'leadBlue', [-5, -2, 0.4], [4, 1, 0.4], { out: [0.6, 0.6, 0.4], end: [-0.4, -0.5, 0.4], sag: -1, rest: 0, free: true }); }
}

// ---------- The room ----------

// One bay of the lights: a post, and 240 of the beam that goes on along x with that of the next bay. The lamps hang on each side.
function lablight(m, r) {
  const Z = 150;
  m.use(C.labBeige); m.turn([0, 0, 0], [[5, 0], [5, Z + 1]], 20); m.turn([0, 0, 0], [[5.7, 0], [5.7, 1], [5, 1.4]], 20);
  bar(m, [-120, -12, Z], [120, 12, Z + 15], 0, 0.7);
  m.use(C.labFrame); for (const x of [-120, 0]) for (const put of [front(x, -12, Z + 7.5), rear(x, 12, Z + 7.5)]) rect(m, put, -0.15, -6.8, 0.15, 6.8, 0.05); // where its sheets meet
  for (const x of [-60, 60]) for (const s of [-1, 1]) {
    const y = s * 31, dz = (r() - 0.5) * 0.5, z = Z + 1.5 + dz;
    m.use(C.black); bar(m, [x - 3.6, Math.min(s * 11.9, s * 18.2), Z + 3.4], [x + 3.6, Math.max(s * 11.9, s * 18.2), Z + 9.4], 1, 0.2, [0, 0]);
    m.use(C.labBeige); bar(m, [x - 10, y - 13, z], [x + 10, y + 13, z + 9], 2, 0.6, [1, 1]);
    m.use(C.paper); plate(m, flat(x, y, z + 9), 16.6, 22, 0.25, 0.2);
    m.use('glow'); rect(m, ([u, v, o = 0]) => [x + u, y - v, z - o], -8.2, -11, 8.2, 11, 0.12);
  }
}

// Paperboard on its stand, 28 wide, 74 high, seen from -y.
function labboard(m, r) {
  const lean = 0.16, p = ([u, v, o = 0]) => [u, -7 + v * lean - o, v], n = [8, 5, 3][m.coarse];
  m.use(C.labSteel); for (const s of [-1, 1]) m.sweep([p([s * 5, 66, -1.2]), p([s * 13, 0.3, -1.2])], 0.55, n); m.sweep([p([0, 66, -1.6]), [0, 15, 0.3]], 0.55, n);
  m.use(WHITE); m.block([-14, -0.5, 30], [14, 0.5, 72.6], 0.25, { fine: 1, bend: ([x, y, z]) => p([x, z, -y]) }); m.use(C.labSteel); bar(m, [-14.4, -7 + 71 * lean - 1.3, 70.6], [14.4, -7 + 71 * lean + 1.2, 73.6], 0, 0.4); bar(m, [-12, -7 + 30 * lean - 2.6, 29], [12, -7 + 30 * lean + 0.6, 30], 0, 0.2);
  // the pad, its last sheets rolled at the foot
  const f = on(p, (r() - 0.5) * 0.6, 51.4, 0.5, (r() - 0.5) * 0.02), a = (m.coarse ? 4 : 8);
  m.use(C.paper); rect(m, f, -12.6, -13, 12.6, 18.6, 0.2); m.sheet((u, v) => f([-12.6 + u * 25.2, -20 + v * 7, 0.2 + (1 - v) ** 2 * (1.2 + u * 2.4)]), 3, a);
  const ink = (c, points, w = 0.34) => { m.use(C[c]); stroke(m, f, points, w, 0.26); }, k = m.coarse ? 15 : 28, t0 = r() * 2, wave = (u, v, w, h, fn) => Array.from({ length: k }, (_, i) => [u + (i / (k - 1)) * w, v + fn(i / (k - 1)) * h]);
  ink('black', [[-10, 17], [-10, 5], [0.6, 5.2]]); ink('leadRed', wave(-10, 11, 10, 4.4, (t) => Math.sin(t * 11 + t0)));
  ink('black', [[-10, 1.4], [-10, -8], [1, -8.2]]); ink('leadBlue', wave(-10, -8, 10.4, 7, (t) => Math.abs(Math.sin(t * 8 + t0)) * 0.9));
  // a bridge of thyristors, and what is worth remembering
  ink('leadBlue', [[3.4, 16], [10.6, 16.2]]); ink('leadBlue', [[3.6, 6], [10.8, 6]]); for (const u of [4, 7, 10]) { ink('leadBlue', [[u, 16], [u + 0.1, 6]], 0.24); if (m.coarse < 2) for (const v of [13.4, 8.4]) ink('leadBlue', [[u - 0.9, v - 0.8], [u + 0.9, v - 0.8], [u, v + 0.8], [u - 0.9, v - 0.8]], 0.24); }
  for (let i = 0; i < 5; i++) { const v = 2 - i * 2.6; ink(i === 4 ? 'leadRed' : 'black', [[2.8, v], [4, v + 0.7], [4.6, v - 0.5], [6, v + 0.3], [7 + r() * 4, v + (r() - 0.5)]], 0.3); }
  ink('leadRed', [[2.2, -10], [11.4, -10.3], [11.6, -7.2], [2, -7], [2.2, -10]], 0.26);
  m.use(C.leadBlue); for (const [u, c] of [[-6, 'leadBlue'], [-3, 'leadRed'], [2, 'black']]) { m.use(C[c]); m.sweep([p([u, 30.5, 1.7]), p([u + 4, 30.5 + r() * 0.2, 1.8])], 0.36, n); }
}

// Lectern on castors, 22 x 18 x 44: whoever speaks is on the side of +y.
function lablectern(m, r) {
  for (const x of [-8, 8]) for (const y of [-6, 6]) castor(m, x, y, r() * TAU);
  m.use(C.black); bar(m, [-9, -6.6, 3.8], [9, -5.6, 41], 2, 0.15, [1, 1]); for (const s of [-1, 1]) bar(m, [s * 8.6 - 0.4, -6, 3.8], [s * 8.6 + 0.4, 6.6, 38.2], 2, 0.1, [1, 1]); for (const s of [-1, 1]) for (const w of [-1, 1]) { const up = side(s * 8.6 + w * 0.4, 0, 38, w), ring = [up([-6 * w, 0]), up([6.6 * w, 0]), up([-6 * w, 3.6])]; fan(m, w > 0 ? ring : ring.toReversed()); } bar(m, [-8.6, -6, 3.8], [8.6, 6.6, 5], 0, 0.1, [0, 0]);
  m.use('beech'); m.block([-9.6, -7, 28.4], [9.6, 7.4, 29.4], 0.2, { fine: 1 });
  const tip = (z) => ([x, y, q]) => [x, y, z + q - (y + 8) * 0.24], slope = tip(42); { const under = ([u, v, o = 0]) => slope([u, -v, -o]), over = ([u, v, o = 0]) => slope([u, v, o]); plate(m, over, 22, 16.8, 1, 0.3); rect(m, under, -11, -8.4, 11, 8.4); }
  const top = ([u, v, o = 0]) => slope([-u, -v, 1 + o]); // seen by the speaker
  m.use(C.black); plate(m, on(top, -1, -3.4), 15, 4.8, 0.6, 0.2); m.use(C.slate); for (let j = 0; j < 4; j++) for (let i = 0, n = [13, 7, 1][m.coarse]; i < n; i++) rect(m, on(top, -1, -3.4), -7 + (i * 14) / n + 0.12, -1.9 + j * 0.95, -7 + ((i + 1) * 14) / n - 0.12, -1.2 + j * 0.95, 0.65);
  m.use(C.black); plate(m, on(top, 4, 2.8, 0, r()), 2.2, 3.6, 1, 0.5); lead(m, r, 'black', slope([-4, -7.4, 1]), [-13, -9, 0.4], { out: [-0.4, -1, 0.2], end: [0.4, 0, 1], sag: 6, rest: 0, free: true, thick: 0.15 });
}

export default {
  labbench: { name: 'Paillasse de TP', on: 'floor', looks: ['volts', 'mixte', 'amperes', 'machines'], draw: labbench },
  labmotors: { name: 'Banc de machines', on: 'floor', looks: ['bleu', 'vert', 'gris'], draw: labmotors },
  labload: { name: 'Charge résistive', on: 'floor', looks: ['cadrans', 'cables', 'dos'], draw: labload },
  labcabinet: { name: 'Armoire électrique', on: 'wall', looks: [''], draw: labcabinet },
  labconverter: { name: 'Convertisseur', on: 'floor', looks: ['condensateurs', 'cartes', 'radiateur'], draw: labconverter },
  labpc: { name: 'PC de TP', on: 'floor', looks: ['courbe', 'schema', 'eteint'], draw: labpc },
  labstool: { name: 'Tabouret', on: 'floor', looks: [''], draw: labstool },
  labtrolley: { name: 'Desserte et alimentation', on: 'floor', looks: ['rheostats', 'bobine'], draw: labtrolley },
  lablight: { name: 'Poutre d’éclairage', on: 'floor', looks: [''], draw: lablight },
  labboard: { name: 'Paperboard', on: 'floor', looks: [''], draw: labboard },
  lablectern: { name: 'Pupitre', on: 'floor', looks: [''], draw: lablectern },
};

// The cheap pieces, for other objects.
export { bar, coil, fan, flat, front, lead, on, quad, rear, rect, side, stud };
