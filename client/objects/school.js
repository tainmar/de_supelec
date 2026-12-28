// The school: lecture theatres, library, cafeteria. Whoever sits at a table is on the side of -y.
import { TAU } from './shape.js';
import { C, WHITE, STEEL } from './colors.js';
import { cup, bottle, fruit, laptop } from './small.js';

const pick = (r, list) => list[Math.floor(r() * list.length)];
const COVERS = ['book1', 'book2', 'book3', 'book4', 'book5', 'book1', 'book2', 'fabricGreen', 'shellBlue', 'terracotta', 'black', 'paper', 'card'];

// Moves a shape around (x, y) and turns it by a.
const at = (x, y, a) => ([p, q, z]) => [x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a), z];

// Moulded seat and back on a frame of steel tubes, its back towards +y. look: material of the shell.
function seat(m, r, look = 'oak') {
  m.use(C[look] ?? look);
  const dish = ([x, y, z]) => [x, y, z + (x / 8) ** 2 * 0.5 - (y < -4 ? (y + 4) ** 2 * 0.07 : 0) + (y > 4 ? (y - 4) ** 2 * 0.06 : 0)];
  m.block([-8, -8, 16.7], [8, 7, 17.4], 0.34, { fine: 1, bend: dish });
  const rest = ([x, y, z]) => [x * (1 - Math.max(0, z - 30) * 0.02), y + (x / 8) ** 2 * -1.3 + (z - 23) * 0.14, z];
  m.block([-7.8, 6.7, 23.5], [7.8, 7.3, 34], 0.3, { fine: 1, bend: rest });
  m.use(STEEL);
  for (const s of [-1, 1]) {
    m.tube([[s * 7.6, -7.2, 0], [s * 6.4, -5.6, 16.3], [s * 6.4, 5, 16.3]], 0.42, 7, 1.6);
    m.tube([[s * 7.6, 8.4, 0], [s * 6.4, 5.6, 16], [s * 6.2, 7.2, 24], [s * 6.2, 8.4, 32]], 0.42, 7, 2);
  }
  m.tube([[-6.4, -4, 16.2], [6.4, -4, 16.2]], 0.36, 6);
  m.use(C.black);
  for (const [x, y] of [[-7.6, -7.2], [7.6, -7.2], [-7.6, 8.4], [7.6, 8.4]]) m.turn([x, y, 0], [[0.6, 0], [0.6, 0.9], [0.45, 1.1]], 7);
}

// What a student leaves on a table: sheets, a pad and its pen, now and then a laptop, a coffee, a calculator.
function work(m, r, x, y, z) {
  const a = (r() - 0.5) * 0.5, put = at(x, y, a), k = r();
  if (k < 0.22) { laptop(m, x, y, z, r); return; }
  m.use(C.paper);
  for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { const p = at(x + (r() - 0.5) * 5, y + (r() - 0.5) * 3, a + (r() - 0.5) * 0.6), h = z + 0.03 + i * 0.03; m.sheet((u, v) => p([(u - 0.5) * 8.3, (v - 0.5) * 11.7, h]), 1, 1); }
  if (k < 0.6) {
    m.use(C[pick(r, COVERS)]); m.block([-4.2, -5.8, z + 0.12], [4.2, 5.8, z + 0.5], 0.1, { fine: 1, bend: put });
    m.use(C[pick(r, ['book2', 'black', 'book1'])]); m.tube([put([5.2, -3, z + 0.25]), put([5.8, 2.6, z + 0.25])], 0.17, 5);
  } else if (k < 0.78) { m.use(C.black); m.block([-1.6, -3, z + 0.1], [1.6, 3, z + 0.7], 0.2, { fine: 1, bend: put }); m.use(C.glassGreen); m.sheet((u, v) => put([(u - 0.5) * 2.4, 1.2 + v * 1.2, z + 0.73]), 1, 1); }
  if (r() < 0.25) cup(m, r, x + 9, y + 3, z);
}

// Long table of a lecture theatre. look: width x depth.
function lecture(m, r, look = '110x24') {
  const [w, d] = look.split('x').map((v) => v / 2);
  m.use('oak'); m.block([-w, -d, 27.4], [w, d, 28.8], 0.35);
  m.use(WHITE); m.block([-w + 0.5, -d + 0.5, 28.4], [w - 0.5, d - 0.5, 29], 0.08, { fine: 1 });
  for (const s of [-1, 1]) {
    const x = s * (w - 4);
    m.use('oak'); m.block([x - 0.7, -d + 3, 1.6], [x + 0.7, d - 3, 27.4], 0.3, { grain: 2 });
    m.use(STEEL); m.block([x - 1.1, -d + 1.5, 0.3], [x + 1.1, d - 1.5, 1.7], 0.5, { fine: 1 });
  }
  m.use(STEEL); m.tube([[-w + 4, d - 5, 22], [w - 4, d - 5, 22]], 0.6, 8);
  const places = Math.max(1, Math.floor((w * 2) / 38));
  for (let i = 0; i < places; i++) if (r() < 0.55) work(m, r, -w + ((i + 0.5) * w * 2) / places, -2 + r() * 2, 29);
}

