// Halls and corridors of the school, its gymnasium: display boards, tables of the student clubs, lockers, crates, sports gear.
import { TAU, at, pick } from './shape.js';
import { C, WHITE, DARK, STEEL, RIM } from './colors.js';
import { laptop, books } from './small.js';

const INKS = ['book1', 'book2', 'book3', 'book4', 'book5', 'shellOrange', 'shellBlue', 'terracotta'];
const ball = (R, n = 10) => Array.from({ length: n + 1 }, (_, k) => { const t = (k / n - 0.5) * Math.PI; return [Math.cos(t) * R, Math.sin(t) * R]; });

// Printed sheet pinned flat on the plane y, seen from the side of s (-1: from -y). x, z: its middle.
function print(m, r, x, y, z, w, h, s) {
  const tilt = (r() - 0.5) * 0.06, c = Math.cos(tilt), n = Math.sin(tilt);
  const patch = (color, x0, x1, z0, z1, lift) => { m.use(color); m.sheet((u, v) => { const p = x0 + (x1 - x0) * u, q = z0 + (z1 - z0) * v; return [x - s * (p * c - q * n), y + s * lift, z + p * n + q * c]; }, 1, 1); };
  const W = w / 2, H = h / 2, ink = C[pick(r, INKS)], k = Math.floor(r() * 4), lines = (z0, x0, x1, count) => { for (let i = 0; i < count; i++) patch(C.grey, x0, x1 - r() * (x1 - x0) * 0.35, z0 - i * 1.5, z0 - i * 1.5 + 0.5, 0.1); };
  patch(k === 3 ? ink : C.paper, -W, W, -H, H, 0.05);
  if (k === 0) { patch(ink, -W, W, H * 0.6, H, 0.1); patch(C.paper, -W * 0.8, W * 0.4, H * 0.74, H * 0.86, 0.14); lines(H * 0.4, -W * 0.8, W * 0.8, Math.floor(H * 0.7)); }
  else if (k === 1) { patch(ink, -W * 0.85, W * 0.85, -H * 0.05, H * 0.88, 0.1); m.use(C.paper); m.sheet((u, v) => { const t = u * TAU; return [x - s * Math.cos(t) * v * W * 0.45, y + s * 0.15, z + H * 0.42 + Math.sin(t) * v * W * 0.45]; }, 20, 1); lines(-H * 0.25, -W * 0.8, W * 0.8, Math.max(1, Math.floor(H * 0.4))); }
  else if (k === 2) { patch(C.black, -W * 0.8, W * 0.5, H * 0.74, H * 0.86, 0.1); const b = C[pick(r, INKS)]; for (let i = 0; i < 5; i++) patch(i % 2 ? ink : b, -W * 0.75 + i * W * 0.3, -W * 0.55 + i * W * 0.3, -H * 0.1, H * (0.05 + r() * 0.5), 0.1); lines(-H * 0.3, -W * 0.8, W * 0.8, Math.max(1, Math.floor(H * 0.36))); }
  else { patch(C.paper, -W * 0.75, W * 0.75, H * 0.35, H * 0.6, 0.1); patch(C.paper, -W * 0.75, W * 0.2, H * 0.12, H * 0.25, 0.1); patch(C.cheese, -W * 0.75, W * 0.75, -H * 0.75, -H * 0.05, 0.1); patch(ink, -W * 0.5, W * 0.5, -H * 0.6, -H * 0.2, 0.14); }
  m.use(C[pick(r, ['paintRed', 'paintBlue', 'shellGreen', 'black'])]);
  for (const d of [-1, 1]) m.block([x + d * W * 0.85 - 0.3, y + (s < 0 ? -0.6 : 0), z + H - 0.9], [x + d * W * 0.85 + 0.3, y + (s < 0 ? 0 : 0.6), z + H - 0.3], 0.2, { fine: 1 });
}

