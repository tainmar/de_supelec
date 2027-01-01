// Tables and desks, laid with what their owners left there.
import { C, STEEL } from './colors.js';
import { work, sizes } from './school.js';
import { books, cup, bottle, pizza, fruit, lamp, laptop } from './small.js';

// look: length x depth; with "travail", papers and pads for those who sit on both sides instead of what is left of a meal.
function table(m, r, look = '98x54') {
  const [size, used] = look.split(' '), [w, d] = size.split('x').map((x) => x / 2);
  m.use('oak');
  m.block([-w, -d, 27.6], [w, d, 29.4], 0.7);
  for (const s of [-1, 1]) { m.block([-w + 7, s * (d - 6) - 0.5, 24.6], [w - 7, s * (d - 6) + 0.5, 27.6], 0.2); m.block([s * (w - 7) - 0.5, -d + 6, 24.6], [s * (w - 7) + 0.5, d - 6, 27.6], 0.2, { grain: 1 }); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) m.block([x * (w - 6) - 1.5, y * (d - 5) - 1.5, 0], [x * (w - 6) + 1.5, y * (d - 5) + 1.5, 27.6], 0.8, { grain: 2, bend: (p) => { const k = 1 - 0.25 * (1 - p[2] / 27.6); return [x * (w - 6) + (p[0] - x * (w - 6)) * k + x * (1 - p[2] / 27.6) * 1.6, y * (d - 5) + (p[1] - y * (d - 5)) * k + y * (1 - p[2] / 27.6) * 1.6, p[2]]; } });
  if (used) {
    for (const s of [-1, 1]) for (const x of w > 40 ? [-0.62, 0, 0.62] : [-0.5, 0.5]) if (r() < 0.6) work(m, r, x * w, s * d * 0.45, 29.45);
    return;
  }
  // left over from breakfast
  if (r() < 0.6) pizza(m, r, (r() - 0.5) * w, (r() - 0.5) * d * 0.5, 29.4);
  for (let i = 0; i < 3; i++) if (r() < 0.75) bottle(m, r, (r() - 0.5) * w * 1.6, (r() - 0.5) * d * 1.4, 29.4);
  if (r() < 0.6) fruit(m, r, w * 0.55, d * 0.2, 29.4);
  const n = 4 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * w * 1.3, y = (r() - 0.5) * d * 1.1, kind = r();
    if (kind < 0.45) cup(m, r, x, y, 29.4);
    else if (kind < 0.7) { m.use(C.paper); m.block([x - 4, y - 5.5, 29.4], [x + 4, y + 5.5, 29.4 + 0.3 + r()], 0.1, { fine: 1 }); }
    else { m.use(C.paper); m.turn([x, y, 29.4], [[0, 0.3], [2.4, 0.3], [2.6, 0], [4.8, 0.9], [4.9, 1.1], [4.6, 1.1], [2.6, 0.5], [0, 0.5]], 24); }
  }
}

function coffee(m, r) {
  m.use('oak'); m.block([-17, -10, 13], [17, 10, 14.4], 0.7);
  m.use(C.black); for (const x of [-14, 14]) m.tube([[x, -8, 13], [x * 1.08, -8.6, 0.4], [x * 1.08, 8.6, 0.4], [x, 8, 13]], 0.35, 8, 0.8);
  for (let i = 0; i < 3; i++) { const a = r() - 0.5, x = -8 + r() * 3, y = r() * 3; m.use(C[['book1', 'book2', 'book3', 'book4', 'book5'][Math.floor(r() * 5)]]); m.block([-4.2, -5.5, 14.4 + i * 0.4], [4.2, 5.5, 14.75 + i * 0.4], 0.08, { fine: 1, bend: ([p, q, z]) => [x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a), z] }); }
  cup(m, r, 5, 3, 14.4); cup(m, r, 11, -4, 14.4); bottle(m, r, 3, -5, 14.4);
  m.use(C.paper); m.turn([11, 4, 14.4], [[0, 0.2], [2, 0], [3.6, 2], [3.4, 2.1], [2, 0.5], [0, 0.4]], 22);
}

