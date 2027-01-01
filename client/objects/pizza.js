// The pizza stand of the cafeteria and its conveyor oven, tables, bins. Customers are on the side of -y. The coffee counter
// is in cafeteria.js.
// What stands on a counter is modelled from 0: the map lifts it (key "height" of its entity).
import { TAU, at, pick } from './shape.js';
import { C, WHITE, DARK, STEEL, RIM } from './colors.js';
import { cup, bottle, fruit } from './small.js';

const sizes = (look) => look.split(' ')[0].split('x').map(Number);

// ---------- Food ----------

function sandwich(m, x, y, z, a) {
  const put = at(x, y, a), layer = (c, z0, z1, w, d, r) => { m.use(c); m.block([-w, -d, z + z0], [w, d, z + z1], r, { fine: 1, bend: put }); };
  layer(C.crust, 0, 1.3, 5.2, 1.7, 0.6); layer(C.cheese, 1.2, 1.5, 4.9, 1.9, 0.1); layer(C.tomato, 1.5, 1.8, 4.8, 1.75, 0.1); layer(C.salad, 1.75, 2.1, 5, 2.05, 0.15);
  layer(C.crust, 2, 3.7, 5.2, 1.7, 0.9);
  layer(C.paper, -0.05, 2.9, 1.9, 2.1, 0.5); // paper band
}

// Baked pizza lying flat, some of its eight slices already gone.
function pie(m, r, x, y, z, R = 9) {
  const topping = [[C.tomato, C.paper], [C.olive, C.tomato], [C.salad, C.olive], [C.shellOrange, C.paper]][Math.floor(r() * 4)], left = 5 + Math.floor(r() * 4), spin = r() * TAU;
  for (let i = 0; i < left; i++) {
    const a0 = spin + (i / 8) * TAU, put = (t, d, h) => { const a = a0 + 0.02 + t * (TAU / 8 - 0.04); return [x + Math.cos(a) * d + Math.cos(a0 + 0.39) * 0.15, y + Math.sin(a) * d + Math.sin(a0 + 0.39) * 0.15, z + h]; };
    m.use(C.crust);
    m.tube(Array.from({ length: 5 }, (_, k) => put(k / 4, R - 0.5, 0.65)), 0.62, 7, 0.3);
    for (const e of [0, 1]) m.sheet((u, v) => put(e, (e ? u : 1 - u) * (R - 0.5), v * 0.55), 1, 1);
    m.use(C.tomato); m.sheet((u, v) => put(u, v * (R - 0.6), 0.55), 4, 1);
    m.use(C.cheese); m.sheet((u, v) => put(0.05 + u * 0.9, 0.6 + v * (R - 2), 0.62 + 0.12 * Math.sin(u * 9 + i) * Math.sin(v * 8)), 4, 4);
    for (let k = 0; k < 3; k++) { const p = put(0.2 + r() * 0.6, R * (0.35 + 0.18 * k), 0.68); m.use(topping[k % 2]); m.turn(p, [[0.85 - k * 0.12, 0], [0.75 - k * 0.12, 0.14], [0, 0.17]], 9); }
  }
}

// ---------- Counters ----------

// Piece of a counter, its front in glazed tiles. look: width x depth x height.
function bar(m, r, look = '96.7x36x41') {
  const [w, d, h] = sizes(look), W = w / 2, D = d / 2, nx = Math.round(w / 8), nz = Math.round((h - 6) / 4), sx = w / nx, sz = (h - 6) / nz;
  m.use(DARK); m.block([-W, -D + 4, 0], [W, D - 2, 4], 0);
  m.use(C.grey); m.block([-W, -D + 2, 3.6], [W, D - 1, h - 2], 0);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { // laid straight, one row of red ones under the top
    m.use(j === nz - 1 ? C.paintRed : C.paintWhite);
    m.block([-W + i * sx + 0.12, -D + 1.4, 3.8 + j * sz + 0.12], [-W + (i + 1) * sx - 0.12, -D + 2.2, 3.8 + (j + 1) * sz - 0.12], 0.14, { fine: 1 });
  }
  m.use(STEEL); m.block([-W, -D + 1.9, 3.4], [W, -D + 2.6, 4.4], 0); // kick plate
  for (const x of [-W, W]) { m.use('oak'); m.block([Math.max(-W, x - 0.6), -D + 2, 3.6], [Math.min(W, x + 0.6), D - 1, h - 2], 0, { grain: 2 }); }
  m.use(WHITE); m.block([-W, -D, h - 2.2], [W, D, h], 0.35);
}

