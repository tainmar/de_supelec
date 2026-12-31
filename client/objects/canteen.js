// The university restaurant under the cafeteria: long tables, self-service line, kitchen, tray return. Customers are on the
// side of -y. The sneeze guards are func_breakable entities of ru.map: only their posts are here.
import { TAU, at, pick, rng } from './shape.js';
import { C, WHITE, DARK, STEEL, RIM, RUBBER, LEAF2 } from './colors.js';

const TRAYS = ['terracotta', 'book2', 'shellOrange'];
const box = (m, color, a, b, r = 0) => { m.use(color); m.block(a, b, r, { fine: 1 }); };

// Plain box moved by put: twelve triangles, for what is drawn by the hundred.
function slab(m, [x0, y0, z0], [x1, y1, z1], put) {
  const X = [x0, x1], Y = [y0, y1], Z = [z0, z1], mix = ([a, b], t) => a + (b - a) * t;
  for (const s of [0, 1]) {
    const k = (u) => (s ? u : 1 - u);
    m.sheet((u, v) => put([mix(X, k(u)), mix(Y, v), Z[s]]), 1, 1);
    m.sheet((u, v) => put([X[s], mix(Y, k(u)), mix(Z, v)]), 1, 1);
    m.sheet((u, v) => put([mix(X, 1 - k(u)), Y[s], mix(Z, v)]), 1, 1);
  }
}

// ---------- What is on the trays ----------

function plate(m, x, y, z, R = 4.7) {
  m.use(C.paper);
  m.turn([x, y, z], [[R * 0.55, 0], [R, 0.8], [R * 0.98, 0.92], [R * 0.58, 0.28], [0, 0.26]], 18);
}

// As many as the quality allows, which must not move what is drawn after them.
const apart = (r) => rng(Math.floor(r() * 2 ** 31));

function fries(m, draw, x, y, z, R, n) {
  const r = apart(draw);
  m.use(C.book4);
  for (let i = 0; i < n; i++) {
    const d = Math.sqrt(r()) * R, a = r() * TAU, h = z + (1 - d / R) * 0.9 + r() * 0.3;
    slab(m, [-1.5, -0.2, h], [1.5, 0.2, h + 0.4], at(x + Math.cos(a) * d, y + Math.sin(a) * d, r() * TAU));
  }
}

function mound(m, color, x, y, z, R, h) {
  m.use(color);
  m.turn([x, y, z], [[R, 0], [R * 0.85, h * 0.55], [R * 0.45, h * 0.92], [0, h]], 12);
}

const steak = (m, x, y, z) => { m.use(C.chocolate); m.turn([x, y, z], [[1.9, 0], [2, 0.35], [1.7, 0.7], [0, 0.75]], 12); };

function meal(m, r, x, y, z) {
  plate(m, x, y, z);
  const kind = Math.floor(r() * 4);
  if (kind === 0) { fries(m, r, x + 1, y, z + 0.4, 2.2, m.coarse ? 6 : 14); steak(m, x - 1.9, y, z + 0.4); }
  else if (kind === 1) { mound(m, C.cheese, x, y, z + 0.3, 3.1, 1.5); mound(m, C.tomato, x, y, z + 1.2, 1.6, 0.8); }
  else if (kind === 2) { mound(m, C.paper, x + 1.2, y, z + 0.3, 2, 1.3); box(m, C.crust, [x - 3, y - 1.6, z + 0.4], [x - 0.8, y + 1.6, z + 1.1], 0.3); mound(m, LEAF2, x + 0.4, y - 2, z + 0.3, 1.1, 0.6); }
  else { mound(m, C.crust, x - 1.2, y, z + 0.3, 2, 1.1); mound(m, C.salad, x + 1.7, y + 0.4, z + 0.3, 1.7, 1); }
}

function glass(m, x, y, z) {
  m.use(C.lens);
  m.turn([x, y, z], [[0, 0], [1.1, 0], [1.45, 3.4], [1.35, 3.4], [1, 0.3], [0, 0.3]], 10);
}

