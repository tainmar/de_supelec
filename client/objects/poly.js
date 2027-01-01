// « La poly », the party hall of the campus: the bar of the coopé and its barrels, low seats, stage blocks, the lights that
// hang in the big room, crowd barriers, flight cases, the instruments of the stu, the desk of the radio, the toilets.
// The invented drinks have no brand. Almost everything is in the plain colours, which are drawn all at once.
import { TAU, pick } from './shape.js';
import { C, DARK, STEEL, RED } from './colors.js';
import { bar, coil, fan, flat, front, lead, on, quad, rear, rect, side, stud } from './lab.js';

const paint = (m, c) => m.use(typeof c === 'number' ? c : C[c] ?? c);
// Sharp box, the cheapest there is. hidden: the faces nobody sees.
const box = (m, c, lo, hi, hidden = ['-z'], r = 0) => { paint(m, c); m.block(lo, hi, r, { fine: 1, hidden }); };
// What draw models is moved to at, tilted by pitch around x (its top towards +y), then turned by yaw.
function pose(m, [x, y, z = 0], yaw, draw, pitch = 0) {
  const v = m.vertex, c = Math.cos(yaw), s = Math.sin(yaw), p = Math.cos(pitch), q = Math.sin(pitch);
  const move = ([a, b, d]) => { const f = b * p + d * q, g = d * p - b * q; return [a * c - f * s, a * s + f * c, g]; };
  m.vertex = (at, n, uv) => { const w = move(at); return v.call(m, [w[0] + x, w[1] + y, w[2] + z], move(n), uv); };
  try { draw(); } finally { m.vertex = v; }
}
// Rod between two points, three-sided from afar.
const rod = (m, a, b, r, sides = 6) => m.sweep([a, b], r, [sides, 3, 3][m.coarse]);
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i));

// Plastic cup, with what is left in it: 0 to 1.
function cup(m, x, y, z, full = 0, h = 4.4) {
  m.use(C.paper); m.turn([x, y, z], [[1.05, 0], [1.5, h], [1.38, h], [1, 0.3]], 9);
  if (full > 0) { m.use(C.beer); const k = 0.3 + full * (h - 0.9), w = 1.02 + 0.38 * full, n = m.coarse ? 6 : 10; fan(m, ring(n, (a) => [x + Math.cos(a) * w, y + Math.sin(a) * w, z + k])); }
}
// Bottle without a label.
const bottle = (m, c, x, y, z, h = 11, r = 1.35) => { m.use(C[c]); m.turn([x, y, z], [[r, 0], [r, h * 0.56], [r * 0.36, h * 0.76], [r * 0.36, h], [0, h]], 9); };

// ---------- The coopé ----------

const L = 103; // half the length of the bar
// The customers are at the back (+y), who serves is at the front.
function coopebar(m, r) {
  box(m, 'barwood', [-L, -12, 0], [L, 10, 39], ['-z', '+z', '-y']);
  // boards nailed on the front, not all of one tone
  for (let i = 0; i < 17; i++) { const x = -L + 1 + i * 12; box(m, i % 5 === 2 || i % 7 === 3 ? 'bardark' : 'barwood', [x, 10, 6], [Math.min(L, x + 11.5), 10.9 + (i % 3) * 0.12, 38], ['-y', '-z', '+z']); }
  box(m, 'black', [-L, 9.8, 0], [L, 11.3, 5.5], ['-y', '-z']);
  box(m, 'bartop', [-L, -13, 39], [L, 15, 41.4], [], 0.6);
  m.use(STEEL); m.sweep([[-L + 4, 15, 8], [L - 4, 15, 8]], 0.9, 6); for (const x of [-80, -27, 27, 80]) rod(m, [x, 11, 8], [x, 15, 8], 0.5);
  // behind: open shelves, seen by who serves
  box(m, 'bardark', [-L, -11.8, 0], [L, -11, 39], ['+y', '-z', '+z']);
  const inner = front(0, -12, 0);
  for (const [x0, x1] of [[-98, -52], [-48, 0], [4, 50], [54, 98]]) { m.use(C.black); rect(m, inner, x0, 4, x1, 35, 0.1); m.use(C.barwood); rect(m, inner, x0, 18.4, x1, 19.6, 0.5); }
  m.use(C.paper); for (let i = 0; i < 9; i++) { const x = -94 + i * 4.6; rect(m, inner, x, 19.6, x + 3.6, 26 + ((i * 5) % 7), 0.6); }
  m.use(C.glassBrown); for (let i = 0; i < 9; i++) { const x = 8 + i * 4.4; rect(m, inner, x, 4, x + 2.6, 14, 0.6); }
  // two columns of taps, on their tray
  for (const x of [-34, 30]) {
    box(m, STEEL, [x - 13, -4, 41.4], [x + 13, 6, 42.3], ['-z'], 0.3);
    m.use(C.black); rect(m, flat(x, 1, 42.35), -12, -4, 12, 4);
    m.use(STEEL); m.turn([x, 0, 42], [[3, 0], [2.4, 1.4], [2.2, 11], [2.6, 12]], 12); box(m, STEEL, [x - 11, -2.6, 53.5], [x + 11, 2.6, 58.5], [], 1.2);
    [-7.5, 0, 7.5].forEach((d, i) => { m.use(STEEL); m.sweep([[x + d, -2.6, 55.5], [x + d, -5.4, 55.3], [x + d, -5.8, 51.6]], 0.55, 6); m.use(C[['leadRed', 'leadYellow', 'black'][i]]); m.turn([x + d, -3.8, 56], [[0.5, 0], [0.75, 5], [1, 7.4], [0, 8]], 8); });
  }
  // what a bar in use has on it
  [[-88, 5], [-79, 8], [-61, 9], [-15, 7], [-8, 10], [4, 9], [47, 9], [58, 6], [76, 9], [89, 8]].forEach(([x, y], i) => cup(m, x + r() * 3, y + r() * 2, 41.4, [0.9, 0.35, 0, 0.7, 0.15][i % 5]));
  m.use(C.paper); for (const [x, y, h] of [[66, -6, 19], [70.5, -5, 14], [68, -1.5, 9]]) m.turn([x, y, 41.4], [[1.6, 0], [1.6, h], [1.1, h], [1.1, h - 0.4]], 9); // cups in piles
  box(m, 'machineGreen', [-100, -8, 41.4], [-89, 0, 45.4], ['-z']); m.use(C.leadYellow); rect(m, flat(-94.5, -4, 45.5), -4, -2.6, 4, 2.6); // the box for the change
  box(m, 'fabricGreen', [6, -9, 41.4], [15, -3, 42], ['-z']); // a cloth
  m.use(C.paper); rect(m, flat(88, -4, 41.5, 0.3), -4, -5.5, 4, 5.5);
}

// Two shelves of glasses and bottles, on the wall behind it.
function glassshelf(m, r) {
  for (const z of [0, 15]) {
    box(m, 'barwood', [-42, -8.4, z], [42, 0, z + 1.1], ['+y']);
    for (const x of [-34, 0, 34]) box(m, DARK, [x - 0.5, -7, z - 4], [x + 0.5, 0, z], ['+y', '+z']);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const x = -39 + (i * 78) / (n - 1) + (r() - 0.5) * 1.2, y = -4 + (r() - 0.5) * 1.6;
      if (r() < 0.1) continue;
      if (z ? i % 4 === 1 : i < 9) bottle(m, pick(r, ['glassBrown', 'glassGreen', 'glassBrown', 'lens', 'leadYellow']), x, y, z + 1.1, 9 + r() * 3);
      else { m.use(C.lens); m.turn([x, y, z + 1.1], [[1.3, 0], [1.7, 5], [1.5, 5], [1.1, 0.3]], 8); }
    }
  }
}

// Steel barrel. look: 'branche' with its head and hose, 'deux' one on the other, 'couche' on its side.
function keg(m, r, look) {
  const one = (z, turned) => pose(m, [(turned ? 0.8 : 0), 0, z], r() * TAU, () => {
    m.use(C.kegsteel); m.turn([0, 0, 0], [[7.4, 0], [7.9, 1.2], [7.4, 2.4], [7.6, 6.4], [8.2, 7], [7.6, 7.6], [7.6, 14], [8.2, 14.6], [7.6, 15.2], [7.4, 19], [7.9, 20.6], [7.5, 22], [6.6, 22], [6.6, 18.8], [2, 18.2], [1.5, 19.4], [0, 19.4]], 18);
    m.use(C.leadYellow); rect(m, front(0, -7.75, 11), -2.6, -1.6, 2.6, 1.6);
  });
  if (look === 'couche') { pose(m, [0, 0, 8.1], 0, () => pose(m, [0, -11, 0], 0, () => one(0), Math.PI / 2)); return; }
  one(0); if (look === 'deux') one(21.2, true);
  if (look === 'branche') {
    m.use(DARK); m.turn([0, 0, 19], [[2, 0], [1.9, 2.4], [1, 3], [1, 5.4], [0, 5.6]], 9); m.use(STEEL); rod(m, [0, 0, 22], [5.5, 1.5, 23.4], 0.55);
    m.use(C.black); m.sweep([[0, 0, 24], [0.5, 4, 26], [2, 9, 21], [3, 12, 8], [3, 14, 1], [6, 26, 0.6]], 0.45, 5);
  }
}