// Display board on two feet, papers on both sides. look: width x height of the board, height of its lower edge, then its
// cloth, or "cadre" when the map itself draws what is on the board.
function board(m, r, look = '70x69x28 fabricBlue') {
  const [size, cloth] = look.split(' '), [w, h, z] = size.split('x').map(Number), W = w / 2, bare = cloth === 'cadre', d = bare ? 1.9 : 1.1;
  m.use(STEEL);
  for (const s of [-1, 1]) {
    m.block([s * (W + 0.6) - 1, -d - 0.5, z - 1], [s * (W + 0.6) + 1, d + 0.5, z + h + 1], 0.4, { fine: 1 });
    m.tube([[s * (W - 6), 0, 2], [s * (W - 6), 0, z]], 1, 10);
    m.tube([[s * (W - 6), -17, 0.9], [s * (W - 6), -13, 2.2], [s * (W - 6), 13, 2.2], [s * (W - 6), 17, 0.9]], 0.9, 8, 3);
    m.block([-W, -d - 0.5, s > 0 ? z + h - 0.6 : z - 1.2], [W, d + 0.5, s > 0 ? z + h + 1.2 : z + 0.6], 0.4, { fine: 1 });
  }
  m.use(C.black); for (const s of [-1, 1]) for (const y of [-17, 17]) m.turn([s * (W - 6), y, 0], [[0.9, 0], [1.2, 0.4], [1.2, 1.4], [0, 2]], 10);
  if (bare) return;
  m.use(cloth); m.block([-W, -d, z], [W, d, z + h], 0.1, { fine: 1 });
  for (const s of [-1, 1]) {
    const n = Math.max(2, Math.round(w / 24)), rows = Math.round(h / 33), sx = (w - 5) / n, sz = (h - 5) / rows;
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      if (r() < 0.14) continue;
      const big = r() < 0.6, pw = Math.min(sx - 2, big ? 19 : 12), ph = Math.min(sz - 2, big ? 27 : 16);
      print(m, r, -W + 2.5 + (i + 0.5) * sx + (r() - 0.5) * 2, s * d, z + 2.5 + (j + 0.5) * sz + (r() - 0.5) * 2, pw, ph, s);
    }
  }
}

// Papers pinned side by side on a wall at +y. look: width x height.
function notices(m, r, look = '172x44') {
  const [size, cork] = look.split(' '), [w, h] = size.split('x').map(Number), W = w / 2;
  m.use(cork ? C.card : 'fabricGreen'); m.block([-W, -0.4, 0], [W, 0, h], 0);
  for (let x = -W + 4; x < W - 14;) { const pw = 13 + r() * 14, ph = Math.min(h - 6, pw * (0.95 + r() * 0.5)); if (x + pw > W - 2) break; print(m, r, x + pw / 2, -0.4, h / 2 + (r() - 0.5) * (h - ph - 5), pw, ph, -1); x += pw + 2.5 + r() * 5; }
}

// What the clubs show on their tables.
function robot(m, r, x, y, z, a) {
  const put = at(x, y, a), box = (c, p, q, k, o = {}) => { m.use(c); m.block([p[0], p[1], z + p[2]], [q[0], q[1], z + q[2]], k, { fine: 1, bend: put, ...o }); };
  box(C.paintBlue, [-6, -4.5, 2], [6, 4.5, 5.5], 0.6); box(C.shellGreen, [-5, -4, 5.6], [5, 4, 6], 0.1);
  for (const [px, py] of [[-4, -5.4], [4, -5.4], [-4, 5.4], [4, 5.4]]) { m.use(C.black); m.turn(put([px, py - 0.9, z + 2.1]), [[0, 0], [2.1, 0], [2.1, 1.8], [0, 1.8]], 18, 1); m.use(C.cheese); m.turn(put([px, py - 1, z + 2.1]), [[0, 0], [1.1, 0], [1.1, 2], [0, 2]], 12, 1); }
  m.use(STEEL); m.tube([put([0, 0, z + 6]), put([0, 0, z + 11]), put([5, 0, z + 14])], 0.45, 7, 0.8);
  box(C.shellOrange, [4, -2.2, 12.6], [8, 2.2, 15.6], 0.5); m.use(C.black); for (const s of [-1.1, 1.1]) m.turn(put([6, s * 1.4 - 0.4, z + 15.8]), ball(0.9, 6), 10);
  for (const [i, c] of ['paintRed', 'cheese', 'black', 'paintBlue'].entries()) { m.use(C[c]); m.tube([put([-4 + i, -2, z + 6]), put([-3 + i, 0, z + 8.6 + i * 0.3]), put([-1.5 + i, 2, z + 6])], 0.13, 5, 1.6); }
}
function scope(m, x, y, z, a) {
  const put = at(x, y, a), box = (c, p, q, k) => { m.use(c); m.block([p[0], p[1], z + p[2]], [q[0], q[1], z + q[2]], k, { fine: 1, bend: put }); };
  box(C.paper, [-8, -5, 0.6], [8, 6, 10.6], 0.8); box(C.grey, [-7.6, -5.4, 1], [7.6, -4.8, 10.2], 0.3); box(C.black, [-7, -5.6, 2.6], [2, -5.2, 9.6], 0.2);
  m.use(C.shellGreen); m.tube(Array.from({ length: 34 }, (_, i) => put([-6.6 + i * 0.25, -5.72, z + 6.1 + Math.sin(i * 0.75) * 2.3])), 0.11, 4, 0.05);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { m.use(C[j ? 'black' : 'paintBlue']); m.turn(put([3.4 + i * 1.6, -5.3, z + 8.8 - j * 2]), [[0, -0.7], [0.5, -0.7], [0.6, 0]], 10, 1); }
  for (const p of [3.8, 6]) { m.use(STEEL); m.turn(put([p, -5.3, z + 2.3]), [[0, -1], [0.45, -1], [0.45, 0]], 9, 1); m.use(C.black); m.tube([put([p, -6.2, z + 2.3]), put([p + 0.4, -9, z + 0.6]), put([p - 6, -11, z + 0.3]), put([p - 11, -8, z + 0.3])], 0.16, 5, 2); }
}
function cupOf(m, x, y, z, k) {
  m.use(C.black); m.block([x - 2.2 * k, y - 2.2 * k, z], [x + 2.2 * k, y + 2.2 * k, z + 2.6 * k], 0.2, { fine: 1 });
  m.use(C.book4); m.turn([x, y, z + 2.6 * k], [[1.5, 0], [0.5, 1], [0.45, 2.6], [1.8, 4], [2.7, 6.5], [3, 9.2], [2.8, 9.2], [2.4, 6.6], [0, 4.6]].map(([a, b]) => [a * k, b * k]), 20);
  for (const s of [-1, 1]) m.tube([[2.8, 11], [4.6, 10.8], [4.4, 8.2], [2.2, 7]].map(([a, b]) => [x + s * a * k, y, z + b * k]), 0.28 * k, 6, 1);
}

