// The weight room: a bench and its barbell, machines with their stack of weights. White steel, black pads.
import { C, WHITE, STEEL, RIM, RUBBER, RED } from './colors.js';

const PAD = { swell: [0.5, 0.5, 0.5], fine: 2 };
const beam = (m, a, b, r = 0.35) => { m.use(WHITE); m.block(a, b, r, { fine: 1 }); };
const pad = (m, a, b, bend) => { m.use(C.black); m.block(a, b, 1.1, { ...PAD, bend }); };
// Turns a shape by a, from x to z, around (x0, z0).
const lean = (x0, z0, a) => ([x, y, z]) => [x0 + (x - x0) * Math.cos(a) - (z - z0) * Math.sin(a), y, z0 + (x - x0) * Math.sin(a) + (z - z0) * Math.cos(a)];
// Cast iron plate on a bar that runs along y.
const plate = (m, x, y, z, r, w) => { m.use(RUBBER); m.turn([x, y, z], [[1.1, -w / 2], [r - 0.6, -w / 2], [r, -w / 2 + 0.5], [r, w / 2 - 0.5], [r - 0.6, w / 2], [1.1, w / 2]], 26, 1); };

// Bench press, its head and the barbell towards +x.
function benchPress(m) {
  pad(m, [-30, -6, 15], [19, 6, 18.2]);
  beam(m, [-26, -1.5, 5], [15, 1.5, 7.5]); beam(m, [-27, -1.5, 0.6], [-24, 1.5, 15]); beam(m, [11, -1.5, 0.6], [14, 1.5, 15]);
  beam(m, [-27.5, -14, 0], [-23.5, 14, 2.6]); beam(m, [11, -24, 0], [16, 24, 2.6]);
  for (const s of [-1, 1]) {
    beam(m, [12, s * 21 - 1.5, 2], [15, s * 21 + 1.5, 43]);
    m.use(STEEL); m.block([6.5, s * 21 - 1.2, 36.4], [13, s * 21 + 1.2, 37.8], 0.3, { fine: 1 }); m.block([6, s * 21 - 1.2, 36.4], [7.4, s * 21 + 1.2, 41], 0.3, { fine: 1 });
    for (const [y, r, w] of [[27.4, 9, 2.3], [30, 9, 2.3], [32.4, 6, 1.8]]) plate(m, 9.5, s * y, 39, r, w);
    m.use(RIM); m.turn([9.5, s * 34.6, 39], [[1, -0.7], [1.9, -0.7], [1.9, 0.7], [1, 0.7]], 16, 1);
  }
  m.use(STEEL); m.turn([9.5, 0, 39], [[0, -43], [1.1, -43], [1.1, -25.6], [1.6, -25.6], [1.6, -25], [0.6, -25], [0.6, 25], [1.6, 25], [1.6, 25.6], [1.1, 25.6], [1.1, 43], [0, 43]], 14, 1);
}

// Frame of a machine and its stack of weights, its back to the wall at +y. top: height of the frame.
function frame(m, r, top) {
  const lifted = 2 + Math.floor(r() * 5);
  for (const s of [-1, 1]) { beam(m, [s * 12 - 1.4, -6.5, 0], [s * 12 + 1.4, -2.5, top]); m.use(STEEL); m.tube([[s * 5, -4.5, 2], [s * 5, -4.5, top]], 0.5, 8); }
  beam(m, [-14, -7.5, top], [14, -1.5, top + 3.5], 0.8); beam(m, [-14, -9, 0], [14, -0.5, 2.6], 0.6); beam(m, [-1.6, -44, 0], [1.6, -8, 2.6]);
  m.use(RUBBER);
  for (let i = 0; i < 12; i++) m.block([-8, -8, 3 + i * 2.6], [8, -1.6, 5.4 + i * 2.6], 0.3, { fine: 1 });
  m.use(C.paper); m.block([-1.1, -8.15, 4], [1.1, -7.9, 33.5], 0.05, { fine: 1 }); // the kilos, written on each
  m.use(RED); m.tube([[0, -10.5, 4.2 + lifted * 2.6], [0, -7, 4.2 + lifted * 2.6]], 0.55, 8); // the pin
  m.use(RIM); m.tube([[0, -4.8, 34], [0, -4.8, top]], 0.25, 6);
}

// Seat of a machine, facing the room.
function chair(m, x = 0) {
  pad(m, [x - 8, -38, 16.5], [x + 8, -21, 19.5]);
  pad(m, [x - 7, -20, 21.5], [x + 7, -16.6, 52]);
  beam(m, [x - 1.6, -31, 2], [x + 1.6, -27.5, 16.5]); beam(m, [x - 1.6, -16.6, 2], [x + 1.6, -13.6, 58]);
}