// Plastic crates of bottles, piled up. look: how many, and their colour.
function bottlecrate(m, r, look) {
  const [n, color] = look.split(' ');
  for (let k = 0; k < +n; k++) pose(m, [(r() - 0.5) * 1.2, (r() - 0.5) * 1.2, k * 11.4], (r() - 0.5) * 0.09, () => {
    for (const [lo, hi] of [[[-8, -6, 0], [8, -5.3, 11]], [[-8, 5.3, 0], [8, 6, 11]], [[-8, -6, 0], [-7.3, 6, 11]], [[7.3, -6, 0], [8, 6, 11]]]) box(m, color, lo, hi);
    m.use(C.black); for (const put of [front(0, -6, 8), rear(0, 6, 8)]) rect(m, put, -2.4, -0.9, 2.4, 0.9, 0.05);
    rect(m, flat(0, 0, 5), -7.3, -5.3, 7.3, 5.3);
    if (k === +n - 1) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (r() < 0.8) { m.use(C.glassBrown); m.turn([-5.4 + i * 3.6, -3.5 + j * 3.5, 5], [[1.3, 0], [1.3, 1.6], [0.5, 3.4], [0.5, 6]], 6); m.use(C.aluminium); fan(m, ring(5, (a) => [-5.4 + i * 3.6 + Math.cos(a) * 0.62, -3.5 + j * 3.5 + Math.sin(a) * 0.62, 11.05])); }
  });
}

// Low seat with its back to the wall: a wooden box, worn brown cushions. look: its length.
function lowseat(m, r, look) {
  const W = +look / 2, n = Math.max(2, Math.round(W / 15)), w = (2 * W) / n;
  box(m, 'bardark', [-W, -14, 0], [W, 14, 9], ['-z', '+y', '+z']); box(m, 'barwood', [-W, 10, 9], [W, 14, 29], ['-z', '+y'], 0.5);
  for (let i = 0; i < n; i++) {
    const x = -W + i * w, tone = r() < 0.3 ? 'lounge2' : 'lounge';
    paint(m, tone); m.block([x + 0.4, -15 + r(), 9], [x + w - 0.4, 9, 16], 1.6, { fine: 1, hidden: ['-z'] });
    pose(m, [x + w / 2, 8.6, 15.4], 0, () => { m.block([-w / 2 + 0.6, -2, 0], [w / 2 - 0.6, 2, 14.5 + r()], 1.5, { fine: 1, hidden: ['+y', '-z'] }); }, 0.12);
  }
  if (r() < 0.6) pose(m, [W * (r() - 0.5), 1, 21], 0.4, () => { paint(m, pick(r, ['book1', 'shellGreen', 'book4'])); m.block([-6, -1.6, -5], [6, 1.6, 6], 1.5, { fine: 1 }); }, 0.5); // a cushion left there
}

// The low table between them, after a few rounds.
function lowtable(m, r) {
  box(m, 'barwood', [-13, -13, 14.6], [13, 13, 16.4], [], 0.4); for (const x of [-11, 11]) for (const y of [-11, 11]) box(m, 'bardark', [x - 1.2, y - 1.2, 0], [x + 1.2, y + 1.2, 14.6], ['-z', '+z']);
  box(m, 'bardark', [-11, -11, 5], [11, 11, 5.8], []);
  for (let i = 0; i < 6; i++) cup(m, -9 + (i % 3) * 8 + r() * 3, -7 + Math.floor(i / 3) * 11 + r() * 3, 16.4, r() < 0.4 ? 0 : r());
  m.use(C.book2); rect(m, flat(2, 1, 16.45, r() * 3), -3, -4, 3, 4); // a pack of cards, some of them out
  m.use(C.paper); for (let i = 0; i < 4; i++) rect(m, flat(-3 + i * 2.6, -1 + r() * 3, 16.5 + i * 0.03, r() * 3), -1.2, -1.7, 1.2, 1.7);
}

// Sheets pinned on a wall one over the other: parties to come, parties long gone. look: the size of the patch they cover.
function flyers(m, r, look) {
  const [W, H] = look.split('x').map(Number), n = Math.round((W * H) / 190), cols = Math.max(1, Math.round(Math.sqrt((n * W) / H))), rows = Math.ceil(n / cols);
  for (let i = 0; i < n; i++) {
    const w = r() < 0.3 ? 11.5 : 8.2, h = w * 1.41, x = ((i % cols) + 0.5) * (W / cols) - W / 2 + (r() - 0.5) * 11, z = (Math.floor(i / cols) + 0.5) * (H / rows) + (r() - 0.5) * 12;
    const put = on(front(0, 0, 0), x, z, 0.1 + i * 0.03, (r() - 0.5) * 0.16), [ground, ink] = pick(r, [['paper', 'book1'], ['paper', 'ink'], ['leadYellow', 'black'], ['fabricSky', 'book2'], ['book4', 'paper'], ['black', 'leadYellow'], ['shellOrange', 'paper'], ['paper', 'leadBlue'], ['book2', 'paper']]);
    m.use(C[ground] ?? C.paper); rect(m, put, -w / 2, -h / 2, w / 2, h / 2);
    m.use(C[ink] ?? C.black); rect(m, put, -w * 0.4, h * 0.26, w * (0.1 + r() * 0.3), h * 0.4, 0.05);
    if (r() < 0.6) { const k = w * (0.18 + r() * 0.12), y = -h * 0.04; fan(m, ring(m.coarse ? 5 : 9, (a) => put([Math.cos(a) * k, y + Math.sin(a) * k, 0.05]))); } else rect(m, put, -w * 0.36, -h * 0.2, w * 0.36, h * 0.16, 0.05);
    if (!m.coarse) for (const t of [0.29, 0.36, 0.43]) rect(m, put, -w * 0.38, -h * t - 0.35, w * (r() * 0.36), -h * t + 0.35, 0.05);
  }
}

// Little flags on a string, from one nail to the next. look: how long.
function pennants(m, r, look) {
  const W = +look, n = Math.round(W / 11), spans = Math.max(1, Math.round(W / 70)), at = (t) => { const k = (t * spans) % 1; return [-W / 2 + t * W, -0.8, -Math.sin(k * Math.PI) * 9]; };
  m.use(C.paper); m.sweep(Array.from({ length: spans * 6 + 1 }, (_, i) => at(i / (spans * 6))), 0.18, 3);
  for (let i = 0; i < n; i++) { const a = at((i + 0.15) / n), b = at((i + 0.85) / n), s = (r() - 0.5) * 2; m.use(C[pick(r, ['leadRed', 'leadYellow', 'leadBlue', 'leadGreen', 'paper', 'shellOrange'])]); const tip = [(a[0] + b[0]) / 2 + s, -1.2, Math.min(a[2], b[2]) - 8.5]; fan(m, [a, tip, b]); fan(m, [b, tip, a]); }
}

// Round padded stool, for one more around the low tables.
function pouf(m, r, look) {
  m.use(C[look] ?? C.lounge); m.turn([0, 0, 0], [[8.6, 0], [9.2, 1.2], [9.4, 7], [9.1, 13], [8, 15.4], [5, 16.2], [0, 16 + r() * 0.5]], 16); m.use(C.bardark); m.turn([0, 0, 0], [[9.5, 6.2], [9.7, 7], [9.5, 7.8]], 16);
}

// High stool of the bar, its seat worn by the years.
function barstool(m) {
  m.use(C.lounge); m.turn([0, 0, 27], [[6.6, 0], [7, 0.8], [6.8, 2.4], [5, 3], [0, 3]], 14); m.use(STEEL);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4, c = Math.cos(a), s = Math.sin(a); rod(m, [c * 4.6, s * 4.6, 27], [c * 8.4, s * 8.4, 0], 0.6); }
  m.sweep(ring(m.coarse ? 8 : 14, (a) => [Math.cos(a) * 7.4, Math.sin(a) * 7.4, 9]).concat([[7.4, 0, 9]]), 0.45, 5);
}

// A board on two brackets, with the cups won by the regulars and a few frames.
function trophies(m, r) {
  box(m, 'barwood', [-34, -8, 0], [34, 0, 1.2], ['+y']); for (const x of [-26, 26]) box(m, DARK, [x - 0.5, -6, -4], [x + 0.5, 0, 0], ['+y', '+z']);
  [-28, -17, -8, 3, 24].forEach((x, i) => { const k = 0.8 + r() * 0.6; box(m, 'black', [x - 2.4 * k, -4 - 2.4 * k, 1.2], [x + 2.4 * k, -4 + 2.4 * k, 1.2 + 2 * k], ['-z']); m.use(C[i % 3 === 1 ? 'aluminium' : 'cymbal']); m.turn([x, -4, 1.2 + 2 * k], [[1.6 * k, 0], [0.6 * k, 1 * k], [0.6 * k, 3.4 * k], [2.6 * k, 6 * k], [3.1 * k, 9.4 * k], [2.8 * k, 9.4 * k], [0, 6 * k]], 12); for (const s of [-1, 1]) m.sweep([[x + s * 2.9 * k, -4, 1.2 + 10.4 * k], [x + s * 4.4 * k, -4, 1.2 + 9.6 * k], [x + s * 2.5 * k, -4, 1.2 + 7.6 * k]], 0.3, 4); });
  pose(m, [13, -3, 1.2], 0.1, () => { box(m, 'bardark', [-5, -0.4, 0], [5, 0.4, 7.6], []); m.use(C.paper); rect(m, front(0, -0.4, 3.8), -4.2, -3, 4.2, 3, 0.05); m.use(C.leadBlue); rect(m, front(0, -0.4, 3.2), -3.2, -1.6, 3.2, 1, 0.1); }, -0.14);
}