// Till: its screen towards +y, a card reader and a small display for the customer.
function till(m) {
  m.use(C.black);
  m.block([-7.5, -5, 0], [7.5, 8, 3.4], 0.5); m.block([-1.6, -1.2, 3], [1.6, 0.8, 9], 0.4, { fine: 1 });
  const lean = ([x, y, z]) => [x, y - (z - 9) * 0.35, z];
  m.block([-7.8, -0.5, 6.5], [7.8, 1, 17.5], 0.5, { bend: lean });
  m.use('screen'); m.sheet((u, v) => lean([7.1 - u * 14.2, 1.08, 7.2 + v * 9.6]), 1, 1);
  m.use(C.black); m.block([-3.6, -4, 9], [3.6, -3, 12], 0.3, { fine: 1 });
  m.use(C.shellGreen); m.sheet((u, v) => [-3 + u * 6, -4.05, 9.6 + v * 1.8], 1, 1);
  m.use(C.grey); m.block([10, -3, 0], [16, 5, 5], 0.8); // receipts
  m.use(C.paper); m.sheet((u, v) => [10.9 + u * 4.2, 1 - Math.sin(v * 1.4) * 1.2, 5 + v * 4], 1, 5, { both: true });
  const put = at(-13, -7, 0.25), slope = ([x, y, z]) => put([x, y, z + (y + 3.6) * 0.22]);
  m.use(DARK); m.block([-1.8, -3.6, 0], [1.8, 3.6, 1.3], 0.4, { bend: slope, fine: 1 });
  m.use('screen'); m.sheet((u, v) => slope([-1.3 + u * 2.6, 0.9 + v * 2, 1.34]), 1, 1);
  m.use(C.grey); for (let i = 0; i < 9; i++) m.block([-1.2 + (i % 3) * 0.9, -2.8 + Math.floor(i / 3) * 1.1, 1.2], [-0.6 + (i % 3) * 0.9, -2.1 + Math.floor(i / 3) * 1.1, 1.5], 0, { bend: slope });
}

// ---------- Pizza stand ----------