const handle = (m, points) => { m.use(RUBBER); m.tube(points, 0.95, 10); };

// Pec deck: two arms swing around the seat, a pad on each.
function pecDeck(m, r) {
  frame(m, r, 74); chair(m);
  beam(m, [-1.6, -24, 64], [1.6, -5, 67]); beam(m, [-21.5, -25, 64], [21.5, -22, 67]);
  for (const s of [-1, 1]) {
    beam(m, [s * 20 - 1.4, -25, 30], [s * 20 + 1.4, -22, 64]);
    pad(m, [s * 20 - 3.4, -28.4, 32], [s * 20 + 3.4, -25, 53]);
    handle(m, [[s * 20, -25.5, 56], [s * 20, -30, 56], [s * 20, -30, 61], [s * 20, -25.5, 61]]);
  }
}

// Chest press: two levers to push away.
function chestPress(m, r) {
  frame(m, r, 74); chair(m);
  beam(m, [-18.5, -13, 60], [18.5, -10, 63]);
  for (const s of [-1, 1]) {
    m.use(WHITE); m.tube([[s * 17, -11.5, 60], [s * 17, -11.5, 40], [s * 17, -34, 38.5]], 1.4, 10, 4);
    handle(m, [[s * 17, -33.5, 38.5], [s * 9.5, -34.5, 38.5]]); handle(m, [[s * 17, -33.5, 38.5], [s * 17, -34.5, 45]]);
  }
}

// Leg extension: the shins push the roller.
function legExtension(m, r) {
  frame(m, r, 60); chair(m);
  beam(m, [9.2, -40, 7], [11.6, -37.4, 20]);
  m.use(C.black); m.block([-10, -44.5, 4.8], [10.4, -38, 11.2], 3.2, { fine: 3 });
  for (const s of [-1, 1]) handle(m, [[s * 10.5, -23, 15], [s * 10.5, -23, 23], [s * 10.5, -31, 23]]);
}

// Leg press: one lies at -x and pushes the plate up the rails, towards +x.
function legPress(m) {
  for (const s of [-1, 1]) {
    const y = s * 17.5;
    beam(m, [-42, y - 1.5, 0], [42, y + 1.5, 2.8]);
    m.use(STEEL); m.tube([[-6, y, 9], [39, y, 51]], 1.2, 10); beam(m, [36.6, y - 1.5, 2], [39.6, y + 1.5, 50]); beam(m, [-7.5, y - 1.5, 2], [-4.5, y + 1.5, 9]);
    plate(m, 30, s * 22, 44.5, 8, 2.4); plate(m, 30, s * 24.6, 44.5, 8, 2.4);
    m.use(STEEL); m.turn([30, s * 22, 44.5], [[0, -6], [1, -6], [1, 6], [0, 6]], 12, 1);
    handle(m, [[-14, s * 12, 9], [-14, s * 12, 17], [-8, s * 12, 17]]);
  }
  beam(m, [-42, -19, 0], [-39, 19, 3]); beam(m, [39, -19, 0], [42, 19, 3]); beam(m, [36.6, -17.5, 47], [39.6, 17.5, 50]);
  beam(m, [-16, -1.8, 2], [-12, 1.8, 9]); beam(m, [-34, -1.8, 2], [-31, 1.8, 26]); beam(m, [-42, -1.8, 0], [42, 1.8, 2.4]);
  pad(m, [-21, -9, 8.6], [-5, 9, 12]);
  pad(m, [-22, -9, 11.6], [-18.4, 9, 42], lean(-20, 12, 0.6)); pad(m, [-22.6, -5, 42.6], [-19, 5, 50], lean(-20, 12, 0.6));
  const up = lean(24, 38, 0.75);
  m.use(STEEL); m.block([22.6, -13, 28], [24, 13, 48], 0.4, { fine: 1, bend: up });
  m.use(RUBBER); m.block([22, -11.5, 29.5], [22.7, 11.5, 46.5], 0.2, { fine: 1, bend: up });
  m.use(WHITE); m.block([24, -17, 36], [27, 17, 39.5], 0.4, { fine: 1, bend: up }); beam(m, [26, -22, 43], [31, 22, 46]);
}

export default {
  benchPress: { name: 'Développé couché', on: 'floor', looks: [''], draw: benchPress },
  pecDeck: { name: 'Machine à pectoraux', on: 'wall', looks: [''], draw: pecDeck },
  chestPress: { name: 'Presse à pectoraux', on: 'wall', looks: [''], draw: chestPress },
  legExtension: { name: 'Machine à quadriceps', on: 'wall', looks: [''], draw: legExtension },
  legPress: { name: 'Presse à cuisses', on: 'floor', looks: [''], draw: legPress },
};