// A rail of hooks and what was hung there on the way in.
function coats(m, r) {
  box(m, 'barwood', [-36, -1.2, 0], [36, 0, 5], ['+y'], 0.3);
  for (let i = 0; i < 8; i++) {
    const x = -31.5 + i * 9; m.use(STEEL); m.sweep([[x, -1.2, 3.4], [x, -3.6, 2.6], [x, -4, 4.4]], 0.4, 5);
    if (r() < 0.4) continue;
    const w = 6 + r() * 2.5, h = 27 + r() * 9; m.use(C[pick(r, ['black', 'book2', 'fabricGreen', 'lounge2', 'grey', 'book4', 'casing'])]);
    m.sheet((u, t) => { const v = t * t, a = u * Math.PI, k = 0.3 + 0.7 * Math.min(1, v * 12); return [x + Math.cos(a) * w * k * (1 + 0.12 * v), -1.4 - Math.sin(a) * (3.6 + Math.sin(u * 19 + i) * 0.7 * v) * (0.7 + 0.5 * v), 3.2 - v * h]; }, m.coarse ? 6 : 14, m.coarse ? 4 : 7);
  }
}

// The music of the bar: an amplifier, a player, two loudspeakers, records leaning on them.
function hifi(m, r) {
  box(m, 'barwood', [-31, -13, 0], [31, 0, 1.2], ['+y']); for (const x of [-24, 24]) box(m, DARK, [x - 0.5, -10, -5], [x + 0.5, 0, 0], ['+y', '+z']);
  for (const s of [-1, 1]) { box(m, 'bardark', [s * 24 - 6, -11, 1.2], [s * 24 + 6, -1, 20], ['-z'], 0.4); m.use(C.black); for (const [z, k] of [[7.6, 4.4], [15.6, 2]]) { const put = front(s * 24, -11, z + 1); fan(m, ring(m.coarse ? 7 : 12, (a) => put([Math.cos(a) * k, Math.sin(a) * k, 0.06]))); } }
  box(m, 'casing', [-14, -11, 1.2], [4, -1, 6.6], ['-z'], 0.3); box(m, 'machineGrey', [-13.4, -10.6, 6.6], [3.4, -1, 10], ['-z'], 0.3);
  m.use(C.leadGreen); rect(m, front(-7, -10.6, 8.4), -3, -0.6, 3, 0.6, 0.05); m.use(C.aluminium); for (const x of [-10, -6, 0]) { const put = front(x, -11, 3.8); fan(m, ring(7, (a) => put([Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0.4]))); }
  for (let i = 0; i < 7; i++) pose(m, [7 + i * 1.3, -6, 1.2], 0, () => box(m, pick(r, ['book1', 'book2', 'book3', 'book4', 'paper', 'black']), [-0.35, -5.6, 0], [0.35, 5.6, 12.2], ['-z']), 0);
}

// The sign of the coopé: a white crown cap, its name in black pen strokes. look: its radius.
const PEN = (() => { // each stroke: [x, y, width], the capital 1 high; the small letters lean and climb
  const small = (x, y, points) => points.map(([p, q, w]) => [x + p + q * 0.34, y + q, w]), o = [[0.09, 0.27, 0.03], [0.0, 0.2, 0.05], [0.0, 0.06, 0.055], [0.07, 0, 0.035], [0.15, 0.08, 0.05], [0.15, 0.22, 0.05], [0.09, 0.27, 0.03], [0.05, 0.22, 0.02]];
  return [
    [[0.33, 0.78, 0.02], [0.4, 0.72, 0.05], [0.47, 0.82, 0.055], [0.44, 0.97, 0.05], [0.3, 0.98, 0.045], [0.14, 0.78, 0.055], [0.02, 0.48, 0.07], [0.0, 0.2, 0.075], [0.09, 0.07, 0.055], [0.26, 0.1, 0.035], [0.5, 0.22, 0.03], [0.76, 0.3, 0.05], [0.93, 0.24, 0.11], [0.97, 0.06, 0.12], [0.92, -0.12, 0.05], [0.9, -0.2, 0.01]],
    small(0.17, 0.22, o), small(0.36, 0.27, o),
    small(0.56, 0.31, [[0.0, 0.26, 0.03], [0.02, 0.05, 0.055], [0.03, -0.18, 0.05], [0.03, -0.42, 0.015]]), small(0.58, 0.31, [[0.0, 0.16, 0.02], [0.07, 0.27, 0.045], [0.15, 0.2, 0.055], [0.13, 0.06, 0.045], [0.02, 0.02, 0.02]]),
    small(0.77, 0.36, [[0.0, 0.1, 0.02], [0.12, 0.15, 0.035], [0.13, 0.25, 0.035], [0.05, 0.26, 0.045], [0.0, 0.12, 0.055], [0.05, 0.0, 0.045], [0.2, 0.08, 0.015]]),
    [[1.0, 0.7, 0.012], [1.07, 0.76, 0.04], [1.13, 0.84, 0.05], [1.15, 0.86, 0.01]],
  ];
})();
function coopecap(m, r, look) {
  const R = +look, put = front(0, 0, 0), n = m.coarse ? 42 : 84;
  const edge = (i) => { const a = (i / n) * TAU, tooth = m.coarse ? (i % 2 ? 1.05 : 0.97) : 1.01 + 0.045 * Math.cos(i * TAU / 4); return ([k, h]) => put([Math.cos(a) * R * (k === 1 ? tooth : k), Math.sin(a) * R * (k === 1 ? tooth : k), h * R]); };
  m.use(C.paintWhite); const rim = [[1, 0.02], [0.93, 0.1], [0.84, 0.2], [0.7, 0.235]];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) quad(m, edge(i)(rim[k]), edge(i + 1)(rim[k]), edge(i + 1)(rim[k + 1]), edge(i)(rim[k + 1]));
  fan(m, Array.from({ length: n / 2 }, (_, i) => edge(i * 2)(rim[3])));
  m.use(C.black); const s = R * 0.98, steps = [5, 3, 2][m.coarse];
  for (const pen of PEN) {
    const line = []; for (let i = 0; i + 1 < pen.length; i++) for (let j = 0; j < steps; j++) { const t = j / steps, [a, b, c, d] = [-1, 0, 1, 2].map((q) => pen[Math.max(0, Math.min(pen.length - 1, i + q))]); line.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); }
    line.push(pen.at(-1));
    const both = line.map(([x, y, w], i) => { const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.max(0.006, w) / 2; return [1, -1].map((e) => put([(x - 0.58 - (b[1] - a[1]) / l * k * e) * s, (y - 0.42 + (b[0] - a[0]) / l * k * e) * s, R * 0.235 + 0.12])); });
    for (let i = 1; i < both.length; i++) quad(m, both[i - 1][1], both[i][1], both[i][0], both[i - 1][0]);
  }
}

// Shelves of what the bar needs, in the back room.
function rack(m, r) {
  m.use(C.labSteel); for (const x of [-23, 23]) for (const y of [-8, 8]) bar(m, [x - 0.8, y - 0.8, 0], [x + 0.8, y + 0.8, 74], 2, 0);
  for (const z of [6, 27, 48, 69]) box(m, 'labSteel', [-23.6, -8.6, z], [23.6, 8.6, z + 1], []);
  for (const z of [7, 28, 49]) { let x = -22; while (x < 14) { const w = 8 + r() * 7, h = 9 + r() * 8, k = r();
    if (k < 0.6) { box(m, 'card', [x, -7 + r(), z], [x + w, 7, z + h]); m.use(C.paper); rect(m, front(x + w / 2, -7, z + h * 0.55), -2.6, -1.8, 2.6, 1.8, 1.05); }
    else if (k < 0.85) { m.use(C.paper); for (const y of [-4, 1]) for (const d of [2, 5.6]) m.turn([x + d, y, z], [[1.6, 0], [1.6, h], [0.9, h]], 7); }
    else { m.use(C.lens); m.turn([x + 4, 0, z], [[4, 0], [4, 9], [1.2, 12], [1.2, 13], [0, 13]], 9); }
    x += w + 1 + r() * 2; } }
}

// Bottle of gas for the taps, chained to the wall.
function gas(m) {
  m.use(C.labSteel); m.turn([0, 0, 0], [[4.2, 0], [4.3, 1], [4.3, 38], [3, 43], [1.4, 45], [1.4, 47]], 14); m.use(C.machineGrey); m.turn([0, 0, 38], [[4.35, 0], [3.05, 5.1], [1.45, 7.1]], 14);
  m.use(C.leadYellow); m.turn([0, 0, 47], [[1.8, 0], [1.8, 2.2], [0, 2.4]], 8); m.use(STEEL); m.turn([4, -1, 47.6], [[0, -0.8], [2, -0.8], [2, 0.8], [0, 0.8]], 10, 1); rod(m, [0, 0, 47.6], [4, -1, 47.6], 0.5);
  m.sweep([[-5, 6, 30], [-4.6, -1, 29.6], [0, -4.7, 29.2], [4.6, -1, 29.6], [5, 6, 30]], 0.3, 5); m.use(C.black); m.sweep([[4, -2, 47], [8, -5, 42], [11, -2, 20], [16, 0, 1]], 0.4, 5);
}

// ---------- The big room ----------

