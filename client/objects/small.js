// Small things that other objects carry: what stands on the tables, the desks and the shelves. r is the random draw of the
// object, so that no two tables are laid alike.
import { TAU } from './shape.js';
import { C, STEEL, LEAF, LEAF2 } from './colors.js';

const BOOKS = ['book1', 'book2', 'book3', 'book4', 'book5', 'paper'];

// A row of books standing between x0 and x1, their backs towards the front (-y). against: they stand against a panel,
// which hides their other side.
export function books(m, r, x0, x1, y, z, tall, { against = false } = {}) {
  for (let x = x0; x < x1 - 1;) {
    if (r() < 0.06) { x += 2 + r() * 4; continue; }
    const w = Math.min(x1 - x, 0.8 + r() * 1.5), h = tall * (0.68 + r() * 0.3), d = 5 + r() * 2.5;
    m.use(C[BOOKS[Math.floor(r() * BOOKS.length)]]);
    m.block([x, y - d, z], [x + w - 0.06, y, z + h], 0.18, { fine: 1, hidden: against ? ['-z', '+y'] : ['-z'] });
    x += w;
  }
}

export function cup(m, r, x, y, z) { m.fragile([x, y, z], 1.6, 3.8, 'cup', () => drawCup(m, r, x, y, z)); }
function drawCup(m, r, x, y, z) {
  m.use(C[['paper', 'shellOrange', 'book2', 'book4'][Math.floor(r() * 4)]]);
  m.turn([x, y, z], [[0, 0], [1.35, 0], [1.5, 0.2], [1.6, 3.7], [1.45, 3.75], [1.35, 0.5], [0, 0.4]], 18);
  const a = r() * TAU;
  m.tube([[x + Math.cos(a) * 1.5, y + Math.sin(a) * 1.5, z + 3], [x + Math.cos(a) * 2.7, y + Math.sin(a) * 2.7, z + 2.9], [x + Math.cos(a) * 2.6, y + Math.sin(a) * 2.6, z + 1.1], [x + Math.cos(a) * 1.5, y + Math.sin(a) * 1.5, z + 0.9]], 0.24, 6, 0.8);
}

export function bottle(m, r, x, y, z) {
  const wine = r() < 0.5, k = wine ? 1 : 0.8;
  m.fragile([x, y, z], 1.5 * k, 11.8 * k, wine ? 'wine' : 'beer', () => drawBottle(m, x, y, z, wine, k));
}
function drawBottle(m, x, y, z, wine, k) {
  m.use(C[wine ? 'glassGreen' : 'glassBrown']);
  m.turn([x, y, z], [[0, 0], [1.4, 0], [1.5, 0.3], [1.5, 6.4], [1.2, 7.6], [0.55, 9], [0.5, 11.2], [0.6, 11.3], [0.6, 11.8], [0, 11.8]].map(([a, b]) => [a * k, b * k]), 18);
  m.use(C.paper); m.turn([x, y, z], [[1.53, 2.2], [1.53, 5.4]].map(([a, b]) => [a * k, b * k]), 18);
}

export function pizza(m, r, x, y, z) {
  const a = r() * TAU, c = Math.cos(a), s = Math.sin(a), put = ([p, q, h]) => [x + p * c - q * s, y + p * s + q * c, h];
  m.use(C.card); m.block([-8, -8, z], [8, 8, z + 0.4], 0.15, { fine: 1, bend: put }); m.block([-8, 7.4, z], [8, 8, z + 15], 0.15, { fine: 1, bend: ([p, q, h]) => put([p, q + (h - z) * 0.5, h - (h - z) * 0.15]) });
  const left = 0.45 + r() * 0.4, slice = (R, h, name) => { m.use(name); m.sheet((u, v) => put([Math.cos(u * TAU * left) * R * v, Math.sin(u * TAU * left) * R * v, z + h]), 26, 3); };
  slice(7, 0.62, C.book4); slice(6.2, 0.7, C.shellOrange);
  m.use(C.card); m.tube(Array.from({ length: 17 }, (_, i) => put([Math.cos((i / 16) * TAU * left) * 6.9, Math.sin((i / 16) * TAU * left) * 6.9, z + 0.75])), 0.45, 7, 0.4);
  for (let i = 0; i < 9; i++) { const t = r() * TAU * left, d = 1.5 + r() * 4; m.use(C[i % 3 ? 'book1' : 'paper']); m.turn(put([Math.cos(t) * d, Math.sin(t) * d, z + 0.72]), [[0.8, 0], [0.7, 0.12], [0, 0.14]], 10); }
}