// Table of a student club, 70 x 35 x 35. look: what it shows.
function stall(m, r, look = 'robot') {
  m.use('oak'); m.block([-35, -17.5, 33.4], [35, 17.5, 35], 0.45);
  m.use(C.black);
  for (const s of [-1, 1]) m.tube([[s * 29, -14, 0.7], [s * 31, -14, 33], [s * 31, 14, 33], [s * 29, 14, 0.7]], 0.75, 8, 1.6);
  m.tube([[-31, 0, 32.6], [31, 0, 32.6]], 0.7, 8);
  m.raise(35);
  const flyers = (x, y, n = 8) => { const c = C[pick(r, INKS)]; for (let i = 0; i < n; i++) { m.use(i === n - 1 ? c : C.paper); const p = at(x + (r() - 0.5) * 0.7, y + (r() - 0.5) * 0.7, (r() - 0.5) * 0.25); m.block([-2.9, -4.1, i * 0.22], [2.9, 4.1, i * 0.22 + 0.2], 0, { bend: p }); } m.use(C.paper); m.sheet((u, v) => [x - 2 + u * 4, y + 1 + v * 1.4, n * 0.22 + 0.05], 1, 1); };
  if (look === 'robot') { robot(m, r, -8, -2, 0, 0.5); laptop(m, 18, 2, 0, r); flyers(-26, -6); m.use(C.grey); m.block([-30, 4, 0], [-20, 12, 4], 0.4, { fine: 1 }); m.use(C.shellOrange); m.tube([[-25, 6, 4.4], [-18, 2, 0.8]], 0.6, 7); }
  else if (look === 'labo') {
    scope(m, -16, 5, 0, 0.12); m.use(C.shellGreen); m.block([-6, -11, 0], [8, -3, 0.5], 0.1, { fine: 1 });
    for (let i = 0; i < 12; i++) { m.use(C[pick(r, ['black', 'paintRed', 'cheese', 'grey', 'terracotta'])]); const x = -4.6 + (i % 6) * 2.2, y = -9.4 + Math.floor(i / 6) * 3.6; if (i % 3) m.block([x, y, 0.5], [x + 1.2, y + 1.7, 1.1], 0.1, { fine: 1 }); else m.turn([x + 0.6, y + 0.8, 0.5], [[0.6, 0], [0.6, 1.8], [0, 1.8]], 10); }
    m.use(C.cheese); m.block([16, -10, 0], [22, 0, 2], 0.6, { fine: 1 }); m.use(C.black); m.block([16.7, -4, 1.9], [21.3, -1, 2.15], 0.1, { fine: 1 }); m.turn([19, -6.6, 1.9], [[1.3, 0], [1.2, 0.5], [0, 0.5]], 14);
    books(m, r, 22, 32, 13, 0, 11); flyers(27, -7, 5);
  } else if (look === 'coupes') { cupOf(m, -20, 3, 0, 1.25); cupOf(m, -9, 5, 0, 0.95); cupOf(m, 0, 3, 0, 1.1); m.use(C.shellOrange); m.turn([12, 6, 4.7], ball(4.7, 12), 22); m.use(C.black); for (const t of [0, 1]) m.tube(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * TAU; return [12 + (t ? 0 : Math.cos(a) * 4.72), 6 + (t ? Math.cos(a) : 0) * 4.72, 4.7 + Math.sin(a) * 4.72]; }), 0.1, 4, 0.1); flyers(25, -4); flyers(-27, -9); }
  else {
    for (const [x, y] of [[-27, -8], [-18, -7], [-9, -9], [1, -8]]) flyers(x, y, 5 + Math.floor(r() * 7));
    m.raise(-35); for (let i = 0, n = 2 + Math.floor(r() * 4); i < n; i++) { const p = at((r() - 0.5) * 90, -26 - r() * 34, r() * 6.3), up = 0.08 + r() * 0.5; m.use(C[r() < 0.5 ? 'paper' : pick(r, INKS)]); m.sheet((u, v) => p([(u - 0.5) * 5.8, (v - 0.5) * 8.2, 0.06 + up * u * v]), 2, 2); } m.raise(35); // dropped before it
    m.use(C.paper); m.turn([14, -5, 0], [[0, 0], [2.4, 0], [4.8, 2.8], [4.6, 2.8], [2.2, 0.5], [0, 0.5]], 22); for (let i = 0; i < 16; i++) { m.use(C[pick(r, ['paintRed', 'cheese', 'shellGreen', 'shellOrange', 'paintBlue'])]); m.turn([14 + (r() - 0.5) * 5, -5 + (r() - 0.5) * 5, 1.6 + r() * 1.3], ball(0.75, 5), 8); }
    print(m, r, -4, 9, 9, 13, 17, -1); m.use(C.black); m.block([-11, 9.2, 0], [3, 9.8, 18], 0.2, { fine: 1 }); laptop(m, 25, 4, 0, r);
  }
}