// Movable stage block, 2 m by 1 m on its scaffold legs. look: its height.
function stage(m, r, look) {
  const h = +look;
  box(m, 'aluminium', [-39.4, -19.7, h - 3.4], [39.4, 19.7, h], ['+z', '-z']);
  m.use(C.stagetop); rect(m, flat(0, 0, h), -39.4, -19.7, 39.4, 19.7); m.use(C.aluminium);
  for (const [a, b, c, d] of [[-39.4, -19.7, 39.4, -18.6], [-39.4, 18.6, 39.4, 19.7], [-39.4, -18.6, -38.3, 18.6], [38.3, -18.6, 39.4, 18.6]]) rect(m, flat(0, 0, h + 0.05), a, b, c, d);
  m.use(C.scuff); for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 66, y = (r() - 0.5) * 30; rect(m, flat(x, y, h + 0.03, r() * 3), -2 - r() * 6, -0.25, 2 + r() * 6, 0.25); }
  for (const x of [-37, 37]) for (const y of [-17.4, 17.4]) { m.use(C.aluminium); bar(m, [x - 1, y - 1, 0.6], [x + 1, y + 1, h - 3], 2, 0); m.use(C.black); bar(m, [x - 1.6, y - 1.6, 0], [x + 1.6, y + 1.6, 0.8], 2, 0); }
  m.use(C.aluminium); if (h > 14) for (const y of [-17.4, 17.4]) { rod(m, [-36, y, 2.4], [-14, y, h - 3.6], 0.6); rod(m, [36, y, 2.4], [14, y, h - 3.6], 0.6); }
}

// Crowd barrier.
function barrier(m) {
  m.use(C.galva); const W = 41;
  m.sweep([[-W, 0, 9], [-W, 0, 40.6], [-W + 2.4, 0, 43], [W - 2.4, 0, 43], [W, 0, 40.6], [W, 0, 9]], 0.75, 6); m.sweep([[-W, 0, 9], [W, 0, 9]], 0.75, 6);
  for (let i = 1; i < 14; i++) rod(m, [-W + (i * 2 * W) / 14, 0, 9], [-W + (i * 2 * W) / 14, 0, 43], 0.36, 5);
  for (const x of [-26, 26]) { bar(m, [x - 0.7, -10, 0], [x + 0.7, 10, 0.8], 1, 0); rod(m, [x, 0, 0.6], [x, 0, 9], 0.7); }
  rod(m, [W, 0, 34], [W + 2, 0, 34], 0.5); rod(m, [W + 2, 0, 34], [W + 2, 0, 31], 0.4);
}

// Case with metal edges, on wheels or not. look: 'WxDxH' and 'roues'.
function flightcase(m, r, look) {
  const [size, wheels] = look.split(' '), [w, d, h] = size.split('x').map(Number), W = w / 2, D = d / 2, z = wheels ? 5 : 0;
  box(m, 'casing', [-W, -D, z], [W, D, z + h], wheels ? [] : ['-z']); m.use(C.aluminium);
  const e = 0.85;
  for (const x of [-W, W]) for (const y of [-D, D]) bar(m, [Math.min(x, x - Math.sign(x) * e) - (x < 0 ? 0.25 : 0), Math.min(y, y - Math.sign(y) * e) - (y < 0 ? 0.25 : 0), z], [Math.max(x, x - Math.sign(x) * e) + (x > 0 ? 0.25 : 0), Math.max(y, y - Math.sign(y) * e) + (y > 0 ? 0.25 : 0), z + h], 2, 0, [0, 0]);
  for (const k of [z + h - e, z + h * 0.68]) for (const [put, s] of [[front(0, -D, k), W], [rear(0, D, k), W], [side(W, 0, k, 1), D], [side(-W, 0, k, -1), D]]) rect(m, put, -s, 0, s, e, 0.25);
  for (const [a, b, c, f] of [[-W, -D, W, -D + e], [-W, D - e, W, D], [-W, -D, -W + e, D], [W - e, -D, W, D]]) rect(m, flat(0, 0, z + h), a, b, c, f, 0.25);
  for (const put of [front(0, -D, z + h * 0.68), rear(0, D, z + h * 0.68)]) for (const x of [-W * 0.55, W * 0.55]) { m.use(C.black); rect(m, on(put, x, -h * 0.22), -3, -2, 3, 2, 0.1); m.use(C.aluminium); rect(m, on(put, x, -h * 0.22), -2.4, -0.4, 2.4, 0.5, 0.6); rect(m, on(put, x * 0.4, 0), -1.4, -1.2, 1.4, 2, 0.5); }
  m.use(C.paper); rect(m, on(front(0, -D, z + h * 0.4), W * (r() - 0.5), 0, 0, (r() - 0.5) * 0.2), -3.4, -1.6, 3.4, 1.6, 0.15);
  if (wheels) for (const x of [-W + 4, W - 4]) for (const y of [-D + 4, D - 4]) { m.use(C.black); m.turn([x, y - 1, 2.2], [[0, 0], [2.2, 0], [2.2, 2], [0, 2]], 10, 1); m.use(STEEL); bar(m, [x - 1.8, y - 1.6, 3.6], [x + 1.8, y + 1.6, 5], 2, 0, [0, 0]); }
}

// Loudspeakers. look: 'pile' two on the floor, 'retour' the wedge in front of a musician.
function speaker(m, r, look) {
  const grid = (put, w, h) => { m.use(C.slate); rect(m, put, -w / 2, -h / 2, w / 2, h / 2, 0.1); m.use(C.black); for (const [u, v, k] of [[0, h * 0.12, 0.36], [0, -h * 0.33, 0.14]]) fan(m, ring(m.coarse ? 8 : 16, (a) => put([u + Math.cos(a) * w * k, v + Math.sin(a) * w * k, 0.15]))); };
  if (look === 'retour') {
    m.use(C.black); const P = [[-11, 0], [9, 0], [9, 5], [-3, 15], [-11, 15]]; for (const s of [-1, 1]) fan(m, (s > 0 ? P : [...P].reverse()).map(([y, z]) => [s * 13, y, z]));
    P.forEach(([y, z], i) => { if (!i) return; const [a, b] = P[(i + 1) % P.length]; quad(m, [13, y, z], [13, a, b], [-13, a, b], [-13, y, z]); });
    const k = Math.hypot(12, 10), put = ([u, v, h = 0]) => [-u, 3 + (10 / k) * h - (12 / k) * v, 10 + (10 / k) * v + (12 / k) * h]; grid(put, 23, 13); return;
  }
  box(m, 'black', [-13, -14, 1], [13, 14, 27], ['-z'], 0.5); grid(front(0, -14, 14), 23, 23);
  box(m, 'black', [-11, -11, 27], [11, 11, 60], ['-z'], 0.5); grid(front(0, -11, 43.5), 19, 29);
  m.use(STEEL); for (const s of [-1, 1]) rect(m, side(s * 13, 0, 18, s), -4, -1.5, 4, 1.5, 0.1);
}

// The bridge of lights over the dancers: a square of lattice girders, a round one inside, a mirror ball in the middle. Its
// origin is on the floor under that ball; z: height of the girders. H: that of the ceiling it hangs from.
function lightrig(m, r) {
  const z = 192, H = 262, Q = 200, w = 5.5;
  const girder = (a, b, arms = 0) => { // three tubes and what holds them together
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1], d[0]], p = (t, k, h) => [a[0] + d[0] * t + n[0] * k, a[1] + d[1] * t + n[1] * k, z + h];
    m.use(C.aluminium); for (const [k, h] of [[-w, 0], [w, 0], [0, 9.5]]) rod(m, p(-arms, k, h), p(l + arms, k, h), 0.85);
    const step = m.coarse > 1 ? 40 : 20; let i = 0;
    for (let t = -arms; t + step / 2 <= l + arms; t += step, i++) { const u = t + step / 2; for (const k of [-w, w]) { rod(m, p(t, k, 0), p(u, 0, 9.5), 0.42, 5); if (!m.coarse || i % 2 === (k > 0 ? 1 : 0)) rod(m, p(u, 0, 9.5), p(Math.min(l + arms, t + step), k, 0), 0.42, 5); } }
  };
  girder([-Q, -Q], [Q, -Q], 60); girder([-Q, Q], [Q, Q], 60); girder([-Q, -Q], [-Q, Q]); girder([Q, -Q], [Q, Q]);
  // the round one
  const R = 145, n = [48, 30, 16][m.coarse], c = (a, k, h) => [Math.cos(a) * (R + k), Math.sin(a) * (R + k), z - 11 + h];
  m.use(C.aluminium); for (const [k, h] of [[-w, 0], [w, 0], [0, 9]]) m.sweep([...ring(n, (a) => c(a, k, h)), c(0, k, h)], 0.85, [6, 3, 3][m.coarse]);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 0.5) / n) * TAU, e = ((i + 1) / n) * TAU; rod(m, c(a, -w, 0), c(b, 0, 9), 0.42, 5); rod(m, c(b, 0, 9), c(e, w, 0), 0.42, 5); }
  for (const a of [0, 1, 2, 3]) { const [x, y] = [Math.cos(a * TAU / 4) * R, Math.sin(a * TAU / 4) * R], k = (Q - 2) / R; for (const s of [-4, 4]) rod(m, [x + (a % 2 ? s : 0), y + (a % 2 ? 0 : s), z - 3], [x * k + (a % 2 ? s : 0), y * k + (a % 2 ? 0 : s), z], 0.7); }
  m.use(DARK); for (const x of [-Q, Q]) for (const y of [-Q, 0, Q]) rod(m, [x, y, z + 9], [x, y, H], 0.35);
  // the ball, of little mirrors
  m.use(STEEL); rod(m, [0, 0, z - 2], [0, 0, H], 0.3); for (const a of [0.8, 0.8 + TAU / 2]) rod(m, [0, 0, z + 4], [Math.cos(a) * R, Math.sin(a) * R, z - 3], 0.25);
  const rows = [12, 9, 6][m.coarse], cols = [22, 14, 9][m.coarse], B = 12, q = (i, j) => { const u = (j / rows - 0.5) * Math.PI, a = (i / cols) * TAU; return [Math.cos(u) * Math.cos(a) * B, Math.cos(u) * Math.sin(a) * B, z - 14 + Math.sin(u) * B]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { m.use(C[['mirror', 'aluminium', 'galva', 'mirror', 'paper', 'aluminium', 'glazing'][Math.floor(r() * 7)]]); if (j && j < rows - 1) quad(m, q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)); else fan(m, j ? [q(i, j), q(i + 1, j), q(i, j + 1)] : [q(i, j), q(i + 1, j + 1), q(i, j + 1)]); }
  // moving heads, spotlights, two loudspeakers
  const head = (x, y, h, a, tip) => pose(m, [x, y, h], a, () => {
    box(m, 'black', [-4.4, -4.4, -4], [4.4, 4.4, 0], []); for (const s of [-1, 1]) box(m, 'black', [s * 5.4 - 0.8, -1.8, -15], [s * 5.4 + 0.8, 1.8, -3], []);
    pose(m, [0, 0, -13], 0, () => { m.use(C.casing); m.turn([0, 0, 0], [[0, 6], [3.4, 6], [4.2, 2], [4, -7], [3.4, -7]], 10); m.use(C.lens); fan(m, ring(m.coarse ? 6 : 12, (b) => [Math.cos(b) * 3.4, -Math.sin(b) * 3.4, -6.8])); }, tip);
  });
  for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + 0.3 + r() * 0.2; head(Math.cos(a) * R, Math.sin(a) * R, z - 12, a + 1.6, (r() - 0.4) * 1.6); }
  const can = (x, y, a, c) => pose(m, [x, y, z - 7], a, () => { m.use(C.black); m.turn([0, 0, 0], [[0, 6], [2.6, 6], [3.4, 2], [3.6, -6]], 9); m.use(C[c]); fan(m, ring(6, (b) => [Math.cos(b) * 3.3, -Math.sin(b) * 3.3, -4.6])); }, 0.7);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { can(-150 + i * 100 + r() * 20, s * Q, s > 0 ? 0 : Math.PI, ['leadRed', 'leadBlue', 'leadYellow', 'leadGreen'][i]); }
  for (const [x, y, a] of [[-Q, -90, -0.9], [Q, -90, 0.9]]) pose(m, [x, y, z - 22], a, () => box(m, 'black', [-9, -8, -12], [9, 8, 12], [], 0.6), -0.3);
  m.use(C.black); for (const [x0, y0, x1, y1] of [[-Q, -Q, -Q, 0], [Q, 40, Q, Q], [-Q, Q, 0, Q]]) m.sweep([0, 1, 2, 3, 4, 5, 6].map((i) => { const t = i / 6; return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z + 2 - (i % 2) * 4]; }), 0.5, 4);
}

