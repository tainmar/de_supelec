// What stands outside: lamps, flagpole, signs, bins.
import { WHITE, DARK, STEEL, LEAF, LEAF2 } from './colors.js';

// Lamp of the forecourts: a pole under a wide, flat cap of glass.
function streetLamp(m) {
  m.use(STEEL); m.turn([0, 0, 0], [[0, 2], [4.5, 1.6], [4.5, 0], [0, 0]].toReversed(), 20); m.tube([[0, 0, 0], [0, 0, 138]], 2, 12);
  m.use('glow'); m.turn([0, 0, 138], [[2.2, 0], [7, 5.5], [6.5, 8], [0, 8]], 28);
  m.use(WHITE); m.turn([0, 0, 144], [[0, 0], [20, 1], [20.6, 2.4], [15, 5], [0, 6.4]], 36);
}

function flagpole(m) {
  m.use(STEEL); m.turn([0, 0, 0], [[0, 2], [8, 2], [8, 0], [0, 0]].toReversed(), 20);
  m.use(WHITE); m.tube([[0, 0, 0], [0, 0, 470]], 2.4, 12); m.turn([0, 0, 470], [[2.4, 0], [3.6, 2], [0, 5]], 14);
  m.use(STEEL); m.tube([[2.9, 0, 50], [2.9, 0, 462]], 0.2, 4);
}

// Green sign of the place where everyone gathers after an evacuation: four arrows towards a group of people. Seen from both sides.
function assemblyPoint(m) {
  m.use(STEEL); m.tube([[0, 0, 0], [0, 0, 108]], 1.3, 10);
  m.use(LEAF); m.block([-15, -1, 78], [15, 1, 108], 0.6);
  m.use(WHITE);
  for (const s of [-1, 1]) {
    const y = s * 1.15, bit = (x0, z0, x1, z1) => m.block([x0, Math.min(s, y), z0], [x1, Math.max(s, y), z1], 0);
    for (const x of [-4, 0, 4]) { bit(x - 1.3, 88, x + 1.3, 95); bit(x - 0.9, 95.8, x + 0.9, 97.6); }
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let i = 0; i < 4; i++) { // corners of arrows pointing at the middle
      const cx = a * (12 - i * 1.3), cz = 93 + b * (12 - i * 1.3);
      bit(cx - 0.8, cz - 0.8, cx + 0.8, cz + 0.8);
      if (i === 3) { bit(Math.min(cx, cx + a * 3.6), cz - 0.7, Math.max(cx, cx + a * 3.6), cz + 0.7); bit(cx - 0.7, Math.min(cz, cz + b * 3.6), cx + 0.7, Math.max(cz, cz + b * 3.6)); }
    }
  }
}

function outdoorBin(m) {
  m.use(LEAF2); m.turn([0, 0, 0], [[0, 0], [8, 0], [8.8, 30], [8, 30], [7.4, 4], [0, 4]], 24);
  m.use(DARK); m.turn([0, 0, 29], [[8, 0], [9.4, 0.4], [9.4, 2], [8, 2.4]], 24);
}

export default {
  streetLamp: { name: 'Lampadaire', on: 'floor', far: true, looks: ['plain'], draw: streetLamp },
  flagpole: { name: 'Mât', on: 'floor', far: true, looks: ['plain'], draw: flagpole },
  assemblyPoint: { name: 'Point de rassemblement', on: 'floor', far: true, looks: ['plain'], draw: assemblyPoint },
  outdoorBin: { name: 'Poubelle de parvis', on: 'floor', far: true, looks: ['plain'], draw: outdoorBin },
};
