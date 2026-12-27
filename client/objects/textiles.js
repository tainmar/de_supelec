// Everything made of cloth: bed, curtains, rugs, washing.
import { TAU } from './shape.js';
import { C, WHITE } from './colors.js';

// Head towards +y. look: colour of the blanket.
function bed(m, r, look = 'fabricBlue') {
  m.use('oak');
  m.block([-19, 40.5, 0], [19, 42, 27], 0.6); m.block([-19, -42, 0], [19, -40.5, 17], 0.6);
  for (const s of [-1, 1]) m.block([s * 18.3 - 0.6, -40.5, 7], [s * 18.3 + 0.6, 40.5, 13], 0.4, { grain: 1 });
  m.use('linen');
  m.block([-17.6, -40, 9], [17.6, 40, 19], 2.4, { swell: [0, 0, 0.7] });
  m.use('linen');
  m.block([-14, 24, 18.6], [14, 38.5, 23.6], 2.6, { swell: [0.8, 0.8, 2], bend: ([x, y, z]) => [x, y, z + Math.sin(x * 0.55 + 1) * 0.25 + Math.sin(y * 0.8) * 0.2] });
  // blanket: falls on both sides, with folds, turned down at the top
  m.use(look);
  const k = r() * 9, slack = 1.2 + r() * 1.4;
  const fold = (x, y) => Math.sin(x * 0.42 + y * 0.13 + k) * 0.35 + Math.sin(y * 0.31 - x * 0.2 + k * 2) * 0.4 + Math.sin((x + y) * 0.9 + k) * 0.12;
  const cloth = (up) => (u, v) => {
    const a = (u * 2 - 1) * 27, y = -40.8 + v * 61 + Math.sin(u * 7 + k) * 0.8, flat = 17.4, over = Math.max(0, Math.abs(a) - flat), side = Math.sign(a);
    const bendy = Math.min(1, over / 2.2), x = side * (Math.min(Math.abs(a), flat) + 1.7 * Math.sin((bendy * Math.PI) / 2) + 0.35 * Math.sin(y * 0.5 + k) * bendy);
    return [x, y, 19.9 + up + slack * 0.5 * Math.cos((a / 27) * 1.5) + fold(a, y) * (1 - bendy) - Math.max(0, over - 1.2) - (v < 0.04 ? (0.04 - v) * 60 : 0)];
  };
  m.sheet(cloth(0), 40, 44, { both: true, uv: (u, v) => [u * 54, v * 61] });
  m.use('linen');
  m.sheet((u, v) => { const p = cloth(0.35 + 0.5 * Math.sin(v * Math.PI))(u, 0.93 + v * 0.1); return p; }, 40, 5, { both: true, uv: (u, v) => [u * 54, v * 6] });
}

// Hanging from z = 0 downwards, against a wall at +y. look: width x height, colour.
function curtain(m, r, look = '30x90 linen') {
  const [size, color] = look.split(' '), [W, h] = size.split('x').map(Number), n = Math.max(3, Math.round(W / 4.2)), k = r() * 6;
  m.use(color);
  m.sheet((u, v) => [(u - 0.5) * W * (1 - 0.05 * Math.sin(v * 3)), -3.2 + Math.sin(u * n * TAU + k + Math.sin(v * 3 + k) * 0.35) * (1.1 + 0.7 * v), -h * (1 - v)], n * 10, 10, { both: true, uv: (u, v) => [u * W * 1.6, v * h] });
}

// look: width x depth, colour.
function rug(m, r, look = '90x60 rugRed') {
  const [size, color] = look.split(' '), [w, d] = size.split('x').map((x) => x / 2);
  m.use(color);
  m.block([-w, -d, 0], [w, d, 0.55], 0.25, { fine: 1, grain: 0 });
  m.use('linen');
  for (const s of [-1, 1]) m.block([s * (w - 3) - 0.8, -d + 2, 0.5], [s * (w - 3) + 0.8, d - 2, 0.62], 0.05, { fine: 1 });
}

function mat(m) { m.use('fabricGrey'); m.block([-14, -8, 0], [14, 8, 0.6], 0.25, { fine: 1 }); m.use(C.black); for (const s of [-1, 1]) m.block([-12.5, s * 6 - 0.4, 0.55], [12.5, s * 6 + 0.4, 0.66], 0.05, { fine: 1 }); }

// Clothes horse with the washing.
function airer(m, r) {
  m.use(WHITE);
  for (const y of [-9, 9]) { m.tube([[-22, -y, 0], [-22, y, 36], [22, y, 36], [22, -y, 0]], 0.4, 8, 1); }
  for (let i = 0; i < 7; i++) m.tube([[-22, -9 + i * 3, 36], [22, -9 + i * 3, 36]], 0.15, 5);
  for (let i = 0; i < 6; i++) { const x = -18 + i * 7 + r() * 2, y = -9 + Math.floor(r() * 7) * 3, w = 2 + r() * 2.2, l = 7 + r() * 10, k = r() * 6; m.use(['linen', 'fabricRed', 'fabricBlue', 'fabricGrey', 'fabricOchre', 'linen'][Math.floor(r() * 6)]); m.sheet((u, v) => { const t = v * 2 - 1; return [x + (u * 2 - 1) * w + Math.sin(t * 3 + k) * 0.25, y + Math.sign(t) * (0.35 + 0.4 * Math.abs(t)) * Math.min(1, Math.abs(t) * 6) + Math.sin(u * 5 + k) * 0.3 * Math.abs(t), 36.3 - Math.abs(t) * l]; }, 8, 16, { both: true }); }
}

// Clothes dropped on the floor. look: their colour.
function clothes(m, r, look = 'fabricBlue') {
  for (const [i, name] of [look, 'fabricGrey', 'linen'].entries()) {
    const k = r() * 9, R = 11 - i * 2.4, ox = (r() - 0.5) * 15, oy = (r() - 0.5) * 12, lift = 3.6 - i * 0.6;
    m.use(name);
    m.sheet((u, v) => {
      const a = u * TAU, q = (1 - v) * R * (1 + 0.24 * Math.sin(a * 3 + k) + 0.12 * Math.sin(a * 5 - k)), x = Math.cos(a) * q, y = Math.sin(a) * q;
      const fold = 0.55 + 0.45 * Math.sin(x * 0.9 + Math.sin(y * 0.5 + k) * 2) * Math.cos(y * 0.7 + k);
      return [ox + x, oy + y, 0.15 + i * 0.4 + lift * Math.min(1, v * 3) * (0.35 + 0.65 * fold)];
    }, 36, 12, { uv: (u, v) => [Math.cos(u * TAU) * (1 - v) * R, Math.sin(u * TAU) * (1 - v) * R] });
  }
}

export default {
  bed: { name: 'Lit une place', on: 'wall', looks: ['fabricBlue', 'fabricGreen', 'fabricRed', 'fabricOchre', 'fabricGrey'], draw: bed },
  curtain: { name: 'Rideau', on: 'hung', looks: ['16x104 linen', '20x104 fabricOchre'], draw: curtain },
  rug: { name: 'Tapis', on: 'floor', looks: ['128x92 rugRed', '128x92 rugBlue', '56x40 rugSand'], draw: rug },
  mat: { name: 'Paillasson', on: 'floor', looks: [''], draw: mat },
  airer: { name: 'Étendoir', on: 'floor', looks: [''], draw: airer },
  clothes: { name: 'Vêtements par terre', on: 'floor', looks: ['fabricBlue', 'fabricRed', 'fabricOchre'], draw: clothes },
};