// Round outlet of the air, in its square plate on the ceiling: seen from below.
function airvent(m) {
  const z = -0.6; m.use(C.galva); quad(m, [-19, 19, z], [19, 19, z], [19, -19, z], [-19, -19, z]); for (const [a, b] of [[[-19, -19], [19, -19]], [[19, -19], [19, 19]], [[19, 19], [-19, 19]], [[-19, 19], [-19, -19]]]) quad(m, [...a, z], [...b, z], [...b, 0.4], [...a, 0.4]);
  for (const [R, k, c] of [[16, 0, 'black'], [15, 1.6, 'galva'], [11, 2.4, 'black'], [10.4, 3, 'galva'], [6.4, 3.6, 'black'], [5.8, 4.2, 'galva']]) { m.use(C[c]); const n = [22, 12, 8][m.coarse]; fan(m, ring(n, (a) => [Math.cos(a) * R, -Math.sin(a) * R, z - 0.15 - k])); if (k && c === 'galva') m.turn([0, 0, z - 0.15 - k], [[R, 0], [R, 1]], n); }
}

// Wall lamp that lights the ceiling.
function sconce(m) {
  m.use(C.skirting); m.sheet((u, v) => { const a = u * Math.PI, k = Math.sin((0.12 + v * 0.88) * Math.PI / 2); return [Math.cos(a) * 11 * k, -Math.sin(a) * 9 * k, -9 + v * 9]; }, 10, 4, { both: true });
  m.use('glow'); fan(m, [[-10, 0, -0.4], ...Array.from({ length: 7 }, (_, i) => { const a = Math.PI * (1 + i / 6); return [Math.cos(a) * 10, Math.sin(a) * 8, -0.4]; })]);
}

// Loops of cable left on the floor, and one that goes away. Wider than those of a bench: with as few points they are triangles.
function cables(m, r) {
  const loops = [44, 24, 14][m.coarse], n = m.coarse ? 6 : 14;
  coil(m, r, 'black', 0, 0, 0.5, 11, loops); coil(m, r, 'black', 5, 3, 0.9, 8, loops); coil(m, r, pick(r, ['shellOrange', 'leadBlue', 'grey']), -8, 4, 0.5, 7, loops);
  m.use(C.black); m.sweep(Array.from({ length: n + 1 }, (_, i) => [8 + i * 40 / n, Math.sin(i * 7 / n + r() * 0.2) * 5, 0.4]), 0.4, 4);
}

// Power distribution on wheels, its sockets full.
function distro(m, r) {
  box(m, 'labSteel', [-13, -6, 4], [13, 6, 66], ['-z'], 0.6); m.use(C.black); for (const x of [-10, 10]) for (const y of [-4, 4]) m.turn([x, y - 0.8, 2], [[0, 0], [2, 0], [2, 1.6], [0, 1.6]], 8, 1);
  const f = front(0, -6, 0); m.use(C.paper); rect(m, f, -9, 55, 9, 63, 0.05); m.use(C.black); for (let i = 0; i < 8; i++) rect(m, f, -8 + i * 2.1, 57, -6.8 + i * 2.1, 61, 0.1);
  for (const [z, n, c, s] of [[47, 3, 'leadRed', 2.4], [37, 3, 'leadBlue', 2.1], [28, 5, 'leadBlue', 1.6], [21, 5, 'black', 1.6]]) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (22 / n); m.use(C[c]); stud(m, on(f, x, z), s, 2, 9); if (r() < 0.6) lead(m, r, 'black', [x, -8, z], [x * 0.4 + (r() - 0.5) * 12, -13 - r() * 9, 0.8], { out: [0, -1, -0.4], end: [0, 0, 1], plug: 0, thick: 0.55, sag: 8 }); }
}

// Folding tables in a pile, their legs tucked in. look: 'mur' leaning on the wall, 'pile' lying, 'chariot'.
function foldtable(m, r, look) {
  const top = (z) => { box(m, 'laminate', [-36, -15, z], [36, 15, z + 1.1], []); m.use(DARK); for (const x of [-28, 28]) bar(m, [x - 0.7, -13, z - 1.5], [x + 0.7, 13, z - 0.1], 1, 0); for (const y of [-11, 11]) rod(m, [-28, y, z - 0.9], [6, y, z - 0.9], 0.55); };
  if (look === 'mur') { for (let i = 0; i < 5; i++) pose(m, [(r() - 0.5) * 4, 6 - i * 3.3, 15.2], (r() - 0.5) * 0.02, () => top(0), Math.PI / 2 - 0.14 - i * 0.012); return; }
  if (look === 'chariot') { box(m, 'galva', [-37, -16, 5], [37, 16, 6.6], []); m.use(C.black); for (const x of [-32, 32]) for (const y of [-13, 13]) m.turn([x, y - 1, 2.5], [[0, 0], [2.5, 0], [2.5, 2], [0, 2]], 9, 1); m.use(C.galva); m.sweep([[37, -14, 6], [38, -14, 40], [38, 14, 40], [37, 14, 6]], 0.7, 6); }
  const z0 = look === 'chariot' ? 8.6 : 2; for (let i = 0; i < 7; i++) pose(m, [(r() - 0.5) * 3, (r() - 0.5) * 2, z0 + i * 3], (r() - 0.5) * 0.05, () => top(0));
}

// Chairs one into the other. look: how many, and the colour of the shell.
function chairpile(m, r, look) {
  const [n, color] = look.split(' ');
  for (let i = 0; i < +n; i++) pose(m, [(r() - 0.5) * 0.6, -i * 1.1, i * 3.4], (r() - 0.5) * 0.05, () => {
    m.use(C[color]); m.sheet((u, v) => { const t = v * 2; return t < 1 ? [(u - 0.5) * 16, -8 + t * 15, 17.5 - Math.sin(t * Math.PI) * 0.8] : [(u - 0.5) * (16 - (t - 1) * 1.5), 7.5 + (t - 1) * 3.4, 18.4 + (t - 1) * 13]; }, 2, 6, { both: true });
    m.use(STEEL); for (const s of [-1, 1]) { if (!i || !m.coarse) m.sweep([[s * 8.4, -9, 0.3], [s * 7.4, -6, 17], [s * 7.4, 6, 17], [s * 8.4, 9, 0.3]], 0.5, 5); else rod(m, [s * 7.6, -6.4, 16.4], [s * 8, -7.6, 9], 0.5); }
  });
}

// Bunch of balloons.
function balloons(m, r) {
  for (let i = 0; i < 8; i++) { const a = r() * TAU, k = r() * 7, z = -5 - r() * 15, s = 4 + r() * 1.4, x = Math.cos(a) * k, y = Math.sin(a) * k * 0.7 - 5; m.use(C[i % 3 === 2 ? 'joinery' : i % 3 ? 'leadBlue' : 'fabricSky']); m.turn([x, y, z], Array.from({ length: 6 }, (_, j) => { const b = (j / 5 - 0.5) * Math.PI; return [Math.cos(b) * s, Math.sin(b) * s * 1.15]; }), 12); m.use(C.paper); rod(m, [x, y, z - s], [x * 0.3, -3, z - s - 7 - r() * 5], 0.12); }
}

