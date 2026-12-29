// The computer of the student union office: a beige tower, a cathode-ray monitor, and an old shooter left running on it.
// On the open campus it starts the Counter-Strike games: see findPc in shared/campus.js.
import { C } from './colors.js';

const BEIGE = 10, KEY = 0;

// What its monitor shows (invented screen): a corridor, a crosshair, green figures.
export function pcScreen() {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 384 }), x = c.getContext('2d');
  const quad = (color, ...p) => { x.fillStyle = color; x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.fill(); };
  quad('#7fa6c9', 0, 0, 512, 0, 512, 384, 0, 384);
  quad('#c2a877', 0, 384, 512, 384, 300, 190, 210, 190);
  quad('#a98d5e', 0, 40, 210, 130, 210, 190, 0, 384); quad('#8d744b', 512, 20, 300, 130, 300, 190, 512, 384);
  quad('#5d4b30', 210, 130, 300, 130, 300, 190, 210, 190); quad('#2b2318', 238, 146, 272, 146, 272, 190, 238, 190);
  for (let i = 0; i < 7; i++) { x.strokeStyle = 'rgba(60,44,22,.45)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 90 + i * 44); x.lineTo(210, 138 + i * 8); x.moveTo(512, 80 + i * 46); x.lineTo(300, 138 + i * 8); x.stroke(); }
  quad('#7a3b22', 60, 246, 122, 238, 122, 300, 60, 316); quad('#5e2c19', 122, 238, 148, 232, 148, 284, 122, 300);
  quad('#20242a', 248, 158, 258, 158, 262, 190, 244, 190); x.fillStyle = '#d9a781'; x.fillRect(250, 151, 6, 7); // somebody at the end
  quad('#3a3d42', 512, 384, 512, 300, 366, 250, 352, 262, 372, 292, 430, 384); quad('#24262a', 366, 250, 340, 236, 334, 243, 356, 262);
  x.fillStyle = '#4dff5a'; for (const [a, b, w, h] of [[236, 191, 12, 2], [264, 191, 12, 2], [255, 172, 2, 12], [255, 200, 2, 12]]) x.fillRect(a, b, w, h);
  x.fillStyle = '#ffc83c'; x.font = '700 30px monospace'; x.fillText('+100', 14, 370); x.fillText('16|1', 250, 370); x.fillText('1:12', 150, 370); x.font = '700 20px monospace'; x.fillText('$ 16000', 14, 338);
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(96, 26, 320, 62); x.fillStyle = '#ffd978'; x.textAlign = 'center'; x.font = '800 27px "Arial Narrow", Arial, sans-serif'; x.fillText('COUNTER-SUPÉLEC', 256, 56);
  x.fillStyle = '#e8e2cf'; x.font = '600 16px Arial, sans-serif'; x.fillText('Partie en cours… une place libre', 256, 78);
  x.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < 384; y += 4) x.fillRect(0, y, 512, 1.6);
  return c;
}

// On a desk, its back towards +y.
function oldPc(m) {
  m.use(BEIGE);
  // monitor: a foot, a frame, and the tube that narrows behind
  m.turn([0, 1, 0], [[0, 0], [5.6, 0], [5.4, 0.8], [2.6, 1.8], [2.6, 2.6], [0, 2.6]], 24);
  m.block([-8.6, -5, 2.6], [8.6, -1.6, 17.6], 0.8);
  m.block([-7.8, -2, 3.2], [7.8, 9.5, 17], 1.2, { bend: ([x, y, z]) => { const k = 1 - Math.max(0, y - 1) * 0.055; return [x * k, y, 10 + (z - 10) * k]; } });
  m.use(C.black); m.block([-7.3, -5.15, 4.8], [7.3, -4.8, 16.6], 0.3, { fine: 1 });
  const bulge = (u, v) => 0.5 * (1 - (u * 2 - 1) ** 2) * (1 - (v * 2 - 1) ** 2);
  m.use('pcScreen'); m.sheet((u, v) => [-6.9 + u * 13.8, -5.2 - bulge(u, v), 5.2 + v * 11], 8, 8, { uv: (u, v) => [u, v] });
  m.use('glow'); m.block([6.6, -5.2, 3.5], [7.2, -5, 3.9], 0.05, { fine: 1 });
  // tower, on its right
  m.use(BEIGE); m.block([-20, -7.5, 0], [-12, 9.5, 17], 0.5);
  m.block([-19.4, -7.9, 13.6], [-12.6, -7.4, 15.8], 0.15, { fine: 1 }); m.block([-19.4, -7.9, 11], [-12.6, -7.4, 13.2], 0.15, { fine: 1 });
  m.use(C.black); m.block([-18.4, -7.95, 9.4], [-13.6, -7.4, 9.7], 0.03, { fine: 1 });
  m.use(C.grey); m.turn([-16, -7.4, 6.4], [[0, -0.4], [0.75, -0.4], [0.8, 0]], 14, 1);
  // keyboard, mouse and its cable
  m.use(BEIGE); m.block([-9, -15, 0], [7.5, -9, 0.9], 0.3, { bend: ([x, y, z]) => [x, y, z + (y + 15) * 0.06] });
  m.use(KEY); for (let j = 0; j < 5; j++) for (let i = 0; i < 15; i++) { const x = -8.5 + i * 1.05, y = -14.6 + j * 1.05, z = 0.85 + (y + 15) * 0.06; m.block([x, y, z], [x + 0.9, y + 0.9, z + 0.35], 0.1, { fine: 1 }); }
  m.use(BEIGE); m.block([10, -14.4, 0], [12.4, -10.4, 1.3], 0.6, { swell: [0, 0, 0.25] });
  m.use(C.black); m.tube([[11.2, -10.4, 0.5], [11.4, -5, 0.3], [9.5, 2, 0.3]], 0.12, 5);
  // the energy drinks of the last player
  for (const [x, y, k] of [[15.5, -6, 'book1'], [17.6, -3.4, 'shellBlue']]) { m.use(C[k]); m.turn([x, y, 0], [[0, 0], [1, 0], [1.1, 0.3], [1.1, 4.6], [0.9, 5], [0, 5]], 16); }
}

export default {
  oldPc: { name: 'Vieux PC du BDE', on: 'wall', looks: [''], draw: oldPc },
};