// Conveyor oven: a steel tunnel on legs that the belt crosses from end to end, open at both ends. The belt itself and its
// pizzas move: see addPizzaOven in ../render/world.js.
function oven(m) {
  m.use(STEEL);
  // tunnel, in one piece around the opening (44 to 58)
  m.block([-56, -26, 30], [56, 26, 44], 1.6); m.block([-56, -26, 58], [56, 26, 84], 2.4);
  for (const s of [-1, 1]) m.block([-56, s > 0 ? 20.5 : -26, 42], [56, s > 0 ? 26 : -20.5, 60], 0);
  m.use(C.black); m.block([-30, -20.5, 44], [30, 20.5, 44.4], 0); m.block([-30, -20.5, 57.6], [30, 20.5, 58], 0);
  m.use('glow'); for (const x of [-18, 0, 18]) m.tube([[x, -19, 57], [x, 19, 57]], 0.35, 6); // heating bars, seen from the ends
  // hoods over both openings
  for (const s of [-1, 1]) { m.use(RIM); m.block([s > 0 ? 55 : -59, -22.5, 57], [s > 0 ? 59 : -55, 22.5, 62], 0.5, { fine: 1, bend: ([x, y, z]) => [x - s * Math.max(0, (z - 58) * 0.7) * (Math.abs(x) > 56 ? 1 : 0), y, z] }); }
  // front door, its window and its handle
  m.use(RIM); m.block([-46, -27.2, 45], [18, -25.6, 80], 0.8);
  m.use(C.glass); m.block([-38, -27.7, 52], [10, -27, 70], 0.7, { fine: 1 });
  m.use(C.ember); for (const z of [55.5, 66.5]) m.block([-35, -27.85, z], [7, -27.6, z + 0.7], 0);
  m.use(C.black); m.tube([[-36, -27, 75.5], [-36, -30, 75.5], [8, -30, 75.5], [8, -27, 75.5]], 0.75, 9, 1.4);
  // controls
  m.block([24, -27.4, 52], [50, -25.6, 80], 0.8);
  m.use('screen'); m.sheet((u, v) => [27 + u * 20, -27.5, 71 + v * 6], 1, 1);
  for (const [i, c] of [C.paintRed, C.shellGreen, C.cheese].entries()) { m.use(c); m.turn([30 + i * 7, -27.3, 66], [[0, -1.1], [1.2, -0.9], [1.4, 0]], 14, 1); }
  for (const x of [31.5, 42.5]) { m.use(RIM); m.turn([x, -27.3, 58], [[0, -1.8], [2.2, -1.8], [2.6, 0]], 18, 1); m.use(C.paper); m.block([x - 0.25, -29.25, 58], [x + 0.25, -29, 60], 0); }
  // vents, rivets
  m.use(C.black); for (let i = 0; i < 22; i++) m.block([-44 + i * 4, -26.15, 34], [-42 + i * 4, -25.8, 40], 0);
  m.use(RIM); for (const x of [-53, 53]) for (const z of [33, 41, 62, 71, 80]) m.turn([x, -26, z], [[0, -0.35], [0.6, -0.2], [0.7, 0]], 8, 1);
  // legs on castors
  for (const x of [-49, 49]) for (const y of [-21, 21]) { m.use(STEEL); m.block([x - 2, y - 2, 5], [x + 2, y + 2, 31], 0.4, { fine: 1 }); m.use(C.black); m.turn([x, y - 1, 2.4], [[0, 0], [2.4, 0], [2.4, 2], [0, 2]], 16, 1); m.use(RIM); m.block([x - 1.2, y - 1.6, 2.4], [x + 1.2, y + 1.6, 5.4], 0.2, { fine: 1 }); }
  m.use(STEEL); m.block([-49, -20, 12], [49, 20, 13], 0.3, { fine: 1 });
  for (const [x, n] of [[-30, 5], [-4, 7]]) for (let i = 0; i < n; i++) { m.use(C.card); m.block([x - 12, -12, 13 + i * 2.2], [x + 12, 12, 15.05 + i * 2.2], 0.18, { fine: 1 }); }
  // flue
  m.use(STEEL); m.block([-18, -12, 83], [18, 12, 94], 0.6, { bend: ([x, y, z]) => { const k = 1 - Math.max(0, z - 84) * 0.028; return [x * k, y * (k * 0.4 + 0.6), z]; } });
  m.turn([0, 0, 0], [[10, 92], [10, 141]], 26); m.use(RIM); for (const z of [94, 109, 125, 139]) m.turn([0, 0, z], [[10, 0], [10.7, 0.2], [10.7, 1.4], [10, 1.6]], 26);
  // frame of the belt
  for (const s of [-1, 1]) {
    m.use(STEEL); m.block([-112, s > 0 ? 20 : -21.6, 42.6], [112, s > 0 ? 21.6 : -20, 48], 0.4, { fine: 1 });
    m.block([s > 0 ? 57 : -111, -20, 43.2], [s > 0 ? 111 : -57, 20, 43.8], 0); // crumb tray
    m.use(RIM); m.tube([[s * 111, -21, 46], [s * 111, 21, 46]], 1.1, 10);
    for (const y of [-18.5, 18.5]) { m.use(STEEL); m.block([s * 105.5 - 1.2, y - 1.2, 1], [s * 105.5 + 1.2, y + 1.2, 43], 0.25, { fine: 1 }); m.use(C.black); m.turn([s * 105.5, y, 0], [[1.7, 0], [1.7, 0.6], [0.8, 1.2]], 12); }
    m.use(STEEL); m.tube([[s * 105.5, -18.5, 12], [s * 105.5, 18.5, 12]], 0.7, 8);
  }
}