// Table under a black cloth. look: 'bar' with cups, or bare.
function drape(m, r, look) {
  m.use(C.casing); const n = 14, W = 44, D = 15, fold = (u) => Math.sin(u * 40) * 0.7;
  for (const [put, w] of [[front(0, -D, 0), W], [rear(0, D, 0), W], [side(W, 0, 0, 1), D], [side(-W, 0, 0, -1), D]]) { const k = Math.max(3, Math.round(n * w / W)); m.sheet((u, v) => { const o = fold(u * w / W) * (1 - v); return put([(u * 2 - 1) * w, 1 + v * 34, o + 0.3]); }, m.coarse ? k * 1.6 : k * 3, 1); }
  rect(m, flat(0, 0, 35), -W - 0.3, -D - 0.3, W + 0.3, D + 0.3);
  if (look === 'bar') { for (let i = 0; i < 7; i++) cup(m, -34 + i * 9 + r() * 4, -4 + r() * 12, 35, r() < 0.5 ? 0 : r()); m.use(C.paper); for (const x of [30, 34]) m.turn([x, 3, 35], [[1.6, 0], [1.6, 12 + r() * 6], [1, 12]], 8); box(m, 'leadRed', [-41, -8, 35], [-32, 6, 41]); }
}

// ---------- The sound, the pictures ----------

// Two players and a mixer in their cases, on a trestle table; who plays is at the front.
function djdecks(m, r) {
  box(m, 'barwood', [-46, -14, 27.6], [46, 14, 29], []); m.use(DARK); for (const x of [-38, 38]) { rod(m, [x, -12, 0], [x, -3, 27.6], 0.8); rod(m, [x, 12, 0], [x, 3, 27.6], 0.8); rod(m, [x, -9, 9], [x, 9, 9], 0.6); }
  const tray = (x, w, draw) => { box(m, 'casing', [x - w, -12, 29], [x + w, 12, 33.4], ['-z']); m.use(C.aluminium); for (const [a, b, c, d] of [[-w, -12, w, -11.2], [-w, 11.2, w, 12], [-w, -11.2, -w + 0.8, 11.2], [w - 0.8, -11.2, w, 11.2]]) rect(m, flat(x, 0, 33.45), a, b, c, d); draw(on(flat(x, 0, 33.45), 0, 0)); };
  for (const x of [-29, 29]) tray(x, 14, (put) => {
    m.use(C.slate); rect(m, put, -12.4, -10.6, 12.4, 10.6, 0.02); m.use(C.black); stud(m, on(put, 0, 1), 8.2, 1.1, 20); m.use(C.labSteel); stud(m, on(put, 0, 1, 1.1), 5, 0.2, 14); m.use(C.leadBlue); stud(m, on(put, 0, 1, 1.3), 1.8, 0.05, 8);
    m.use('screen'); rect(m, put, -4, 9.2, 4, 10.4, 0.3); m.use(C.black); rect(m, put, 10.4, -7, 11, 6, 0.4); m.use(STEEL); rect(m, put, 9.8, -1, 11.6, 0.6, 0.9);
    m.use(C.leadGreen); stud(m, on(put, -9.6, -8.4), 1.3, 0.6, 8); m.use(C.leadYellow); stud(m, on(put, -9.6, -5), 1.1, 0.6, 8);
  });
  tray(0, 12, (put) => {
    m.use(C.black); rect(m, put, -10.6, -10.6, 10.6, 10.6, 0.02); m.use(C.labSteel); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) stud(m, on(put, -7.5 + i * 5, 8.6 - j * 3), 0.8, 1, 6);
    m.use(STEEL); for (let i = 0; i < 4; i++) rect(m, on(put, -7.5 + i * 5, -5.4 + r() * 3), -0.9, -0.5, 0.9, 0.5, 0.8); m.use(C.leadGreen); rect(m, put, -0.4, -4, 0.4, 4, 0.06); m.use(STEEL); rect(m, put, -1, -9.6, 1, -8, 0.8);
  });
  pose(m, [43, 6, 29], -0.5, () => { m.use(C.black); m.sweep([[-3, 0, 1], [-3.4, 0, 5], [0, 0, 8], [3.4, 0, 5], [3, 0, 1]], 0.45, 5); for (const s of [-3, 3]) { m.turn([s, 0, 1.6], [[0, -0.8], [1.6, -0.8], [1.6, 0.8], [0, 0.8]], 9, 0); } }); // headphones
  m.use(C.black); for (const x of [-20, 4, 22]) m.sweep([[x, 12, 31], [x + 1, 16, 28], [x + 2, 17, 14], [x + 4, 16, 0.6], [x + 12, 20, 0.6]], 0.4, 4);
}

// Screen on its stand. Its back towards +y.
function projscreen(m) {
  m.use(C.black); rect(m, front(0, -0.4, 0), -46, 26, 46, 98); rect(m, rear(0, 0.4, 0), -46, 26, 46, 98); m.use(C.joinery); rect(m, front(0, -0.5, 0), -43.6, 29, 43.6, 95.6);
  box(m, 'casing', [-47, -1.6, 97.6], [47, 1.6, 100.6], []); box(m, 'casing', [-47, -1.2, 24.4], [47, 1.2, 26.6], []);
  m.use(C.casing); rod(m, [0, 1.8, 4], [0, 1.8, 99], 0.8); for (const a of [0.5, 2.6, 4.7]) rod(m, [0, 1.8, 12], [Math.cos(a) * 20, 1.8 + Math.sin(a) * 16, 0.6], 0.6);
}

// Video projector on its case. look: '' or 'table'.
function projector(m, r) {
  flightcase(m, r, '34x26x24 roues'); const z = 29.3;
  box(m, 'labFrame', [-11, -9, z + 1], [11, 9, z + 9], [], 0.8); m.use(C.black); m.turn([-4.5, -12, z + 5], [[0, 0.4], [2.6, 0], [3, 3]], 12, 1); m.use(C.glazing); fan(m, ring(8, (a) => [-4.5 + Math.cos(a) * 2.4, -12.05, z + 5 + Math.sin(a) * 2.4]));
  m.use(C.black); for (let i = 0; i < 6; i++) { rect(m, side(11, 0, z + 2.4 + i, 1), -6, 0, 6, 0.45, 0.05); rect(m, front(5, -9, z + 2.4 + i), -3.6, 0, 3.6, 0.45, 0.05); }
  m.use(C.leadGreen); rect(m, flat(8, -6, z + 9.05), -0.5, -0.5, 0.5, 0.5); m.use(C.leadBlue); m.sweep([[6, 9, z + 4], [6, 13, z + 2], [8, 15, 12], [10, 17, 0.6], [24, 15, 0.6]], 0.4, 4);
}

// Amplifier for a guitar. look: its cloth.
function amp(m, r, look) {
  box(m, 'casing', [-13, -6.5, 1], [13, 6.5, 25], ['-z'], 0.6); m.use(C[look]); rect(m, front(0, -6.5, 11), -11.6, -8.6, 11.6, 8.4, 0.08);
  m.use(C.aluminium); rect(m, front(0, -6.5, 21.8), -11.8, -1.5, 11.8, 1.5, 0.08); m.use(C.black); for (let i = 0; i < 7; i++) stud(m, on(front(0, -6.5, 21.8), -9.6 + i * 2.6, 0), 0.65, 0.8, 7); m.use(C.leadRed); rect(m, on(front(0, -6.5, 21.8), 10, 0), -0.5, -0.5, 0.5, 0.5, 0.2);
  m.use(C.black); bar(m, [-4, -1, 25], [4, 1, 26.4], 0, 0.4); lead(m, r, 'black', [-9, -7, 21], [-20 - r() * 6, -18, 0.6], { out: [0, -1, -0.5], end: [0, 0, 1], plug: 0, thick: 0.4, sag: 9 });
}

