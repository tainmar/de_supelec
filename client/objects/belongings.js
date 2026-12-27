// What students leave lying around.
import { TAU } from './shape.js';
import { C, STEEL, RUBBER } from './colors.js';

// Along x, its saddle upright. look: colour of the frame.
function bike(m, r, look = 'book1') {
  const R = 13.2, a = [-20, 0, R], b = [20, 0, R], crank = [-3.4, 0, 11.4], seat = [-8.6, 0, 29], head = [13.4, 0, 30.5], fork = [15.2, 0, 25];
  for (const c of [a, b]) {
    m.use(RUBBER); m.turn(c, Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * TAU; return [R - 0.7 + Math.cos(t) * 0.7, Math.sin(t) * 0.7]; }).toReversed(), 44, 1);
    m.use(STEEL); m.turn(c, [[R - 1.4, -0.6], [R - 2, -0.5], [R - 2, 0.5], [R - 1.4, 0.6]].toReversed(), 44, 1); m.turn(c, [[0, 1.6], [0.9, 1.4], [0.9, -1.4], [0, -1.6]], 12, 1);
    for (let i = 0; i < 18; i++) { const t = (i / 18) * TAU; m.tube([[c[0], i % 2 ? 1 : -1, c[2]], [c[0] + Math.cos(t) * (R - 1.6), 0, c[2] + Math.sin(t) * (R - 1.6)]], 0.06, 4); }
  }
  m.use(C[look]);
  for (const [p, q, w] of [[crank, seat, 0.75], [seat, head, 0.7], [crank, fork, 0.85], [[13, 0, 32], fork, 0.9]]) m.tube([p, q], w, 10);
  for (const s of [-1, 1]) { m.tube([[a[0], s * 1.6, a[2]], [crank[0], s * 0.9, crank[2]]], 0.4, 8); m.tube([[a[0], s * 1.6, a[2]], [seat[0], s * 0.6, seat[2] - 1]], 0.35, 8); m.tube([[fork[0], s * 0.5, fork[2]], [16.4, s * 1.7, 22.5], [b[0], s * 1.7, b[2]]], 0.45, 8, 2); }
  m.use(STEEL); m.tube([seat, [-9.7, 0, 34]], 0.45, 8); m.tube([[13, 0, 32], [12.6, 0, 35], [15, 0, 36]], 0.45, 8, 1); m.tube([[9.6, -9.5, 36.4], [15, -8.5, 36.4], [15.4, 0, 36], [15, 8.5, 36.4], [9.6, 9.5, 36.4]], 0.42, 8, 3);
  m.turn(crank, [[4, -1.2], [4, -1.5], [0, -1.5]], 26, 1); m.tube([[crank[0], -1.8, crank[2]], [crank[0] + 4.6, -2.2, crank[2] - 5]], 0.35, 6); m.tube([[crank[0], 1.8, crank[2]], [crank[0] - 4.6, 2.2, crank[2] + 5]], 0.35, 6);
  m.use(C.black); m.block([-15, -2.6, 34], [-5, 2.6, 36], 0.9, { bend: ([x, y, z]) => [x, y * (x > -9 ? 0.4 : 1), z + (x + 15) * 0.02] });
  for (const s of [-1, 1]) m.tube([[9.4, s * 9.5, 36.4], [13, s * 9, 36.4]], 0.65, 8); m.block([crank[0] + 3, -5.4, crank[2] - 5.8], [crank[0] + 6.4, -2.2, crank[2] - 4.8], 0.3); m.block([crank[0] - 6.4, 2.2, crank[2] + 4.6], [crank[0] - 3, 5.4, crank[2] + 5.6], 0.3);
}

