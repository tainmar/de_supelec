// What the cars of the car park are painted with, on one picture: a tile of paint per colour, already faded by the sun
// and dirty along the bottom, then lamps, grilles, panes with the seats behind them, wheels and number plates.
// A second picture says how rough and how metallic each of these is, as the palette of ../render/details.js does.
import { rng, TAU } from './shape.js';
import { paper } from '../render/memory.js';

const W = 1024, H = 512;
// Paint: colour, how matt it has become, metal.
export const PAINTS = {
  coriandre: ['#44762f', 0.3, 0], indien: ['#b98a12', 0.3, 0], outremer: ['#272e74', 0.28, 0], rouge: ['#8a2018', 0.42, 0], sapin: ['#23423a', 0.26, 0.1], blanc: ['#c2bfb3', 0.34, 0], gris: ['#73797e', 0.3, 0.35], recife: ['#1b4c68', 0.26, 0.15],
  noir: ['#1b1c20', 0.28, 0], bordeaux: ['#4a121d', 0.28, 0.1], beige: ['#998866', 0.42, 0], turquoise: ['#1f6c69', 0.32, 0], appret: ['#77787a', 0.8, 0], plastique: ['#2c2d2f', 0.62, 0], gommegrise: ['#393b3e', 0.66, 0], dessous: ['#0c0c0d', 0.95, 0],
};
// Only numbers with an O or an I, which the plates of the time never had: they belong to nobody.
export const PLATES = ['42 OHM 91', '201 GIF 91', '404 OUI 78', '314 PIO 91', '8086 IO 92', '110 BOF 94', '220 OIE 91', '1664 OI 67', '13 PIF 13', '56 KIO 29', '99 LOL 59'];
const areas = {
  door: [0, 256, 192, 64], rearSide: [192, 256, 128, 64], windscreen: [320, 256, 192, 96], hatch: [512, 256, 160, 80],
  cap: [672, 256, 112, 112], capStar: [784, 256, 112, 112], steel: [896, 256, 112, 112],
  golfLamp: [0, 324, 96, 52], lamp206: [100, 324, 112, 52], boxLamp: [216, 324, 48, 48], roundLamp: [268, 324, 48, 48],
  golfTail: [0, 384, 48, 64], tail206: [52, 384, 48, 64], twingoTail: [104, 384, 48, 48], boxTail: [156, 384, 32, 72],
  golfGrille: [208, 384, 160, 32], boxGrille: [208, 420, 160, 36], mouth: [208, 460, 160, 44],
  novice: [0, 456, 48, 48], sticker: [52, 456, 80, 32], tape: [140, 464, 16, 16], chrome: [160, 464, 16, 16], rust: [180, 464, 16, 16], black: [140, 488, 16, 16],
};
Object.keys(PAINTS).forEach((name, i) => { areas[name] = [(i % 8) * 128, Math.floor(i / 8) * 128, 128, 128]; });
PLATES.forEach((_, i) => { for (const back of [0, 1]) { const n = i * 2 + back; areas[(back ? 'rear' : 'front') + i] = [384 + (n % 5) * 128, 384 + Math.floor(n / 5) * 25, 126, 23]; } });

// Place in the picture of (u, v) of a tile, v upwards. A little inside, away from its neighbours.
export function carUV(name, u, v) {
  const [x, y, w, h] = areas[name], e = w > 100 && h > 100 ? 4 : 1;
  return [(x + e + Math.max(0, Math.min(1, u)) * (w - 2 * e)) / W, 1 - (y + e + (1 - Math.max(0, Math.min(1, v))) * (h - 2 * e)) / H];
}