function openBook(m, x, y, z, a, cover) {
  const put = at(x, y, a);
  m.use(C[cover]); m.block([-7.4, -5, z], [7.4, 5, z + 0.2], 0.08, { fine: 1, bend: put });
  m.use(C.paper);
  for (const s of [-1, 1]) m.sheet((u, v) => { const t = s > 0 ? u : 1 - u; return put([s * t * 7, (v - 0.5) * 9.4, z + 0.25 + 1.3 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) * (1 - t * 0.6)]); }, 7, 1);
  m.use(C.grey);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) m.sheet((u, v) => { const t = 0.25 + (s > 0 ? u : 1 - u) * 0.6; return put([s * t * 7, 3.3 - i * 1.15 + v * 0.22, z + 0.3 + 1.3 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) * (1 - t * 0.6)]); }, 3, 1);
}

// Reading table, with a seat on each side and a lamp in the middle.
function reading(m, r, look = '120x58') {
  const [w, d] = look.split('x').map((v) => v / 2);
  m.use('oak');
  m.block([-w, -d, 28], [w, d, 29.5], 0.5);
  m.block([-w + 6, -d + 5, 24.4], [w - 6, -d + 6.2, 28], 0.15, { fine: 1 }); m.block([-w + 6, d - 6.2, 24.4], [w - 6, d - 5, 28], 0.15, { fine: 1 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) m.block([s * (w - 5.5) - 1.7, t * (d - 5.5) - 1.7, 0], [s * (w - 5.5) + 1.7, t * (d - 5.5) + 1.7, 28], 0.5, { fine: 1, grain: 2, bend: ([x, y, z]) => [s * (w - 5.5) + (x - s * (w - 5.5)) * (0.65 + z / 80), t * (d - 5.5) + (y - t * (d - 5.5)) * (0.65 + z / 80), z] });
  // lamp: brass foot, long green glass shade
  m.use(C.book4);
  m.turn([0, 0, 29.5], [[0, 0], [4, 0], [4.1, 0.5], [3, 1], [0.6, 1.3], [0.5, 12], [0, 12]], 20);
  m.tube([[-9, 0, 41], [9, 0, 41]], 0.3, 7);
  m.use(C.shellGreen);
  m.sheet((u, v) => { const a = Math.PI + 0.35 - v * (Math.PI + 0.7); return [(u - 0.5) * 21, Math.cos(a) * 3.6, 40 + Math.sin(a) * 3]; }, 1, 12);
  m.use('glow'); m.sheet((u, v) => { const a = -0.3 + v * (Math.PI + 0.6); return [(u - 0.5) * 20.6, Math.cos(a) * 3.4, 39.9 + Math.sin(a) * 2.8]; }, 1, 8);
  for (const [x, s] of [[-w / 2, -1], [w / 2, -1], [-w / 2, 1], [w / 2, 1]]) {
    const k = r(), y = s * d * 0.5;
    if (k < 0.4) openBook(m, x, y, 29.5, (s > 0 ? Math.PI : 0) + (r() - 0.5) * 0.5, pick(r, COVERS));
    if (k > 0.25 && k < 0.8) for (let i = 0, n = 2 + Math.floor(r() * 4), h = 29.5; i < n; i++) { const t = 0.8 + r() * 1.2; m.use(C[pick(r, COVERS)]); m.block([-4, -5.4, h], [4, 5.4, h + t], 0.15, { fine: 1, bend: at(x + 13, y, (r() - 0.5) * 0.5) }); h += t; }
  }
}

// Bay of a library shelf, books on both sides, or on the side of -y only when it is shallow. look: width x depth x height.
function stack(m, r, look = '82x36x94') {
  const [w, d, h] = look.split('x').map(Number), W = w / 2, D = d / 2, rows = 5, both = d > 25, foot = 5, step = (h - foot - 2) / rows;
  m.use('oak');
  for (const s of [-1, 1]) m.block([s > 0 ? W - 1.2 : -W, -D, 0], [s > 0 ? W : -W + 1.2, D, h], 0.25, { fine: 1, grain: 2 });
  m.block([-W, -D, h - 1.6], [W, D, h], 0.3, { fine: 1 });
  m.block([-W + 1, both ? -0.4 : D - 0.8, foot], [W - 1, both ? 0.4 : D, h - 1], 0);
  for (let i = 0; i < rows; i++) m.block([-W + 1, -D + 0.6, foot + i * step - 1.1], [W - 1, D - 0.6, foot + i * step], 0.2, { fine: 1 });
  m.block([-W + 1, -D + 2, 0], [W - 1, D - 2, foot - 1], 0);
  for (const s of both ? [1, -1] : [1]) for (let i = 0; i < rows; i++) {
    const z = foot + i * step, tall = step - 2.6;
    let color = pick(r, COVERS), run = 0;
    for (let x = -W + 1.6; x < W - 3;) {
      if (r() < 0.035) { x += 3 + r() * 9; continue; } // some are out on loan
      if (run-- <= 0) { color = pick(r, COVERS); run = r() < 0.3 ? 4 + Math.floor(r() * 7) : 0; } // volumes of a same series
      const t = 1.1 + r() * 1.7, k = tall * (0.68 + r() * 0.3), deep = 8 + r() * 2.5, y = -D + 1.6 + r() * 0.6, lean = r() < 0.05 ? 0.12 : 0;
      const box = (a, b) => m.block([Math.min(a[0] * s, b[0] * s), Math.min(a[1] * s, b[1] * s), a[2]], [Math.max(a[0] * s, b[0] * s), Math.max(a[1] * s, b[1] * s), b[2]], 0, lean ? { bend: ([p, q, o]) => [p - s * (o - z) * lean, q, o] } : {});
      m.use(C[color]); box([x, y, z], [x + t - 0.08, y + deep, z + k]);
      if (t > 1.5) { m.use(C[color === 'paper' || color === 'card' ? 'book2' : 'paper']); const o = z + k * 0.62; m.sheet((u, v) => { const p = x + 0.2 + (s > 0 ? u : 1 - u) * (t - 0.5); return [p * s, (y - 0.04) * s, o + v * k * 0.16]; }, 1, 1); }
      x += t;
    }
  }
}

// Desk of the librarian, who sits on the side of +y.
function counter(m, r) {
  m.use(WHITE); m.block([-75, -13, 3], [75, 13, 40], 0.3, { fine: 1 });
  m.use(C.black); m.block([-74, -11.5, 0], [74, 12, 3], 0.1, { fine: 1 });
  m.use('oak'); for (let i = 0; i < 5; i++) m.block([-74.6 + i * 30, -13.8, 3.6], [-45.4 + i * 30, -12.6, 39.6], 0.3, { fine: 1 });
  m.block([-81, -17, 40], [81, 17, 43], 0.8);
  m.raise(43);
  m.use(C.black);
  m.block([-6, 2, 0], [6, 9, 0.6], 0.25); m.block([-1.2, 3, 0.4], [1.2, 4.4, 8], 0.4, { fine: 1 });
  m.block([-12, 4, 4], [12, 5.4, 19], 0.5);
  m.use('screen'); m.sheet((u, v) => [11.3 - u * 22.6, 5.5, 4.8 + v * 13.4], 1, 1);
  m.use(C.grey); m.block([-8, 9.5, 0], [8, 14.6, 0.8], 0.25); m.block([11, 10.5, 0], [13.4, 14, 1], 0.45);
  for (const [x, n] of [[-52, 7], [-38, 4], [48, 5]]) for (let i = 0, h = 0; i < n; i++) { const t = 1 + r() * 1.3; m.use(C[pick(r, COVERS)]); m.block([-4.2, -5.8, h], [4.2, 5.8, h + t], 0.15, { fine: 1, bend: at(x, -2, (r() - 0.5) * 0.5) }); h += t; }
  m.use(C.paper); for (let i = 0; i < 3; i++) m.sheet((u, v) => at(-22, -4, 0.2 + i * 0.12)([(u - 0.5) * 8.3, (v - 0.5) * 11.7, 0.04 + i * 0.03]), 1, 1);
  cup(m, r, 24, 8, 0);
  m.use(C.book1); m.turn([34, -6, 0], [[0, 0], [1.8, 0], [1.9, 3.8], [1.7, 3.8], [1.6, 0.4], [0, 0.4]], 16); // pens
  for (let i = 0; i < 5; i++) { const a = i * 1.3; m.use(C[COVERS[i]]); m.tube([[34, -6, 0.5], [34 + Math.cos(a) * 1.7, -6 + Math.sin(a) * 1.7, 6.2]], 0.16, 5); }
}

// Seat of the green benches of the hall, 60 wide, its back towards +y.
function bench(m) {
  m.use(C.shellGreen);
  for (const s of [-1, 1]) {
    m.block([s > 0 ? 0.15 : -29.9, -15, 5], [s > 0 ? 29.9 : -0.15, 13, 17], 1.8, { swell: [0.2, 0.4, 0.9] });
    m.block([s > 0 ? 0.15 : -29.9, 8, 17.4], [s > 0 ? 29.9 : -0.15, 14.6, 33], 1.8, { swell: [0.2, 0.9, 0.3], bend: ([x, y, z]) => [x, y + (z - 17) * 0.05, z] });
  }
  m.use(STEEL);
  m.block([-29, -12.5, 3.6], [29, -10.5, 5.2], 0.3, { fine: 1 }); m.block([-29, 9.5, 3.6], [29, 11.5, 5.2], 0.3, { fine: 1 });
  for (const x of [-25, 25]) for (const y of [-11.5, 10.5]) m.turn([x, y, 0], [[1, 0], [1, 3.8]], 10);
}

// Round-cornered table of the cafeteria on a single leg, with what is left of a lunch.
function bistro(m, r) {
  m.use(C.black); m.block([-24, -13, 28], [24, 13, 28.9], 0.45);
  m.use(WHITE); m.block([-23.8, -12.8, 28.7], [23.8, 12.8, 29.5], 0.3);
  m.use(C.black);
  m.turn([0, 0, 0], [[0, 0], [10.6, 0], [10.8, 0.5], [9, 1], [2.4, 1.7], [1.6, 3], [1.5, 26], [4, 27.6], [4, 28], [0, 28]], 26);
  for (const x of [-11, 11]) {
    const k = r();
    if (k < 0.55) { // tray
      const t = x + (r() - 0.5) * 2;
      m.use(C[pick(r, ['shellOrange', 'book2', 'terracotta'])]); m.block([t - 9, -8, 29.5], [t + 9, 5, 30], 0.2); for (const s of [-1, 1]) { m.block([t - 9, s > 0 ? 4.4 : -8, 29.8], [t + 9, s > 0 ? 5 : -7.4, 30.6], 0.2, { fine: 1 }); m.block([t + (s > 0 ? 8.4 : -9), -8, 29.8], [t + (s > 0 ? 9 : -8.4), 5, 30.6], 0.2, { fine: 1 }); }
      m.use(C.paper); m.turn([t - 2, -2, 30], [[0, 0.25], [2.6, 0], [4.8, 0.9], [4.7, 1], [2.6, 0.35], [0, 0.4]], 24);
      m.use(C[pick(r, ['book4', 'terracotta', 'fabricGreen'])]); m.turn([t - 2, -2, 30.3], [[2.6, 0], [2.2, 0.7], [1, 1.1], [0, 1.2]], 12);
      m.use(C.lens); m.turn([t + 5.6, 1.6, 30], [[0, 0], [1.2, 0], [1.4, 3.6], [1.3, 3.6], [1.1, 0.3], [0, 0.3]], 14);
      m.use(STEEL); for (const s of [4.2, 5]) m.tube([[t + s, -6, 30.15], [t + s, -1, 30.15]], 0.15, 5);
    } else if (k < 0.85) cup(m, r, x, -4, 29.5);
    else bottle(m, r, x, 2, 29.5);
  }
  if (r() < 0.3) fruit(m, r, 0, 5, 29.5);
}

// Pile of pizza boxes. look: how many.
function boxes(m, r, look = '9') {
  for (let i = 0; i < Number(look); i++) { const put = at((r() - 0.5) * 1.6, (r() - 0.5) * 1.6, (r() - 0.5) * 0.14), z = i * 2.2; m.use(C.card); m.block([-12, -12, z], [12, 12, z + 2.05], 0.18, { fine: 1, bend: put }); m.use(C.book1); m.sheet((u, v) => put([(u - 0.5) * 13, -12.06, z + 0.6 + v * 0.8]), 1, 1); }
  m.use(C.book1); m.sheet((u, v) => { const a = u * TAU, z = Number(look) * 2.2 - 0.1; return [Math.cos(a) * v * 6, Math.sin(a) * v * 6, z]; }, 24, 1);
}

export default {
  seat: { name: 'Chaise d’école', on: 'floor', looks: ['oak', 'shellOrange', 'shellGreen', 'shellBlue'], draw: seat },
  lecture: { name: 'Table d’amphi', on: 'floor', looks: ['110x24', '83x24', '69x24'], draw: lecture },
  reading: { name: 'Table de lecture', on: 'floor', looks: ['120x58'], draw: reading },
  stack: { name: 'Rayonnage', on: 'floor', looks: ['82x36x94', '89x19x94'], draw: stack },
  counter: { name: 'Bureau de la bibliothèque', on: 'floor', looks: [''], draw: counter },
  bench: { name: 'Banquette verte', on: 'wall', looks: [''], draw: bench },
  bistro: { name: 'Table de cafétéria', on: 'floor', looks: [''], draw: bistro },
  boxes: { name: 'Cartons à pizza', on: 'floor', looks: ['9', '6'], draw: boxes },
};