// Drums, seen from the public at the front; who plays sits at the back.
function drumkit(m) {
  const drum = (c, R, h, axis, shell = 'drumred') => { m.use(C[shell]); m.turn(c, [[R, 0], [R, h]], 20, axis); m.use(C.paper); const p = (a, k) => (axis === 2 ? [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, c[2] + k] : [c[0] + Math.cos(a) * R, c[1] + k, c[2] - Math.sin(a) * R]), n = m.coarse ? 12 : 20; fan(m, ring(n, (a) => p(a, axis === 2 ? h : 0)).slice()[axis === 2 ? 'slice' : 'reverse']()); m.use(STEEL); for (const k of [0.4, h - 0.4]) m.turn(axis === 2 ? [c[0], c[1], c[2] + k] : [c[0], c[1] + k, c[2]], [[R + 0.05, -0.6], [R + 0.45, -0.5], [R + 0.45, 0.5], [R + 0.05, 0.6]], 20, axis); };
  drum([0, -9, 11], 11, 16, 1); m.use(C.black); rect(m, on(front(0, -9.1, 11), 0, 0), -5, -1.2, 5, 1.2, 0.1); m.use(STEEL); for (const s of [-1, 1]) rod(m, [s * 9, -6, 6], [s * 13, -9, 0.3], 0.4);
  pose(m, [-7, 0, 23], 0, () => drum([0, 0, 0], 5.6, 8, 2), 0.25); pose(m, [7, 0, 23], 0, () => drum([0, 0, 0], 6, 8.6, 2), 0.25); m.use(STEEL); rod(m, [0, -1, 21], [0, 0, 30], 0.6);
  drum([20, 9, 7], 7.6, 14, 2); for (const a of [0.4, 2.5, 4.6]) { m.use(STEEL); rod(m, [20 + Math.cos(a) * 7.9, 9 + Math.sin(a) * 7.9, 0], [20 + Math.cos(a) * 7.9, 9 + Math.sin(a) * 7.9, 14], 0.35); }
  drum([-14, 13, 21], 7, 5.4, 2, 'aluminium'); m.use(STEEL); rod(m, [-14, 13, 5], [-14, 13, 21], 0.5); for (const a of [0.2, 2.3, 4.4]) rod(m, [-14, 13, 6], [-14 + Math.cos(a) * 8, 13 + Math.sin(a) * 8, 0.3], 0.35);
  for (const [x, y, z, R, tip] of [[-22, 0, 41, 9, 0.25], [21, -3, 44, 10, 0.3], [-25, 14, 33, 7, 0], [-25, 14, 34, 7, 0]]) { m.use(C.cymbal); pose(m, [x, y, z], 0, () => { const n = m.coarse ? 12 : 22; m.turn([0, 0, 0], [[R, 0], [1.8, 0.7], [1.2, 1.6], [0, 1.8]], n); fan(m, ring(n, (a) => [Math.cos(a) * R, -Math.sin(a) * R, -0.05])); }, tip); if (z === 34) continue; m.use(STEEL); rod(m, [x, y, 9], [x, y, z + 2], 0.4); for (const a of [0.9, 3, 5.1]) rod(m, [x, y, 12], [x + Math.cos(a) * 9, y + Math.sin(a) * 9, 0.3], 0.35); }
  m.use(C.casing); m.turn([0, 26, 16], [[6.4, 0], [6.8, 1.5], [6.4, 3.4], [0, 3.8]], 14); m.use(STEEL); rod(m, [0, 26, 5], [0, 26, 16], 0.7); for (const a of [0.5, 2.6, 4.7]) rod(m, [0, 26, 7], [Math.cos(a) * 8, 26 + Math.sin(a) * 8, 0.3], 0.4);
}

// Keyboard on its crossed stand; who plays is at the front.
function keyboard(m) {
  m.use(DARK); for (const y of [-3.5, 4]) { rod(m, [-13, y, 0.6], [12, y, 29], 0.8); rod(m, [13, y, 0.6], [-12, y, 29], 0.8); } for (const x of [-13, 13]) rod(m, [x, -8, 0.6], [x, 8, 0.6], 0.7);
  box(m, 'casing', [-26, -6, 29], [26, 6, 32.4], [], 0.6); const put = flat(0, 0, 32.4); m.use(C.paper); rect(m, put, -24, -5.4, 24, 0.4, 0.05); m.use(C.black);
  for (let i = 0; i < 35; i++) if (![2, 6].includes(i % 7)) rect(m, put, -23 + i * 1.37, -2, -22.2 + i * 1.37, 0.4, 0.4); m.use('screen'); rect(m, put, -4, 2, 4, 4.4, 0.06); m.use(C.labSteel); for (let i = 0; i < 6; i++) rect(m, put, 8 + i * 2.2, 2.4, 9.4 + i * 2.2, 3.4, 0.2);
}

// Microphone on its stand, with its lead.
function micstand(m, r) {
  m.use(DARK); m.turn([0, 0, 0], [[5, 0], [5, 0.8], [0.8, 1.6]], 12); rod(m, [0, 0, 1], [0, 0, 50], 0.45); rod(m, [2, 5, 47], [-1, -10, 57], 0.35); m.use(C.casing); rod(m, [-1, -10, 57], [-1.6, -14, 58.4], 0.7); m.use(C.labSteel); m.turn([-1.8, -15, 58.6], [[0, -1.4], [1.1, -0.8], [1.2, 0.5], [0, 1.3]], 8);
  lead(m, r, 'black', [-1, -10, 57], [10, 8, 0.6], { out: [0, 1, -1], end: [0, 0, 1], plug: 0, thick: 0.32, sag: 16 });
}

// Desk of the radio: a console, two arms with their microphone, screens, headphones, a red lamp when it is on the air.
function radiodesk(m, r) {
  for (const [x0, y0, x1, y1] of [[-50, -14, 50, 14]]) box(m, 'laminate', [x0, y0, 27.4], [x1, y1, 29], [], 0.3); for (const x of [-46, 46]) box(m, DARK, [x - 1, -12, 0], [x + 1, 12, 27.4], ['-z', '+z']); box(m, DARK, [-45, 11, 8], [45, 12, 27.4], []);
  pose(m, [0, 1, 29], 0, () => { box(m, 'casing', [-19, -10, 0], [19, 9, 3], ['-z']); const put = flat(0, -0.5, 3.1); m.use(C.slate); rect(m, put, -18.4, -9, 18.4, 9); m.use(C.labSteel); for (let i = 0; i < 12; i++) { rect(m, on(put, -16.2 + i * 2.9, -6 + r() * 5), -0.7, -0.9, 0.7, 0.9, 0.7); for (const v of [2.2, 4.6, 7]) { m.use(C[['leadRed', 'labSteel', 'leadBlue'][(i + v | 0) % 3]]); stud(m, on(put, -16.2 + i * 2.9, v), 0.6, 0.7, 6); } m.use(C.labSteel); } m.use('screen'); rect(m, put, 14, 7.4, 18, 8.6, 0.1); });
  for (const [x, a] of [[-34, 0.25], [33, -0.3]]) pose(m, [x, 7, 29], a, () => { box(m, 'casing', [-9, -1, 4], [9, 1, 17], [], 0.3); m.use('screen'); rect(m, front(0, -1, 10.6), -8.2, -5.6, 8.2, 5.6, 0.05); m.use(C.casing); rod(m, [0, 0, 0.5], [0, 0, 5], 1); rect(m, flat(0, 0, 0.3), -4, -3, 4, 3); });
  for (const s of [-1, 1]) { m.use(DARK); m.sweep([[s * 44, 11, 29], [s * 44, 11, 46], [s * 27, 0, 55], [s * 22, -8, 46]], 0.5, 6); m.use(C.casing); m.turn([s * 21.6, -9, 41], [[0, 0], [1.5, 0.4], [1.6, 3], [1.1, 5.2], [0, 5.4]], 10); m.use(C.leadRed); m.turn([s * 21.6, -9, 40.4], [[0, 0], [1.9, 0.7], [1.9, 2.4], [0, 2.9]], 10); }
  for (const x of [-10, 24]) { m.use(C.black); m.sweep([[x - 3, -12, 29.8], [x - 3.4, -12, 33], [x, -12, 35.6], [x + 3.4, -12, 33], [x + 3, -12, 29.8]], 0.45, 5); for (const s of [-3, 3]) m.turn([x + s, -12, 30.6], [[0, -0.8], [1.6, -0.8], [1.6, 0.8], [0, 0.8]], 8, 0); }
  m.use(C.paper); for (let i = 0; i < 5; i++) rect(m, flat(-26 + i * 13 + r() * 4, -9 + r() * 4, 29.05 + i * 0.02, (r() - 0.5) * 0.8), -4, -5.5, 4, 5.5); cup(m, 44, -6, 29, 0.6);
  box(m, 'casing', [-5, 10, 29], [5, 13, 33.6], ['-z']); m.use(C.leadRed); rect(m, front(0, 10, 31.3), -4.4, -1.8, 4.4, 1.8, 0.05); m.use(C.paper); for (let i = 0; i < 5; i++) rect(m, on(front(0, 10, 31.3), -3 + i * 1.5, 0), -0.4, -0.8, 0.4, 0.8, 0.1);
}

// Foam that deadens the sound, on the wall. look: how many squares across and up.
function foam(m, r, look) {
  const [n, k] = look.split('x').map(Number), s = 15.6, put = front(0, 0, 0);
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const on1 = on(put, (i - (n - 1) / 2) * s, (j + 0.5) * s); m.use(C[(i + j) % 2 ? 'slate' : 'foamdark']); const step = m.coarse > 1 ? 1 : m.coarse ? 3 : 5, t = 15.2 / step; if (step === 1) { rect(m, on1, -7.6, -7.6, 7.6, 7.6, 1.4); continue; }
    for (let q = 0; q < step; q++) { const a = -7.6 + q * t, up = (i + j) % 2, p = (x, y, o) => on1(up ? [x, y, o] : [y, -x, o]); quad(m, p(a, -7.6, 0.4), p(a + t / 2, -7.6, 2), p(a + t / 2, 7.6, 2), p(a, 7.6, 0.4)); quad(m, p(a + t / 2, -7.6, 2), p(a + t, -7.6, 0.4), p(a + t, 7.6, 0.4), p(a + t / 2, 7.6, 2)); } }
}

// ---------- The toilets ----------

// Cubicle against the wall, between its two partitions. look: 'ferme', 'entrouvert', 'ouvert'.
function cubicle(m, r, look) {
  const W = 31, D = 32, h = 78;
  for (const s of [-1, 1]) { box(m, 'partition', [s * W - 0.6, -D, 6], [s * W + 0.6, D, h], []); m.use(STEEL); rod(m, [s * W, -D + 1, 0], [s * W, -D + 1, 6], 0.7); }
  for (const s of [-1, 1]) box(m, 'partition', [s > 0 ? 13 : -W, -D - 0.6, 6], [s > 0 ? W : -13, -D + 0.6, h], []); box(m, 'aluminium', [-W, -D - 0.9, h], [W, -D + 0.9, h + 1.4], []);
  pose(m, [-13, -D, 0], { ferme: 0, entrouvert: 0.32, ouvert: 1.15 }[look], () => { box(m, 'partdoor', [0, -0.5, 6.4], [26, 0.5, h - 0.6], []); m.use(STEEL); stud(m, front(23, -0.5, 40), 1.2, 1, 8); if (look === 'ferme') { m.use(C.leadRed); rect(m, front(23, -0.5, 43.4), -0.9, -0.5, 0.9, 0.5, 0.06); } });
  if (look === 'ferme' && m.coarse) return;
  m.use(C.paintWhite); m.turn([0, 12, 0], [[4.6, 0], [4.2, 5], [6.8, 12.4], [7.4, 14.6], [6, 15], [4.4, 10]], 14); box(m, 'paintWhite', [-8, 20, 14], [8, 27, 29], ['-z'], 1); m.use(C.casing); m.turn([0, 12, 14.8], [[7.7, 0], [7.8, 0.7], [5, 0.8], [4.8, 0]], 14);
  m.use(STEEL); rect(m, flat(0, 23.5, 29.05), -1.4, -1.4, 1.4, 1.4); m.use(C.paper); m.turn([W - 5, 6, 26], [[0, -2.2], [2.4, -2.2], [2.4, 2.2], [0, 2.2]], 10, 1);
}

