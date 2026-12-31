// One small sheet for the bakery, coffee machines and drinks. UVs are inset to
// keep the neighbouring artwork out of the texture when viewed from the hall.
import { rng, TAU } from './shape.js';
import { paper } from '../render/memory.js';

const areas = {
  cocoa: [0, 0, 256, 256], vanilla: [256, 0, 256, 256],
  brown: [512, 0, 128, 256], gold: [640, 0, 128, 256], clock: [768, 0, 256, 256],
  chocolateTag: [0, 256, 384, 88], vanillaTag: [384, 256, 384, 88],
  crust: [0, 344, 256, 84], hamTag: [0, 440, 256, 36], chickenTag: [0, 476, 256, 36],
  ham: [0, 428, 64, 12], cheese: [64, 428, 64, 12], tomato: [128, 428, 64, 12], chicken: [192, 428, 64, 12],
  beans: [256, 344, 160, 168], cups: [416, 344, 96, 168],
  water: [512, 344, 256, 56], juice: [512, 400, 256, 56], soda: [512, 456, 256, 56],
  menu: [768, 256, 256, 256],
};

export function cafeUV(name, u, v) {
  const [x, y, w, h] = areas[name];
  return [(x + 2 + u * (w - 4)) / 1024, 1 - (y + 2 + (1 - v) * (h - 4)) / 512];
}