// Desk of the lecturer, 68 x 40 x 34: whoever speaks stands at +y.
function lecturer(m, r) {
  m.use(WHITE); m.block([-34, -19, 32.4], [34, 19, 34], 0.4);
  m.use('oak'); m.block([-31, -16, 6], [31, -14.8, 32.4], 0.25, { fine: 1 });
  m.use(C.black); for (const s of [-1, 1]) { m.block([s * 30 - 1, -16, 0.8], [s * 30 + 1, 15, 2.4], 0.4, { fine: 1 }); for (const y of [-13, 11]) m.block([s * 30 - 1, y - 1, 2], [s * 30 + 1, y + 1, 32.4], 0.3, { fine: 1 }); }
  m.raise(34);
  const turned = at(-10, 2, Math.PI), keep = m.vertex; // the laptop faces the lecturer
  m.vertex = function (p, n, uv) { return keep.call(this, turned(p), [-n[0], -n[1], n[2]], uv); };
  laptop(m, 0, 0, 0, r);
  delete m.vertex;
  m.use(C.black); m.turn([12, -8, 0], [[0, 0], [3, 0], [3, 0.8], [0.5, 1.1], [0, 1.1]], 18); m.tube([[12, -8, 1], [12, -7, 9], [12, -2, 13]], 0.25, 6, 3); m.turn([12, -1.6, 13.4], ball(0.9, 6), 10);
  m.use(C.lens); m.turn([23, 0, 0], [[0, 0], [1.4, 0], [1.5, 6], [0.6, 8]], 14); m.use(C.paintBlue); m.turn([23, 0, 8], [[0.7, 0], [0.7, 1], [0, 1]], 10); m.turn([23, 0, 2], [[1.53, 0], [1.53, 2.6]], 14);
  m.use(C.paper); for (let i = 0; i < 3; i++) { const p = at(6 + i * 1.5, 7, 0.1 * i); m.block([-4.1, -5.8, i * 0.1], [4.1, 5.8, i * 0.1 + 0.08], 0, { bend: p }); }
  for (const [i, c] of ['paintRed', 'paintBlue', 'black', 'shellGreen'].entries()) { m.use(C[c]); m.tube([[-28 + i * 1.6, -9, 0.45], [-28 + i * 1.6, -4, 0.45]], 0.42, 7); }
}