// Against a wall at +y. A student's desk: lamp, laptop, books, mug; or nothing on it ("vide").
function desk(m, r, look = '45x42') {
  const [size, bare] = look.split(' '), [w, d] = size.split('x').map((x) => x / 2);
  m.use('oak');
  m.block([-w, -d, 27.5], [w, d, 29], 0.5);
  m.block([w - 1.4, -d + 2, 0], [w, d, 27.5], 0.3, { grain: 2 }); m.block([-w + 1.4, d - 2, 12], [w - 1.4, d - 1, 27.5], 0.2);
  m.block([-w, -d + 2, 0], [-w + 1.4, d, 27.5], 0.3, { grain: 2 });
  m.block([w - 14, -d + 2, 9], [w - 1.4, d - 2, 27.5], 0.3);
  for (const z of [9.6, 15.6, 21.6]) { m.use('oak'); m.block([w - 13.7, -d + 1.2, z], [w - 1.7, -d + 2.2, z + 5.6], 0.3); m.use(STEEL); m.tube([[w - 9.6, -d + 1.2, z + 3.6], [w - 9.6, -d + 0.2, z + 3.6], [w - 5.8, -d + 0.2, z + 3.6], [w - 5.8, -d + 1.2, z + 3.6]], 0.2, 6, 0.6); }
  if (bare) return;
  lamp(m, -w + 5, d - 6, 29, r);
  const open = r() < 0.75;
  m.note(open ? 'laptop' : 'paper', 2, -2);
  if (open) laptop(m, 2, -2, 29, r);
  else { m.use(C.paper); for (let i = 0; i < 3; i++) m.block([-4 + r() * 3, -8 + r() * 3, 29 + i * 0.12], [5 + r() * 3, 4 + r() * 3, 29.1 + i * 0.12], 0.05, { fine: 1 }); }
  books(m, r, w - 13, w - 2, d - 1, 29, 11);
  if (r() < 0.6) cup(m, r, w - 8, -d + 8, 29);
}

// Round table of a reading room: its top cut in sectors of two greys, blue panels under it on half of its edge.
function sectors(m, r) {
  const k = 27, turn = r() * 0.8;
  m.use(C.grey); m.turn([0, 0, 0], [[0, 27.4], [k - 0.6, 27.4], [k, 27.9], [k, 28.5], [k - 0.5, 28.9], [0, 28.9]], 32);
  for (let i = 0; i < 8; i++) {
    m.use(C[i % 2 ? 'slate' : 'slatePale']);
    m.sheet((u, v) => { const a = turn + ((i + u) * Math.PI) / 4; return [Math.cos(a) * (0.5 + v * (k - 1.1)), Math.sin(a) * (0.5 + v * (k - 1.1)), 29]; }, 4, 1);
    m.sheet((u, v) => { const a = turn + ((i + 1 - u) * Math.PI) / 4; return [Math.cos(a) * (0.5 + v * (k - 1.1)), Math.sin(a) * (0.5 + v * (k - 1.1)), 29]; }, 4, 1);
  }
  for (const i of [0, 1, 4, 5]) { // a panel, and the grey upright beside it
    const at = (j) => [Math.cos(turn + (j * Math.PI) / 4) * 22, Math.sin(turn + (j * Math.PI) / 4) * 22], [a, b] = [at(i), at(i + 1)];
    m.use(C.panelBlue); m.sheet((u, v) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 4 + v * 23], 1, 1, { both: true });
    m.use(C.grey); for (const [x, y] of [a, b]) m.tube([[x, y, 0], [x, y, 27.4]], 1.1, 8);
  }
  for (const a of [0.3, 2.3, 4.2]) if (r() < 0.6) work(m, r, Math.cos(a + turn) * 15, Math.sin(a + turn) * 15, 29.1);
}

// Table football: a wooden box on legs, eight bars across it, players in two colours.
function foosball(m, r) {
  m.use(C.barwood);
  for (const s of [-1, 1]) { m.block([-29, s * 14 - 1, 24], [29, s * 14 + 1, 36], 0.4); m.block([s * 29 - 1, -15, 24], [s * 29 + 1, 15, 36], 0.4); for (const y of [-12, 12]) m.block([s * 26 - 2, y - 2, 0], [s * 26 + 2, y + 2, 24], 0.4); }
  m.use(C.book3); m.block([-28, -13, 28], [28, 13, 29], 0.1, { fine: 1 });
  for (let i = 0; i < 8; i++) {
    const x = -24.5 + i * 7, side = [0, 0, 1, 0, 1, 0, 1, 1][i], n = [1, 2, 3, 5, 5, 3, 2, 1][i], slide = (r() - 0.5) * 4, out = side ? 1 : -1;
    m.use(STEEL); m.tube([[x, -21 + slide, 34], [x, 21 + slide, 34]], 0.4, 6);
    m.use(C.black); m.tube([[x, out * 21 + slide, 34], [x, out * 25 + slide, 34]], 0.9, 8);
    m.use(C[side ? 'book2' : 'book1']); for (let k = 0; k < n; k++) { const y = slide + (k - (n - 1) / 2) * (22 / Math.max(2, n)); m.block([x - 0.8, y - 1, 30], [x + 0.8, y + 1, 36.4], 0.3, { fine: 1 }); }
  }
}

export default {
  sectors: { name: 'Table ronde à secteurs', on: 'floor', looks: [''], draw: sectors, top: () => [40, 40] },
  foosball: { name: 'Baby-foot', on: 'floor', looks: [''], draw: foosball },
  table: { name: 'Table à manger', on: 'floor', looks: ['98x54', '70x40', '98x54 travail', '70x40 travail'], draw: table, top: sizes },
  coffee: { name: 'Table basse', on: 'floor', looks: [''], draw: coffee },
  desk: { name: "Bureau d'étudiant", on: 'wall', afar: 500, looks: ['36x25', '45x42', '45x42 vide'], draw: desk, top: sizes },
};
