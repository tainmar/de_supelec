// Shelves, kitchen, television unit.
import { C, WHITE, DARK, STEEL, RED } from './colors.js';
import { books, cup, bottle, pot } from './small.js';

// Against a wall at +y. look: width x height.
function shelf(m, r, look = '40x76') {
  const [W, h] = look.split('x').map(Number), w = W / 2, n = Math.max(2, Math.round(h / 15));
  m.use('oak');
  for (const s of [-1, 1]) m.block([s * (w - 0.6) - 0.6, -11, 0], [s * (w - 0.6) + 0.6, 0, h], 0.25, { grain: 2 });
  m.block([-w + 1, -0.8, 2], [w - 1, -0.2, h], 0.1);
  for (let i = 0; i <= n; i++) {
    const z = 2 + (i * (h - 3)) / n;
    m.use('oak'); m.block([-w + 1.1, -10.8, z], [w - 1.1, -0.4, z + 1], 0.2);
    if (i === n) continue;
    const room = (h - 3) / n - 1.5;
    const a = -w + 2, b = w - 2, cut = a + (b - a) * (0.45 + r() * 0.5);
    books(m, r, a, cut, -1.4, z + 1, Math.min(room, 11.5), { against: true });
    if (b - cut > 9) {
      if (r() < 0.45) { m.use(C[['shellOrange', 'card', 'fabricGreen'][Math.floor(r() * 3)]]); m.block([cut + 1, -9.6, z + 1], [Math.min(b, cut + 12), -1.5, z + 1 + Math.min(room, 7.5)], 0.6); }
      else if (r() < 0.6) pot(m, r, (cut + b) / 2, -5.5, z + 1, 0.55);
    }
  }
}

// Low unit against a wall at +y, with a television, a console and its pads.
function tv(m, r) {
  m.use('oak'); m.block([-26, -13, 13], [26, 0, 14.4], 0.4); m.block([-26, -13, 4], [26, 0, 5.4], 0.4);
  for (const x of [-25.4, 0, 25.4]) m.block([x - 0.6, -12.8, 4], [x + 0.6, 0, 14], 0.2);
  for (const x of [-23, 23]) for (const y of [-11, -2]) m.turn([x, y, 0], [[0.6, 0], [1, 4]], 10);
  m.use(C.black); m.block([-19, -5.4, 17], [19, -3.4, 39], 0.5); m.block([-8, -8.5, 14.4], [8, -1.5, 15], 0.3); m.block([-2, -5, 15], [2, -4, 18], 0.2);
  m.use('screen'); m.sheet((u, v) => [-18.2 + u * 36.4, -5.45, 17.9 + v * 20.2], 1, 1);
  m.use(C.black); m.block([-20, -11, 5.4], [-7, -2, 8.4], 0.4); m.block([9, -10, 14.4], [14, -7, 15.6], 0.6);
  m.tube([[-13, -11, 6], [-15, -16, 0.4], [-8, -21, 0.4], [-9, -25, 0.8]], 0.15, 5, 3); m.block([-11.5, -28, 0], [-6, -24.6, 1.4], 0.7);
  books(m, r, 2, 24, -2, 5.4, 7);
}