// Table for the speakers on a stage, 60 x 28 x 29: they sit at +y, the audience is at -y.
function podium(m, r) {
  m.use('oak'); m.block([-30, -14, 27], [30, 14, 29], 0.4, { fine: 1 }); m.block([-28, -11.6, 9], [28, -10.8, 27], 0.2, { fine: 1 });
  m.use(C.black); for (const s of [-1, 1]) { m.tube([[s * 26, -11, 0.6], [s * 26, 11, 0.6]], 0.7, 8); for (const y of [-9, 9]) m.tube([[s * 26, y, 0.8], [s * 26, y, 27]], 0.75, 8); }
  m.raise(29);
  m.use(C.lens); m.turn([2, 2, 0], [[0, 0], [2, 0], [2.3, 3], [1.9, 6], [1.1, 8], [1.3, 9.4]], 18); for (const x of [-6, 9]) m.turn([x, 1, 0], [[0, 0], [1.1, 0], [1.35, 4], [1.25, 4], [1, 0.3], [0, 0.3]], 14);
  for (const x of [-17, 18]) {
    m.use(C.paper); for (let i = 0; i < 3; i++) m.block([-4.1, -5.8, i * 0.1], [4.1, 5.8, i * 0.1 + 0.08], 0, { bend: at(x + r() * 2, 5, (r() - 0.5) * 0.3) });
    m.use(C.paintBlue); m.tube([[x + 6, 3, 0.35], [x + 7, 8, 0.35]], 0.3, 6);
    m.use(C.black); m.turn([x + 1, -6, 0], [[0, 0], [2, 0], [2, 0.6], [0.4, 0.9], [0, 0.9]], 16); m.tube([[x + 1, -6, 0.6], [x + 1, -5, 7], [x + 1, -1.5, 10]], 0.2, 6, 3); m.turn([x + 1, -1.2, 10], ball(0.8, 6), 10);
  }
}

// Wooden shipping crate. look: width x depth x height.
function crate(m, r, look = '48x41x48') {
  const [w, d, h] = look.split('x').map(Number), W = w / 2, D = d / 2, n = Math.round(h / 8), s = (h - 5) / n;
  m.use(DARK); m.block([-W + 1.6, -D + 1.6, 3], [W - 1.6, D - 1.6, h - 1.4], 0);
  m.use('oak');
  for (const x of [-W + 5, 0, W - 5]) m.block([x - 2, -D + 0.4, 0], [x + 2, D - 0.4, 3], 0.2, { fine: 1, grain: 1 });
  for (let i = 0; i < n; i++) { const z0 = 3 + i * s + 0.2, z1 = 3 + (i + 1) * s - 0.2; for (const t of [-1, 1]) { m.block([-W + 1, t > 0 ? D - 1.8 : -D + 0.8, z0], [W - 1, t > 0 ? D - 0.8 : -D + 1.8, z1], 0.2, { fine: 1 }); m.block([t > 0 ? W - 1.8 : -W + 0.8, -D + 1, z0], [t > 0 ? W - 0.8 : -W + 1.8, D - 1, z1], 0.2, { fine: 1, grain: 1 }); } }
  const k = Math.round(d / 8); for (let i = 0; i < k; i++) m.block([-W + 0.4, -D + (i * d) / k + 0.2, h - 1.8], [W - 0.4, -D + ((i + 1) * d) / k - 0.2, h - 0.6], 0.2, { fine: 1 });
  for (const x of [-1, 1]) for (const y of [-1, 1]) { m.block([x * W - (x > 0 ? 4 : 0), y * D - (y > 0 ? 0.9 : 0), 2.6], [x * W + (x < 0 ? 4 : 0), y * D + (y < 0 ? 0.9 : 0), h - 0.4], 0.2, { fine: 1, grain: 2 }); m.block([x * W - (x > 0 ? 0.9 : 0), y * D - (y > 0 ? 4 : 0), 2.6], [x * W + (x < 0 ? 0.9 : 0), y * D + (y < 0 ? 4 : 0), h - 0.4], 0.2, { fine: 1, grain: 2 }); }
  m.use(C.paper); m.sheet((u, v) => [-W + 8 + u * 11, -D + 0.72, h * 0.55 + v * 8], 1, 1); m.use(C.black); for (let i = 0; i < 9; i++) m.sheet((u, v) => [-W + 9 + i * 1.05 + u * (0.3 + (i % 3) * 0.2), -D + 0.66, h * 0.55 + 1 + v * 3], 1, 1);
  m.use(C.paintRed); for (const x of [W - 17, W - 11]) { m.sheet((u, v) => [x + (u - 0.5) * 1, -D + 0.7, h * 0.52 + v * 6], 1, 1); m.sheet((u, v) => [x + (u - 0.5) * 3.6 * (1 - v), -D + 0.7, h * 0.52 + 6 + v * 2.6], 1, 1); }
}