// Refrigerated table where the pizzas are made, its back to a wall at +y. look: width x depth x height, then what is on it.
function prep(m, r, look = '106x28x37 garnitures') {
  const [w, d, h] = sizes(look), W = w / 2, D = d / 2, n = Math.round(w / 34), s = w / n, what = look.split(' ')[1];
  m.use(C.black); m.block([-W + 1, -D + 3, 0], [W - 1, D, 4], 0);
  m.use(STEEL); m.block([-W, -D + 1.4, 4], [W, D, h - 1.6], 0); m.block([-W, -D, h - 1.8], [W, D, h], 0.4);
  for (let i = 0; i < n; i++) {
    const x = -W + i * s;
    m.use(C.grey); m.block([x + 0.6, -D + 0.5, 5], [x + s - 0.6, -D + 1.6, h - 6.4], 0.4, { fine: 1 });
    m.use(C.black); m.block([x + 2, -D + 0.2, h - 9.4], [x + s - 2, -D + 0.9, h - 7.8], 0.3, { fine: 1 });
    m.block([x + 0.6, -D + 1, h - 5.8], [x + s - 0.6, -D + 1.6, h - 2.4], 0);
    m.use('screen'); if (i === 0) m.sheet((u, v) => [x + 4 + u * 4, -D + 0.95, h - 5 + v * 1.6], 1, 1);
  }
  m.raise(h);
  if (what === 'garnitures') {
    const tubs = Math.floor((w - 8) / 9), t = (w - 6) / tubs, food = [[C.tomato, 0], [C.cheese, 1], [C.paper, 1], [C.olive, 2], [C.salad, 1], [C.tomato, 2], [C.crust, 2], [C.shellOrange, 1], [C.glassBrown, 2], [C.cheese, 2]];
    m.use(STEEL); m.block([-W + 2, 1.5, 0], [W - 2, 12.6, 5], 0.4, { fine: 1, bend: ([x, y, z]) => [x, y, z * (0.72 + 0.28 * (y / 12.6))] });
    for (let i = 0; i < tubs; i++) {
      const x = -W + 3 + (i + 0.5) * t, [c, kind] = food[(i + Math.floor(r() * 2)) % food.length], z = (y) => 5 * (0.72 + 0.28 * (y / 12.6));
      m.use(C.black); m.sheet((u, v) => { const y = 2.4 + v * 9.2; return [x + (u - 0.5) * (t - 1), y, z(y) + 0.06]; }, 1, 1);
      m.use(c); m.sheet((u, v) => { const y = 2.8 + v * 8.4; return [x + (u - 0.5) * (t - 1.8), y, z(y) + 0.15 + (kind ? 0.9 : 0.2) * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)]; }, 5, 5);
      if (kind) for (let k = 0; k < 14; k++) { const y = 3.6 + r() * 6.8, px = x + (r() - 0.5) * (t - 3), top = z(y) + 0.5; if (kind === 1) m.tube([[px, y, top], [px + (r() - 0.5) * 2, y + (r() - 0.5) * 2, top + 0.8 * r()]], 0.22, 4); else m.turn([px, y, top], [[0.8, 0], [0.7, 0.3], [0, 0.4]], 8); }
    }
    m.use(C.crust); for (const x of [-W * 0.45, W * 0.4]) { m.use('oak'); m.block([x - 11, -13, 0], [x + 11, 0.8, 0.8], 0.3, { fine: 1 }); }
    m.use(C.paper); m.turn([-W * 0.45, -6, 0.8], [[0, 0.5], [5.6, 0.5], [6.1, 0.7], [6.2, 0.2], [6, 0]].reverse(), 24);
    m.use(C.tomato); m.turn([-W * 0.45, -6, 1.32], [[5, 0], [4.7, 0.05], [0, 0.06]], 22);
  } else if (what === 'pate') {
    m.use('oak'); m.block([-W + 5, -11, 0], [-W + 47, 9, 1], 0.3);
    m.use(C.paper); for (let i = 0; i < 7; i++) m.turn([-W + 11 + (i % 4) * 8.4, -6 + Math.floor(i / 4) * 8.4, 1], [[3.2, 0], [3.3, 0.8], [2.7, 2], [1.5, 2.7], [0, 2.9]], 16);
    m.use('oak'); m.tube([[-W + 38, 7, 2.4], [-W + 44, -7, 2.4]], 1.4, 12); m.tube([[-W + 36.8, 9.6, 2.4], [-W + 45.2, -9.6, 2.4]], 0.6, 8);
    m.use(STEEL); m.turn([-W + 58, 1, 0], [[0, 0], [6, 0], [6.2, 8], [5.9, 8], [5.7, 5.5], [0, 5.5]], 26); m.use(C.tomato); m.turn([-W + 58, 1, 5.6], [[5.7, 0], [0, 0.1]], 22);
    m.use(STEEL); m.tube([[-W + 57, 1, 5], [-W + 62, -2, 11], [-W + 66, -5, 13]], 0.35, 7, 1);
  } else if (what === 'assiettes') {
    m.use(C.paper); m.block([18, 0, 0], [29, 9, 13], 1.8, { swell: [0.8, 0.8, 0.3] }); m.use(C.book2); m.block([20, -0.75, 4], [27, 0, 9], 0.2, { fine: 1 }); // flour
    bottle(m, r, -W + 8, 5, 0); bottle(m, r, -W + 13, 7, 0); for (let i = 0; i < 8; i++) { m.use(C.paper); m.turn([-W + 26, 3, i * 0.7], [[0, 0], [4, 0], [6.4, 0.8], [6.3, 1], [3.9, 0.3], [0, 0.3]], 22); } }
}

