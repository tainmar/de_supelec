// What stands outside: lamps, flagpole, signs, bins.
import { WHITE, DARK, STEEL, RED, LEAF, LEAF2, C } from './colors.js';

// Lamp of the forecourts: a pole under a wide, flat cap of glass.
function streetLamp(m) {
  m.use(STEEL); m.turn([0, 0, 0], [[0, 2], [4.5, 1.6], [4.5, 0], [0, 0]].toReversed(), 20); m.tube([[0, 0, 0], [0, 0, 138]], 2, 12);
  m.use('glow'); m.turn([0, 0, 138], [[2.2, 0], [7, 5.5], [6.5, 8], [0, 8]], 28);
  m.use(WHITE); m.turn([0, 0, 144], [[0, 0], [20, 1], [20.6, 2.4], [15, 5], [0, 6.4]], 36);
}

// White lantern with flat sides on a brown pole, along the drive of Rennes.
function globeLamp(m) {
  m.use(C.bardark); m.tube([[0, 0, 0], [0, 0, 152]], 1.7, 10); m.turn([0, 0, 0], [[0, 9], [2.6, 8], [2.6, 0], [0, 0]].toReversed(), 10); m.turn([0, 0, 150], [[1.7, 0], [3.4, 1], [3.4, 3], [0, 3]], 12);
  m.use(WHITE); m.turn([0, 0, 153], [[4, 0], [12.5, 10], [12.5, 13.5], [7.5, 20], [0, 21]], 8);
}

// Round sign on a white post. Its front is towards -y.
function roadSign(m, r, look) {
  m.use(WHITE); m.tube([[0, 0.9, 0], [0, 0.9, 38]], 1.2, 8);
  m.use(STEEL); m.turn([0, -1.6, 50], [[12.5, 0], [12.5, 1.6], [0, 1.6]], 48, 1);
  // flat, seen from the front only: corners [x, z] around the middle, counterclockwise. Far enough from one another not to flicker from the street
  const plate = (y, corners) => {
    const first = m.b.pos.length / 3;
    for (const [x, z] of corners) m.vertex([x, y, 50 + z], [0, -1, 0], [x, z]);
    for (let i = 1; i + 1 < corners.length; i++) m.b.idx.push(first, first + i, first + i + 1);
  };
  const round = (radius, k) => [Math.cos(k * Math.PI / 16) * radius, Math.sin(k * Math.PI / 16) * radius];
  m.use(WHITE); for (let k = 0; k < 32; k++) plate(-1.7, [round(11.7, k), round(12.5, k), round(12.5, k + 1), round(11.7, k + 1)]);
  m.use(look === 'noEntry' ? RED : C.labBlue); plate(-1.7, Array.from({ length: 32 }, (_, k) => round(11.7, k)));
  m.use(WHITE);
  if (look === 'noEntry') { plate(-3, [[-8.5, -2.1], [8.5, -2.1], [8.5, 2.1], [-8.5, 2.1]]); return; }
  const h = Math.SQRT1_2, turned = (corners) => corners.map(([x, z]) => [(x + z) * h, (z - x) * h]); // an arrow to the right, then down by an eighth of a turn
  plate(-3, turned([[-8.5, -1.5], [2.5, -1.5], [2.5, 1.5], [-8.5, 1.5]]));
  plate(-3, turned([[2, -6], [8.8, 0], [2, 6]]));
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

// Rugby posts: an H, its bar three metres up, its uprights 5.60 m apart. Painted white and nothing else, as on the photos from above.
function rugbyPosts(m) {
  m.use(WHITE);
  for (const x of [-110, 110]) { m.tube([[x, 0, -4], [x, 0, 320]], 2.2, 12); m.turn([x, 0, 320], [[2.2, 0], [1.6, 1], [0, 1.4]], 12); }
  m.tube([[-110, 0, 118], [110, 0, 118]], 1.9, 10);
}

// Small football goal, six metres by two: the frame and the two stays that hold it from behind. It has no net.
function smallGoal(m) {
  m.use(WHITE); m.tube([[-118, 0, -4], [-118, 0, 81], [118, 0, 81], [118, 0, -4]], 2.1, 10);
  m.use(STEEL); for (const x of [-118, 118]) m.tube([[x, 1, 79], [x, 34, 0]], 0.9, 6);
}

// A line of chalk on the grass, along x. look: its length, and 'dashed'. How worn it is comes from its picture: see chalk in
// ../render/materials.js, which lies on the grass as a veil and fades from afar instead of flickering.
const VEIL = { wide: 18, long: 144, over: 1.1 }; // what the picture covers, and its height over the lawn
function pitchLine(m, r, look) {
  const [size, how] = look.split(' '), long = Number(size), n = how ? Math.round(long / 79) : 1, full = how ? 0.5 : 1, slip = r();
  m.use('chalk');
  for (let i = 0; i < n; i++) {
    const from = (i / n - 0.5) * long, to = from + (long / n) * full, y = VEIL.wide / 2;
    const [a, b, c, d] = [[from, -y, 0], [to, -y, 0], [to, y, 1], [from, y, 1]].map(([x, y, u]) => m.vertex([x, y, VEIL.over], [0, 0, 1], [u, x / VEIL.long + slip]));
    m.b.idx.push(a, b, c, a, c, d);
  }
}

export default {
  streetLamp: { name: 'Lampadaire', on: 'floor', far: true, looks: ['plain'], draw: streetLamp },
  globeLamp: { name: 'Lampadaire à boule', on: 'floor', far: true, looks: ['plain'], draw: globeLamp },
  roadSign: { name: 'Panneau routier', on: 'floor', far: true, looks: ['noEntry', 'keepRight'], draw: roadSign },
  flagpole: { name: 'Mât', on: 'floor', far: true, looks: ['plain'], draw: flagpole },
  assemblyPoint: { name: 'Point de rassemblement', on: 'floor', far: true, looks: ['plain'], draw: assemblyPoint },
  outdoorBin: { name: 'Poubelle de parvis', on: 'floor', far: true, looks: ['plain'], draw: outdoorBin },
  rugbyPosts: { name: 'Poteaux de rugby', on: 'floor', far: true, looks: ['plain'], draw: rugbyPosts },
  smallGoal: { name: 'But de foot à huit', on: 'floor', far: true, looks: ['plain'], draw: smallGoal },
  pitchLine: { name: 'Ligne de terrain', on: 'floor', far: true, part: 2000, looks: ['504', '476', '504 dashed'], draw: pitchLine },
};