function yoghurt(m, r, x, y, z) {
  m.use(C.paper); m.turn([x, y, z], [[0, 0], [1.1, 0], [1.35, 2]], 10);
  m.use(C[pick(r, ['book2', 'shellGreen', 'book1'])]); m.turn([x, y, z], [[1.45, 2], [1.45, 2.1], [0, 2.1]], 10);
}

function bread(m, x, y, z, a) {
  m.use(C.crust);
  const put = at(x, y, a);
  m.sheet((u, v) => { const t = v * Math.PI, w = 1.15 * Math.sin(0.35 + u * 2.44); return put([(u - 0.5) * 4, -Math.cos(t) * w, z + Math.sin(t) * w * 1.3]); }, 4, 5);
}

// Tray of someone sitting at s (-1: on the side of -y). done: nothing but dirty dishes left on it.
function tray(m, r, x, y, z, s, done) {
  box(m, C[pick(r, TRAYS)], [x - 8.5, y - 6, z], [x + 8.5, y + 6, z + 0.4], 0.15);
  if (!m.afar) for (const k of [-1, 1]) {
    m.block([x - 8.5, y + k * 5.8 - 0.25, z + 0.3], [x + 8.5, y + k * 5.8 + 0.25, z + 0.95], 0);
    m.block([x + k * 8.3 - 0.25, y - 6, z + 0.3], [x + k * 8.3 + 0.25, y + 6, z + 0.95], 0);
  }
  const top = z + 0.42, X = (d) => x - s * d, Y = (d) => y - s * d; // d: to the left of the eater, away from them
  if (done) {
    plate(m, X(0.5), Y(-0.8), top); mound(m, C.tomato, X(1.4), Y(-0.4), top + 0.28, 1, 0.12);
  } else {
    meal(m, r, X(0.5), Y(-0.8), top);
    if (r() < 0.7) { plate(m, X(-5.6), Y(3), top, 2.6); mound(m, pick(r, [C.salad, C.tomato, C.shellOrange]), X(-5.6), Y(3), top + 0.2, 1.7, 0.9); }
    if (r() < 0.6) bread(m, X(-6), Y(-2.6), top, r());
  }
  glass(m, X(6.6), Y(3.6), top);
  if (r() < 0.7) yoghurt(m, r, X(3), Y(4.3), top);
  if (m.afar) return; // a fork and a knife
  m.use(STEEL);
  for (const d of [-4.9, 6]) m.block([X(d) - 0.22, y - 3.6, top], [X(d) + 0.22, y + 2.4, top + 0.12], 0);
}

// ---------- Dining room ----------

// Beech seat and back on a steel frame, light enough to be drawn by the hundred. s: the side it is on; out: pulled out.
function chair(m, x, y, s, turn) {
  const put = at(x, y, (s > 0 ? 0 : Math.PI) + turn);
  m.use('oak');
  slab(m, [-7.8, -7.5, 16.6], [7.8, 7, 17.3], put);
  slab(m, [-7.6, 6.9, 24], [7.6, 7.6, 32.5], ([p, q, h]) => put([p, q + (h - 23) * 0.13, h]));
  m.use(DARK);
  for (const k of [-1, 1]) for (const line of [
    [[k * 7.4, -7, 0], [k * 6.6, -6, 16.6]], [[k * 7.4, 8.2, 0], [k * 6.6, 5.6, 16.6]], [[k * 6.6, -6, 16.2], [k * 6.6, 5.8, 16.2]], [[k * 6.6, 5.6, 16.2], [k * 6.4, 8.4, 31]],
  ]) m.tube(line.map(put), 0.45, 6);
}