// Leaning against a wall at +y.
function guitar(m) {
  const lean = ([x, y, z]) => [x, y - 7 + z * 0.17, z], R = (a) => { const s = Math.sin(a); return s < 0 ? 7.6 : 5.9; };
  const edge = (t) => { const a = t * TAU, z = Math.sin(a); return [Math.cos(a) * (R(a) * (1 - 0.32 * Math.exp(-(((z - 0.16) * 4) ** 2)))), 10 + z * 9.6]; };
  m.use('oak');
  for (const [y, s] of [[-1.8, 1], [1.8, -1]]) m.sheet((u, v) => { const [x, z] = edge(s > 0 ? u : 1 - u); return lean([x * v, y, 10.5 + (z - 10.5) * v]); }, 44, 4, { both: true });
  m.use(C.book1); m.sheet((u, v) => { const [x, z] = edge(u); return lean([x, 1.8 - 3.6 * v, z]); }, 44, 2, { both: true });
  m.use(C.black); m.sheet((u, v) => lean([Math.cos(u * TAU) * 2 * v, -1.9, 12.6 + Math.sin(u * TAU) * 2 * v]), 24, 1, { both: true });
  m.block([-0.95, -2.5, 13.5], [0.95, -1.6, 34], 0.3, { fine: 1, bend: lean }); m.block([-2.6, -2.2, 5.6], [2.6, -1.7, 6.6], 0.2, { fine: 1, bend: lean }); m.block([-1.4, -1.9, 34], [1.4, -1, 39.5], 0.4, { bend: lean });
  m.use(STEEL); for (let i = 0; i < 6; i++) m.tube([lean([-1 + i * 0.4, -2.65, 6.2]), lean([-0.7 + i * 0.28, -2.65, 35])], 0.045, 4);
}

function backpack(m, r, look = 'fabricOchre') {
  m.use(look);
  const lean = ([x, y, z]) => [x * (1 - z * 0.006), y + z * 0.16, z];
  m.block([-6.5, -4, 0], [6.5, 3.5, 18], 3.2, { swell: [0.6, 1.2, 0.4], bend: lean }); m.block([-5, -6.6, 1.5], [5, -3.6, 9.5], 1.6, { swell: [0, 0.8, 0], bend: lean });
  m.use(C.black); for (const s of [-1, 1]) m.tube([[s * 4, 6, 15], [s * 5.4, 9, 9], [s * 4.6, 5, 2]], 0.5, 6, 3); m.tube([[-1.6, 2.6, 17.8], [-1.6, 3, 20.4], [1.6, 3, 20.4], [1.6, 2.6, 17.8]], 0.35, 6, 1);
}

// A pair of trainers, toes towards -y. Sole and upper are hulls: a width and a height at each point from toe (0) to heel (1).
function shoes(m, r) {
  const color = C[['shellOrange', 'book2', 'black', 'book1'][Math.floor(r() * 4)]];
  const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const width = (v) => 1.95 * Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - v / 0.28, (v - 0.86) / 0.14) ** 2)) * (1 - 0.24 * ease(0.35, 0.6, v));
  const height = (v) => 1.7 + 2.7 * ease(0.15, 0.6, v) + 0.5 * ease(0.8, 0.97, v);
  const flat = (x) => Math.sign(x) * Math.abs(x) ** 0.55;
  for (const s of [-1, 1]) {
    const a = s * 0.12 + (r() - 0.5) * 0.5, back = r() * 2;
    const place = (x, v, z) => { const y = -6 + 12 * v; return [s * 3.2 + x * Math.cos(a) - y * Math.sin(a), y * Math.cos(a) + x * Math.sin(a) + back * s, z + 0.7 * Math.max(0, 1 - v / 0.25) ** 2]; };
    const hull = (k, z0, h) => m.sheet((u, w) => {
      const v = 0.5 - 0.5 * Math.cos(Math.PI * w), t = -u * TAU;
      return place(flat(Math.cos(t)) * width(v) * k, v, z0 + h(v) * (0.5 + 0.5 * flat(Math.sin(t))));
    }, 24, 22);
    m.use(C.paper); hull(1, 0, () => 1.15);
    m.use(color); hull(0.9, 0.8, height);
    m.use(C.black); m.sheet((u, w) => { const v = 0.6 + 0.32 * w; return place((u * 2 - 1) * 1.05 * Math.sqrt(Math.max(0, 1 - (2 * w - 1) ** 2)), v, 0.85 + height(v)); }, 8, 12);
    m.use(C.paper);
    for (const v of [0.3, 0.37, 0.44, 0.51]) m.tube([place(-0.95, v, 0.7 + height(v)), place(0, v + 0.015, 0.95 + height(v)), place(0.95, v, 0.7 + height(v))], 0.13, 6, 0.5);
  }
}

export default {
  bike: { name: 'Vélo', on: 'floor', looks: ['book1', 'book2', 'book3'], draw: bike },
  guitar: { name: 'Guitare', on: 'wall', looks: [''], draw: guitar },
  backpack: { name: 'Sac à dos', on: 'wall', looks: ['fabricOchre', 'fabricRed', 'fabricBlue'], draw: backpack },
  shoes: { name: 'Baskets', on: 'floor', looks: [''], draw: shoes },
};