// Urinals between their screens, on the wall. look: how many.
function urinals(m, r, look) {
  const n = +look, s = 27;
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * s; m.use(C.paintWhite); m.sheet((u, v) => { const a = u * Math.PI, k = [0.55, 1, 0.92, 0.75, 0.6][Math.min(4, v * 4 | 0)]; return [x + Math.cos(a) * 7.4 * k, -1 - Math.sin(a) * 11 * k * (v < 0.5 ? 1 : 0.55), 20 + v * 24]; }, 10, 5, { both: true }); m.use(C.casing); fan(m, ring(8, (a) => [x + Math.cos(a) * 5, -5 + Math.sin(a) * 3.4, 26])); m.use(STEEL); rod(m, [x, -1.4, 44], [x, -1.4, 56], 0.5); stud(m, front(x, -1.6, 56), 1.4, 1, 8); }
  for (let i = 0; i <= n; i++) box(m, 'partition', [(i - n / 2) * s - 0.5, -17, 22], [(i - n / 2) * s + 0.5, 0, 56], ['+y']);
}

// Row of washbasins under their mirror, paper and soap. look: how many.
function basins(m, r, look) {
  const n = +look, s = 32, W = (n * s) / 2;
  box(m, 'partdoor', [-W, -20, 28], [W, 0, 33], ['+y'], 0.5); box(m, 'partition', [-W, -19, 12], [W, -18, 28], ['+z']);
  m.use(C.mirror); rect(m, front(0, -0.6, 0), -W + 3, 42, W - 3, 74); m.use(C.aluminium); for (const z of [41, 74]) rect(m, front(0, -0.6, z), -W + 2, 0, W - 2, 1, 0.3);
  for (let i = 0; i < n; i++) { const x = -W + s * (i + 0.5); m.use(C.paintWhite); m.turn([x, -10.5, 33], [[8.6, 0], [8.4, 0.8], [7.4, 0.6], [5.6, -2], [0, -2.6]], 14); m.use(STEEL); m.sweep([[x, -2, 33], [x, -2, 38.4], [x, -5, 39.4], [x, -8, 38]], 0.65, 7); rod(m, [x, -2, 38.6], [x, 0.4, 41], 0.4); }
  for (const x of [-W + s, W - s]) { box(m, 'paper', [x - 2, -4.6, 44], [x + 2, -0.8, 51], [], 0.5); m.use(C.leadBlue); rect(m, front(x, -4.6, 47), -0.8, -1.6, 0.8, 1.6, 0.06); }
  m.use(C.water); for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * W * 1.8, k = 1 + r() * 1.6; fan(m, ring(6, (a) => [x + Math.cos(a) * k, -17.6 + r() * 0.2 + Math.sin(a) * k * 0.5, 33.05])); }
}

// Hand dryer.
function dryer(m) { box(m, 'paintWhite', [-6, -7, 0], [6, 0, 11], ['+y'], 1.6); m.use(C.casing); rect(m, front(0, -7, 5), -1.4, -1.4, 1.4, 1.4, 0.06); m.use(STEEL); m.turn([0, -4, -2], [[1.8, 0], [1.8, 2.2]], 10); }
// Extinguisher on its hook under a red box with a pane to break.
function fireset(m) { m.use(RED); m.turn([0, -4, -16], [[0, 0], [3, 0.4], [3.1, 14], [2, 17], [0.9, 18]], 12); m.use(C.black); rod(m, [0, -4, 2], [2.6, -5, 4], 0.7); m.sweep([[0, -4, 3], [-3.6, -5, 1], [-3.8, -5, -9]], 0.5, 5); box(m, 'leadRed', [-3, -2, 16], [3, 0, 22], ['+y'], 0.4); m.use(C.paper); rect(m, front(0, -2, 19), -1.8, -1.8, 1.8, 1.8, 0.06); }

export default {
  coopebar: { name: 'Bar de la coopé', on: 'floor', looks: [''], draw: coopebar },
  glassshelf: { name: 'Étagères à verres', on: 'hung', looks: [''], draw: glassshelf },
  keg: { name: 'Fût', on: 'floor', looks: ['', 'branche', 'deux', 'couche'], draw: keg },
  bottlecrate: { name: 'Casiers de bouteilles', on: 'floor', looks: ['3 leadRed', '4 leadYellow', '2 machineGreen', '1 leadRed', '7 leadRed', '7 leadYellow'], draw: bottlecrate },
  lowseat: { name: 'Banquette basse', on: 'wall', looks: ['86', '108', '72'], draw: lowseat },
  lowtable: { name: 'Table basse de la coopé', on: 'floor', looks: [''], draw: lowtable },
  flyers: { name: 'Affichettes', on: 'hung', looks: ['60x44', '90x40', '40x60'], draw: flyers },
  pennants: { name: 'Fanions', on: 'hung', looks: ['210', '140'], draw: pennants },
  pouf: { name: 'Pouf', on: 'floor', looks: ['lounge', 'lounge2', 'fabricGreen'], draw: pouf },
  barstool: { name: 'Tabouret de bar', on: 'floor', looks: [''], draw: barstool },
  trophies: { name: 'Coupes des habitués', on: 'hung', looks: [''], draw: trophies },
  coats: { name: 'Portemanteau', on: 'hung', looks: [''], draw: coats },
  hifi: { name: 'Chaîne du bar', on: 'hung', looks: [''], draw: hifi },
  coopecap: { name: 'Enseigne de la coopé', on: 'hung', looks: ['30', '18'], draw: coopecap },
  rack: { name: 'Rayonnage de réserve', on: 'wall', looks: [''], draw: rack },
  gas: { name: 'Bouteille de gaz', on: 'wall', looks: [''], draw: gas },
  stage: { name: 'Praticable', on: 'floor', looks: ['16', '24', '12'], draw: stage },
  barrier: { name: 'Barrière', on: 'floor', looks: [''], draw: barrier },
  flightcase: { name: 'Caisse de matériel', on: 'floor', looks: ['46x24x30 roues', '24x24x36 roues', '60x20x16', '34x26x24 roues'], draw: flightcase },
  speaker: { name: 'Enceinte', on: 'floor', looks: ['pile', 'retour'], draw: speaker },
  lightrig: { name: 'Pont de lumières et boule à facettes', on: 'floor', looks: [''], draw: lightrig },
  airvent: { name: 'Bouche d’air', on: 'ceiling', looks: [''], draw: airvent },
  sconce: { name: 'Applique', on: 'hung', looks: [''], draw: sconce },
  cables: { name: 'Câbles', on: 'floor', looks: [''], draw: cables },
  distro: { name: 'Armoire de courant', on: 'floor', looks: [''], draw: distro },
  foldtable: { name: 'Tables pliantes', on: 'wall', looks: ['mur', 'pile', 'chariot'], draw: foldtable },
  chairpile: { name: 'Chaises empilées', on: 'floor', looks: ['6 shellOrange', '7 shellBlue', '4 grey', '5 shellOrange'], draw: chairpile },
  balloons: { name: 'Ballons', on: 'hung', looks: [''], draw: balloons },
  drape: { name: 'Table nappée de noir', on: 'floor', looks: ['bar', 'nue'], draw: drape },
  djdecks: { name: 'Platines', on: 'floor', looks: [''], draw: djdecks },
  projscreen: { name: 'Écran sur pied', on: 'floor', looks: [''], draw: projscreen },
  projector: { name: 'Vidéoprojecteur', on: 'floor', looks: [''], draw: projector },
  amp: { name: 'Ampli', on: 'floor', looks: ['machineGrey', 'foamdark', 'lounge2'], draw: amp },
  drumkit: { name: 'Batterie', on: 'floor', looks: [''], draw: drumkit },
  keyboard: { name: 'Clavier', on: 'floor', looks: [''], draw: keyboard },
  micstand: { name: 'Pied de micro', on: 'floor', looks: [''], draw: micstand },
  radiodesk: { name: 'Bureau de la radio', on: 'floor', looks: [''], draw: radiodesk },
  foam: { name: 'Mousse acoustique', on: 'hung', looks: ['4x3', '6x3', '3x3', '5x2'], draw: foam },
  cubicle: { name: 'Cabine de toilettes', on: 'wall', looks: ['ferme', 'entrouvert', 'ouvert'], draw: cubicle },
  urinals: { name: 'Urinoirs', on: 'wall', looks: ['4', '3'], draw: urinals },
  basins: { name: 'Lavabos', on: 'wall', looks: ['4', '3'], draw: basins },
  dryer: { name: 'Sèche-mains', on: 'hung', looks: [''], draw: dryer },
  fireset: { name: 'Extincteur', on: 'hung', looks: [''], draw: fireset },
};
