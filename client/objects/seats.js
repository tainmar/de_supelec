// Seats.
import { C, STEEL, RUBBER } from './colors.js';

// Moulded seat on bent steel legs. look: its colour.
function chair(m, r, look = 'shellOrange') {
  m.use(C[look]);
  const w = 8.6;
  const shell = (d) => (u, v) => {
    const q = u * 2 - 1, t = v < 0.52 ? v / 0.52 : 1, b = v < 0.52 ? 0 : (v - 0.52) / 0.48, k = w * (1 - 0.1 * b - 0.16 * Math.abs(v - 0.05) ** 3);
    const y = -8.5 + t * 15.5 + b * 3.2 - (1 - b) * b * 0.6, z = 17.2 + b * 16.5 + (b > 0 ? 0 : 1.5 * Math.max(0, t - 0.75) ** 2 * 16) - 1.3 * (1 - q * q) * (1 - b) - (t < 0.12 ? (0.12 - t) * 9 : 0);
    return [q * k, y + 1.2 * (1 - q * q) * b + (b > 0 ? d : 0), z + q ** 4 * 1.0 * (1 - b) + (b > 0 ? 0 : d)];
  };
  m.sheet(shell(0.35), 10, 18);
  m.sheet((u, v) => shell(-0.35)(1 - u, v), 10, 18);
  // rim between the two sides of the shell
  for (const s of [0, 1]) m.sheet((u, v) => { const a = shell(0.35)(s, s ? 1 - u : u), b = shell(-0.35)(s, s ? 1 - u : u); return a.map((x, k) => x + (b[k] - x) * v); }, 18, 1, { both: true });
  for (const s of [0, 1]) m.sheet((u, v) => { const a = shell(0.35)(u, s), b = shell(-0.35)(u, s); return a.map((x, k) => x + (b[k] - x) * v); }, 10, 1, { both: true });
  m.use(STEEL);
  for (const s of [-1, 1]) m.tube([[s * 8.3, -8.6, 0], [s * 6.8, -6.4, 16.4], [s * 6.8, 5.6, 16.4], [s * 8.3, 8.6, 0]], 0.5, 8, 2.2);
  for (const y of [-5.5, 5]) m.tube([[-6.8, y, 16.2], [-4.5, y, 14.9], [4.5, y, 14.9], [6.8, y, 16.2]], 0.42);
  m.use(RUBBER);
  for (const x of [-8.3, 8.3]) for (const y of [-8.6, 8.6]) m.turn([x, y, 0], [[0.75, 0], [0.75, 1], [0.6, 1.4]], 8);
}

// Back towards +y. look: its colour.
function sofa(m, r, look = 'fabricBlue') {
  const soft = { swell: [0.4, 0.7, 1.5] };
  m.use(look);
  m.block([-39, -15, 4.5], [39, 14, 12], 1.6);
  m.block([-39, 9, 8], [39, 17, 31], 3, { bend: ([x, y, z]) => [x, y + (z - 8) * 0.1, z] });
  for (const s of [-1, 1]) m.block([s * 36 - 3.6, -16, 5], [s * 36 + 3.6, 14, 22.5], 2.8, { swell: [0.5, 0, 0.6] });
  for (const x of [-32, 0]) {
    m.block([x + 0.2, -16, 11.6], [x + 31.8, 9, 18], 2.3, soft);
    m.block([x + 0.6, 4, 17], [x + 31.4, 11, 33], 2.8, { swell: [0.4, 1.9, 0.8], bend: ([px, y, z]) => [px, y + (z - 17) * 0.13, z] });
  }
  m.use('fabricOchre');
  const side = r() < 0.5 ? -1 : 1;
  m.block([side * 25 - 7, -1.5, 18.6], [side * 25 + 7, 3.5, 32], 2.2, { swell: [0.6, 1.9, 0.6], bend: ([x, y, z]) => [x + (z - 25) * side * 0.12, y + (z - 18) * 0.28, z] });
  m.use('oak');
  for (const x of [-35, 35]) for (const y of [-12, 12]) m.turn([x, y, 0], [[0.8, 0], [1.3, 5]], 10);
}

export default {
  chair: { name: 'Chaise coque', on: 'floor', looks: ['shellOrange', 'shellBlue', 'shellGreen'], draw: chair },
  sofa: { name: 'Canapé', on: 'wall', looks: ['fabricBlue', 'fabricGrey', 'fabricRed'], draw: sofa },
};