// Pizzas on boards, by the slice, with their server.
function slices(m, r) {
  for (const x of [-32, 0, 32]) {
    m.use('oak'); m.turn([x, 0, 0], [[0, 0], [11.4, 0], [11.7, 0.4], [11.4, 1], [0, 1]], 32);
    pie(m, r, x, 0, 1, 10);
  }
  m.use(STEEL); const put = at(16, -9, 0.3);
  m.sheet((u, v) => put([(u - 0.5) * 3.6 * v, -v * 4.4, 0.4]), 2, 1, { both: true }); m.use(C.black); m.tube([put([0, 0, 0.5]), put([0, 1.5, 1.4]), put([0, 7, 1.6])], 0.45, 7, 0.8);
}

// Hot oil, napkins, plates, for the counter.
function condiments(m, r) {
  for (const [x, c] of [[-13, C.shellOrange], [-9, C.cheese]]) {
    m.use(c); m.turn([x, 0, 0], [[0, 0], [1.5, 0], [1.6, 0.4], [1.6, 6], [0.6, 8.2], [0.55, 9.6]], 16);
    m.use(C.paintRed); m.turn([x, 0, 0], [[1.64, 2], [1.64, 4.6]], 16); m.use(STEEL); m.turn([x, 0, 9.4], [[0.7, 0], [0.7, 0.8], [0.25, 1.1], [0.2, 2.2], [0, 2.2]], 10);
  }
  m.use(STEEL); m.block([-4, -3, 0], [3.5, 3, 6], 0.6); m.use(C.paper); m.block([-3.2, -3.3, 1.2], [2.7, -2, 4.8], 0.1, { fine: 1 });
  for (let i = 0; i < 12; i++) m.turn([12, 0, i * 0.55], [[0, 0], [3.8, 0], [5.6, 0.7], [5.5, 0.85], [3.7, 0.25], [0, 0.25]], 22);
}

// Pile of pizza boxes. look: how many.
function boxes(m, r, look = '9') {
  for (let i = 0; i < Number(look); i++) { const put = at((r() - 0.5) * 1.6, (r() - 0.5) * 1.6, (r() - 0.5) * 0.14), z = i * 2.2; m.use(C.card); m.block([-12, -12, z], [12, 12, z + 2.05], 0.18, { fine: 1, bend: put }); m.use(C.book1); m.sheet((u, v) => put([(u - 0.5) * 13, -12.06, z + 0.6 + v * 0.8]), 1, 1); }
  m.use(C.book1); m.sheet((u, v) => { const a = u * TAU, z = Number(look) * 2.2 - 0.1; return [Math.cos(a) * v * 6, Math.sin(a) * v * 6, z]; }, 24, 1);
}

// ---------- Hall ----------

