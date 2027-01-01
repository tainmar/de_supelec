// Lamps, pictures, plants, and what hangs on the walls.
import { TAU } from './shape.js';
import { C, WHITE, DARK, STEEL, LEAF, LEAF2 } from './colors.js';
import { pot } from './small.js';

// Glass ball hanging from the ceiling (z = 0). look: length of the cord.
function globe(m, r, look = '14') {
  const h = -Number(look);
  m.use(WHITE); m.turn([0, 0, 0], [[2.6, 0], [2.4, -1.2], [0, -1.4]].toReversed(), 16); m.tube([[0, 0, -1], [0, 0, h]], 0.18, 6); m.turn([0, 0, h], [[1.5, -0.6], [1.4, 0.8], [0, 1]], 14);
  m.use('glow'); m.turn([0, 0, h - 5], Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * Math.PI; return [Math.cos(a) * 5.2, Math.sin(a) * 5]; }), 24);
}

function floorlamp(m) {
  m.use(DARK); m.turn([0, 0, 0], [[0, 0.9], [6, 0.8], [6.4, 0.4], [6.4, 0], [0, 0]].toReversed(), 24); m.tube([[0, 0, 0.6], [0, 0, 62]], 0.45);
  m.use('glow'); m.turn([0, 0, 52], [[8.5, 0], [6, 13]], 28); m.turn([0, 0, 52], [[5.8, 13], [8.3, 0]], 28);
}

// Little bulbs on a wire along a wall at +y. look: its length.
function fairy(m, r, look = '60') {
  const w = look / 2, n = Math.round(look / 5), spans = Math.max(2, Math.round(look / 24)), path = (t) => [-w + t * 2 * w, -0.6, -4.5 * Math.abs(Math.sin(t * spans * Math.PI))];
  m.use(C.black); m.tube(Array.from({ length: n * 2 + 1 }, (_, i) => path(i / n / 2)), 0.1, 4, 0.5);
  m.use('glow'); for (let i = 0; i <= n; i++) { const [x, y, z] = path(i / n); m.turn([x, y, z - 1], [[0, -0.8], [0.55, -0.4], [0.55, 0.3], [0, 0.8]], 8); }
}

// Print in a frame, hanging on a wall at +y, its middle at the origin.
function frame(m, r) {
  const w = 9 + r() * 5, h = 12 + r() * 6, inks = ['shellOrange', 'book2', 'book3', 'book4', 'black', 'book1'];
  m.use(r() < 0.5 ? 'oak' : C.black);
  for (const s of [-1, 1]) { m.block([s * w - 0.5, -1, -h - 0.5], [s * w + 0.5, 0, h + 0.5], 0.2, { fine: 1 }); m.block([-w, -1, s * h - 0.5], [w, 0, s * h + 0.5], 0.2, { fine: 1 }); }
  m.use(C.paper); m.block([-w, -0.5, -h], [w, -0.1, h], 0.05, { fine: 1 });
  for (let i = 0; i < 5; i++) {
    m.use(C[inks[Math.floor(r() * inks.length)]]);
    const x = (r() - 0.5) * w * 0.9, z = (r() - 0.5) * h, a = 1.5 + r() * w * 0.42, y = -0.52 - i * 0.02;
    if (r() < 0.5) m.turn([x, y, z], [[0, 0], [a, 0], [a, 0.02]], 28, 1);
    else m.block([Math.max(-w + 1, x - a), y, Math.max(-h + 1, z - a * r() * 1.6)], [Math.min(w - 1, x + a), y + 0.02, Math.min(h - 1, z + a * 0.7)], 0.01, { fine: 1 });
  }
}

// Unframed prints, on a wall at +y.
function posters(m, r) {
  for (let i = 0; i < 3; i++) {
    const x = -17 + i * 15 + r() * 4, z = r() * 7, w = 5 + r() * 2.5, h = w * 1.4, a = (r() - 0.5) * 0.09, back = ['book2', 'book1', 'black', 'shellOrange', 'book3', 'paper', 'book5'][Math.floor(r() * 7)], ink = ['paper', 'book4', 'shellOrange', 'shellBlue'], y = -0.12;
    const put = ([p, q, s]) => [x + p * Math.cos(a) - s * Math.sin(a), q, z + p * Math.sin(a) + s * Math.cos(a)];
    m.use(C[back]); m.block([-w, y, -h], [w, 0, h], 0.03, { fine: 1, bend: put });
    m.use(C[ink[Math.floor(r() * 3)]]);
    const kind = r();
    if (kind < 0.35) for (let k = 0; k < 7; k++) { const q = 1 - k / 7; m.block([-w * 0.8 * q, y - 0.03, -h * 0.4 + k * h * 0.16], [w * 0.8 * q, y - 0.01, -h * 0.4 + k * h * 0.16 + h * 0.07], 0.01, { fine: 1, bend: put }); }
    else if (kind < 0.7) for (let k = 0; k < 3; k++) { const [cx, , cz] = put([0, 0, h * 0.15]), q = w * (0.72 - k * 0.22); if (k) m.use(k === 1 ? C[back] : C.book4); m.turn([cx, y - 0.02 * (k + 1), cz], [[0, 0], [q, 0], [q, 0.01]], 30, 1); }
    else for (let k = 0; k < 11; k++) { const q = Math.abs(Math.sin(k * 1.9 + r())) * h * 0.55 + 0.6; m.block([-w * 0.8 + k * w * 0.146, y - 0.03, -q + h * 0.15], [-w * 0.8 + k * w * 0.146 + w * 0.08, y - 0.01, q + h * 0.15], 0.01, { fine: 1, bend: put }); }
    m.use(C.paper); m.block([-w * 0.8, y - 0.03, -h * 0.86], [w * (0.2 + r() * 0.6), y - 0.01, -h * 0.72], 0.01, { fine: 1, bend: put });
  }
}