// Table for eight, the long sides along x. look: who is there: 'servie', 'finie' (dirty trays, chairs pushed back) or 'vide'.
function canteen(m, r, look = 'servie') {
  box(m, WHITE, [-55, -16, 27.9], [55, 16, 29.3], 0.4);
  box(m, C.black, [-54.6, -15.6, 27.4], [54.6, 15.6, 28], 0);
  m.use(STEEL);
  for (const k of [-1, 1]) {
    m.tube([[k * 48, -13, 0.4], [k * 48, -13, 26.6], [k * 48, 13, 26.6], [k * 48, 13, 0.4]], 0.75, 7, 2);
    m.tube([[-48, k * 11, 26.4], [48, k * 11, 26.4]], 0.6, 6);
  }
  const fill = look === 'vide' ? 0 : look === 'finie' ? 0.4 : 0.7;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 26.5, out = r() < fill * 0.6 ? 4 + r() * 5 : r() * 2;
    m.note('chair', x, s * (18.5 + out));
    chair(m, x, s * (18.5 + out), s, (r() - 0.5) * (out > 3 ? 0.5 : 0.08));
    if (r() < fill) { m.note('tray', x, s * 9.1); tray(m, r, x, s * 9.1, 29.35, s, look === 'finie'); }
  }
  // jug of water, salt and pepper
  m.use(C.lens); m.turn([0, 0, 29.35], [[0, 0], [2.3, 0], [2.6, 3], [1.9, 7.4], [2.2, 8.6], [2, 8.6], [1.7, 7.4], [0, 7]], 14);
  for (const k of [-1, 1]) { m.use(k < 0 ? WHITE : DARK); m.turn([26.5 + k, 0, 29.35], [[0, 0], [0.7, 0], [0.55, 2], [0, 2.3]], 8); }
}

// ---------- Self-service ----------

// Steel pan sunk in the counter.
function pan(m, x, y, w, d, z) {
  m.use(STEEL);
  for (const k of [-1, 1]) { m.block([x - w / 2, y + k * (d / 2 - 0.3) - 0.3, z - 0.2], [x + w / 2, y + k * (d / 2 - 0.3) + 0.3, z + 0.7], 0); m.block([x + k * (w / 2 - 0.3) - 0.3, y - d / 2, z - 0.2], [x + k * (w / 2 - 0.3) + 0.3, y + d / 2, z + 0.7], 0); }
}

const bumpy = (m, color, r, x, y, w, d, z, h) => {
  const p = r() * 9;
  m.use(color);
  m.sheet((u, v) => [x + (u - 0.5) * w, y + (v - 0.5) * d, z + h * (0.35 + 0.35 * Math.sin(u * 23 + p) * Math.sin(v * 17 + p) + 0.3 * Math.sin(u * 7 + v * 9 + p)) * Math.min(1, 9 * Math.min(u, 1 - u, v, 1 - v))], 14, 10);
};