export function cafeSheet() {
  const c = paper(1024, 512), r = rng(144);
  function paint(name, draw) {
    const [x, y, w, h] = areas[name];
    c.save();
    c.translate(x, y);
    c.beginPath(); c.rect(0, 0, w, h); c.clip();
    draw(w, h);
    c.restore();
  }
  function text(s, x, y, px, color) {
    c.font = 'bold ' + px + 'px Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = color; c.fillText(s, x, y);
  }
  for (const dark of [true, false]) {
    paint(dark ? 'cocoa' : 'vanilla', (w, h) => {
      const g = c.createRadialGradient(118, 122, 18, 128, 128, 126);
      g.addColorStop(0, dark ? '#995438' : '#ffe4a0');
      g.addColorStop(0.78, dark ? '#6d331c' : '#edac50');
      g.addColorStop(1, dark ? '#38180d' : '#aa5526');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 4600; i++) {
        c.fillStyle = r() > 0.38 ? 'rgba(77,28,8,.21)' : 'rgba(255,230,162,.24)';
        c.beginPath(); c.arc(w * r(), h * r(), r() ** 3 * 3.4 + 0.5, 0, TAU); c.fill();
      }
      // Cracks and shards of chocolate on the crust.
      for (let i = 0; i < 9; i++) {
        c.save(); c.translate(128, 128); c.rotate(i * 2.4);
        c.strokeStyle = '#4c1f0966'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(20, 0);
        for (let x = 25; x < 97; x += 6) c.lineTo(x, r() * 14);
        c.stroke(); c.restore();
      }
      for (let i = 0; i < 23; i++) {
        const a = i * 2.4, d = Math.sqrt((i + r()) / 23) * 112;
        c.save(); c.translate(128 + d * Math.cos(a), 128 + d * Math.sin(a)); c.rotate(5 * r());
        c.fillStyle = '#3e180966'; c.fillRect(-10, -9, 20, 18);
        c.fillStyle = '#30160f'; c.fillRect(-8, -8, 15, 14);
        c.fillStyle = '#5c3223'; c.fillRect(-6, -7, 11, 5);
        c.restore();
      }
    });
    paint(dark ? 'brown' : 'gold', (w, h) => {
      c.fillStyle = dark ? '#723923' : '#ebc37a'; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 4) {
        c.fillStyle = '#32170688'; c.fillRect(x, 0, 2, h);
        c.fillStyle = '#fff4cf66'; c.fillRect(x + 2, 0, 1, h);
      }
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#180500ce'); g.addColorStop(0.28, '#33130508'); g.addColorStop(1, '#1807019c');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    paint(dark ? 'chocolateTag' : 'vanillaTag', (w, h) => {
      c.fillStyle = '#372720'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#d6ac6c'; c.lineWidth = 3; c.strokeRect(7, 7, w - 14, h - 14);
      text(dark ? 'Muffin chocolat' : 'Vanille & pépites', w / 2, h / 2, 39, '#fff3d4');
    });
  }
  paint('clock', () => {
    c.fillStyle = '#fffce9'; c.fillRect(0, 0, 256, 256); c.translate(128, 128);
    c.fillStyle = '#151627';
    for (let i = 0; i < 60; i++) { c.rotate(TAU / 60); c.fillRect(-2, -116, i % 5 ? 2 : 6, i % 5 ? 7 : 20); }
    c.rotate(1.05); c.fillRect(-4, -93, 8, 98); c.rotate(-2); c.fillRect(-6, -67, 12, 72);
    c.fillStyle = '#b32217'; c.rotate(-2); c.fillRect(-1, -103, 3, 117);
  });
  paint('menu', (w, h) => {
    c.fillStyle = '#272521'; c.fillRect(0, 0, w, h);
    text('CAFÉS', 128, 38, 29, '#edc07c');
    c.fillStyle = '#e0b583'; c.fillRect(31, 63, 194, 2);
    ['Expresso', 'Café allongé', 'Café crème', 'Cappuccino', 'Chocolat chaud'].forEach((s, i) => text(s, 128, 92 + i * 32, 19, '#f4e8d5'));
  });
  paint('crust', (w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [stop, color] of [[0, '#9a4716'], [0.23, '#db812e'], [0.5, '#ffc363'], [0.78, '#e8993f'], [1, '#a34712']]) g.addColorStop(stop, color);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let x = 33; x < w; x += 48) {
      for (const [dy, color, size] of [[0, '#b0581c', 8], [2, '#fff0bd', 5]]) {
        c.fillStyle = color; c.beginPath(); c.ellipse(x, h / 2 + dy, 29, size, -0.83, 0, TAU); c.fill();
      }
    }
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = r() > 0.62 ? '#86360755' : '#fff3ce88';
      c.fillRect(r() * w, r() * h, 0.5 + r() * 2, 0.5 + r() * 2);
    }
  });
  for (const [name, color] of Object.entries({ ham: '#ed8e81', cheese: '#ffda72', tomato: '#ca3820', chicken: '#ffe6ad' })) {
    paint(name, (w, h) => { c.fillStyle = color; c.fillRect(0, 0, w, h); });
  }
  for (const [name, label] of [['hamTag', 'Jambon emmental'], ['chickenTag', 'Poulet crudités']]) {
    paint(name, (w, h) => {
      c.fillStyle = '#372720'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#d6ac6c'; c.lineWidth = 2; c.strokeRect(3, 3, w - 6, h - 6);
      text(label, w / 2, h / 2, 22, '#fff3d4');
    });
  }
  paint('cups', (w, h) => {
    for (let i = 0; i < 12; i++) {
      const y = i * h / 12;
      c.fillStyle = '#fffdf5'; c.fillRect(0, y, w, 14);
      c.fillStyle = '#c9beb0'; c.fillRect(0, y + 8, w, 4);
      c.fillStyle = '#82796f'; c.fillRect(0, y + 12, w, 2);
    }
  });
  paint('beans', (w, h) => {
    c.fillStyle = '#26160f'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) {
      c.fillStyle = r() > 0.5 ? '#5d321e' : '#361d16';
      c.beginPath(); c.ellipse(r() * w, r() * h, 8, 5, r() * 4, 0, TAU); c.fill();
    }
  });
  for (const [name, color, label] of [['water', '#287aa6', 'EAU'], ['juice', '#498443', 'JUS'], ['soda', '#b92830', 'Cola']]) {
    paint(name, (w, h) => {
      c.fillStyle = color; c.fillRect(0, 0, w, h);
      for (const x of [64, 192]) text(label, x, 28, 27, '#ffffff');
    });
  }
  return c.canvas;
}