// Row of lockers, its back to a wall at +y. look: how many, their colour.
function lockers(m, r, look = '6 shellBlue') {
  const [n, color] = look.split(' '), w = 12, W = (Number(n) * w) / 2;
  m.use(C.black); m.block([-W + 0.5, -7, 0], [W - 0.5, 8, 4], 0); m.use(C.grey); m.block([-W, -7.6, 4], [W, 9, 72], 0.4, { fine: 1 });
  for (let i = 0; i < Number(n); i++) for (const [z0, z1] of [[4.8, 37.6], [38.4, 71.2]]) {
    const x = -W + i * w;
    m.use(C[color]); m.block([x + 0.4, -8.6, z0], [x + w - 0.4, -7.4, z1], 0.3, { fine: 1 });
    m.use(C.black); for (let k = 0; k < 4; k++) m.block([x + 3, -8.68, z1 - 4 - k * 1.3], [x + w - 3, -8.5, z1 - 3.5 - k * 1.3], 0);
    m.use(STEEL); m.block([x + w - 3, -9.3, (z0 + z1) / 2 - 1.6], [x + w - 1.8, -8.4, (z0 + z1) / 2 + 1.6], 0.3, { fine: 1 });
    if (r() < 0.6) { m.use(C.book4); m.block([x + w - 3.3, -9.7, (z0 + z1) / 2 - 3.4], [x + w - 1.5, -9, (z0 + z1) / 2 - 1.8], 0.3, { fine: 1 }); }
    m.use(C.paper); m.sheet((u, v) => [x + 3.6 + u * 4.8, -8.65, z1 - 11 + v * 2], 1, 1);
    if (r() < 0.16) { m.use(C[pick(r, INKS)]); m.turn([x + 4 + r() * 3, -8.62, z0 + 12 + r() * 8], [[0, -0.08], [1.7, -0.06], [1.7, 0]], 16, 1); }
  }
}

// Photocopier.
function copier(m) {
  m.use(C.paper); m.block([-12, -11, 2], [12, 12, 34], 0.9); m.use(C.grey);
  for (let i = 0; i < 4; i++) { m.block([-11, -11.8, 4 + i * 5.6], [11, -10.8, 9 + i * 5.6], 0.4, { fine: 1 }); m.use(C.black); m.block([-4, -12.1, 7.2 + i * 5.6], [4, -11.6, 8.2 + i * 5.6], 0.2, { fine: 1 }); m.use(C.grey); }
  m.use(DARK); m.block([-11.4, -10.6, 27.6], [7, 6, 32.4], 0.2, { fine: 1 }); m.use(C.paper); m.block([-7, -9, 27.7], [2, 3, 28.6], 0, {});
  m.use(C.paper); m.block([-12.6, -11.5, 34], [12.6, 12, 38], 0.8); m.use(C.grey); m.block([-12, -9, 38], [10, 12, 42], 1);
  const lean = ([x, y, z]) => [x, y, z + (y + 13) * 0.3]; m.use(DARK); m.block([-6, -16, 36.4], [10, -10.6, 37.6], 0.4, { bend: lean, fine: 1 }); m.use('screen'); m.sheet((u, v) => lean([-5 + u * 8, -15.2 + v * 3.8, 37.65]), 1, 1); m.use(C.shellGreen); m.turn(lean([7.4, -13.2, 37.6]), [[1, 0], [0.9, 0.3], [0, 0.35]], 12);
  m.use(C.grey); m.block([-23, -7, 24], [-12, 7, 24.8], 0.3, { fine: 1, bend: ([x, y, z]) => [x, y, z - (x + 12) * 0.35] });
  m.use(C.black); for (const x of [-9, 9]) for (const y of [-8, 9]) m.turn([x, y, 0], [[1.3, 0], [1.3, 2], [0, 2]], 10);
}

// Old electric motor of the laboratories, on a plinth, its casing cut open.
function motor(m) {
  m.use(WHITE); m.block([-24, -15, 3], [24, 15, 28], 0.6); m.use(C.black); m.block([-22.6, -13.6, 0], [22.6, 13.6, 3], 0.2, { fine: 1 });
  m.use(C.paintBlack); m.block([-11, -15.2, 14], [11, -14.8, 23], 0.15, { fine: 1 }); m.use(C.book4); m.block([-9, -15.35, 20], [5, -15.1, 21.2], 0); for (let i = 0; i < 3; i++) { m.use(C.paper); m.block([-9, -15.35, 18.2 - i * 1.5], [8 - i * 3, -15.1, 18.7 - i * 1.5], 0); }
  m.raise(28);
  const lie = m.vertex; // turned along y, then laid along x
  const along = (f) => { m.vertex = function (p, n, uv) { return lie.call(this, [p[1], -p[0], p[2]], [n[1], -n[0], n[2]], uv); }; f(); delete m.vertex; };
  m.use(C.shellGreen); for (const s of [-1, 1]) m.block([s * 9 - 3, -9, 0], [s * 9 + 3, 9, 3], 0.4, { fine: 1 });
  along(() => {
    const c = [0, 0, 12];
    m.use(C.shellGreen); m.turn(c, [[4, -15], [8.6, -14], [10, -12], [10, -4]], 34, 1); m.turn(c, [[10, 8], [10, 12], [8.6, 14], [4, 15]], 34, 1);
    for (const y of [-12, -9.5, -7, 9, 11]) m.turn(c, [[10, y], [10.8, y + 0.2], [10.8, y + 0.8], [10, y + 1]], 34, 1);
    m.use(C.book4); m.turn(c, [[0, -4], [8.6, -4], [9.2, -3], [9.2, 7], [8.6, 8], [0, 8]], 34, 1); // the copper windings
    m.use(C.terracotta); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; m.tube([[Math.sin(a) * 9.4, -3.6, 12 + Math.cos(a) * 9.4], [Math.sin(a + 0.12) * 9.6, 2, 12 + Math.cos(a + 0.12) * 9.6], [Math.sin(a + 0.2) * 9.4, 7.6, 12 + Math.cos(a + 0.2) * 9.4]], 0.7, 6, 1); }
    m.use(STEEL); m.turn(c, [[0, -21], [1.5, -21], [1.5, 21], [0, 21]], 16, 1); m.use(RIM); m.turn(c, [[1.5, 16.5], [6, 16.5], [6.4, 17], [6.4, 19.4], [6, 20], [1.5, 20]], 26, 1);
  });
  m.use(C.black); m.block([-4, -6, 21.4], [4, 2, 25], 0.5, { fine: 1 });
}