const DISHES = {
  // hot dishes, in pans over the water bath
  plats(m, r, z) {
    for (const [i, food] of ['steak', 'poisson', 'sauce'].entries()) {
      const x = (i - 1) * 30;
      pan(m, x, 0, 28, 20, z);
      if (food === 'sauce') { bumpy(m, C.terracotta, r, x, 0, 26.5, 18.5, z, 0.9); for (let k = 0; k < 9; k++) mound(m, k % 3 ? C.shellOrange : C.crust, x - 10 + r() * 20, -6 + r() * 12, z + 0.5, 1.4, 0.9); }
      else for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) {
        const px = x - 10 + a * 5, py = -6 + b * 6;
        if (r() < 0.15) continue;
        if (food === 'steak') steak(m, px, py, z + 0.2 + r() * 0.3);
        else { m.use(C.crust); m.block([-2, -2.5, z + 0.2], [2, 2.5, z + 1.1], 0.4, { fine: 1, bend: at(px, py, (r() - 0.5) * 0.4) }); }
      }
    }
  },
  garnitures(m, r, z) {
    pan(m, -30, 0, 28, 20, z); bumpy(m, C.book4, r, -30, 0, 26.5, 18.5, z, 1.2);
    for (let k = 0; k < 3; k++) fries(m, r, -38 + k * 8, 0, z + 0.7, 7, m.coarse ? 12 : 34);
    pan(m, 0, 0, 28, 20, z); bumpy(m, C.shellGreen, r, 0, 0, 26.5, 18.5, z, 1.4);
    const own = apart(r);
    m.use(LEAF2); for (let k = 0; k < (m.coarse ? 14 : 45); k++) { const h = z + 0.8 + own() * 0.8; slab(m, [-2, -0.22, h], [2, 0.22, h + 0.4], at(-10 + own() * 20, -6 + own() * 12, own() * TAU)); }
    pan(m, 30, 0, 28, 20, z); bumpy(m, C.paper, r, 30, 0, 26.5, 18.5, z, 1.9);
  },
  // cold starters and sweets, dished up, in rows on two levels
  entrees(m, r, z) { rows(m, r, z, (x, y, h) => { plate(m, x, y, h, 3.6); const k = Math.floor(r() * 4); mound(m, [C.shellOrange, C.salad, C.tomato, C.book5][k], x, y, h + 0.25, 2.5, 1.3); if (k === 2) for (const d of [-0.9, 0.9]) mound(m, C.paper, x + d, y, h + 1.1, 0.7, 0.4); }); },
  desserts(m, r, z) {
    rows(m, r, z, (x, y, h) => {
      const k = Math.floor(r() * 4);
      if (k === 0) { yoghurt(m, r, x - 1.6, y, h); yoghurt(m, r, x + 1.6, y, h); }
      else if (k === 1) { plate(m, x, y, h, 3.2); box(m, C.crust, [x - 1.8, y - 1.6, h + 0.3], [x + 1.8, y + 1.6, h + 1.2], 0.2); box(m, C.tomato, [x - 1.5, y - 1.3, h + 1.1], [x + 1.5, y + 1.3, h + 1.35]); }
      else if (k === 2) { m.use(C.lens); m.turn([x, y, h], [[0, 0], [1.4, 0], [1.9, 2.6]], 12); mound(m, C.book1, x, y, h + 2, 1.7, 0.9); }
      else { m.use(C[pick(r, ['shellOrange', 'book4', 'shellGreen', 'book1'])]); m.turn([x, y, h + 1.5], Array.from({ length: 7 }, (_, i) => { const t = (i / 6 - 0.5) * Math.PI; return [Math.cos(t) * 1.55, Math.sin(t) * 1.45]; }), 10); }
    });
  },
  pain(m, r, z) {
    for (const x of [-30, -4]) {
      box(m, C.card, [x - 12, -9, z], [x + 12, 9, z + 0.6], 0.2);
      for (const k of [-1, 1]) { m.block([x - 12, k * 8.7 - 0.4, z], [x + 12, k * 8.7 + 0.4, z + 5], 0.2, { fine: 1 }); m.block([x + k * 11.7 - 0.4, -9, z], [x + k * 11.7 + 0.4, 9, z + 5], 0.2, { fine: 1 }); }
      for (let i = 0; i < 26; i++) bread(m, x - 9 + r() * 18, -6.5 + r() * 13, z + 0.7 + (i / 26) * 3.6, r() * TAU);
    }
    // water: two jugs and a rack of glasses
    for (let a = 0; a < 6; a++) for (let b = 0; b < 5; b++) glass(m, 15 + a * 3.6, -7 + b * 3.6, z);
    for (const y of [-5, 4]) { m.use(C.lens); m.turn([41, y, z], [[0, 0], [2.3, 0], [2.6, 3], [1.9, 7.4], [2.2, 8.6], [2, 8.6], [0, 7]], 14); }
  },
};
function rows(m, r, z, put) {
  box(m, STEEL, [-46, 1, z + 5], [46, 10, z + 5.5], 0.15);
  for (const x of [-45, 0, 45]) m.block([x - 0.4, 8.8, z], [x + 0.4, 9.8, z + 5.2], 0);
  for (const [y, h] of [[-7.6, z], [-0.4, z], [5.6, z + 5.55]]) for (let i = 0; i < 11; i++) if (r() < 0.82) put((i - 5) * 8, y, h);
}