// [colours, roughness and metal]: two canvases, the second one half as large.
export function carSheets() {
  const [c, k] = [1, 2].map((s) => { const x = paper(W / s, H / s); x.scale(1 / s, 1 / s); return x; });
  const r = rng(2010), matt = (rough, metal = 0) => `rgb(128,${Math.round(metal * 255)},${Math.round(rough * 255)})`;
  // draw(w, h) in both pictures: ink(colour, rough, metal) sets the colour of what follows in each
  const both = (f) => { f(c); f(k); }, ink = (color, rough, metal) => { c.fillStyle = c.strokeStyle = color; k.fillStyle = k.strokeStyle = matt(rough, metal); };
  const paint = (name, draw) => {
    const [x, y, w, h] = areas[name];
    both((g) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); });
    draw(w, h);
    both((g) => g.restore());
  };
  const rect = (x, y, w, h) => both((g) => g.fillRect(x, y, w, h));
  const round = (x, y, w, h, q) => both((g) => { g.beginPath(); g.roundRect(x, y, w, h, q); g.fill(); });
  const oval = (x, y, a, b = a, from = 0, to = TAU) => both((g) => { g.beginPath(); g.ellipse(x, y, a, b, 0, from, to); g.fill(); });
  both((g) => { g.lineCap = 'round'; });
  ink('#111', 0.6); rect(0, 0, W, H);

  for (const [name, [color, rough, metal]] of Object.entries(PAINTS)) paint(name, (w, h) => {
    ink(color, rough, metal); rect(0, 0, w, h);
    // the top half of the tile is what looks at the sky: bleached in clouds
    const faded = name === 'dessous' ? 0 : name === 'rouge' ? 0.18 : 0.11;
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = r() * h * 0.5, q = 5 + r() * 15, g = c.createRadialGradient(x, y, 0, x, y, q);
      g.addColorStop(0, `rgba(255,236,218,${faded})`); g.addColorStop(1, 'rgba(255,236,218,0)');
      c.fillStyle = g; c.fillRect(x - q, y - q, 2 * q, 2 * q);
    }
    if (name === 'dessous') return;
    for (let i = 0; i < 34; i++) { ink(`rgba(60,50,36,${0.05 + r() * 0.1})`, rough); c.fillRect(r() * w, h * (0.45 + r() * 0.15), 0.35 + r() * 0.4, h * 0.2 * (0.4 + r())); } // runs under the windows
    // dust and mud from the road, thicker and thicker towards the sill
    const low = name === 'plastique' || name === 'gommegrise' ? 0.35 : 1, mud = c.createLinearGradient(0, h * 0.62, 0, h); mud.addColorStop(0, 'rgba(124,108,84,0)'); mud.addColorStop(0.55, `rgba(118,102,80,${0.22 * low})`); mud.addColorStop(1, `rgba(92,79,62,${0.8 * low})`);
    c.fillStyle = mud; c.fillRect(0, h * 0.6, w, h * 0.4);
    const dull = k.createLinearGradient(0, h * 0.6, 0, h); dull.addColorStop(0, `rgba(128,0,217,0)`); dull.addColorStop(1, 'rgba(128,0,217,1)');
    k.fillStyle = dull; k.fillRect(0, h * 0.6, w, h * 0.4);
    for (let i = 0; i < 340; i++) { c.fillStyle = `rgba(96,82,62,${0.12 + r() * 0.3})`; const y = h * (1 - r() ** 1.7 * 0.36); c.fillRect(r() * w, y, 0.4 + r() * 0.5, 0.7 + r() * 1.6); }
  });

  // scratches of a life of parking by ear
  for (const name of ['plastique', 'gommegrise']) paint(name, (w, h) => { for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(170,166,156,${0.1 + r() * 0.3})`; c.fillRect(r() * w, h * (0.72 + r() * 0.2), 2 + r() * 9, 0.7); } });

  // panes: black rubber around, the inside of the car behind
  const pane = (name, inside) => paint(name, (w, h) => {
    ink('#0b0b0c', 0.6); rect(0, 0, w, h);
    ink('#1a2023', 0.09); round(4, 4, w - 8, h - 8, 9);
    both((g) => { g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 9); g.clip(); });
    const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0f1315'); sky.addColorStop(1, '#2b3234'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
    inside(w, h);
    const dust = c.createLinearGradient(0, h * 0.6, 0, h); dust.addColorStop(0, 'rgba(170,158,134,0)'); dust.addColorStop(1, 'rgba(170,158,134,.3)'); c.fillStyle = dust; c.fillRect(0, 0, w, h);
  });
  const seat = (x, w, h, a) => { c.fillStyle = '#454a50'; c.beginPath(); c.roundRect(x - 9 * a, h * 0.3, 18 * a, h * 0.2, 4); c.fill(); c.fillStyle = '#3a3e44'; c.beginPath(); c.roundRect(x - 17 * a, h * 0.54, 34 * a, h, 8); c.fill(); };
  pane('door', (w, h) => { seat(w * 0.36, w, h, 1); c.strokeStyle = '#08090a'; c.lineWidth = 3; c.beginPath(); c.ellipse(w * 0.72, h * 0.82, 5, 17, 0.35, 0, TAU); c.stroke(); });
  pane('rearSide', (w, h) => { seat(w * 0.45, w, h, 1); });
  pane('windscreen', (w, h) => {
    seat(w * 0.28, w, h, 1.15); seat(w * 0.72, w, h, 1.15);
    c.strokeStyle = '#08090a'; c.lineWidth = 3.5; c.beginPath(); c.ellipse(w * 0.72, h * 0.93, 21, 17, 0, 0, TAU); c.stroke();
    c.fillStyle = '#15181a'; c.fillRect(0, h * 0.86, w, h); c.fillStyle = '#0a0b0c'; c.beginPath(); c.roundRect(w / 2 - 14, h * 0.09, 28, 9, 4); c.fill();
    c.fillStyle = '#d8d4c4'; c.fillRect(w * 0.12, h * 0.8, 9, 7); c.fillStyle = '#4c9a56'; c.fillRect(w * 0.18, h * 0.8, 7, 7); // insurance and roadworthiness
    c.fillStyle = '#e8e4d8'; c.fillRect(w * 0.44, h * 0.84, 24, 5); // notes of a lecture, on the dashboard
    c.strokeStyle = 'rgba(190,180,160,.13)'; c.lineWidth = 13; for (const x of [0.3, 0.66]) { c.beginPath(); c.arc(w * x, h * 1.04, h * 0.62, Math.PI * 1.12, Math.PI * 1.85); c.stroke(); } // wipers
  });
  pane('hatch', (w, h) => { seat(w * 0.27, w, h, 1); seat(w * 0.73, w, h, 1); c.strokeStyle = 'rgba(120,70,40,.4)'; c.lineWidth = 0.8; for (let i = 1; i < 9; i++) { c.beginPath(); c.moveTo(6, i * h / 9); c.lineTo(w - 6, i * h / 9); c.stroke(); } });

  const wheel = (name, draw) => paint(name, (w) => { both((g) => g.translate(w / 2, w / 2)); ink('#131314', 0.9); oval(0, 0, w); draw(w / 2 - 2); });
  const spokes = (n, q, a, b, wide) => { for (let i = 0; i < n; i++) both((g) => { g.save(); g.rotate((i / n) * TAU); g.beginPath(); g.moveTo(-wide, -a * q); g.lineTo(wide, -a * q); g.lineTo(wide * 1.5, -b * q); g.lineTo(-wide * 1.5, -b * q); g.fill(); g.restore(); }); };
  wheel('cap', (q) => { ink('#9b9d9e', 0.5, 0.1); oval(0, 0, q); ink('#808384', 0.55, 0.1); oval(0, 0, q * 0.8); ink('#1c1d1e', 0.8); for (let i = 0; i < 12; i++) oval(Math.cos(i / 12 * TAU) * q * 0.74, Math.sin(i / 12 * TAU) * q * 0.74, 4.6); ink('#a4a6a7', 0.45, 0.1); oval(0, 0, q * 0.5); ink('#6c6f71', 0.5); oval(0, 0, q * 0.17); });
  wheel('capStar', (q) => { ink('#a2a4a6', 0.45, 0.1); oval(0, 0, q); ink('#1e1f20', 0.8); spokes(7, q, 0.4, 0.84, 5); ink('#b0b2b3', 0.4, 0.1); oval(0, 0, q * 0.32); ink('#77797b', 0.5); oval(0, 0, q * 0.14); });
  wheel('steel', (q) => { ink('#2a2a2b', 0.7, 0.1); oval(0, 0, q); ink('#3a3a3b', 0.65, 0.1); oval(0, 0, q * 0.82); ink('#0c0c0c', 0.9); for (let i = 0; i < 8; i++) oval(Math.cos(i / 8 * TAU) * q * 0.62, Math.sin(i / 8 * TAU) * q * 0.62, 5.5); ink('#5b3a24', 0.9); oval(0, 0, q * 0.36); ink('#343230', 0.8); oval(0, 0, q * 0.27); ink('#6d4328', 0.9); for (let i = 0; i < 4; i++) oval(Math.cos(i / 4 * TAU + 0.5) * q * 0.2, Math.sin(i / 4 * TAU + 0.5) * q * 0.2, 3); });
  for (const name of ['cap', 'capStar']) paint(name, (w, h) => { for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(48,38,28,${0.1 + r() * 0.16})`; c.beginPath(); c.arc(r() * w, r() * h, 1 + r() * 6, 0, TAU); c.fill(); } });

  // lamps: a reflector in its dark housing, and glass yellowed by the years. Their outer side is on the right.
  const lamp = (name, housing, draw) => paint(name, (w, h) => { ink(housing, 0.3); rect(0, 0, w, h); draw(w, h); c.fillStyle = 'rgba(206,178,96,.16)'; c.fillRect(0, 0, w, h); });
  const reflector = (x, y, q) => {
    ink('#5f686d', 0.12, 0.4); oval(x, y, q);
    const bowl = c.createRadialGradient(x, y + q * 0.35, q * 0.1, x, y, q * 0.94); bowl.addColorStop(0, '#cfcdc0'); bowl.addColorStop(0.35, '#7f888d'); bowl.addColorStop(0.75, '#a9b0b3'); bowl.addColorStop(1, '#565e62');
    c.fillStyle = bowl; c.beginPath(); c.arc(x, y, q * 0.92, 0, TAU); c.fill();
  };
  const flutes = (w, h, x0 = 0) => { c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 0.8; for (let x = x0; x < w; x += 4) { c.beginPath(); c.moveTo(x, 2); c.lineTo(x, h - 2); c.stroke(); } };
  lamp('golfLamp', '#848c90', (w, h) => { reflector(w * 0.32, h / 2, h * 0.4); ink('#e08a1c', 0.2); rect(w * 0.8, 0, w, h); flutes(w * 0.8, h); ink('#17181a', 0.5); both((g) => { g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2); }); });
  lamp('lamp206', '#8d9599', (w, h) => { reflector(w * 0.24, h * 0.5, h * 0.4); reflector(w * 0.52, h * 0.5, h * 0.36); ink('#e0902a', 0.2); oval(w * 0.76, h * 0.5, 8, 15); });
  lamp('boxLamp', '#838b8f', (w, h) => { reflector(w / 2, h / 2, h * 0.4); flutes(w, h); ink('#1a1b1c', 0.5); both((g) => { g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2); }); });
  lamp('roundLamp', '#7f888d', (w, h) => { reflector(w / 2, h * 0.46, h * 0.3); ink('#c07a22', 0.2); rect(0, h * 0.8, w, h); flutes(w, h * 0.8); });
  const tail = (name, bands) => paint(name, (w, h) => { let y = 0; for (const [share, color] of bands) { ink(color, 0.16); rect(0, y * h, w, share * h + 1); y += share; } c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1; for (let i = 4; i < h; i += 4) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } ink('#141415', 0.5); both((g) => { g.lineWidth = 2.5; g.strokeRect(0.5, 0.5, w - 1, h - 1); }); });
  tail('golfTail', [[0.3, '#b86a18'], [0.45, '#96151a'], [0.25, '#c9c6bd']]);
  tail('tail206', [[0.42, '#a3161c'], [0.2, '#cfccc4'], [0.38, '#8c1217']]);
  tail('twingoTail', [[0.36, '#b96c1b'], [0.4, '#9d161b'], [0.24, '#c6c3ba']]);
  tail('boxTail', [[0.3, '#bb6e1c'], [0.5, '#98161a'], [0.2, '#cac7be']]);

  const slats = (name, n, badge) => paint(name, (w, h) => { ink('#0b0b0c', 0.8); rect(0, 0, w, h); ink('#2f3032', 0.5); for (let i = 0; i < n; i++) rect(2, (i + 0.4) * h / n, w - 4, h / n * 0.36); if (badge) { ink('#c3c7c9', 0.25, 0.7); oval(w / 2, h / 2, h * 0.36); ink('#3b3e41', 0.4); oval(w / 2, h / 2, h * 0.24); } });
  slats('golfGrille', 4, true); slats('boxGrille', 5, false); slats('mouth', 3, false);

  PLATES.forEach((text, i) => { for (const back of [0, 1]) paint((back ? 'rear' : 'front') + i, (w, h) => {
    ink(back ? '#d8ac25' : '#dedcd2', 0.45); rect(0, 0, w, h); ink('#1c1c1e', 0.5); both((g) => { g.lineWidth = 1; g.strokeRect(1.5, 1.5, w - 3, h - 3); });
    c.font = 'bold 19px "DejaVu Sans Condensed", "Arial Narrow", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 1, w - 10);
    const mud = c.createLinearGradient(0, 0, 0, h); mud.addColorStop(0.4, 'rgba(96,80,58,0)'); mud.addColorStop(1, 'rgba(96,80,58,.45)'); c.fillStyle = mud; c.fillRect(0, 0, w, h);
  }); });
  paint('novice', (w, h) => { ink('#e9e7df', 0.5); rect(0, 0, w, h); ink('#b81d22', 0.5); c.font = 'bold 40px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A', w / 2, h / 2 + 2); });
  paint('sticker', (w, h) => { ink('#e4e0d4', 0.6); rect(0, 0, w, h); ink('#b6421e', 0.6); rect(0, h * 0.68, w, h); c.font = 'bold 17px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#22314f'; c.fillText('SUPÉLEC', w / 2, h * 0.38, w - 6); });
  for (const [name, color, rough, metal] of [['tape', '#8b8d8c', 0.5, 0.2], ['chrome', '#b8bcbe', 0.22, 0.8], ['rust', '#6b3a1e', 0.95, 0], ['black', '#0d0d0e', 0.7, 0]]) paint(name, (w, h) => { ink(color, rough, metal); rect(0, 0, w, h); });
  paint('rust', (w, h) => { for (let i = 0; i < 60; i++) { c.fillStyle = r() < 0.5 ? 'rgba(150,84,38,.5)' : 'rgba(48,26,16,.5)'; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } });
  return [c.canvas, k.canvas];
}