// Kitchenette in a recess of the corridor, as in the flats of the residences: 1.25 m wide, all in one, small fridge under the
// worktop, two hot plates, a sink, two shelves.
function kitchen(m, r) {
  m.use(C.black); m.block([-24.4, -7, 0], [24.4, 9, 3], 0.2, { fine: 1 });
  m.use(WHITE); m.block([-24.6, -8, 3], [24.6, 9.8, 34.6], 0.2, { fine: 1 });
  m.use(C.grey); m.block([-24.8, -9.8, 34.6], [24.8, 9.9, 36], 0.45);
  m.use(WHITE); m.block([-24.2, -9.4, 3.6], [-6.8, -7.9, 33.8], 0.7); // fridge
  m.use(STEEL); m.block([-9.6, -10.1, 22], [-8.8, -9.2, 31], 0.35);
  for (const [x0, x1, h] of [[-6.2, 8.8, 7], [9.2, 24.2, 11]]) {
    m.use('oak'); m.block([x0, -9.2, 3.6], [x1, -7.9, 33.8], 0.25, { grain: 2 });
    m.use(STEEL); m.tube([[x0 + h - 3, -9.1, 31], [x0 + h - 3, -10.2, 31], [x0 + h + 2, -10.2, 31], [x0 + h + 2, -9.1, 31]], 0.22, 8, 0.6);
  }
  m.use('fabricRed'); m.sheet((u, v) => [18.6 + (u - 0.5) * 7, -9.9 - 0.35 * Math.sin(u * 9) * (0.4 + v), 31.4 - v * 13], 10, 6, { both: true }); // tea towel
  m.use(C.paper); for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) m.sheet((u, v) => [-24.6 + (i + 0.02 + u * 0.96) * 6.15, 9.8, 36.1 + (j + 0.02 + v * 0.96) * 6.15], 1, 1); // tiles
  m.use('glow'); m.block([-13, 4, 61.1], [13, 5.6, 62], 0.4, { fine: 1 });
  m.raise(36); // on the worktop
  m.use(STEEL);
  m.block([5, -8.5, -0.2], [22, 7.5, 0.35], 0.3, { fine: 1 });
  m.use(C.grey); m.block([6.5, -7, 0.3], [15, 5, 0.5], 0.1, { fine: 1 });
  for (let i = 0; i < 6; i++) m.block([16 + i, -6, 0.3], [16.4 + i, 5, 0.55], 0.1, { fine: 1 });
  m.use(STEEL); m.tube([[10.5, 6.5, 0.3], [10.5, 6.5, 9], [10.5, 1, 9], [10.5, 1, 7.4]], 0.5, 10, 2.5); m.turn([13, 6.5, 0.3], [[0.8, 0], [0.8, 1.6], [0, 1.7]], 12);
  m.use(C.black); m.block([-23, -7.5, -0.1], [-7, 6.5, 0.4], 0.3, { fine: 1 });
  m.use(C.grey); for (const x of [-19, -11]) m.turn([x, -1, 0.4], [[3.2, 0], [3.2, 0.3], [2.8, 0.4], [0, 0.4]], 24);
  m.use(STEEL); m.turn([-19, -1, 0.8], [[0, 0], [3.4, 0], [3.6, 0.3], [3.6, 4], [3.8, 4.1], [3.4, 4.1], [3.4, 0.6], [0, 0.5]], 26); m.use(C.black); m.tube([[-22.4, -1, 4.4], [-23.5, -3, 4.8], [-24.2, -7.5, 4.9]], 0.4, 8);
  m.use(RED); m.turn([-11, -1, 0.8], [[0, 0], [2.8, 0], [3, 0.4], [2.6, 3.8], [1.5, 5.2], [0, 5.5]], 24); m.tube([[-13.4, -1, 3.8], [-13, -1, 7.4], [-9, -1, 7.4], [-8.6, -1, 3.8]], 0.3, 8, 1.5);
  m.use(C.paper); for (let i = 0; i < 6; i++) m.turn([17.5 + i * 0.8, 1, 4.4], [[0, 0], [4, 0], [4, 0.2], [0, 0.25]], 22, 1);
  bottle(m, r, 0, 4.5, 0); bottle(m, r, -3, 5.4, 0); cup(m, r, 1, -3, 0);
  m.use('oak'); m.block([-24, 1, 26], [24, 8, 27], 0.3); m.block([-24, 1, 38], [24, 8, 39], 0.3);
  for (const z of [27, 39]) for (let x = -21; x < 21;) {
    const k = r();
    if (k < 0.35) { m.use(C.paper); for (let i = 0; i < 5; i++) m.turn([x + 2, 4.6, z + i * 0.45], [[1.5, 0], [3.1, 0.6], [3, 0.7], [0, 0.3]], 20); x += 7; }
    else if (k < 0.7) { cup(m, r, x + 1, 4.6, z); x += 4.6; }
    else { m.use(C[['book4', 'card', 'book1', 'shellGreen'][Math.floor(r() * 4)]]); m.turn([x + 1.2, 4.8, z], [[0, 0], [1.7, 0], [1.7, 5], [1.2, 5.5], [1.2, 6.4], [0, 6.5]], 16); x += 4.6; }
  }
}

function fridge(m, r) {
  m.use(WHITE); m.block([-11.5, -11, 1], [11.5, 11, 52], 1.2);
  m.use(DARK); m.block([-11.6, -11.1, 36], [11.6, 8, 36.5], 0.1, { fine: 1 });
  m.use(STEEL); for (const [a, b] of [[20, 33], [39, 47]]) m.tube([[9, -11, a], [9, -12.4, a], [9, -12.4, b], [9, -11, b]], 0.4, 8, 0.8);
  for (let i = 0; i < 7; i++) { m.use(C[['paper', 'book4', 'shellOrange', 'book2', 'paper'][Math.floor(r() * 5)]]); const x = -8 + r() * 13, z = 22 + r() * 24, k = 1 + r() * 2; m.block([x, -11.25, z], [x + k, -11, z + k * 1.3], 0.05, { fine: 1 }); }
  m.use(C.card); m.block([-9, -8, 52], [5, 7, 60], 0.3, { fine: 1 }); pot(m, r, 8, 0, 52, 0.6);
}

export default {
  shelf: { name: 'Bibliothèque', on: 'wall', looks: ['36x76', '50x31'], draw: shelf },
  tv: { name: 'Meuble télé', on: 'wall', looks: [''], draw: tv },
  kitchen: { name: 'Kitchenette', on: 'wall', looks: [''], draw: kitchen },
  fridge: { name: 'Réfrigérateur', on: 'wall', looks: [''], draw: fridge },
};