// One element of the line, 96 wide, 34 deep, its top 36 high; the rail for the trays runs in front. look: what it serves.
function selfCounter(m, r, look = 'plats') {
  const hot = look === 'plats' || look === 'garnitures';
  box(m, DARK, [-48, -13, 0], [48, 15, 4]);
  box(m, C.grey, [-48, -15.5, 4], [48, 17, 33.4], 0);
  for (let i = 0; i < 4; i++) box(m, 'oak', [-47.8 + i * 24, -16.1, 5], [-24.2 + i * 24, -15.4, 32.6], 0.15);
  box(m, STEEL, [-48, -17, 33.4], [48, 17, 35.2], 0.3);
  box(m, hot ? RIM : WHITE, [-46.5, -11.5, 35.1], [46.5, 11.5, 35.4]);
  // rail: three tubes on brackets
  m.use(STEEL);
  for (const y of [-19.5, -23.5, -27.5]) m.tube([[-48, y, 33.6], [48, y, 33.6]], 0.6, 7);
  for (const x of [-36, 0, 36]) { m.tube([[x, -15.6, 27], [x, -27.5, 32.4]], 0.55, 6); m.tube([[x, -16, 32.8], [x, -28, 32.8]], 0.45, 6); }
  // posts and shelf above the food, with its lamps
  for (const x of [-47, 47]) { m.tube([[x, -13.2, 35], [x, -13.2, 55]], 0.6, 7); m.tube([[x, 11, 35], [x, 11, 55]], 0.6, 7); }
  box(m, STEEL, [-48, -14, 54.6], [48, 12, 55.6], 0.25);
  box(m, 'glow', [-44, -3.5, 54.2], [44, -1.5, 54.65]);
  if (hot) for (const x of [-30, 0, 30]) { m.use(C.shellOrange); m.turn([x, 4, 48.5], [[3.4, 0], [2.4, 2.6], [0.6, 4], [0.5, 6.2]], 14); m.use('glow'); m.turn([x, 4, 48.6], [[0, 0.4], [2.6, 0.5]], 12); }
  DISHES[look](m, r, 35.45);
  // clean plates waiting on the shelf
  if (hot) for (const x of [-34, -22, 24]) for (let k = 0; k < 7; k++) plate(m, x, 3, 55.65 + k * 0.55);
}

// Start of the line, its back to a wall at +y: trays, cutlery, glasses. 62 wide.
function trayStand(m, r) {
  box(m, C.grey, [-31, -13, 3], [31, 13, 30], 0.4);
  box(m, STEEL, [-31.4, -13.4, 30], [31.4, 13.4, 31.4], 0.3);
  m.use(RUBBER); for (const x of [-27, 27]) for (const y of [-10, 10]) m.turn([x, y - 1, 1.5], [[0, 0], [1.5, 0], [1.5, 2], [0, 2]], 10, 1);
  for (const [x, n] of [[-20.5, 17], [-1, 11]]) for (let k = 0; k < n; k++) {
    const dx = (r() - 0.5) * 0.7, z = 31.5 + k * 0.85;
    box(m, C[TRAYS[Math.floor(r() * 3)]], [x - 8.8 + dx, -8, z], [x + 8.8 + dx, 5, z + 0.72], 0.15);
  }
  // forks, knives, spoons
  for (let i = 0; i < 3; i++) {
    const y = -7.5 + i * 7;
    box(m, C.paper, [11.5, y - 3, 31.4], [28, y + 3, 32], 0.1);
    for (const k of [-1, 1]) m.block([11.5, y + k * 2.9 - 0.2, 31.4], [28, y + k * 2.9 + 0.2, 35], 0);
    m.block([11.5, y - 3, 31.4], [11.9, y + 3, 35], 0); m.block([27.6, y - 3, 31.4], [28, y + 3, 35], 0);
    m.use(STEEL); for (let k = 0; k < 14; k++) { const z = 32 + k * 0.17; slab(m, [-3.4, -0.25, z], [3.4, 0.25, z + 0.13], at(19.7 + (r() - 0.5) * 6, y + (r() - 0.5) * 4, (r() - 0.5) * 0.3)); }
  }
}