// ---------- Gymnasium ----------

// Slatted bench. look: length x depth x height.
function gymbench(m, r, look = '137x24x28') {
  const [w, d, h] = look.split('x').map(Number), W = w / 2, D = d / 2, n = 4, s = d / n;
  m.use('oak'); for (let i = 0; i < n; i++) m.block([-W, -D + i * s + 0.4, h - 2], [W, -D + (i + 1) * s - 0.4, h], 0.5, { fine: 1 });
  m.use(STEEL); for (const x of [-W + 10, 0, W - 10]) { m.tube([[x, -D + 1, 0.8], [x, -D + 2, h - 2.8], [x, D - 2, h - 2.8], [x, D - 1, 0.8]], 0.9, 8, 2.4); m.tube([[x, -D + 1.4, 8], [x, D - 1.4, 8]], 0.6, 7); }
  m.tube([[-W + 10, 0, 8], [W - 10, 0, 8]], 0.6, 7);
  const x = (r() - 0.5) * w * 0.7;
  if (r() < 0.75) { m.use(C[pick(r, ['book2', 'black', 'paintRed'])]); m.block([x - 12, -7, h], [x + 12, 6, h + 11], 4, { swell: [1.4, 1, 0.6] }); m.use(C.paper); m.tube([[x - 6, -7.6, h + 6], [x - 6, -4, h + 13.5], [x + 6, -4, h + 13.5], [x + 6, -7.6, h + 6]], 0.5, 6, 3); }
  m.use(C.lens); const b = x + (x < 0 ? 24 : -24); m.turn([b, 0, h], [[0, 0], [1.4, 0], [1.5, 6], [0.7, 7.6]], 14); m.use(C.shellOrange); m.turn([b, 0, h + 7.6], [[0.8, 0], [0.8, 1.2], [0, 1.3]], 10);
  m.use('linen'); m.block([b + 6, -11.7, h], [b + 18, 8, h + 0.7], 0.3, { fine: 1 }); m.block([b + 6, -12.4, h - 9], [b + 18, -11.7, h + 0.4], 0.3, { fine: 1 });
}

// Basketball hoop on the wall: its origin on the wall at +y, at the height of the rim.
function hoop(m) {
  const y = -26;
  m.use(STEEL); for (const s of [-1, 1]) { m.tube([[s * 16, 0, 22], [s * 16, y + 1, 22]], 1.1, 8); m.tube([[s * 16, 0, -4], [s * 16, y + 1, 16]], 0.8, 8); m.block([s * 16 - 2.5, -0.8, -7], [s * 16 + 2.5, 0, 25], 0.2, { fine: 1 }); }
  m.block([-20, y + 1, -2], [20, y + 2, 28], 0.3, { fine: 1 });
  m.use(C.paper); m.block([-36, y - 0.6, -6], [36, y + 1, 36], 0.4, { fine: 1 });
  const line = (c, x0, x1, z0, z1) => { m.use(c); m.sheet((u, v) => [x0 + (x1 - x0) * u, y - 0.68, z0 + (z1 - z0) * v], 1, 1); };
  for (const [x0, x1, z0, z1] of [[-35, 35, -5.2, -3.4], [-35, 35, 33.4, 35.2], [-35, -33.2, -5, 35], [33.2, 35, -5, 35]]) line(C.black, x0, x1, z0, z1);
  for (const [x0, x1, z0, z1] of [[-12, 12, 0, 1.8], [-12, 12, 16.2, 18], [-12, -10.2, 0, 18], [10.2, 12, 0, 18]]) line(C.paintRed, x0, x1, z0, z1);
  m.use(C.shellOrange); m.block([-4, y - 6, -2.4], [4, y - 0.4, 0.2], 0.4, { fine: 1 });
  const c = y - 15, ring = (a) => [Math.cos(a) * 9, c + Math.sin(a) * 9, 0]; m.tube(Array.from({ length: 33 }, (_, i) => ring((i / 32) * TAU)), 0.4, 8, 0.1);
  m.use(C.paper); const N = 12, knot = (i, k) => { const a = ((i + k / 2) / N) * TAU, R = [9, 7.4, 6.1, 5.3, 5.2][k]; return [Math.cos(a) * R, c + Math.sin(a) * R, -k * 4]; };
  for (let i = 0; i < N; i++) for (const s of [0, 1]) m.tube(Array.from({ length: 5 }, (_, k) => knot(s ? i - k : i, k)), 0.14, 4, 0.1);
}