export function fruit(m, r, x, y, z) {
  m.use(C.book2); m.turn([x, y, z], [[0, 0], [2, 0], [2.2, 0.5], [5, 3], [4.8, 3.1], [2, 0.9], [0, 0.7]], 26);
  for (let i = 0; i < 6; i++) { const a = (i / 5) * TAU, d = i < 5 ? 2.4 : 0; m.use(C[['shellOrange', 'book1', 'shellGreen', 'book4'][Math.floor(r() * 4)]]); m.turn([x + Math.cos(a) * d, y + Math.sin(a) * d, z + (i < 5 ? 3 : 4.6)], Array.from({ length: 9 }, (_, k) => { const t = (k / 8 - 0.5) * Math.PI; return [Math.cos(t) * 1.55, Math.sin(t) * 1.45]; }), 14); }
}

export function lamp(m, x, y, z, r) {
  const a = -0.6 - r() * 0.7, dx = Math.cos(a), dy = Math.sin(a);
  m.use(C[['shellOrange', 'book2', 'black', 'book4'][Math.floor(r() * 4)]]);
  m.turn([x, y, z], [[0, 0], [3.2, 0], [3.3, 0.5], [2.8, 0.9], [0.6, 1.2], [0, 1.2]], 22);
  m.tube([[x, y, z + 1], [x - dx * 2, y - dy * 2, z + 9], [x + dx * 5, y + dy * 5, z + 16]], 0.32, 8, 1);
  const c = [x + dx * 6.4, y + dy * 6.4, z + 15.2];
  m.turn(c, [[2.9, -2.8], [2.6, -1.4], [1.5, 0.6], [0.7, 1.4], [0, 1.6]], 20);
  m.turn(c, [[0, 1.2], [1.3, 0.3], [2.4, -1.4], [2.8, -2.8]], 20);
  m.use('glow'); m.turn(c, [[0, -1.9], [0.8, -1.7], [1.1, -0.9], [0.6, 0.2]], 12);
}

export function laptop(m, x, y, z, r) {
  m.use(C.grey);
  m.block([x - 6.8, y - 4.6, z], [x + 6.8, y + 4.6, z + 0.7], 0.3);
  m.use(C.black); m.block([x - 5.9, y - 0.8, z + 0.62], [x + 5.9, y + 3.6, z + 0.76], 0.05, { fine: 1 });
  const lean = 0.32 + r() * 0.15, open = ([px, py, pz]) => [px, y + 4.6 + (pz - z) * lean + (py - y - 4.6), pz];
  m.use(C.grey); m.block([x - 6.8, y + 4.4, z + 0.6], [x + 6.8, y + 4.9, z + 9.6], 0.25, { bend: open, fine: 1 });
  m.use('screen'); m.sheet((u, v) => open([x - 6.3 + u * 12.6, y + 4.32, z + 1.2 + v * 7.9]), 1, 1);
}

export function pot(m, r, x, y, z, k) {
  m.use(C[['terracotta', 'paper', 'grey'][Math.floor(r() * 3)]]);
  m.turn([x, y, z], [[0, 0], [2.6, 0], [3.4, 6], [3.8, 6.1], [3.8, 7], [3.2, 7], [3.1, 6], [0, 6]].map(([a, b]) => [a * k, b * k]), 22);
  const n = Math.round(14 + k * 12);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.6, l = (7 + r() * 9) * k, up = 0.5 + r() * 1.1, w = (0.9 + r() * 0.8) * k, cx = Math.cos(a), sy = Math.sin(a);
    m.use(r() < 0.5 ? LEAF : LEAF2);
    m.sheet((u, v) => { const t = v, q = u * 2 - 1, d = l * Math.cos(up) * t, s = w * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)) ** 0.8; return [x + cx * d - sy * q * s, y + sy * d + cx * q * s, z + 6 * k + l * Math.sin(up) * t * (1.25 - 0.55 * t) + Math.abs(q) * s * 0.35]; }, 2, 6, { both: true });
  }
}