// Till at the end of the line, with the reader for the student cards. The cashier sits on the side of +y.
function cashDesk(m) {
  box(m, 'oak', [-21, -12, 0], [21, 12, 31], 0.5);
  box(m, C.black, [-21.6, -12.6, 31], [21.6, 12.6, 32.4], 0.4);
  box(m, DARK, [-13, -5, 32.4], [3, 9, 36], 0.7);
  m.use(DARK); m.tube([[-5, 3, 36], [-5, 4, 40]], 0.9, 8);
  m.block([-13, 1.5, 39], [3, 3.2, 49], 0.4, { fine: 1, bend: ([x, y, z]) => [x, y - (z - 39) * 0.22, z] });
  m.use('screen'); m.sheet((u, v) => [2 - u * 14, 3.3 - (0.8 + v * 8.4) * 0.22, 39.8 + v * 8.4], 1, 1);
  box(m, RIM, [8, -9, 32.4], [16, -2, 34], 0.5);
  m.use(C.shellGreen); m.turn([12, -5.5, 34], [[2.2, 0], [2.1, 0.15], [0, 0.15]], 16);
}

// Tray return, its back to a wall at +y: two belts going through the wall behind rubber strips. 150 wide, 30 deep.
function trayReturn(m, r) {
  box(m, WHITE, [-75, -14, 0], [75, 15, 29], 0.3);
  box(m, STEEL, [-75, -15, 29], [75, 15, 31], 0.3);
  box(m, RUBBER, [-73, -11, 30.9], [73, 9, 31.4]);
  for (const x of [-70, 70]) box(m, WHITE, [x - 5, -13, 31], [x + 5, 15, 74], 0.4);
  box(m, WHITE, [-75, -13, 60], [75, 15, 74], 0.4);
  box(m, C.black, [-65, 10, 31], [65, 11, 60]);
  m.use(C.grey); for (let i = 0; i < 22; i++) { const x = -62 + i * 5.9, w = (r() - 0.5) * 0.8; m.block([x - 2.7, 8.6 + w, 33 + r()], [x + 2.7, 9 + w, 60], 0); }
  for (let i = 0; i < 6; i++) if (r() < 0.8) tray(m, r, -52 + i * 20.8, -2, 31.45, -1, true);
}

// Trolley of trays, 26 x 22 x 66.
function trolley(m, r) {
  m.use(STEEL);
  for (const x of [-12, 12]) for (const y of [-10, 10]) m.tube([[x, y, 4], [x, y, 66]], 0.65, 6);
  for (const x of [-12, 12]) for (const z of [5, 65.4]) m.tube([[x, -10, z], [x, 10, z]], 0.6, 6);
  for (const y of [-10, 10]) for (const z of [5, 65.4]) m.tube([[-12, y, z], [12, y, z]], 0.6, 6);
  for (let i = 0; i < 9; i++) {
    const z = 9 + i * 6.2;
    m.use(STEEL); for (const x of [-11.6, 11.6]) m.block([x - 0.5, -10, z - 0.3], [x + 0.5, 10, z], 0);
    if (r() < 0.75) { box(m, C[TRAYS[Math.floor(r() * 3)]], [-11, -9, z], [11, 8, z + 0.6], 0.1); if (r() < 0.6) { plate(m, -3, 0, z + 0.6); glass(m, 7, 3, z + 0.6); } }
  }
  m.use(RUBBER); for (const x of [-12, 12]) for (const y of [-10, 10]) m.turn([x, y - 0.6, 1.8], [[0, 0], [1.8, 0], [1.8, 1.2], [0, 1.2]], 12, 1);
}