// Wall bars, their back to the wall at +y.
function bars(m, r, look = '36x100') {
  const [w, h] = look.split('x').map(Number), W = w / 2;
  m.use('oak'); for (const x of [-W, W]) m.block([x - 0.9, -5.5, 0], [x + 0.9, 0, h], 0.3, { fine: 1, grain: 2 });
  for (let z = 6; z < h - 6; z += 6) m.tube([[-W, -3.6, z], [W, -3.6, z]], 0.75, 8);
  m.tube([[-W, -5.6, h - 3], [W, -5.6, h - 3]], 0.75, 8);
}

// Rack of balls on wheels.
function balls(m, r) {
  m.use(STEEL); for (const x of [-26, 26]) { m.tube([[x, -9, 3], [x, -9, 40], [x, 9, 40], [x, 9, 3]], 0.7, 8, 2); m.tube([[x, -9, 5], [x, 9, 5]], 0.6, 7); }
  for (const z of [9, 25]) for (const y of [-5, 5]) m.tube([[-26, y, z], [26, y, z]], 0.55, 7); for (const y of [-9, 9]) m.tube([[-26, y, 5], [26, y, 5]], 0.55, 7);
  m.use(C.black); for (const x of [-26, 26]) for (const y of [-9, 9]) m.turn([x, y - 0.7, 1.6], [[0, 0], [1.6, 0], [1.6, 1.4], [0, 1.4]], 12, 1);
  for (const z of [9, 25]) for (let i = 0; i < 5; i++) {
    if (r() < 0.15) continue;
    const c = [-20.5 + i * 10.2, 0, z + 2.4], R = z < 20 ? 4.7 : 4.3, k = z < 20 ? 'terracotta' : pick(r, ['paper', 'cheese', 'paintBlue']);
    m.use(C[k]); m.turn([c[0], c[1], c[2] + 0.3], ball(R, 12), 20);
    m.use(k === 'paper' ? C.grey : C.black); const spin = r() * 3; for (const t of [0, 1]) m.tube(Array.from({ length: 21 }, (_, j) => { const a = (j / 20) * TAU, b = spin + t * 1.57; return [c[0] + Math.cos(a) * Math.cos(b) * R * 1.005, c[1] + Math.cos(a) * Math.sin(b) * R * 1.005, c[2] + 0.3 + Math.sin(a) * R * 1.005]; }), 0.1, 4, 0.05);
  }
}

export default {
  board: { name: 'Panneau d’exposition', on: 'floor', looks: ['70x69x28 fabricBlue', '70x69x28 fabricGrey', '109x64x26 fabricRed', '70x69x28 cadre'], draw: board },
  notices: { name: 'Vitrine d’affichage', on: 'hung', looks: ['172x44', '150x44', '110x44', '150x44 liege'], draw: notices },
  stall: { name: 'Table d’association', on: 'floor', afar: 500, looks: ['robot', 'labo', 'tracts', 'coupes'], draw: stall },
  lecturer: { name: 'Bureau du professeur', on: 'floor', looks: [''], draw: lecturer },
  podium: { name: "Table d'intervenants", on: 'floor', looks: [''], draw: podium },
  motor: { name: 'Moteur électrique ancien', on: 'floor', looks: [''], draw: motor },
  lockers: { name: 'Casiers', on: 'wall', looks: ['6 shellBlue', '6 shellOrange', '4 grey'], draw: lockers },
  copier: { name: 'Photocopieuse', on: 'wall', looks: [''], draw: copier },
  crate: { name: 'Caisse en bois', on: 'floor', looks: ['48x41x48'], draw: crate },
  gymbench: { name: 'Banc de gymnase', on: 'floor', looks: ['137x24x28'], draw: gymbench },
  hoop: { name: 'Panier de basket', on: 'hung', looks: [''], draw: hoop },
  bars: { name: 'Espalier', on: 'hung', looks: ['36x100'], draw: bars },
  balls: { name: 'Chariot de ballons', on: 'floor', afar: 300, looks: [''], draw: balls },
};