// High table to eat standing, 50 high, 32 across.
function standing(m, r) {
  m.use(C.black); m.turn([0, 0, 47.8], [[0, 0], [15.2, 0], [15.7, 0.7]], 40);
  m.use('oak'); m.turn([0, 0, 48.4], [[15.7, 0], [16, 0.3], [16, 1.2], [15.7, 1.55]], 40);
  m.use(WHITE); m.turn([0, 0, 48.4], [[15.75, 1.5], [15.5, 1.6], [0, 1.6]], 40);
  m.use(STEEL);
  m.turn([0, 0, 0], [[0, 0], [10, 0], [10.2, 0.4], [9.7, 0.9], [3, 1.7], [2, 2.8], [1.7, 4], [1.7, 45], [2.4, 46], [6.5, 47.8]], 32);
  m.turn([0, 0, 13], [[8.7, 0], [9.3, 0.6], [8.7, 1.2], [8.1, 0.6], [8.7, 0]], 32); // foot rest
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; m.tube([[Math.cos(a) * 1.5, Math.sin(a) * 1.5, 13.6], [Math.cos(a) * 8.4, Math.sin(a) * 8.4, 13.6]], 0.4, 6); }
  const a = r() * TAU, k = r();
  for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { const b = a + 0.9 + i * 1.7; if (r() < 0.75) cup(m, r, Math.cos(b) * 9.5, Math.sin(b) * 9.5, 50); else bottle(m, r, Math.cos(b) * 9, Math.sin(b) * 9, 50); }
  if (k < 0.45) { m.use(C.card); m.turn([Math.cos(a) * 7, Math.sin(a) * 7, 50], [[0, 0], [4.6, 0], [5.4, 0.6], [5.3, 0.7], [4.5, 0.2], [0, 0.2]], 24); sandwich(m, Math.cos(a) * 7, Math.sin(a) * 7, 50.2, a); }
  else if (k < 0.7) { const put = at(Math.cos(a) * 7, Math.sin(a) * 7, a); m.use(C.paper); m.sheet((u, v) => put([(u - 0.5) * 9, (v - 0.5) * 12, 50.35 + 0.25 * Math.sin(u * 5)]), 4, 1); m.use(C.book2); m.sheet((u, v) => put([(u - 0.5) * 7.4, 3 + v * 1.6, 50.45 + 0.25 * Math.sin((0.09 + u * 0.82) * 5)]), 4, 1); }
}

// Litter bin with a swing lid, its bag showing. look: colour, across x height.
function litter(m, r, look = 'paintRed 16x45') {
  const [color, size] = look.split(' '), [w, h] = size.split('x').map(Number), R = w / 2, z = h - R * 1.25;
  m.use(C.black); m.turn([0, 0, 0], [[0, 0], [R * 0.9, 0], [R * 0.93, 1.6]], 30);
  m.use(C[color] ?? STEEL); m.turn([0, 0, 0], [[R * 0.92, 1.4], [R * 0.96, 2], [R * 0.96, z - 1.4], [R * 0.93, z - 0.8]], 36);
  m.use(STEEL); for (const y of [2.2, z - 3]) m.turn([0, 0, y], [[R * 0.96, 0], [R, 0.25], [R, 1.1], [R * 0.96, 1.35]], 36);
  m.use(C.black); m.turn([0, 0, z], [[R * 0.93, -1], [R * 1.0, -0.6], [R * 0.99, 0.5], [R * 0.9, 0.9]], 36); // bag folded over the edge
  m.use(STEEL); // dome, cut open in front for the flap
  const top = h - z - 0.4, dome = (a, t, k = 1) => { const c = Math.cos(t * Math.PI / 2) ** 0.55 * R * 0.95 * k; return [Math.cos(a) * c, Math.sin(a) * c, z + 0.4 + Math.sin(t * Math.PI / 2) * top * k]; };
  m.sheet((u, v) => dome(-Math.PI / 2 + 0.75 + u * (TAU - 1.5), v * 0.72), 28, 7); m.sheet((u, v) => dome(u * TAU, 0.72 + v * 0.28), 30, 4); m.sheet((u, v) => dome(-Math.PI / 2 - 0.75 + u * 1.5, v * 0.12), 8, 1);
  m.use(C.black); m.sheet((u, v) => dome(-Math.PI / 2 - 0.75 + u * 1.5, 0.12 + v * 0.6, 0.93), 8, 5);
  m.use(RIM); m.sheet((u, v) => { const p = dome(-Math.PI / 2 - 0.62 + u * 1.24, 0.2 + v * 0.44, 0.96); return [p[0], p[1] + (1 - v) * 0.8, p[2]]; }, 8, 4);
  m.use(C.paper); m.sheet((u, v) => { const a = -Math.PI / 2 - 0.35 + u * 0.7; return [Math.cos(a) * R * 0.972, Math.sin(a) * R * 0.972, z * 0.62 + v * 5]; }, 6, 1);
  m.use(C.black); m.sheet((u, v) => { const a = -Math.PI / 2 - 0.12 + u * 0.24; return [Math.cos(a) * R * 0.985, Math.sin(a) * R * 0.985, z * 0.62 + 1 + v * 3]; }, 3, 1);
}