// Range of the kitchen under its hood, its back to a wall at +y: hobs with pots, two fryers, an oven. 150 wide, 34 deep.
function range(m, r) {
  box(m, C.grey, [-75, -15, 4], [75, 17, 34], 0.3);
  box(m, DARK, [-75, -13, 0], [75, 17, 4]);
  box(m, STEEL, [-75, -16, 34], [75, 17, 35.6], 0.3);
  for (let i = 0; i < 5; i++) {
    const x = -60 + i * 30;
    box(m, STEEL, [x - 14, -16, 6], [x + 14, -15, 28], 0.3);
    m.use(DARK); m.tube([[x - 9, -16, 25], [x - 9, -17.6, 25], [x + 9, -17.6, 25], [x + 9, -16, 25]], 0.4, 6, 0.6);
    m.use(C.black); for (const k of [-6, 0, 6]) m.turn([x + k, -17, 31], [[0, 0], [1, 0], [1, 1.2]], 10, 1);
    if (i < 3) {
      box(m, C.black, [x - 13, -13, 35.4], [x + 13, 13, 36.2], 0.1);
      const R = 6.5 + r() * 3, h = 7 + r() * 8;
      m.use(STEEL); m.turn([x, 1, 36.2], [[0, 0], [R, 0], [R, h], [R + 0.4, h + 0.2], [R - 0.3, h], [R - 0.3, h - 1.4], [0, h - 1.4]], 22);
      for (const k of [-1, 1]) m.tube([[x + k * R, -1.5, 34 + h], [x + k * (R + 2), -1.5, 34 + h], [x + k * (R + 2), 3.5, 34 + h], [x + k * R, 3.5, 34 + h]], 0.35, 6, 0.8);
    } else {
      box(m, C.black, [x - 12, -10, 35.4], [x + 12, 10, 35.8]);
      for (const k of [-1, 1]) { box(m, STEEL, [x + k * 6 - 5, -8, 35.8], [x + k * 6 + 5, 8, 38.6], 0.3); m.use(C.black); m.tube([[x + k * 6, -8, 38], [x + k * 6, -15, 41]], 0.6, 6); fries(m, r, x + k * 6, 0, 38.5, 3.6, 12); }
    }
  }
  box(m, WHITE, [-75, 15.6, 35.6], [75, 17, 74]);
  m.use(STEEL); // hood
  m.block([-78, -20, 80], [78, 17, 87], 0.3);
  m.block([-78, -20, 87], [78, 17, 108], 0.3, { fine: 1, bend: ([x, y, z]) => [x * (1 - (z - 87) * 0.012), y < 0 ? y + (z - 87) * 0.75 : y, z] });
  box(m, 'glow', [-60, -8, 79.6], [60, -4, 80.1]);
}

export default {
  canteen: { name: 'Table du RU', on: 'floor', afar: 300, looks: ['servie', 'finie', 'vide'], draw: canteen, top: () => [110, 32] },
  selfCounter: { name: 'Self du RU', on: 'floor', looks: Object.keys(DISHES), draw: selfCounter },
  trayStand: { name: 'Plateaux et couverts', on: 'wall', looks: [''], draw: trayStand },
  cashDesk: { name: 'Caisse du RU', on: 'floor', looks: [''], draw: cashDesk },
  trayReturn: { name: 'Dépose-plateaux', on: 'wall', looks: [''], draw: trayReturn },
  trolley: { name: 'Chariot de plateaux', on: 'floor', looks: [''], draw: trolley },
  range: { name: 'Fourneaux et hotte', on: 'wall', looks: [''], draw: range },
};