// Darts stuck in the photos of the dartboard, 44 wide, its middle at the origin (texture darts).
function darts(m, r) {
  for (const [u, v] of [[0.5, 0.47], [0.52, 0.53], [0.28, 0.33], [0.72, 0.35], [0.31, 0.72], [0.62, 0.55]]) {
    const x = (u - 0.5) * 44, z = (0.5 - v) * 44, a = (r() - 0.5) * 0.35, b = 0.1 + r() * 0.2, p = (t) => [x + a * t, -t, z + b * t];
    m.use(STEEL); m.tube([p(0), p(1.4)], 0.09, 6); m.tube([p(1.4), p(3.6)], 0.3, 8);
    m.use(C.black); m.tube([p(3.6), p(5.2)], 0.14, 6);
    m.use(r() < 0.5 ? C.paintRed : C.paintBlue);
    for (const [dx, dz] of [[1, 0], [0, 1]]) m.sheet((s, t) => { const q = p(4.8 + t * 1.9), k = (s * 2 - 1) * (0.35 + 0.65 * Math.min(1, t * 2)); return [q[0] + dx * k, q[1], q[2] + dz * k]; }, 2, 3, { both: true });
  }
}

function plant(m, r) { pot(m, r, 0, 0, 0, 1.5); }

// Tall plant of an indoor bed: long leaves that fall back. look: its height.
function tropical(m, r, look = '74') {
  const tall = Number(look), n = 11;
  m.use(C.bardark); m.tube([[0, 0, 0], [(r() - 0.5) * 5, (r() - 0.5) * 5, tall * 0.55]], 1.1, 6);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.5, from = tall * (0.14 + (0.44 * i) / n), long = tall * (0.34 + r() * 0.16), rise = tall * (0.16 + (0.3 * i) / n), wide = tall * (0.05 + r() * 0.035), dx = Math.cos(a), dy = Math.sin(a);
    m.use(i % 3 ? LEAF : LEAF2);
    m.sheet((u, v) => { const k = (u - 0.5) * 2 * wide * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) ** 0.7, o = v * long; return [dx * o - dy * k, dy * o + dx * k, from + rise * Math.sin(v * 2.3) - Math.abs(k) * 0.25]; }, 2, 5, { both: true });
  }
}

// Against a wall at +y, under a window. look: width.
function radiator(m, r, look = '60') {
  const w = look / 2;
  m.use(WHITE);
  for (let x = -w; x < w - 1; x += 2.6) m.block([x + 0.2, -4.4, 5], [x + 2.4, -1.2, 27], 0.8, { fine: 1 });
  m.block([-w, -3.6, 5.6], [w, -2, 7.4], 0.6); m.block([-w, -3.6, 24.6], [w, -2, 26.4], 0.6);
  m.tube([[-w - 1, -2.8, 6.5], [-w - 3, -2.8, 6.5], [-w - 3, -2.8, 0]], 0.5);
  m.use(STEEL); m.turn([-w - 3, -2.8, 6], [[0.9, -1.5], [1.4, -1], [1.4, 1.5], [0.6, 2.2]], 12);
}

function bin(m, r) {
  m.use(DARK); m.turn([0, 0, 0], [[0, 0], [4.4, 0], [5.6, 13], [5.8, 13.2], [5.3, 13.2], [4.2, 0.6]], 24);
  m.use(C.paper); for (let i = 0; i < 6; i++) { const a = r() * TAU, d = r() * 2.8; m.block([Math.cos(a) * d - 1.8, Math.sin(a) * d - 1.8, 9 + i * 0.7], [Math.cos(a) * d + 1.8, Math.sin(a) * d + 1.8, 12.4 + i * 0.6], 1.2, { fine: 1, swell: [0.5, 0.3, 0.4] }); }
  // and those that missed it
  for (let i = 0, n = Math.floor(r() * 3.4); i < n; i++) { const a = r() * TAU, d = 7.5 + r() ** 2 * 13, x = Math.cos(a) * d, y = Math.sin(a) * d, k = 0.9 + r() * 0.5; m.use(C[r() < 0.75 ? 'paper' : 'card']); m.block([x - k, y - k, 0], [x + k, y + k, k * 1.8], k * 0.7, { fine: 1, swell: [0.3, 0.2, 0.3] }); }
}

export default {
  globe: { name: 'Suspension boule', on: 'ceiling', looks: ['14', '22'], draw: globe },
  floorlamp: { name: 'Lampadaire', on: 'floor', looks: [''], draw: floorlamp },
  fairy: { name: 'Guirlande', on: 'hung', looks: ['34', '70'], draw: fairy },
  frame: { name: 'Tableau encadré', on: 'hung', looks: [''], draw: frame },
  posters: { name: 'Posters', on: 'hung', looks: [''], draw: posters },
  darts: { name: 'Fléchettes', on: 'hung', looks: [''], draw: darts },
  tropical: { name: 'Grande plante de bac', on: 'floor', looks: ['74', '60', '88'], draw: tropical },
  plant: { name: 'Plante en pot', on: 'floor', looks: [''], draw: plant },
  radiator: { name: 'Radiateur', on: 'wall', looks: ['34', '60'], draw: radiator },
  bin: { name: 'Corbeille', on: 'floor', looks: [''], draw: bin },
};