// Sorting point: three openings on each side, one per kind of waste. 34 x 34 x 56.
function sorting(m) {
  m.use(C.black); m.block([-15.6, -15.6, 0], [15.6, 15.6, 3], 0.3, { fine: 1 });
  m.use('oak'); m.block([-16.6, -16.6, 2.6], [16.6, 16.6, 38], 0.8, { grain: 2 });
  m.use(DARK); m.block([-16.9, -16.9, 38], [16.9, 16.9, 53], 0.9);
  m.use(STEEL); m.block([-17, -17, 53], [17, 17, 56], 1);
  const kinds = [C.cheese, C.shellGreen, C.grey];
  for (const s of [-1, 1]) for (const [i, c] of kinds.entries()) {
    const x = (i - 1) * 10.8, y = 16.9 * s;
    const plate = (X0, X1, Z0, Z1, out, r) => m.block([X0, Math.min(y, y + s * out), Z0], [X1, Math.max(y, y + s * out), Z1], r, { fine: 1 });
    m.use(c); plate(x - 4.8, x + 4.8, 39.5, 51.8, 0.35, 0.15);
    m.use(C.black); if (i === 1) m.sheet((u, v) => { const a = u * TAU; return [x + s * Math.cos(a) * v * 3, y + s * 0.42, 46.8 + Math.sin(a) * v * 3]; }, 22, 1); else plate(x - 3.8, x + 3.8, i ? 43.4 : 45, 49.4, 0.42, 0);
    m.use(C.paper); plate(x - 2.4, x + 2.4, 40.4, 42.2, 0.42, 0);
    m.use(C.black); m.block([x - 5.35, Math.min(16.5 * s, 16.75 * s), 4], [x - 5.1, Math.max(16.5 * s, 16.75 * s), 37], 0); m.tube([[x + 2.8, 16.6 * s, 28], [x + 2.8, 17.6 * s, 28], [x + 2.8, 17.6 * s, 33], [x + 2.8, 16.6 * s, 33]], 0.3, 6, 0.5);
    m.use(c); m.block([x - 4, Math.min(16.5 * s, 16.72 * s), 24], [x, Math.max(16.5 * s, 16.72 * s), 28], 0);
  }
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
function bistro(m, r, look) {
  m.use(C.black); m.block([-24, -13, 28], [24, 13, 28.9], 0.45);
  m.use(look === 'jaune' ? C.cheese : WHITE); m.block([-23.8, -12.8, 28.7], [23.8, 12.8, 29.5], 0.3);
  m.use(C.black);
  m.turn([0, 0, 0], [[0, 0], [10.6, 0], [10.8, 0.5], [9, 1], [2.4, 1.7], [1.6, 3], [1.5, 26], [4, 27.6], [4, 28], [0, 28]], 26);
  for (const x of [-11, 11]) {
    const k = r();
    if (k < 0.55) { // tray
      const t = x + (r() - 0.5) * 2;
      m.note('tray', t, -2);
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

export default {
  oven: { name: 'Four à pizza à convoyeur', on: 'floor', looks: [''], draw: oven },
  prep: { name: 'Plan de travail pizza', on: 'wall', looks: ['106x28x37 garnitures', '106x28x37 pate', '90x38x38 assiettes'], draw: prep },
  slices: { name: 'Pizzas à la part', on: 'floor', looks: [''], draw: slices },
  boxes: { name: 'Cartons à pizza', on: 'floor', looks: ['9', '6'], draw: boxes },
  condiments: { name: 'Huile, serviettes, assiettes', on: 'floor', looks: [''], draw: condiments },
  bar: { name: 'Comptoir', on: 'floor', looks: ['96.7x36x41'], draw: bar },
  till: { name: 'Caisse', on: 'floor', looks: [''], draw: till },
  standing: { name: 'Mange-debout', on: 'floor', afar: 300, looks: [''], draw: standing },
  bistro: { name: 'Table de cafétéria', on: 'floor', looks: ['', 'jaune'], draw: bistro, top: () => [48, 26] },
  bench: { name: 'Banquette verte', on: 'wall', looks: [''], draw: bench },
  litter: { name: 'Poubelle de couloir', on: 'floor', looks: ['paintRed 16x45', 'inox 18x31'], draw: litter },
  sorting: { name: 'Borne de tri', on: 'floor', looks: [''], draw: sorting },
};
