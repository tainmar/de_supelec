// Procedural stand-ins for the map's WAD textures (the original .wad files are not available).
// Every texture tiles seamlessly and keeps the aspect ratio declared in the BSP.

import { drawBoard } from './boards.js';
import { drawSafetySlide } from './safety.js';
import { drawPizza } from './pizza-top.js';

function hash(seed) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hex(c) {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

function css([r, g, b], a = 1) {
  return a === 1 ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

function shade(c, k) { return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)]; }

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Adds tileable value noise, times amp, to a w x h image. The noise is random values on a period x period lattice;
// fx and fy give the lattice position of a column and of a row. This is most of the loading time on a phone.
function addNoise(out, w, h, seed, period, fx, fy, amp) {
  const g = Float32Array.from({ length: period * period }, rng(seed));
  const sm = (t) => t * t * (3 - 2 * t);
  const x0 = new Int32Array(w), x1 = new Int32Array(w), xf = new Float64Array(w);
  for (let x = 0; x < w; x++) {
    const u = fx(x), i = Math.floor(u);
    x0[x] = i % period; x1[x] = (x0[x] + 1) % period; xf[x] = sm(u - i);
  }
  for (let y = 0, i = 0; y < h; y++) {
    const v = fy(y), j = Math.floor(v), yf = sm(v - j);
    const r0 = (j % period) * period, r1 = ((j % period + 1) % period) * period;
    for (let x = 0; x < w; x++, i++) {
      const a = g[r0 + x0[x]], b = g[r0 + x1[x]], c = g[r1 + x0[x]], d = g[r1 + x1[x]], s = xf[x];
      out[i] += (a + (b - a) * s + (c - a) * yf + (a - b - c + d) * s * yf) * amp;
    }
  }
}

// Fill with base color modulated by tileable noise.
function noiseFill(ctx, w, h, base, amount, seed, scale = 8, oct = 4, base2 = null) {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const period = scale * 2 ** (oct - 1);
  const big = new Float64Array(w * h), fine = new Float64Array(w * h);
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    const f = 2 ** o, amp = 0.5 ** (o + 1);
    addNoise(big, w, h, seed, period, (x) => (x / w) * scale * f, (y) => (y / h) * scale * f, amp);
    norm += amp;
  }
  addNoise(fine, w, h, seed ^ 0x5bd1e995, 64, (x) => (x / w) * 64, (y) => (y / h) * 64, 1);
  const [r, g, b] = base, [dr, dg, db] = base2 ? [base2[0] - r, base2[1] - g, base2[2] - b] : [0, 0, 0];
  for (let p = 0, i = 0; p < big.length; p++, i += 4) {
    const t = big[p] / norm;
    const k = 1 + (t - 0.5) * amount + (fine[p] - 0.5) * amount * 0.35;
    d[i] = (r + dr * t) * k; // clamped by the array
    d[i + 1] = (g + dg * t) * k;
    d[i + 2] = (b + db * t) * k;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function line(ctx, x0, y0, x1, y1, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

// Grid of tiles/panels with grout lines and per-tile tint variation.
function tiles(ctx, w, h, cols, rows, grout, groutW, vary, seed, bevel = 0) {
  const r = rng(seed);
  const tw = w / cols, th = h / rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = (r() - 0.5) * vary;
    ctx.fillStyle = k > 0 ? `rgba(255,255,255,${k})` : `rgba(0,0,0,${-k})`;
    ctx.fillRect(i * tw, j * th, tw, th);
    if (bevel) {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(i * tw, j * th, tw, bevel);
      ctx.fillRect(i * tw, j * th, bevel, th);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(i * tw, (j + 1) * th - bevel, tw, bevel);
      ctx.fillRect((i + 1) * tw - bevel, j * th, bevel, th);
    }
  }
  ctx.fillStyle = grout;
  for (let i = 0; i <= cols; i++) ctx.fillRect(i * tw - groutW / 2, 0, groutW, h);
  for (let j = 0; j <= rows; j++) ctx.fillRect(0, j * th - groutW / 2, w, groutW);
}

function bricks(ctx, w, h, cols, rows, mortar, seed) {
  const r = rng(seed);
  const bw = w / cols, bh = h / rows;
  for (let j = 0; j < rows; j++) {
    const off = (j % 2) * bw / 2;
    for (let i = -1; i <= cols; i++) {
      const k = (r() - 0.5) * 0.25;
      ctx.fillStyle = k > 0 ? `rgba(255,240,220,${k})` : `rgba(40,10,0,${-k})`;
      ctx.fillRect(i * bw + off, j * bh, bw, bh);
    }
  }
  ctx.fillStyle = mortar;
  const m = Math.max(1, bh * 0.12);
  for (let j = 0; j <= rows; j++) ctx.fillRect(0, j * bh - m / 2, w, m);
  for (let j = 0; j < rows; j++) {
    const off = (j % 2) * bw / 2;
    for (let i = 0; i <= cols; i++) ctx.fillRect(i * bw + off - m / 2, j * bh, m, bh);
  }
}

function planks(ctx, w, h, n, vertical, seed) {
  const r = rng(seed);
  const len = vertical ? w : h;
  const pw = len / n;
  for (let i = 0; i < n; i++) {
    const k = (r() - 0.5) * 0.3;
    ctx.fillStyle = k > 0 ? `rgba(255,230,200,${k})` : `rgba(30,10,0,${-k})`;
    if (vertical) ctx.fillRect(i * pw, 0, pw, h); else ctx.fillRect(0, i * pw, w, pw);
    // grain
    ctx.strokeStyle = 'rgba(40,20,5,0.18)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 6; g++) {
      const o = i * pw + r() * pw;
      ctx.beginPath();
      if (vertical) { ctx.moveTo(o, 0); ctx.bezierCurveTo(o + 3, h * 0.3, o - 3, h * 0.6, o, h); }
      else { ctx.moveTo(0, o); ctx.bezierCurveTo(w * 0.3, o + 3, w * 0.6, o - 3, w, o); }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20,8,0,0.55)';
    if (vertical) ctx.fillRect(i * pw, 0, Math.max(1, pw * 0.04), h); else ctx.fillRect(0, i * pw, w, Math.max(1, pw * 0.04));
  }
}

function rivets(ctx, w, h, nx, ny, inset, rad) {
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = inset + (i * (w - 2 * inset)) / Math.max(1, nx - 1);
    const y = inset + (j * (h - 2 * inset)) / Math.max(1, ny - 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(x + 1, y + 1, rad, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
}

function frame(ctx, w, h, t, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, t); ctx.fillRect(0, h - t, w, t); ctx.fillRect(0, 0, t, h); ctx.fillRect(w - t, 0, t, h);
}

function text(ctx, str, x, y, size, color, { weight = '800', font = 'Arial Black, Arial, Helvetica, sans-serif', align = 'center', maxWidth, mirror = false, shadow = null } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (mirror) { ctx.translate(x, y); ctx.scale(-1, 1); x = 0; y = 0; }
  if (shadow) { ctx.fillStyle = shadow; ctx.fillText(str, x + size * 0.05, y + size * 0.05, maxWidth); }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y, maxWidth);
  ctx.restore();
}

function scratches(ctx, w, h, n, seed, alpha = 0.08) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, l = 4 + r() * w * 0.2, a = r() * Math.PI;
    line(ctx, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, r() < 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`, 1);
  }
}

// ------------------------------------------------------------------ generators

const G = {};

G.plaster = (ctx, w, h, seed, base) => {
  noiseFill(ctx, w, h, base, 0.12, seed, 4, 5);
};

G.creamWall = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#d8ccb0'), 0.12, seed, 4, 5);
  // wainscot stripe low on the tile (the texture repeats vertically every 128 units)
  ctx.fillStyle = 'rgba(120,90,60,0.22)';
  ctx.fillRect(0, h * 0.8, w, h * 0.2);
  ctx.fillStyle = 'rgba(90,60,40,0.35)';
  ctx.fillRect(0, h * 0.8, w, Math.max(1, h * 0.02));
};

G.floorTiles = (ctx, w, h, seed, base = hex('#8d8a84')) => {
  noiseFill(ctx, w, h, base, 0.18, seed, 4, 4);
  tiles(ctx, w, h, 2, 2, 'rgba(40,38,35,0.6)', Math.max(1, w / 90), 0.12, seed, Math.max(1, w / 128));
  scratches(ctx, w, h, 30, seed, 0.05);
};

G.ceilingTiles = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#cfccc2'), 0.08, seed, 16, 3);
  // perforations
  const r = rng(seed);
  ctx.fillStyle = 'rgba(80,80,70,0.25)';
  for (let i = 0; i < (w * h) / 60; i++) ctx.fillRect(r() * w, r() * h, 1, 1);
  tiles(ctx, w, h, 2, 2, 'rgba(140,140,135,1)', Math.max(2, w / 48), 0.04, seed);
};

G.carpet = (ctx, w, h, seed, base) => {
  noiseFill(ctx, w, h, base, 0.35, seed, 16, 3);
  const r = rng(seed + 7);
  for (let i = 0; i < (w * h) / 6; i++) {
    const k = r();
    ctx.fillStyle = k < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(r() * w, r() * h, 1, 1);
  }
};

G.wood = (ctx, w, h, seed, base = hex('#7a5232'), n = 4, vertical = false) => {
  noiseFill(ctx, w, h, base, 0.25, seed, 2, 4);
  planks(ctx, w, h, n, vertical, seed);
};

G.concrete = (ctx, w, h, seed, base = hex('#8f8f8a')) => {
  noiseFill(ctx, w, h, base, 0.3, seed, 4, 5);
  const r = rng(seed);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`;
    ctx.beginPath(); ctx.arc(r() * w, r() * h, 2 + r() * w * 0.08, 0, Math.PI * 2); ctx.fill();
  }
};

G.concretePanels = (ctx, w, h, seed, base) => {
  G.concrete(ctx, w, h, seed, base);
  tiles(ctx, w, h, 1, 2, 'rgba(30,30,30,0.45)', Math.max(1, w / 64), 0.08, seed, 0);
  rivets(ctx, w, h, 2, 2, w * 0.12, Math.max(1, w / 80));
};

G.metal = (ctx, w, h, seed, base = hex('#6f7773')) => {
  noiseFill(ctx, w, h, base, 0.15, seed, 2, 3);
  for (let y = 0; y < h; y += 1) {
    ctx.fillStyle = `rgba(255,255,255,${(Math.sin(y * 1.7 + seed) * 0.5 + 0.5) * 0.04})`;
    ctx.fillRect(0, y, w, 1);
  }
  frame(ctx, w, h, Math.max(1, w / 32), 'rgba(0,0,0,0.25)');
  rivets(ctx, w, h, 4, 2, w * 0.06, Math.max(1, w / 100));
  scratches(ctx, w, h, 25, seed, 0.07);
};

G.metalFloor = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#6a6c6a'), 0.18, seed, 2, 3);
  // diamond plate
  const step = w / 8;
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const ox = ((y / step) % 2) * step / 2;
    ctx.save();
    ctx.translate(x + ox + step / 2, y + step / 2);
    ctx.rotate(((x / step + y / step) % 2 ? 1 : -1) * Math.PI / 4);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-step * 0.3, -step * 0.06, step * 0.6, step * 0.12);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-step * 0.3, step * 0.06, step * 0.6, step * 0.05);
    ctx.restore();
  }
};

G.tank = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#5f6b5c'), 0.25, seed, 4, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, h * 0.48, w, Math.max(1, h * 0.04));
  rivets(ctx, w, h, 6, 1, w * 0.06, Math.max(1, w / 80));
  const r = rng(seed);
  for (let i = 0; i < 5; i++) { // rust streaks
    const x = r() * w;
    const grad = ctx.createLinearGradient(0, h * 0.5, 0, h);
    grad.addColorStop(0, 'rgba(120,60,20,0.25)'); grad.addColorStop(1, 'rgba(120,60,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, h * 0.5, 1 + r() * 3, h * 0.5);
  }
};

G.bricks = (ctx, w, h, seed, base = hex('#8a4b36')) => {
  noiseFill(ctx, w, h, base, 0.25, seed, 4, 4);
  bricks(ctx, w, h, 4, 8, 'rgba(190,180,165,0.9)', seed);
};

G.crate = (ctx, w, h, seed) => {
  G.wood(ctx, w, h, seed, hex('#9a7246'), 5, true);
  const t = w * 0.1;
  ctx.fillStyle = 'rgba(70,45,20,0.9)';
  frame(ctx, w, h, t, 'rgba(95,62,30,1)');
  ctx.save();
  ctx.strokeStyle = 'rgba(95,62,30,1)';
  ctx.lineWidth = t;
  ctx.beginPath(); ctx.moveTo(t, t); ctx.lineTo(w - t, h - t); ctx.stroke();
  ctx.restore();
  frame(ctx, w, h, Math.max(1, t * 0.15), 'rgba(30,18,5,0.8)');
};

G.door = (ctx, w, h, seed, base = hex('#6b4a2e'), metal = false) => {
  if (metal) G.metal(ctx, w, h, seed, base); else G.wood(ctx, w, h, seed, base, 3, true);
  const m = w * 0.12;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(m, h * 0.08, w - 2 * m, h * 0.36);
  ctx.fillRect(m, h * 0.52, w - 2 * m, h * 0.40);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(m, h * 0.08, w - 2 * m, 2);
  ctx.fillRect(m, h * 0.52, w - 2 * m, 2);
  ctx.fillStyle = '#c9c2a8';
  ctx.beginPath(); ctx.arc(w * 0.85, h * 0.5, Math.max(2, w * 0.035), 0, Math.PI * 2); ctx.fill();
  frame(ctx, w, h, Math.max(1, w * 0.03), 'rgba(0,0,0,0.5)');
};

G.garageDoor = (ctx, w, h, seed) => {
  G.metal(ctx, w, h, seed, hex('#8a8f8c'));
  for (let i = 1; i < 8; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, (h * i) / 8, w, Math.max(1, h / 90));
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(0, (h * i) / 8 + Math.max(1, h / 90), w, 1);
  }
};

G.fireDoor = (ctx, w, h, seed) => {
  G.door(ctx, w, h, seed, hex('#9b2a22'), true);
  text(ctx, 'SORTIE', w / 2, h * 0.3, w * 0.13, '#f4f1e8');
};

G.fence = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(170,175,170,1)';
  ctx.lineWidth = Math.max(1.5, w / 40);
  const n = 4;
  for (let i = -n; i <= n * 2; i++) {
    const o = (i * w) / n;
    ctx.beginPath(); ctx.moveTo(o, 0); ctx.lineTo(o + w, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(o + w, 0); ctx.lineTo(o, h); ctx.stroke();
  }
};

G.ladder = (ctx, w, h, rails = '#7d7f7a', rungs = '#8f918b') => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = rails;
  const rail = Math.max(2, w * 0.14);
  ctx.fillRect(0, 0, rail, h);
  ctx.fillRect(w - rail, 0, rail, h);
  ctx.fillStyle = rungs;
  const rh = Math.max(2, h * 0.14);
  ctx.fillRect(0, h * 0.43, w, rh);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, h * 0.43 + rh - 1, w, 1);
};

// White guard rail, its bars upright: 32 wide, 38 high in the game.
G.guardRail = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#e6e1d6';
  for (let i = 0; i < 6; i++) ctx.fillRect((i / 6) * w, 0, w * 0.045, h);
  ctx.fillRect(0, h * 0.07, w * 0.09, h);
  for (const y of [0, 0.88]) ctx.fillRect(0, h * y, w, h * (y ? 0.03 : 0.05));
};

G.steelGrate = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#5b605c';
  const bar = Math.max(2, w / 24);
  for (let x = 0; x < w; x += w / 8) ctx.fillRect(x, 0, bar, h);
  ctx.fillRect(0, 0, w, h * 0.08); ctx.fillRect(0, h * 0.92, w, h * 0.08); ctx.fillRect(0, h * 0.48, w, h * 0.05);
  ctx.fillRect(0, 0, bar * 2, h); ctx.fillRect(w - bar * 2, 0, bar * 2, h);
};

G.glass = (ctx, w, h, seed, base = hex('#7fa8c8')) => {
  noiseFill(ctx, w, h, base, 0.12, seed, 2, 3);
  const r = rng(seed);
  for (let i = 0; i < 5; i++) {
    const x = r() * w;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.save(); ctx.translate(x, 0); ctx.transform(1, 0, -0.5, 1, 0, 0); ctx.fillRect(0, 0, w * 0.06, h); ctx.restore();
  }
  frame(ctx, w, h, Math.max(1, w / 64), 'rgba(38,34,30,0.85)');
};

G.lightPanel = (ctx, w, h) => {
  ctx.fillStyle = '#fffbe8';
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(230,220,190,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  frame(ctx, w, h, Math.max(1, w / 16), 'rgba(150,150,140,1)');
};

G.compLights = (ctx, w, h) => {
  ctx.fillStyle = '#e4e1d8';
  ctx.fillRect(0, 0, w, h);
};

// Glazed partition of the corridors: pale metal frame, frosted panes, solid lower part.
G.screen = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#c9d6da'), 0.06, seed, 2, 3);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(120,145,155,0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d8d4c8';
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  frame(ctx, w, h, w * 0.035, '#b9b4a6');
  ctx.fillStyle = '#b9b4a6';
  ctx.fillRect(0, h * 0.7, w, h * 0.04);
};

G.trim = (ctx, w, h, seed, base) => {
  noiseFill(ctx, w, h, base, 0.1, seed, 2, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 0, Math.max(1, w * 0.1), h);
  ctx.fillRect(w - Math.max(1, w * 0.1), 0, Math.max(1, w * 0.1), h);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(w * 0.3, 0, Math.max(1, w * 0.08), h);
};

G.solid = (ctx, w, h, seed, base) => { noiseFill(ctx, w, h, base, 0.06, seed, 2, 2); };

G.paintedWall = (ctx, w, h, seed, base) => {
  noiseFill(ctx, w, h, base, 0.1, seed, 4, 5);
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, h - Math.max(1, h * 0.04), w, Math.max(1, h * 0.04));
};

G.goal = (ctx, w, h) => {
  ctx.fillStyle = '#efefea';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, h * 0.85, w, h * 0.15);
};

// --- signs (from supelec.wad) ---
function signBase(ctx, w, h, bg, border = '#222') {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  frame(ctx, w, h, Math.max(2, Math.min(w, h) * 0.04), border);
}


// Shelves full of books: five boards, spines of random widths, heights and colours, a few gaps and leaning books.
G.books = (ctx, w, h, seed) => {
  const r = rng(seed), rows = 5, H = h / rows, board = h * 0.022;
  const inks = ['#7d2f2a', '#2f4a72', '#c9b98a', '#3d6045', '#d8d2c2', '#a8752e', '#51606b', '#8c3b52', '#e0c04a', '#27323c', '#b7462f', '#6f8fae'];
  ctx.fillStyle = '#4a4034'; ctx.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) {
    const y1 = (j + 1) * H - board, room = H - board;
    for (let x = w * 0.012; x < w * 0.985;) {
      if (r() < 0.05) { x += w * (0.02 + r() * 0.05); continue; }
      const bw = w * (0.008 + r() * 0.014), bh = room * (0.62 + r() * 0.28);
      ctx.fillStyle = inks[Math.floor(r() * inks.length)];
      ctx.fillRect(x, y1 - bh, bw, bh);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + bw - 1, y1 - bh, 1, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(x + bw * 0.2, y1 - bh * (0.55 + r() * 0.3), bw * 0.5, bh * 0.12);
      x += bw;
    }
    const g = ctx.createLinearGradient(0, j * H, 0, j * H + H * 0.35);
    g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, j * H, w, H * 0.35);
    ctx.fillStyle = '#d9c39a'; ctx.fillRect(0, y1, w, board);
  }
  ctx.fillStyle = '#d9c39a'; ctx.fillRect(0, 0, w * 0.012, h); ctx.fillRect(w * 0.988, 0, w * 0.012, h);
};
// What one sees of a mirror from afar; world.js lays a real reflection over it.
G.mirror = (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, h);
  for (const [o, c] of [[0, '#8d9698'], [0.35, '#b3bbbc'], [0.5, '#9aa3a5'], [0.62, '#bcc4c4'], [1, '#868f92']]) g.addColorStop(o, c);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(60,68,70,0.5)'; // joints between the panes
  for (const x of [1 / 3, 2 / 3]) ctx.fillRect(w * x - w * 0.001, 0, w * 0.002, h);
};
// Rooms of the student clubs: their banners and what hung in their corridor, redrawn.
const letters = (c, text, x, y, size, color, font = '900 SIZEpx Georgia, serif') => { c.fillStyle = color; c.font = font.replace('SIZE', size); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y); c.textAlign = 'left'; };
const SANS = '800 SIZEpx "Segoe UI", Arial, sans-serif';
G.sheet = (c, w, h, color) => { // hung cloth or paper, with a few soft folds
  c.fillStyle = color; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 6; i++) { const x = w * (0.08 + i * 0.17), g = c.createLinearGradient(x - w * 0.05, 0, x + w * 0.05, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - w * 0.05, 0, w * 0.1, h); }
};
G.bannerBda = (c, w, h) => {
  G.sheet(c, w, h, '#f1efe9');
  letters(c, 'B', w * 0.27, h * 0.42, h * 0.72, '#17171a'); letters(c, 'd', w * 0.52, h * 0.5, h * 0.42, '#17171a'); letters(c, 'A', w * 0.76, h * 0.4, h * 0.72, '#17171a');
  c.fillStyle = '#c8202c'; c.beginPath(); c.arc(w * 0.5, h * 0.565, h * 0.075, 0, 7); c.fill();
  c.strokeStyle = '#17171a'; c.lineWidth = h * 0.012; c.beginPath(); c.moveTo(w * 0.1, h * 0.86); for (const [x, y] of [[0.24, 0.86], [0.27, 0.8], [0.3, 0.92], [0.33, 0.86]]) c.lineTo(w * x, h * y); c.stroke();
  letters(c, 'Supélec', w * 0.6, h * 0.86, h * 0.14, '#17171a', 'italic 700 SIZEpx Georgia, serif');
};
G.bannerJ2s = (c, w, h) => {
  G.sheet(c, w, h, '#f4f3f0');
  c.fillStyle = '#b3202f'; for (let i = 0; i < 4; i++) { c.save(); c.translate(w * 0.5, h * 0.27); c.rotate((i * Math.PI) / 2 + 0.2); c.beginPath(); c.moveTo(w * 0.05, -w * 0.05); c.lineTo(w * 0.12, -w * 0.31); c.lineTo(-w * 0.09, -w * 0.24); c.closePath(); c.fill(); c.restore(); }
  letters(c, 'J2S', w * 0.5, h * 0.56, h * 0.18, '#b3202f', SANS); letters(c, 'Junior Supélec Stratégie', w * 0.5, h * 0.67, h * 0.036, '#4c4c50', SANS);
  c.fillStyle = '#b3202f'; c.fillRect(0, h * 0.93, w, h * 0.07);
};
G.toss = (c, w, h, seed) => {
  noiseFill(c, w, h, hex('#2c3f78'), 0.35, seed, 6, 3);
  c.fillStyle = '#c9342f'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.2); c.quadraticCurveTo(w * 0.5, h * 0.1, 0, h * 0.27); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.16)'; for (let i = 0; i < 9; i++) c.fillRect(0, h * (0.62 + i * 0.032), w * (0.45 + 0.5 * Math.abs(Math.sin(i * 2.1))), h * 0.012);
  letters(c, 'TOSS', w * 0.5, h * 0.4, h * 0.2, '#f3f1ea', SANS); letters(c, '2010', w * 0.5, h * 0.54, h * 0.11, '#f3f1ea', SANS);
  c.fillStyle = '#f3f1ea'; c.fillRect(0, h * 0.92, w, h * 0.08);
};
G.tennis = (c, w, h, seed) => { // player painted in black on the cork
  noiseFill(c, w, h, hex('#a98350'), 0.16, seed, 40, 3);
  c.strokeStyle = c.fillStyle = '#1b1a1a'; c.lineCap = c.lineJoin = 'round';
  const line = (wd, ...p) => { c.lineWidth = h * wd; c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](w * x, h * y)); c.stroke(); };
  line(0.1, [0.5, 0.33], [0.47, 0.55]); line(0.06, [0.47, 0.57], [0.57, 0.68], [0.53, 0.87], [0.57, 0.88]); line(0.06, [0.46, 0.57], [0.38, 0.7], [0.27, 0.8], [0.25, 0.77]);
  line(0.035, [0.51, 0.3], [0.61, 0.24], [0.68, 0.12]); line(0.035, [0.49, 0.31], [0.39, 0.4], [0.32, 0.33]);
  c.beginPath(); c.arc(w * 0.51, h * 0.19, h * 0.055, 0, 7); c.fill();
  line(0.014, [0.68, 0.12], [0.735, 0.1]); c.lineWidth = h * 0.012; c.beginPath(); c.ellipse(w * 0.785, h * 0.085, w * 0.05, h * 0.055, -0.2, 0, 7); c.stroke();
  c.beginPath(); c.arc(w * 0.86, h * 0.2, h * 0.02, 0, 7); c.fill();
  c.fillStyle = '#eceae2'; c.fillRect(w * 0.06, h * 0.1, w * 0.13, h * 0.28); c.fillStyle = '#4c95a8'; c.fillRect(w * 0.06, h * 0.1, w * 0.13, h * 0.07);
};
G.flames = (c, w, h, seed) => { // fresco of the corridor, posters over it
  const r = rng(seed);
  c.fillStyle = '#c93a14'; c.fillRect(0, 0, w, h);
  for (const [color, n, k] of [['#e2701a', 26, 1], ['#f0a81f', 22, 0.75], ['#f5d23c', 16, 0.5]]) { c.fillStyle = color; for (let i = 0; i < n; i++) { const x = r() * w, y = h * (0.3 + r() * 0.8), a = w * 0.06 * k * (0.6 + r()), b = h * 0.5 * k * (0.5 + r()); c.beginPath(); c.moveTo(x - a, y); c.bezierCurveTo(x - a, y - b * 0.5, x + a * 0.6, y - b * 0.4, x + a * (r() - 0.3), y - b); c.bezierCurveTo(x + a * 1.4, y - b * 0.5, x + a, y - b * 0.2, x + a, y); c.fill(); } }
  for (const [x, y, color] of [[0.12, 0.12, '#20232a'], [0.42, 0.2, '#25331f'], [0.7, 0.1, '#1d1d22']]) { c.fillStyle = color; c.fillRect(w * x, h * y, w * 0.17, h * 0.42); c.fillStyle = 'rgba(240,235,220,0.8)'; c.fillRect(w * (x + 0.02), h * (y + 0.05), w * 0.13, h * 0.05); for (let i = 0; i < 6; i++) c.fillRect(w * (x + 0.02), h * (y + 0.16 + i * 0.035), w * (0.05 + r() * 0.08), h * 0.012); }
};
G.frontPage = (c, w, h, seed) => { // front page of the school paper
  const r = rng(seed);
  c.fillStyle = '#eeebe1'; c.fillRect(0, 0, w, h);
  letters(c, 'COURT-CIRCUIT', w * 0.5, h * 0.085, w * 0.115, '#1c1c1f'); c.fillStyle = '#b3202f'; c.fillRect(w * 0.05, h * 0.135, w * 0.9, h * 0.012);
  letters(c, "Le journal de l'école", w * 0.5, h * 0.17, w * 0.045, '#4a4a4d', 'italic 400 SIZEpx Georgia, serif');
  c.fillStyle = '#5f7488'; c.fillRect(w * 0.05, h * 0.21, w * 0.56, h * 0.33); c.fillStyle = '#c9b27a'; c.beginPath(); c.moveTo(w * 0.3, h * 0.24); c.lineTo(w * 0.2, h * 0.4); c.lineTo(w * 0.31, h * 0.39); c.lineTo(w * 0.27, h * 0.52); c.lineTo(w * 0.45, h * 0.34); c.lineTo(w * 0.34, h * 0.35); c.lineTo(w * 0.41, h * 0.24); c.fill();
  c.fillStyle = 'rgba(50,50,54,0.75)'; for (let col = 0; col < 3; col++) for (let i = 0; i < 34; i++) { const y = 0.21 + i * 0.022; if (y > 0.95 || (col < 2 && y < 0.57)) continue; c.fillRect(w * (0.05 + col * 0.31), h * y, w * 0.28 * (i % 7 === 6 ? 0.5 : 0.93 + r() * 0.07), h * 0.008); }
};
// Plan of the residences, as they stand in maps/src (residence-1, residence-2, exterieur, sport): x0, y0, x1, y1 in tens of
// game units. Pavilions: middle, 1 when they are long from north to south, letter.
const RESIDENCES = {
  roads: [[-687, 462, -637, 250], [-971, 266, -319, 235], [-971, 266, -945, 16], [-446, 462, -401, 250], [-386, 472, -319, 235], [-404, 392, -319, -152], [-806, 82, -537, 70], [-806, 82, -797, -95], [-806, -82, -537, -95], [-549, 82, -540, -91], [-544, -91, -533, -235], [-721, -153, -704, -230], [-721, -230, -319, -256]],
  first: [[-1075, 172, -1025, 108], [-1091, 108, -1011, 44], [-1167, 69, -1091, 5], [-931, 83, -865, -34], [-1132, -58, -1014, -124], [-1015, -33, -839, -209], [-839, -121, -724, -185], [-990, -209, -924, -326]],
  pavilions: [[-738, 142, 0, 'A'], [-615, 142, 0, 'A'], [-461, 131, 1, 'B'], [-461, 8, 1, 'B'], [-601, -163, 0, 'C'], [-479, -163, 0, 'C'], [-809, -413, 1, '']],
  star: [-540, 346], wood: [-792, 65, -554, -79],
  fields: [[-647, -340, -587, -451], [-556, -349, -513, -442], [-491, -349, -447, -442], [-390, -362, -355, -429]],
};
G.sitePlan = (c, w, h) => {
  c.fillStyle = '#eef0ea'; c.fillRect(0, 0, w, h);
  letters(c, 'CESAL : PLAN DES RÉSIDENCES', w * 0.5, h * 0.06, h * 0.062, '#1f3f5c', SANS);
  const P = RESIDENCES, k = (h * 0.85) / 936, x = (v) => w * 0.03 + (v + 1172) * k, y = (v) => h * 0.12 + (436 - v) * k;
  const box = ([x0, y0, x1, y1]) => c.fillRect(x(x0), y(y0), (x1 - x0) * k, (y0 - y1) * k);
  c.fillStyle = '#c5d9ac'; box([-1172, 436, -319, -500]);
  c.fillStyle = '#f7f5ee'; P.roads.forEach(box);
  c.strokeStyle = '#f7f5ee'; c.lineWidth = 22 * k; c.beginPath(); c.roundRect(x(-658), y(-306), 420 * k, 176 * k, 88 * k); c.stroke(); // running track
  c.fillStyle = '#eef0ea'; c.fillRect(x(-319), h * 0.1, w, h * 0.9);
  c.fillStyle = '#d9825b'; P.fields.forEach(box);
  c.fillStyle = '#5f9150'; box(P.wood);
  c.fillStyle = '#b5473a'; P.first.forEach(box);
  const cross = (cx, cy, tall) => { for (const [a, b] of [[44, 42], [58, 13], [13, 46]]) { const [p, q] = tall ? [b, a] : [a, b]; box([cx - p, cy + q, cx + p, cy - q]); } };
  for (const [cx, cy, tall, name] of P.pavilions) { c.fillStyle = { A: '#2f6da0', B: '#d08a22', C: '#6d4c8f' }[name] || '#8b949c'; cross(cx, cy, tall); }
  const [sx, sy] = P.star; c.fillStyle = '#8b949c'; box([sx - 60, sy + 60, sx + 60, sy - 60]);
  c.beginPath(); c.moveTo(x(sx), y(sy + 83)); c.lineTo(x(sx + 83), y(sy)); c.lineTo(x(sx), y(sy - 83)); c.lineTo(x(sx - 83), y(sy)); c.fill();
  for (const [cx, cy, , name] of P.pavilions) if (name) letters(c, name, x(cx), y(cy), 44 * k, '#fff', SANS);
  letters(c, 'I', x(-926), y(-122), 60 * k, '#fff', SANS);
  const row = (i, color, text) => { const q = h * (0.2 + i * 0.085); c.fillStyle = color; c.fillRect(w * 0.6, q - h * 0.022, h * 0.044, h * 0.044); c.fillStyle = '#26333d'; c.font = `600 ${h * 0.042}px "Segoe UI", Arial, sans-serif`; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(text, w * 0.645, q); };
  [['#b5473a', 'Résidence I'], ['#2f6da0', 'Résidence II, A'], ['#d08a22', 'Résidence II, B'], ['#6d4c8f', 'Résidence II, C'], ['#8b949c', 'Autres bâtiments'], ['#5f9150', 'Bois'], ['#d9825b', 'Terrains de sport']].forEach(([a, b], i) => row(i, a, b));
  c.strokeStyle = c.fillStyle = '#b3202f'; c.lineWidth = h * 0.012; c.beginPath(); c.moveTo(w * 0.6, h * 0.85); c.lineTo(w * 0.66, h * 0.85); c.stroke(); c.beginPath(); c.moveTo(w * 0.68, h * 0.85); c.lineTo(w * 0.655, h * 0.825); c.lineTo(w * 0.655, h * 0.875); c.fill();
  c.font = `700 ${h * 0.042}px "Segoe UI", Arial, sans-serif`; c.fillText("Vers l'école", w * 0.7, h * 0.85); c.textBaseline = 'alphabetic';
};
// Dartboard in its cabinet, with ID photos of students pinned on it. The faces are invented. The darts stick out: see darts in
// ../objects/decor.js, which aims at the same places.
G.darts = (c, w, h) => {
  c.fillStyle = '#17181b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6b4526'; c.lineWidth = w * 0.05; c.strokeRect(0, 0, w, h);
  const m = w / 2, R = w * 0.43, ring = (a, b, i, color) => { const t = (i - 0.5) * Math.PI / 10; c.fillStyle = color; c.beginPath(); c.arc(m, m, R * a, t, t + Math.PI / 10); c.arc(m, m, R * b, t + Math.PI / 10, t, true); c.fill(); };
  for (let i = 0; i < 20; i++) { const odd = i % 2; ring(0.84, 0, i, odd ? '#e8dcbc' : '#1f1f22'); for (const [a, b] of [[0.84, 0.77], [0.52, 0.45]]) ring(a, b, i, odd ? '#1f7a43' : '#b3202c'); }
  c.strokeStyle = '#b9bcc0'; c.lineWidth = w * 0.003; for (const a of [0.84, 0.77, 0.52, 0.45]) { c.beginPath(); c.arc(m, m, R * a, 0, 7); c.stroke(); }
  c.fillStyle = '#1f7a43'; c.beginPath(); c.arc(m, m, R * 0.1, 0, 7); c.fill();
  [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5].forEach((n, i) => { const t = i * Math.PI / 10; letters(c, String(n), m + Math.sin(t) * R * 0.93, m - Math.cos(t) * R * 0.93, w * 0.04, '#e6e6e2', SANS); });
  const people = [['#e3b38f', '#3a2416', 'short', 1], ['#c98f66', '#17120f', 'long', 0], ['#f0c9ab', '#c98a3a', 'curly', 0], ['#8a5a3c', '#14100e', 'short', 0], ['#ecc1a0', '#7a2f1a', 'long', 1]], back = ['#b9d3e6', '#e9e4d6', '#cfe0c8', '#e6d1d1', '#d8d4e8'];
  people.forEach(([skin, hair, cut, glasses], i) => {
    const [px, py, turn] = [[0.5, 0.5, -0.05], [0.27, 0.34, 0.16], [0.73, 0.32, -0.13], [0.3, 0.7, -0.18], [0.71, 0.71, 0.11]][i], a = w * 0.17, b = a * 1.28, dot = (x, y, r1, r2, color) => { c.fillStyle = color; c.beginPath(); c.ellipse(x * a, y * b, r1 * a, r2 * b, 0, 0, 7); c.fill(); };
    c.save(); c.translate(w * px, h * py); c.rotate(turn);
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(-a / 2 + 3, -b / 2 + 4, a, b); c.fillStyle = '#f6f4ee'; c.fillRect(-a / 2, -b / 2, a, b);
    c.beginPath(); c.rect(-a * 0.43, -b * 0.45, a * 0.86, b * 0.8); c.clip(); c.fillStyle = back[i]; c.fillRect(-a, -b, a * 2, b * 2);
    if (cut === 'long') { dot(0, -0.06, 0.29, 0.29, hair); c.fillStyle = hair; c.fillRect(-0.29 * a, -0.06 * b, 0.58 * a, 0.3 * b); }
    if (cut === 'curly') for (let q = 0; q < 11; q++) dot(Math.cos(q * 0.6 + 3.2) * 0.23, -0.12 + Math.sin(q * 0.6 + 3.2) * 0.16, 0.1, 0.08, hair);
    dot(0, 0.42, 0.42, 0.2, ['#27405e', '#7d2a34', '#3f5b45', '#c7a14a', '#33343a'][i]); c.fillStyle = skin; c.fillRect(-0.09 * a, 0.1 * b, 0.18 * a, 0.16 * b); dot(0, -0.03, 0.21, 0.21, skin);
    c.fillStyle = hair; c.beginPath(); c.ellipse(0, -0.12 * b, 0.23 * a, 0.14 * b, 0, Math.PI, 0); c.quadraticCurveTo(0.05 * a, -0.15 * b, -0.23 * a, -0.1 * b); c.fill();
    for (const e of [-0.085, 0.085]) { dot(e, -0.03, 0.036, 0.02, '#fff'); dot(e, -0.03, 0.02, 0.018, '#22201e'); if (glasses) { c.strokeStyle = '#1b1b1e'; c.lineWidth = a * 0.022; c.beginPath(); c.arc(e * a, -0.03 * b, a * 0.068, 0, 7); c.stroke(); } }
    c.strokeStyle = '#8f4a3e'; c.lineWidth = a * 0.025; c.beginPath(); c.arc(0, 0.045 * b, a * 0.08, 0.3, 2.84); c.stroke();
    c.restore();
  });
};
G.greenBoard = (c, w, h, seed) => {
  noiseFill(c, w, h, hex('#1f6b4b'), 0.1, seed, 4, 3);
  const r = rng(seed);
  for (const [x, y, a, b] of [[0.07, 0.12, 0.2, 0.5], [0.33, 0.08, 0.17, 0.42], [0.58, 0.16, 0.13, 0.3], [0.77, 0.1, 0.17, 0.45], [0.36, 0.6, 0.22, 0.3]]) { c.fillStyle = ['#efece2', '#22242c', '#e8d77a', '#dfe7ec'][Math.floor(r() * 4)]; c.fillRect(w * x, h * y, w * a, h * b); c.fillStyle = ['#c03a2b', '#3f77a0', '#d98a2b'][Math.floor(r() * 3)]; c.fillRect(w * x, h * y, w * a, h * b * 0.22); c.fillStyle = 'rgba(130,130,130,0.8)'; for (let i = 0; i < 5; i++) c.fillRect(w * (x + 0.015), h * (y + b * (0.36 + i * 0.12)), w * a * (0.4 + r() * 0.4), h * 0.012); }
};
G.popArt = (c, w, h) => {
  G.sheet(c, w, h, '#f3f1ea');
  c.fillStyle = '#e0a3a0'; for (let y = 0; y < 26; y++) for (let x = 0; x < 20; x++) { const p = w * (0.26 + (x + (y % 2) / 2) * 0.03), q = h * (0.24 + y * 0.022); if (((p - w * 0.54) / (w * 0.25)) ** 2 + ((q - h * 0.5) / (h * 0.3)) ** 2 < 1) { c.beginPath(); c.arc(p, q, w * 0.008, 0, 7); c.fill(); } }
  c.fillStyle = '#f0cf2e'; c.strokeStyle = '#17171a'; c.lineWidth = w * 0.014;
  c.beginPath(); c.moveTo(w * 0.8, h * 0.4); c.bezierCurveTo(w * 0.86, h * 0.06, w * 0.3, h * 0.02, w * 0.16, h * 0.3); c.bezierCurveTo(w * 0.06, h * 0.5, w * 0.2, h * 0.66, w * 0.1, h * 0.86); c.bezierCurveTo(w * 0.34, h * 0.84, w * 0.3, h * 0.62, w * 0.29, h * 0.5); c.bezierCurveTo(w * 0.3, h * 0.36, w * 0.5, h * 0.33, w * 0.58, h * 0.24); c.bezierCurveTo(w * 0.62, h * 0.32, w * 0.72, h * 0.34, w * 0.8, h * 0.4); c.fill(); c.stroke();
  for (const x of [0.45, 0.66]) { c.beginPath(); c.moveTo(w * (x - 0.07), h * 0.45); c.quadraticCurveTo(w * x, h * 0.4, w * (x + 0.07), h * 0.46); c.quadraticCurveTo(w * x, h * 0.49, w * (x - 0.07), h * 0.45); c.stroke(); c.fillStyle = '#2f6da0'; c.beginPath(); c.arc(w * x, h * 0.448, w * 0.022, 0, 7); c.fill(); c.beginPath(); c.moveTo(w * (x - 0.08), h * 0.4); c.quadraticCurveTo(w * x, h * 0.35, w * (x + 0.08), h * 0.39); c.stroke(); }
  c.beginPath(); c.moveTo(w * 0.57, h * 0.48); c.quadraticCurveTo(w * 0.6, h * 0.58, w * 0.55, h * 0.6); c.stroke();
  c.fillStyle = '#c8202c'; c.beginPath(); c.moveTo(w * 0.46, h * 0.68); c.quadraticCurveTo(w * 0.52, h * 0.64, w * 0.56, h * 0.665); c.quadraticCurveTo(w * 0.6, h * 0.64, w * 0.65, h * 0.68); c.quadraticCurveTo(w * 0.56, h * 0.74, w * 0.46, h * 0.68); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(w * 0.31, h * 0.6); c.quadraticCurveTo(w * 0.42, h * 0.84, w * 0.58, h * 0.82); c.quadraticCurveTo(w * 0.74, h * 0.76, w * 0.79, h * 0.5); c.stroke();
};
// Room plate: the blue signs with white lettering of the campus.
G.plate = (ctx, w, h, text) => {
  ctx.fillStyle = '#3f77a0'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let fs = h * 0.62;
  do { ctx.font = `600 ${fs}px "Segoe UI", Arial, sans-serif`; fs *= 0.95; } while (ctx.measureText(text).width > w * 0.9);
  ctx.fillText(text, w / 2, h * 0.53);
  ctx.textAlign = 'left';
};
// Dishes and their prices, in two columns.
function priced(ctx, w, h, list, left, column) {
  const rows = Math.ceil(list.length / 2);
  ctx.textBaseline = 'middle'; ctx.font = `600 ${h * 0.125}px "Segoe UI", Arial, sans-serif`;
  list.forEach(([name, price], i) => {
    const x = w * (left + Math.floor(i / rows) * (column + 0.02)), y = h * (0.22 + ((i % rows) * 0.56) / (rows - 1));
    ctx.textAlign = 'left'; ctx.fillStyle = '#f2ede0'; ctx.fillText(name, x, y, w * column * 0.7);
    ctx.textAlign = 'right'; ctx.fillStyle = '#e8b84a'; ctx.fillText(price, x + w * column * 0.94, y);
  });
  ctx.textAlign = 'left';
}
// Board above the pizza stand.
G.menu = (ctx, w, h) => {
  ctx.fillStyle = '#26302c'; ctx.fillRect(0, 0, w, h);
  priced(ctx, w, h, [['Margherita', '4,50'], ['Reine', '5,00'], ['Quatre fromages', '5,50'], ['Orientale', '5,50'], ['Chorizo', '5,00'], ['Végétarienne', '5,00']], 0.03, 0.36);
  drawPizza(ctx, w * 0.86, h * 0.5, h * 0.42, true);
};
// Menu of the day at the university restaurant, in chalk.
G.menuRU = (ctx, w, h) => {
  ctx.fillStyle = '#26302c'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#a9793f'; ctx.lineWidth = h * 0.05; ctx.strokeRect(0, 0, w, h);
  text(ctx, 'MENU DU JOUR', w / 2, h * 0.16, h * 0.13, '#e8b84a', { weight: '700' });
  [['Entrée', 'Carottes râpées, œuf mayonnaise'], ['Plat', 'Steak frites ou poisson pané'], ['Garniture', 'Haricots verts, riz'], ['Dessert', 'Yaourt, tarte, fruit']].forEach(([a, b], i) => {
    const y = h * (0.36 + i * 0.165);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = `700 ${h * 0.085}px "Segoe UI", Arial, sans-serif`; ctx.fillStyle = '#e8b84a'; ctx.fillText(a, w * 0.07, y);
    ctx.font = `600 ${h * 0.085}px "Segoe UI", Arial, sans-serif`; ctx.fillStyle = '#f2ede0'; ctx.fillText(b, w * 0.35, y, w * 0.6);
  });
};
// White wall tiles of the kitchen.
G.whiteTiles = (ctx, w, h, seed) => {
  const r = rng(seed), n = 8, t = w / n;
  ctx.fillStyle = '#b9b7ae'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n * n; i++) { const v = 226 + r() * 10; ctx.fillStyle = `rgb(${v},${v},${v - 5})`; ctx.fillRect((i % n) * t + t * 0.03, Math.floor(i / n) * t + t * 0.03, t * 0.94, t * 0.94); }
};
// Dark floor tiles behind the counters.
G.darkTiles = (ctx, w, h, seed) => {
  const r = rng(seed), n = 4, t = w / n;
  ctx.fillStyle = '#6f6c66'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n * n; i++) {
    const v = 44 + r() * 14;
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect((i % n) * t + t * 0.03, Math.floor(i / n) * t + t * 0.03, t * 0.94, t * 0.94);
  }
};
G.signRU = (ctx, w, h) => {
  signBase(ctx, w, h, '#f1efe8', '#c0392b');
  text(ctx, 'RU', w * 0.5, h * 0.42, h * 0.5, '#c0392b');
  text(ctx, 'RESTAURANT UNIVERSITAIRE', w * 0.5, h * 0.8, h * 0.09, '#333', { weight: '700', maxWidth: w * 0.9 });
};

// The school's logo of the time, as vectors: blue panel, star, serif name. Units: the panel is 1000 wide.
export const LOGO_ASPECT = 1.0;
const LOGO_NAME = new Path2D('M695 651L658 665L654 667L652 670L653 673L659 677L666 680L671 684L674 690L675 705L675 883L673 893L669 898L662 900L653 901L649 904L648 908L650 910L653 911L658 911L695 910L722 911L725 910L726 906L726 903L723 901L715 900L709 898L704 893L702 888L702 670L703 657L702 654L699 651ZM67 659L43 665L30 670L17 679L9 688L4 696L-1 708L-3 720L-3 737L-2 747L4 759L9 766L15 773L28 782L75 810L90 821L96 827L101 834L106 848L107 853L107 864L102 875L97 883L93 888L86 893L76 899L64 901L54 901L41 899L29 894L23 888L15 879L9 869L6 860L1 857L-3 858L-6 860L-6 861L-6 865L-2 898L-1 902L1 904L7 908L25 913L46 916L59 916L82 913L96 909L106 904L115 897L126 886L133 878L137 868L141 845L141 835L137 817L132 807L123 796L116 790L103 780L62 758L46 747L34 736L28 727L26 715L27 707L29 698L33 690L40 684L45 680L59 674L78 675L91 679L101 687L107 696L112 713L114 716L117 718L121 717L125 714L127 709L125 700L124 672L122 668L113 665L92 660ZM615 664L605 669L556 718L555 720L555 722L557 724L564 724L571 722L618 692L625 687L630 679L629 671L623 665ZM192 755L179 758L152 762L149 764L148 768L149 770L151 772L162 773L168 775L172 779L174 783L176 793L176 876L180 891L185 900L194 908L203 913L212 915L227 916L237 914L241 913L251 908L273 891L275 891L276 893L275 912L278 914L280 915L287 913L323 899L326 895L327 893L326 891L325 890L320 890L310 890L305 887L303 876L303 845L303 778L304 763L303 756L300 755L295 754L280 758L253 762L250 764L249 765L249 768L250 771L253 773L263 773L269 775L274 780L276 788L276 868L276 873L273 877L264 884L255 889L242 892L232 892L225 891L218 889L211 883L205 872L203 861L204 760L201 755L197 754ZM368 754L342 767L334 770L330 773L329 775L329 778L331 781L341 786L346 791L348 794L349 798L349 976L348 982L342 989L323 993L320 996L323 997L340 997L408 997L409 996L407 994L386 990L380 986L377 976L376 959L376 921L377 916L379 915L383 915L402 916L422 913L435 909L447 903L463 893L479 877L484 869L488 859L494 838L494 825L493 815L489 801L484 789L474 776L469 771L455 760L438 755L431 754L423 754L409 760L383 773L378 774L375 772L375 760L374 755L373 754ZM577 755L561 760L545 770L536 781L526 796L521 806L517 820L515 830L515 856L516 862L521 875L526 885L531 892L543 903L550 908L560 913L575 916L587 916L601 913L611 909L619 904L630 895L640 883L641 878L641 876L639 874L634 874L630 877L615 888L606 891L597 892L587 891L576 888L568 883L562 879L556 872L552 866L547 856L542 835L542 825L543 821L544 820L549 819L637 819L641 817L642 815L642 806L639 789L634 779L629 772L624 767L614 760L600 755L589 754ZM795 755L779 760L769 765L763 770L753 781L743 797L737 811L733 827L732 835L732 855L738 874L742 883L747 890L753 897L761 904L767 908L777 913L793 916L803 916L817 914L829 908L837 903L850 891L858 881L858 878L857 875L853 874L849 875L840 883L830 889L820 892L808 892L794 888L786 884L778 877L767 863L762 850L759 833L760 824L761 821L763 820L768 819L853 819L857 818L859 815L859 803L856 788L850 777L845 770L832 760L819 755L808 754ZM947 755L929 760L919 765L912 770L898 784L888 799L883 811L878 835L878 849L883 870L888 882L893 890L905 903L914 909L923 913L936 915L950 916L961 914L967 913L977 908L985 903L996 892L1007 880L1009 875L1010 871L1009 869L1006 867L1004 867L988 881L978 888L964 892L951 892L939 888L930 883L923 875L913 859L909 846L907 838L906 823L908 804L913 793L919 784L927 775L935 770L948 767L953 767L960 770L967 776L980 793L988 798L993 798L998 796L1002 792L1005 787L1006 783L1005 780L1001 771L995 765L987 760L972 755L966 754L956 754ZM578 768L584 767L594 769L597 770L603 775L610 783L612 793L611 798L610 802L604 807L599 808L582 809L549 809L546 807L546 805L546 801L551 791L557 782L563 775L569 771ZM794 768L803 767L810 769L816 771L820 774L826 781L829 793L827 801L825 804L822 806L818 808L798 809L768 809L763 808L762 805L768 792L773 784L777 778L787 770ZM394 780L406 778L418 778L427 780L438 785L449 796L453 801L459 811L464 831L464 845L463 853L459 868L454 878L449 885L440 891L436 894L423 899L416 900L401 899L395 898L385 893L380 888L378 883L376 876L377 793L378 789L382 785Z');
// The abstract mural of the hall, seen in "Computer Camp Love" (2005) and redrawn as vectors.
export function drawMural(ctx, w, h) {
  ctx.save();
  ctx.scale(w / 1435, h / 500); // measured on the footage
  ctx.translate(-25, -38);
  const poly = (fill, ...p) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.fill();
  };
  const grad = (x0, y0, x1, y1, ...stops) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  };
  const cream = '#e9dfbd', black = '#2b2728';
  ctx.fillStyle = grad(110, 0, 1100, 0, '#383335', '#2f2b2d', '#443b37');
  ctx.fillRect(25, 38, 1435, 500);
  // red glow behind the middle
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, 'rgba(140,40,34,.45)');
  glow.addColorStop(1, 'rgba(150,34,28,0)');
  ctx.save();
  ctx.translate(590, 390); ctx.scale(110, 150); ctx.fillStyle = glow; ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  // left strip and its dark bar
  poly(cream, 25, 38, 80, 38, 118, 538, 25, 538);
  poly(black, 25, 155, 92, 146, 93, 154, 25, 164);
  // beam fading from red to cream
  poly(grad(110, 0, 770, 0, 'rgba(120,30,28,.25)', '#8a2f2a', '#c98f6a', cream), 105, 145, 768, 58, 772, 78, 110, 186);
  poly(cream, 745, 38, 822, 38, 795, 115);
  poly(grad(800, 120, 915, 270, 'rgba(150,130,115,0)', '#a89886'), 795, 115, 912, 268, 900, 284);
  // large cream shape on the right
  poly(cream, 1135, 38, 1460, 38, 1460, 538, 1085, 538, 1000, 425, 910, 285);
  poly('#a9ab92', 910, 285, 1002, 412, 972, 436);
  poly(grad(1140, 50, 1460, 205, 'rgba(140,120,105,.35)', '#8d7a6b'), 1140, 48, 1460, 196, 1460, 210, 1138, 52);
  poly('#a9ab92', 1000, 440, 1022, 450, 1092, 538, 1030, 538);
  poly(cream, 862, 508, 1000, 418, 1030, 440, 900, 538, 862, 538);
  poly(black, 1460, 146, 1410, 178, 995, 414, 1003, 432, 1424, 194, 1460, 166);
  ctx.restore();
}

export function drawSupelecLogo(ctx, x, y, w, ink = '#91102d') {
  const P = (px, py) => [(px - 40) * 2.5, (py - 24) * 2.5]; // measured on a 400-wide reference
  const [cx, cy] = P(314, 119);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 1000, w / 1000);
  ctx.save();
  ctx.fillStyle = '#01478d';
  ctx.beginPath();
  ctx.rect(0, 0, 1000, 618);
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 9;
  // each ray: thin line to the panel's edge, plus a spike (tip, half-width at the star's centre)
  for (const [ex, ey, tx, ty, half] of [[38, 190.5, 234, 140, 11], [442, 85.5, 396, 97, 11], [289.5, 22, 293, 38, 11], [354.5, 273, 336, 200, 11]]) {
    const [x1, y1] = P(ex, ey), [x2, y2] = P(tx, ty);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x2, y2); ctx.lineTo(x1, y1); ctx.stroke();
    const l = Math.hypot(x2 - cx, y2 - cy), nx = (-(y2 - cy) / l) * half * 2.5, ny = ((x2 - cx) / l) * half * 2.5;
    ctx.beginPath(); ctx.moveTo(cx + nx, cy + ny); ctx.lineTo(x2, y2); ctx.lineTo(cx - nx, cy - ny); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(cx, cy, 67, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = ink;
  ctx.fill(LOGO_NAME, 'evenodd');
  ctx.restore();
}

G.signLogo = (ctx, w, h, seed, dark = false) => {
  ctx.fillStyle = dark ? '#14171c' : '#f1efe8';
  ctx.fillRect(0, 0, w, h);
  const lw = Math.min(w * 0.8, (h * 0.86) / LOGO_ASPECT);
  drawSupelecLogo(ctx, (w - lw) / 2, (h - lw * LOGO_ASPECT) / 2, lw, dark ? '#f1efe8' : undefined);
};

// Cork notice board with a few pinned sheets.
G.corkBoard = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#b98d56'), 0.22, seed, 32, 3);
  const r = rng(seed);
  for (let i = 0; i < 9; i++) {
    const sw = h * (0.16 + r() * 0.1), sh = sw * 1.4;
    const x = w * (0.05 + i * 0.1) + r() * w * 0.02, y = h * 0.1 + r() * (h * 0.8 - sh);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(x + 2, y + 2, sw, sh);
    ctx.fillStyle = ['#f4f2ea', '#f4f2ea', '#e9eef2', '#f1e3a8'][Math.floor(r() * 4)];
    ctx.fillRect(x, y, sw, sh);
    ctx.fillStyle = 'rgba(60,60,70,0.45)';
    for (let l = 0; l < 6; l++) ctx.fillRect(x + sw * 0.12, y + sh * (0.16 + l * 0.12), sw * (0.4 + r() * 0.36), Math.max(1, sh * 0.02));
  }
  frame(ctx, w, h, Math.max(2, h * 0.03), '#d9d5c9');
};

// Blank white display board.
G.blankBoard = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#eeebe2'), 0.03, seed, 4, 3);
  frame(ctx, w, h, Math.max(2, h * 0.03), '#bdb9ae');
};

G.signScore = (ctx, w, h) => {
  signBase(ctx, w, h, '#111', '#555');
  text(ctx, 'HOME', w * 0.27, h * 0.22, h * 0.12, '#bbb', { weight: '700' });
  text(ctx, 'GUEST', w * 0.73, h * 0.22, h * 0.12, '#bbb', { weight: '700' });
  text(ctx, '16', w * 0.27, h * 0.6, h * 0.42, '#ff4d2e', { font: 'Courier New, monospace' });
  text(ctx, '14', w * 0.73, h * 0.6, h * 0.42, '#ff4d2e', { font: 'Courier New, monospace' });
};

G.signClock = (ctx, w, h) => {
  signBase(ctx, w, h, '#1a1a1a', '#444');
  text(ctx, '13:37', w * 0.5, h * 0.52, h * 0.55, '#ff3b30', { font: 'Courier New, monospace', weight: '700' });
};

G.signPano = (ctx, w, h) => {
  signBase(ctx, w, h, '#1d4f91', '#f0f0f0');
  text(ctx, '→ AMPHIS', w * 0.5, h * 0.5, h * 0.42, '#f0f0f0', { maxWidth: w * 0.9 });
};

G.poster = (ctx, w, h, seed) => {
  signBase(ctx, w, h, '#e9e2d0', '#7b6a4f');
  const r = rng(seed);
  ctx.fillStyle = '#7b5aa6';
  ctx.fillRect(w * 0.1, h * 0.1, w * 0.8, h * 0.5);
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.35, Math.min(w, h) * 0.16, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#5a4b33';
    ctx.fillRect(w * 0.12, h * (0.68 + i * 0.07), w * (0.4 + r() * 0.4), Math.max(1, h * 0.03));
  }
};

// Vending machines, front view, drawn on a 480 x 760 canvas: 'drinks' (cans and bottles), 'snacks' (bars and bags), 'coffee'.
G.vending = (ctx, w, h, seed, kind) => {
  ctx.save();
  ctx.scale(w / 480, h / 760);
  const r = rng(seed);
  const rr = (x, y, a, b, rad, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, a, b, rad); ctx.fill(); };
  const lin = (x0, y0, x1, y1, ...st) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); st.forEach((c, i) => g.addColorStop(i / (st.length - 1), c)); return g; };
  const round = (x, a, c) => lin(x, 0, x + a, 0, shade(c, 0.5), shade(c, 1.12), shade(c, 0.95), shade(c, 0.42)); // a cylinder lit from the front
  const shade = (c, k) => { const v = parseInt(c.slice(1), 16); return `rgb(${[v >> 16, (v >> 8) & 255, v & 255].map((q) => Math.min(255, Math.round(q * k))).join(',')})`; };
  const body = { drinks: '#24466e', snacks: '#34383c', coffee: '#3a2a22' }[kind];
  ctx.fillStyle = lin(0, 0, 480, 0, shade(body, 0.8), body, shade(body, 0.8)); ctx.fillRect(0, 0, 480, 760);
  rr(8, 8, 464, 744, 10, shade(body, 1.12)); rr(12, 12, 456, 736, 8, body);
  // vents and feet at the bottom
  ctx.fillStyle = '#0d0f11'; for (let i = 0; i < 5; i++) ctx.fillRect(60, 712 + i * 6, 360, 2.5);
  const keypad = (x, y) => {
    rr(x, y, 84, 250, 6, '#1b1e21');
    rr(x + 8, y + 10, 68, 30, 3, '#0c1a14'); ctx.fillStyle = '#6fe0a0'; ctx.font = '600 17px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('CHOIX', x + 42, y + 26);
    for (let k = 0; k < 12; k++) {
      const kx = x + 9 + (k % 3) * 23, ky = y + 52 + Math.floor(k / 3) * 23;
      rr(kx, ky, 20, 19, 3, lin(0, ky, 0, ky + 19, '#d6d8d9', '#9ea2a5'));
      ctx.fillStyle = '#222'; ctx.font = '600 12px Arial'; ctx.fillText('123456789A0B'[k], kx + 10, ky + 10);
    }
    rr(x + 12, y + 156, 60, 12, 2, '#5d6367'); ctx.fillStyle = '#000'; ctx.fillRect(x + 38, y + 158, 4, 8); // coin slot
    rr(x + 12, y + 178, 60, 18, 2, '#30363a'); ctx.fillStyle = '#5fc27a'; ctx.fillRect(x + 16, y + 186, 52, 3); // card reader
    rr(x + 18, y + 210, 48, 30, 4, '#000'); rr(x + 20, y + 212, 44, 6, 3, '#6b7074'); // change
  };
  if (kind === 'coffee') {
    rr(30, 36, 420, 250, 8, lin(0, 36, 0, 286, '#1d120d', '#5a3420'));
    // a cup of coffee
    ctx.fillStyle = '#e9e2d6'; ctx.beginPath(); ctx.moveTo(150, 130); ctx.lineTo(290, 130); ctx.lineTo(268, 256); ctx.lineTo(172, 256); ctx.fill();
    ctx.fillStyle = lin(150, 0, 290, 0, 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.3)'); ctx.beginPath(); ctx.moveTo(150, 130); ctx.lineTo(290, 130); ctx.lineTo(268, 256); ctx.lineTo(172, 256); ctx.fill();
    ctx.fillStyle = '#f6f1e6'; ctx.beginPath(); ctx.ellipse(220, 130, 71, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a4a26'; ctx.beginPath(); ctx.ellipse(220, 131, 62, 11, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (const x of [190, 220, 250]) { ctx.beginPath(); ctx.moveTo(x, 108); ctx.bezierCurveTo(x - 18, 90, x + 18, 76, x, 54); ctx.stroke(); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '600 17px Arial';
    ['Café court', 'Café long', 'Café crème', 'Cappuccino', 'Chocolat', 'Thé citron', 'Potage', 'Eau chaude'].forEach((t, i) => {
      const x = 34 + (i % 2) * 152, y = 312 + Math.floor(i / 2) * 44;
      rr(x, y, 144, 36, 4, '#e4dfd4'); ctx.fillStyle = '#2b211b'; ctx.fillText(t, x + 10, y + 19);
      ctx.fillStyle = i === 2 ? '#e0a030' : '#7d8b6b'; ctx.beginPath(); ctx.arc(x + 130, y + 18, 5, 0, 7); ctx.fill();
    });
    keypad(356, 306);
    rr(120, 520, 200, 160, 8, '#0b0908'); rr(132, 532, 176, 136, 6, lin(0, 532, 0, 668, '#050403', '#2a211c')); // cup niche
    rr(206, 532, 28, 22, 3, '#8c9094'); rr(150, 654, 140, 8, 2, '#777b7e');
    ctx.fillStyle = '#ddd8cc'; ctx.beginPath(); ctx.moveTo(200, 610); ctx.lineTo(240, 610); ctx.lineTo(234, 654); ctx.lineTo(206, 654); ctx.fill();
    ctx.restore();
    return;
  }
  const X = 26, Y = 30, W = 322, H = 540, rows = 5, rh = H / rows;
  rr(X - 6, Y - 6, W + 12, H + 12, 6, '#0a0c0e');
  ctx.fillStyle = lin(0, Y, 0, Y + H, '#dfe6ea', '#8f9ba3'); ctx.fillRect(X, Y, W, H);
  const COL = ['#b3282d', '#d77a1f', '#2d6f3c', '#2a5ca8', '#c9a227', '#6a2f6b', '#e4e0d6', '#23262a'];
  for (let j = 0; j < rows; j++) {
    const base = Y + (j + 1) * rh - 20;
    ctx.fillStyle = lin(0, base - rh + 20, 0, base, 'rgba(0,0,0,0.42)', 'rgba(0,0,0,0.04)'); ctx.fillRect(X, base - rh + 20, W, rh - 20);
    const bottles = kind === 'drinks' && j > 2, n = kind === 'drinks' ? 7 : j < 2 ? 5 : 7, cw = W / n;
    for (let i = 0; i < n; i++) {
      const c = COL[Math.floor(r() * COL.length)], c2 = COL[Math.floor(r() * COL.length)], cx = X + (i + 0.5) * cw;
      if (kind === 'drinks' && !bottles) { // can
        const a = 34, b = 62, x = cx - a / 2, y = base - b;
        rr(x, y, a, b, 4, round(x, a, c)); rr(x + 2, y - 3, a - 4, 7, 3, round(x, a, '#c9ced2'));
        ctx.fillStyle = round(x, a, c === c2 ? '#f0ece2' : c2); ctx.fillRect(x, y + 22, a, 16);
      } else if (bottles) {
        const a = 30, x = cx - a / 2, liquid = ['#5b2a14', '#d98a1e', '#9fc6d8', '#a9c26a'][Math.floor(r() * 4)];
        rr(x, base - 62, a, 62, 5, round(x, a, liquid));
        ctx.fillStyle = round(x, a, liquid); ctx.beginPath(); ctx.moveTo(x + 1, base - 58); ctx.quadraticCurveTo(cx - 6, base - 70, cx - 5, base - 78); ctx.lineTo(cx + 5, base - 78); ctx.quadraticCurveTo(cx + 6, base - 70, x + a - 1, base - 58); ctx.fill();
        rr(cx - 6, base - 85, 12, 9, 2, round(cx - 6, 12, c)); ctx.fillStyle = round(x, a, c2); ctx.fillRect(x, base - 44, a, 22);
      } else if (j < 2) { // bag of crisps
        const a = 48, b = 72, x = cx - a / 2, y = base - b;
        ctx.fillStyle = round(x, a, c); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + a, y); ctx.quadraticCurveTo(x + a - 5, y + b / 2, x + a, base); ctx.lineTo(x, base); ctx.quadraticCurveTo(x + 5, y + b / 2, x, y); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(x + 1, y, a - 2, 4); ctx.fillRect(x + 1, base - 4, a - 2, 4);
        ctx.fillStyle = '#f1e7c8'; ctx.beginPath(); ctx.ellipse(cx, y + 30, 15, 11, -0.3, 0, 7); ctx.fill();
        ctx.fillStyle = '#d9a23a'; ctx.beginPath(); ctx.ellipse(cx + 1, y + 50, 13, 7, 0.4, 0, 7); ctx.fill();
      } else { // bar or biscuits
        const a = 30, b = 56 + r() * 12, x = cx - a / 2, y = base - b;
        rr(x, y, a, b, 2, round(x, a, c)); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(x + 9, y + 10, 12, b - 20);
        ctx.fillStyle = shade(c2, 0.9); ctx.fillRect(x + 12, y + 14, 6, b - 28);
      }
      if (kind === 'snacks') { ctx.strokeStyle = 'rgba(50,55,60,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, base - 5, cw * 0.36, 0.1, Math.PI - 0.1); ctx.stroke(); } // spring
    }
    ctx.fillStyle = lin(0, base, 0, base + 20, '#eceff0', '#9aa1a6'); ctx.fillRect(X, base, W, 18);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X, base + 18, W, 2);
    ctx.font = '600 11px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i++) { rr(X + (i + 0.5) * cw - 14, base + 3, 28, 12, 1, '#fdfdf6'); ctx.fillStyle = '#222'; ctx.fillText(`${'ABCDE'[j]}${i + 1}`, X + (i + 0.5) * cw, base + 9.5); }
  }
  // reflections on the glass
  ctx.save(); ctx.beginPath(); ctx.rect(X, Y, W, H); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.09)';
  for (const [a, b] of [[40, 70], [150, 24]]) { ctx.beginPath(); ctx.moveTo(X + a + 130, Y); ctx.lineTo(X + a + 130 + b, Y); ctx.lineTo(X + a - 90 + b, Y + H); ctx.lineTo(X + a - 90, Y + H); ctx.fill(); }
  ctx.restore();
  keypad(368, 150);
  rr(X, 606, W, 84, 6, '#0a0c0e'); rr(X + 10, 616, W - 20, 64, 4, lin(0, 616, 0, 680, '#3c4348', '#15181a')); // flap
  ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.font = '600 18px Arial'; ctx.textAlign = 'center'; ctx.fillText('POUSSEZ', X + W / 2, 650);
  ctx.restore();
};

// ------------------------------------------------------------------ name -> generator

// ---- outdoors ----

// Two storeys' worth of the school's front: a strip of dark windows under a band of white concrete.
G.facade = (ctx, w, h, seed, windows = true) => {
  noiseFill(ctx, w, h, hex('#e9e5da'), 0.07, seed, 4, 4);
  const y = h * 0.44, r = rng(seed);
  if (windows) {
    const g = ctx.createLinearGradient(0, 0, 0, y);
    g.addColorStop(0, '#12161a'); g.addColorStop(0.25, '#20272d'); g.addColorStop(1, '#3a464e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, y);
    for (let i = 0; i < 4; i++) { // each pane has its own reflection, some have a blind
      const x = (i * w) / 4;
      ctx.fillStyle = `rgba(150,175,190,${0.05 + r() * 0.16})`;
      ctx.fillRect(x, y * (0.3 + r() * 0.3), w / 4, y);
      if (i === 2) { ctx.fillStyle = 'rgba(205,200,186,0.5)'; ctx.fillRect(x, 0, w / 4, y * 0.42); }
      ctx.fillStyle = '#2a2c2c'; ctx.fillRect(x - w * 0.008, 0, w * 0.016, y);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, w, h * 0.025);
    ctx.fillStyle = '#8f8c84'; ctx.fillRect(0, y - h * 0.012, w, h * 0.018); // sill
  }
  for (let i = 0; i <= 2; i++) { ctx.fillStyle = 'rgba(70,66,58,0.35)'; ctx.fillRect((i * w) / 2 - 1, windows ? y : 0, 2, windows ? h - y : h); }
  for (let i = 0; i < 26; i++) { // rain marks
    const l = (0.1 + r() * 0.4) * (h - y);
    const m = ctx.createLinearGradient(0, y, 0, y + l);
    m.addColorStop(0, 'rgba(90,84,72,0.2)'); m.addColorStop(1, 'rgba(90,84,72,0)');
    ctx.fillStyle = m; ctx.fillRect(r() * w, y, 1 + r() * 5, l);
  }
};

// Halls of residence I: rows of windows between two white bands, one storey per tile.
G.barWindows = (ctx, w, h, seed, end = false) => {
  noiseFill(ctx, w, h, hex('#ece8dd'), 0.06, seed, 4, 4);
  const pane = (x, y, pw, ph) => {
    const g = ctx.createLinearGradient(0, y, 0, y + ph);
    g.addColorStop(0, '#1b2126'); g.addColorStop(1, '#4b5962');
    ctx.fillStyle = '#f3f1ea'; ctx.fillRect(x - w * 0.012, y - h * 0.02, pw + w * 0.024, ph + h * 0.04);
    ctx.fillStyle = g; ctx.fillRect(x, y, pw, ph);
  };
  const y = h * 0.24, ph = h * 0.4;
  if (end) { pane(w * 0.47, y, w * 0.06, ph * 0.9); return; }
  ctx.fillStyle = '#8e8b82'; ctx.fillRect(0, y, w, ph); // panels between the windows
  for (const [x, l] of [[0.05, 0.27], [0.36, 0.1], [0.54, 0.27], [0.85, 0.1]]) pane(w * x, y, w * l, ph);
  ctx.fillStyle = 'rgba(225,220,205,0.75)'; ctx.fillRect(w * 0.05, y, w * 0.135, ph);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, y - h * 0.02, w, h * 0.02);
  ctx.fillStyle = 'rgba(60,56,48,0.3)'; ctx.fillRect(0, h - 2, w, 2);
};

// Halls of residence II: tall dark recess, one storey per tile, n windows side by side.
G.recess = (ctx, w, h, seed, n) => {
  noiseFill(ctx, w, h, hex('#343a45'), 0.1, seed, 4, 3);
  const y = h * 0.16, ph = h * 0.56, pw = w / n;
  for (let i = 0; i < n; i++) {
    const g = ctx.createLinearGradient(0, y, 0, y + ph);
    g.addColorStop(0, '#15191e'); g.addColorStop(1, '#53636e');
    ctx.fillStyle = g; ctx.fillRect(i * pw, y, pw, ph);
    if (i % 2) { ctx.fillStyle = 'rgba(214,208,192,0.55)'; ctx.fillRect(i * pw, y, pw, ph * 0.35); }
    ctx.strokeStyle = '#1d2128'; ctx.lineWidth = w * 0.025; ctx.strokeRect(i * pw, y, pw, ph);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, y + ph, w, h * 0.02);
};
G.sideWindow = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#ece9e0'), 0.06, seed, 4, 3);
  const g = ctx.createLinearGradient(0, h * 0.16, 0, h * 0.72);
  g.addColorStop(0, '#15191e'); g.addColorStop(1, '#53636e');
  ctx.fillStyle = '#343a45'; ctx.fillRect(w * 0.12, 0, w * 0.76, h);
  ctx.fillStyle = g; ctx.fillRect(w * 0.16, h * 0.16, w * 0.68, h * 0.56);
};

G.paving = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#b07a68'), 0.16, seed, 4, 4);
  bricks(ctx, w, h, 8, 16, 'rgba(92,66,56,0.5)', seed);
};
G.ground = (ctx, w, h, seed, base, grit = 1) => {
  noiseFill(ctx, w, h, base, 0.3, seed, 4, 5);
  const r = rng(seed);
  for (let i = 0; i < 2600 * grit; i++) { const k = r(); ctx.fillStyle = k > 0.5 ? `rgba(255,250,235,${r() * 0.16})` : `rgba(0,0,0,${r() * 0.2})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
};
// Sports courts lying on their long side; m: pixels per metre.
G.court = (ctx, w, h, seed, kind) => {
  noiseFill(ctx, w, h, hex('#a5453a'), 0.1, seed, 8, 4);
  const T = kind === 'tennis', m = T ? w / 23.77 : w / 28, W = '#ece6da';
  ctx.strokeStyle = W; ctx.lineWidth = Math.max(2, m * 0.07);
  const l = (...p) => { ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x * m, y * m) : ctx.moveTo(x * m, y * m))); ctx.stroke(); };
  const L = w / m, H = h / m;
  ctx.strokeRect(1, 1, w - 2, h - 2);
  if (T) {
    l([0, 1.37], [L, 1.37]); l([0, H - 1.37], [L, H - 1.37]);
    for (const x of [L / 2 - 6.4, L / 2 + 6.4]) l([x, 1.37], [x, H - 1.37]);
    l([L / 2 - 6.4, H / 2], [L / 2 + 6.4, H / 2]);
    l([0, H / 2], [0.25, H / 2]); l([L, H / 2], [L - 0.25, H / 2]);
    return;
  }
  const c = (x, y, r, a, b) => { ctx.beginPath(); ctx.arc(x * m, y * m, r * m, a, b); ctx.stroke(); };
  l([L / 2, 0], [L / 2, H]); c(L / 2, H / 2, 1.8, 0, Math.PI * 2);
  for (const s of [0, 1]) {
    const X = (x) => (s ? L - x : x), a = s ? Math.PI / 2 : -Math.PI / 2;
    l([X(0), H / 2 - 2.45], [X(5.8), H / 2 - 2.45], [X(5.8), H / 2 + 2.45], [X(0), H / 2 + 2.45]);
    c(X(5.8), H / 2, 1.8, a, a + Math.PI); c(X(1.6), H / 2, 6.25, a, a + Math.PI);
    l([X(0), H / 2 - 6.25], [X(1.6), H / 2 - 6.25]); l([X(0), H / 2 + 6.25], [X(1.6), H / 2 + 6.25]);
  }
};
G.leaves = (ctx, w, h, seed, base) => {
  const r = rng(seed);
  ctx.fillStyle = css(shade(base, 0.4)); ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    const k = 0.45 + (i / 5200) * 0.6 + r() * 0.2, x = r() * w, y = r() * h, a = r() * Math.PI, s = w / 90 * (0.7 + r() * 0.7);
    ctx.fillStyle = css(shade(base, k));
    for (const dx of [0, x < s * 2 ? w : -w]) { ctx.beginPath(); ctx.ellipse(x + dx, y, s, s * 0.5, a, 0, Math.PI * 2); ctx.fill(); }
  }
};
G.bark = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#6d5d4b'), 0.4, seed, 4, 4);
  const r = rng(seed);
  for (let i = 0; i < 60; i++) line(ctx, r() * w, r() * h, r() * w * 0.06 + (i / 60) * w, r() * h, 'rgba(30,22,14,0.35)', 1 + r() * 2);
};
G.wheel = (ctx, w, h) => {
  ctx.fillStyle = '#141414'; ctx.fillRect(0, 0, w, h);
};
G.siteLetter = (ctx, w, h, seed, letter) => {
  G.ground(ctx, w, h, seed, hex('#c9a227'), 0.6);
  frame(ctx, w, h, w * 0.05, '#2a2722');
  text(ctx, letter, w / 2, h * 0.53, h * 0.74, '#2a2722');
};
// A storey of windows of the north front: smoked panes between two white rails, dark above and below.
G.northWindows = (ctx, w, h, seed) => {
  const r = rng(seed), k = h / 94;
  ctx.fillStyle = '#1d1b1a'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    const x = (i * w) / 4, g = ctx.createLinearGradient(0, 21 * k, 0, 66 * k), warm = r();
    g.addColorStop(0, css([52 + warm * 26, 58 + warm * 16, 58])); g.addColorStop(1, css([84 + warm * 40, 82 + warm * 24, 70]));
    ctx.fillStyle = g; ctx.fillRect(x, 21 * k, w / 4, 45 * k);
    ctx.fillStyle = 'rgba(255,240,210,0.07)'; ctx.fillRect(x, 0, w / 4, 14 * k); ctx.fillRect(x, 73 * k, w / 4, 21 * k);
    ctx.fillStyle = '#12100f'; ctx.fillRect(x - w * 0.006, 0, w * 0.012, h);
  }
  ctx.fillStyle = '#d9d6cd'; ctx.fillRect(0, 14 * k, w, 7 * k); ctx.fillRect(0, 66 * k, w, 7 * k);
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, w, 3 * k); ctx.fillRect(0, 21 * k, w, 1.5 * k); ctx.fillRect(0, 73 * k, w, 1.5 * k);
};
// Top of the white walls, blackened by the rain that runs down from the roof.
G.stainedTop = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#e4dfd4'), 0.08, seed, 4, 4);
  const r = rng(seed);
  for (let i = 0; i < 150; i++) {
    const l = h * (0.12 + r() ** 2 * 0.7), x = r() * w, m = ctx.createLinearGradient(0, 0, 0, l);
    m.addColorStop(0, `rgba(72,62,58,${0.1 + r() * 0.2})`); m.addColorStop(1, 'rgba(72,62,58,0)');
    ctx.fillStyle = m; ctx.fillRect(x, 0, 2 + r() * 14, l);
  }
  ctx.fillStyle = 'rgba(60,54,50,0.5)'; ctx.fillRect(0, 0, w, h * 0.04);
};
// Plate over the north doors.
G.northSign = (ctx, w, h) => {
  ctx.fillStyle = '#dcdad4'; ctx.fillRect(0, 0, w, h);
  text(ctx, 'Supélec', w / 2, h * 0.54, h * 0.62, '#23262b', { weight: '700', font: 'Arial, Helvetica, sans-serif' });
};
// Star of the logo on its blue panel.
G.logoFlag = (ctx, w, h) => {
  ctx.fillStyle = '#01478d'; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.translate(w * 0.04, h * 0.02); drawSupelecLogo(ctx, 0, 0, w * 0.92, 'rgba(0,0,0,0)'); ctx.restore();
};
// Large letters of the school's name on the canopy: a dark red, or the sun makes them pink.
G.schoolName = (ctx, w, h, seed, ground = '#e9e5da') => {
  noiseFill(ctx, w, h, hex(ground), 0.06, seed, 4, 3);
  text(ctx, 'SUPÉLEC', w / 2, h * 0.54, h * 0.72, '#660a1e', { weight: '700', font: 'Arial, Helvetica, sans-serif' });
};

// The name of the school at the entrance of a site, pale letters on a brown band.
G.entranceName = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#4b3932'), 0.08, seed, 6, 3);
  ctx.letterSpacing = `${w * 0.0042}px`; // what does not know it writes them closer
  text(ctx, 'ECOLE SUPERIEURE D’ELECTRICITE', w / 2, h * 0.54, h * 0.62, '#e4dfd4', { weight: '500', font: 'Arial, Helvetica, sans-serif' });
  ctx.letterSpacing = '0px';
};

// « La poly », the party hall: beige and pinkish tiles, one row in four paler, with the marks of many evenings.
G.partyTiles = (ctx, w, h, seed) => {
  const r = rng(seed), n = 6, s = w / n, joint = Math.max(1, w / 220);
  noiseFill(ctx, w, h, hex('#a9998a'), 0.1, seed, 6, 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [R, V, B] = hex(j === 1 ? '#d3bfa8' : r() < 0.5 ? '#c5a08c' : '#bf9883'), k = 0.95 + r() * 0.09;
    ctx.fillStyle = `rgb(${R * k | 0},${V * k | 0},${B * k | 0})`;
    ctx.fillRect(i * s + joint / 2, j * s + joint / 2, s - joint, s - joint);
  }
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 26; i++) { ctx.fillStyle = r() < 0.7 ? '#4a372c' : '#f1e6d6'; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, w * (0.004 + r() * 0.02), w * (0.003 + r() * 0.012), r() * 3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
};
// The foot of its walls: two brown rows of tiles, a paler one between them.
G.tiledBase = (ctx, w, h, seed) => {
  const r = rng(seed), n = 5, s = w / n, joint = Math.max(1, h / 60);
  noiseFill(ctx, w, h, hex('#8d7a6c'), 0.08, seed, 6, 3);
  for (const [y, z, c] of [[0, 0.32, '#8b6351'], [0.32, 0.64, '#bda895'], [0.64, 1, '#845d4c']]) for (let i = 0; i < n; i++) {
    const [R, V, B] = hex(c), k = 0.95 + r() * 0.09;
    ctx.fillStyle = `rgb(${R * k | 0},${V * k | 0},${B * k | 0})`;
    ctx.fillRect(i * s + joint / 2, y * h + joint / 2, s - joint, (z - y) * h - joint);
  }
};
// Grey steel leaf with a small square porthole.
G.portholeDoor = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#7c7f83'), 0.05, seed, 3, 3);
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  scratches(ctx, w, h, 14, seed, 0.06);
  const s = w * 0.32, x = (w - s) / 2, y = h * 0.22;
  ctx.fillStyle = '#4b4e52'; ctx.fillRect(x - s * 0.14, y - s * 0.14, s * 1.28, s * 1.28);
  ctx.fillStyle = '#a7abae'; ctx.fillRect(x - s * 0.1, y - s * 0.1, s * 1.2, s * 1.2);
  const p = ctx.createLinearGradient(x, y, x + s, y + s); p.addColorStop(0, '#2b3338'); p.addColorStop(0.5, '#4a565c'); p.addColorStop(1, '#1c2125');
  ctx.fillStyle = p; ctx.fillRect(x, y, s, s);
};

// What the coopé sells, in chalk on a slate. Nothing that exists.
G.barPrices = (ctx, w, h, seed) => {
  noiseFill(ctx, w, h, hex('#23272a'), 0.12, seed, 5, 4);
  const chalk = 'Segoe Print, Comic Sans MS, Chalkboard, cursive', line = (l, x, y, size, color, align = 'left') => text(ctx, l, w * x, h * y, h * size, color, { weight: '600', font: chalk, align });
  line('LA COOPÉ', 0.5, 0.11, 0.12, '#f2efe6', 'center');
  [['Blonde du Plateau', '1,20'], ['Ambrée de l’Yvette', '1,30'], ['Brune du Partiel', '1,50'], ['Cidre de la Lune', '1,20'], ['Sirop, dix parfums', '0,40'], ['Café du matin', '0,30']].forEach(([a, b], i) => { line(a, 0.06, 0.27 + i * 0.1, 0.075, i % 2 ? '#dfe7ec' : '#f2efe6'); line(b, 0.94, 0.27 + i * 0.1, 0.075, '#f0d889', 'right'); });
  line('La maison ne fait pas crédit,', 0.5, 0.875, 0.058, '#e6a9a0', 'center'); line('sauf au trésorier.', 0.5, 0.945, 0.058, '#e6a9a0', 'center');
  ctx.strokeStyle = 'rgba(242,239,230,0.6)'; ctx.lineWidth = Math.max(1, h * 0.008); ctx.beginPath(); ctx.moveTo(w * 0.22, h * 0.19); ctx.quadraticCurveTo(w * 0.5, h * 0.17, w * 0.78, h * 0.195); ctx.stroke();
  frame(ctx, w, h, h * 0.03, '#6b4526');
};

// The campus of Rennes: smooth white panels, dark glass, brown metal, and what is under one's feet there.
const RENNES = {
  ren_white(c, w, h, s) { noiseFill(c, w, h, hex('#e9e9e5'), 0.05, s, 4, 4); c.fillStyle = 'rgba(70,72,74,0.5)'; c.fillRect(0, 0, Math.max(1, w / 144), h); },
  ren_glass(c, w, h) {
    const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#20262b'); g.addColorStop(0.5, '#2b343b'); g.addColorStop(1, '#1f252a');
    c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#2a221e'; c.fillRect(0, 0, (w * 4) / 72, h);
  },
  ren_tile(c, w, h, s) {
    noiseFill(c, w, h, hex('#e4e8ea'), 0.05, s, 4, 3); c.fillStyle = '#2f62a8'; c.fillRect(0, (h * 46) / 128, w, (h * 7) / 128);
    c.fillStyle = 'rgba(120,128,134,0.7)'; const d = w / 8, e = Math.max(1, w / 128);
    for (let x = 0; x < w; x += d) c.fillRect(x, 0, e, h); for (let y = 0; y < h; y += d) c.fillRect(0, y, w, e);
  },
  ren_soffit(c, w, h, s) { noiseFill(c, w, h, hex('#85766a'), 0.1, s, 4, 4); for (let y = 0; y < h; y += h / 8) { c.fillStyle = 'rgba(40,33,28,0.75)'; c.fillRect(0, y, w, h / 40); } },
  ren_pave(c, w, h, s) {
    noiseFill(c, w, h, hex('#b3ab9b'), 0.22, s, 6, 5); const r = rng(s), rows = 4, tall = h / rows, e = Math.max(1, w / 110);
    for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) {
      const x = (i * w) / 2 + (j % 2 ? w / 4 : 0), y = j * tall; c.fillStyle = `rgba(${r() < 0.5 ? '40,36,30' : '255,250,238'},${(r() * 0.14).toFixed(3)})`;
      for (const k of [0, -w]) { c.fillRect(x + k, y, w / 2, tall); } c.fillStyle = 'rgba(62,58,48,0.75)'; c.fillRect(x, y, e, tall); c.fillRect(0, y, w, e);
    }
  },
  ren_schist(c, w, h, s) { noiseFill(c, w, h, hex('#6b4a45'), 0.55, s, 5, 5, hex('#8a6d62')); },
  ren_carpet(c, w, h, s) {
    noiseFill(c, w, h, hex('#4a4b4e'), 0.14, s, 16, 3); const r = rng(s), long = w / 4, thin = h / 16;
    for (let j = 0; j < 16; j++) for (let i = 0; i < 4; i++) { const k = r(); if (k > 0.24) continue; c.globalAlpha = 0.85; c.fillStyle = k < 0.09 ? '#c9632a' : k < 0.14 ? '#96292b' : '#35363a'; c.fillRect(i * long, j * thin, long, thin); }
    c.globalAlpha = 1;
  },
};

// Another school by a lake, from the same architects' years: bands of brown windows, a gym floor with every game drawn on it, slotted wood.
const LAKESIDE = {
  // eight panes in dark brown frames, a transom under the top; one has its blind half down, another a little
  panes_dark(c, w, h) {
    const n = 8, a = w / n, e = w / 144; c.fillStyle = '#241c17'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const g = c.createLinearGradient(i * a, 0, (i + 1) * a, h); g.addColorStop(0, i % 3 ? '#35414a' : '#3d4851'); g.addColorStop(0.5, '#2a333a'); g.addColorStop(1, i % 2 ? '#1f272d' : '#252e35');
      for (const [y, tall] of [[e, h * 0.2], [h * 0.2 + 2 * e, h * 0.8 - 3 * e]]) { c.fillStyle = g; c.fillRect(i * a + e / 2, y, a - e, tall); }
      const blind = [0, 0, 0.34, 0, 0, 0, 0.12, 0][i]; c.fillStyle = 'rgba(178,176,166,0.5)'; if (blind) c.fillRect(i * a + e / 2, h * 0.2 + 2 * e, a - e, h * blind);
    }
  },
  // handball 40 x 20 m in yellow, basket in white and black across and along it, volleyball in red: one picture for the whole floor
  court_hall(c, w, h, s) {
    noiseFill(c, w, h, hex('#7498bb'), 0.07, s, 10, 4);
    const m = h / 40, x0 = w / 2, y0 = h / 2, X = (x) => x0 + x * m, Y = (y) => y0 + y * m, thick = m * 0.07;
    const line = (color, ...p) => { c.strokeStyle = color; c.lineWidth = thick; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); c.stroke(); };
    const box = (color, a, b, d, e) => line(color, [a, b], [d, b], [d, e], [a, e], [a, b], [d, b]);
    const ring = (color, x, y, k, from = 0, to = Math.PI * 2) => { c.strokeStyle = color; c.lineWidth = thick; c.beginPath(); c.arc(X(x), Y(y), k * m, from, to); c.stroke(); };
    const yellow = '#e6c33a', red = '#b8402f', white = '#eceae0', black = '#23262a', W = 8.9, L = 19.5;
    for (const y of [-12.2, 0, 12.2]) { box(red, -W + 0.3, y - 4.5, W - 0.3, y + 4.5); line(red, [0, y - 4.5], [0, y + 4.5]); line(red, [-3, y - 4.5], [-3, y + 4.5]); line(red, [3, y - 4.5], [3, y + 4.5]); }
    box(yellow, -W, -L, W, L); line(yellow, [-W, 0], [W, 0]);
    for (const k of [-1, 1]) {
      const end = k * L; c.strokeStyle = yellow; c.lineWidth = thick; c.beginPath(); // the area of the goal: two quarters of a circle and a straight line
      if (k < 0) { c.arc(X(-1.5), Y(end), 6 * m, Math.PI, Math.PI / 2, true); c.arc(X(1.5), Y(end), 6 * m, Math.PI / 2, 0, true); } else { c.arc(X(-1.5), Y(end), 6 * m, Math.PI, Math.PI * 1.5); c.arc(X(1.5), Y(end), 6 * m, Math.PI * 1.5, 0); } c.stroke();
      c.setLineDash([m * 0.3, m * 0.3]); line(yellow, [-5, end - k * 8.6], [5, end - k * 8.6]); c.setLineDash([]); line(yellow, [-0.5, end - k * 7], [0.5, end - k * 7]);
    }
    for (const y of [-9.15, 9.15]) { // two basketball courts across
      box(white, -W + 0.1, y - 6.6, W - 0.1, y + 6.6); line(white, [0, y - 6.6], [0, y + 6.6]); ring(white, 0, y, 1.8);
      for (const k of [-1, 1]) { const a = k * (W - 0.1); box(black, a, y - 2.45, a - k * 5.8, y + 2.45); ring(black, a - k * 5.8, y, 1.8); }
    }
  },
  // a board of pale wood: rows of short slots in its upper two thirds, small holes under
  panel_slots(c, w, h, s) {
    G.wood(c, w, h, s, hex('#c9a25c'), 1, true); c.fillStyle = 'rgba(58,38,18,0.8)';
    for (let j = 0; j < 30; j++) for (let i = 0; i < 5; i++) if (j % 10 !== 9) c.fillRect(w * (0.13 + i * 0.155), h * (0.05 + j * 0.0205), w * 0.1, Math.max(1, h * 0.006));
    c.fillStyle = 'rgba(58,38,18,0.55)'; for (let j = 0; j < 12; j++) for (let i = 0; i < 20; i++) c.fillRect(w * (0.1 + i * 0.042), h * (0.72 + j * 0.02), Math.max(1, w / 130), Math.max(1, w / 130));
    c.fillStyle = 'rgba(70,44,22,0.7)'; c.fillRect(0, h * 0.68, w, Math.max(1, h / 150));
  },
  // a plain flush door, painted, with its lock plate and handle
  door_red(c, w, h, s) {
    noiseFill(c, w, h, hex('#64211d'), 0.08, s, 6, 3); frame(c, w, h, Math.max(1, w * 0.02), 'rgba(0,0,0,0.45)');
    c.fillStyle = '#b9b7ae'; c.fillRect(w * 0.86, h * 0.47, w * 0.06, h * 0.09); c.fillRect(w * 0.74, h * 0.495, w * 0.16, Math.max(1, h * 0.012)); c.fillRect(w * 0.06, h * 0.93, w * 0.88, h * 0.05);
  },
  hedge_red: (c, w, h, s) => G.leaves(c, w, h, s, hex('#7a3038')),
  lake(c, w, h, s) { noiseFill(c, w, h, hex('#4c6470'), 0.2, s, 9, 5, hex('#6d8894')); },
  gravel_washed(c, w, h, s) { noiseFill(c, w, h, hex('#857c70'), 0.3, s, 34, 3, hex('#a89e8e')); c.fillStyle = 'rgba(225,222,212,0.85)'; const e = Math.max(1, w / 60); c.fillRect(0, 0, w, e); c.fillRect(0, 0, e, h); },
};

const MAP = {
  ...RENNES, ...LAKESIDE,
  fifties_wall03: (c, w, h, s) => G.creamWall(c, w, h, s),
  tnnl_crt1b: (c, w, h, s) => G.floorTiles(c, w, h, s, hex('#8e8b84')),
  core_urban_027: (c, w, h, s) => G.ceilingTiles(c, w, h, s),
  tk_fabricblu: (c, w, h, s) => G.carpet(c, w, h, s, hex('#33507e')),
  tk_fabric: (c, w, h, s) => G.carpet(c, w, h, s, hex('#a8977a')),
  cstrike_fj2dock: (c, w, h, s) => G.wood(c, w, h, s, hex('#6e4a2c'), 4, false),
  generic99: (c, w, h, s) => G.plaster(c, w, h, s, hex('#c9c6bd')),
  glassblue1: (c, w, h, s) => G.glass(c, w, h, s, hex('#b4c6ca')),
  c3a2a_tnk1b: (c, w, h, s) => G.tank(c, w, h, s),
  c1a4_silo2b: (c, w, h, s) => G.concretePanels(c, w, h, s, hex('#8c8c86')),
  ikgrndte: (c, w, h, s) => G.floorTiles(c, w, h, s, hex('#a0623f')),
  murrouge: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#b23a32')),
  murorange: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#d9822b')),
  murvert: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#4f8a3c')),
  ren_lino: (c, w, h, s) => G.floorTiles(c, w, h, s, hex('#4a4f56')),
  lab_floor: (c, w, h, s) => G.floorTiles(c, w, h, s, hex('#3b424c')), // the dark blue lino of the electrical lab
  lab_beam: (c, w, h, s) => G.solid(c, w, h, s, hex('#b0713a')),
  lab_rail: (c, w, h) => G.guardRail(c, w, h),
  lab_green: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#1d8a55')),
  poly_floor: (c, w, h, s) => G.partyTiles(c, w, h, s),
  poly_base: (c, w, h, s) => G.tiledBase(c, w, h, s),
  poly_door: (c, w, h, s) => G.portholeDoor(c, w, h, s),
  coope_tarifs: (c, w, h, s) => G.barPrices(c, w, h, s),
  poly_band: (c, w, h, s) => G.solid(c, w, h, s, hex('#a5402c')),
  poly_grey: (c, w, h, s) => G.solid(c, w, h, s, hex('#7d8084')),
  poly_ceiling: (c, w, h, s) => G.solid(c, w, h, s, hex('#c07a42')),
  murblanc: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#e6e3da')),
  lab1_comp3f: (c, w, h, s) => G.compLights(c, w, h, s),
  tnnl_flr1: (c, w, h, s) => G.metalFloor(c, w, h, s),
  ladder2b: (c, w, h) => G.ladder(c, w, h, '#ddd7cb', '#e6e1d6'), // white guard rails of the gallery
  ladder1: (c, w, h) => G.ladder(c, w, h),
  lab1_skr3: (c, w, h, s) => G.screen(c, w, h, s),
  generic102b: (c, w, h, s) => G.trim(c, w, h, s, hex('#9a968c')),
  core_urban_090: (c, w, h, s) => G.bricks(c, w, h, s),
  c1a0_labglu: (c, w, h, s) => G.trim(c, w, h, s, hex('#b9b6ab')),
  fence2: (c, w, h) => G.fence(c, w, h),
  c1a3_dr1: (c, w, h, s) => G.garageDoor(c, w, h, s),
  c1a3_dr1a: (c, w, h, s) => G.garageDoor(c, w, h, s),
  c1a3firedr01: (c, w, h, s) => G.fireDoor(c, w, h, s),
  c1a1_flr2c: (c, w, h, s) => G.floorTiles(c, w, h, s, hex('#9b9890')),
  black: (c, w, h) => { c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, w, h); },
  red: (c, w, h, s) => G.solid(c, w, h, s, hex('#a3201c')),
  lab1_door01: (c, w, h, s) => G.door(c, w, h, s, hex('#7d8b94'), true),
  c1a1_dr1b: (c, w, h, s) => G.door(c, w, h, s, hex('#6b4a2e')),
  metal_bord01: (c, w, h, s) => G.metalFloor(c, w, h, s),
  generic015m: (c, w, h, s) => G.metal(c, w, h, s, hex('#7c7f78')),
  tnnl_lgt3: (c, w, h) => G.lightPanel(c, w, h),
  cstrike_ca2st: (c, w, h, s) => G.concrete(c, w, h, s, hex('#9a958a')),
  tk_steeldoor: (c, w, h) => G.steelGrate(c, w, h),
  but: (c, w, h) => G.goal(c, w, h),
  cafet: (c, w, h) => G.plate(c, w, h, 'Cafétéria'),
  pizzeria: (c, w, h) => G.plate(c, w, h, 'Pizzéria'),
  pizza_menu: (c, w, h) => G.menu(c, w, h),
  carrelage: (c, w, h, s) => G.darkTiles(c, w, h, s),
  carrelage_blanc: (c, w, h, s) => G.whiteTiles(c, w, h, s),
  ru_menu: (c, w, h) => G.menuRU(c, w, h),
  ...Object.fromEntries([['entrees', 'Entrées'], ['plats', 'Plats chauds'], ['garnitures', 'Garnitures'], ['desserts', 'Desserts'], ['plateaux', 'Dépose plateaux']].map(([id, name]) => [`sign_${id}`, (c, w, h) => G.plate(c, w, h, name)])),
  bib_books: (c, w, h, s) => G.books(c, w, h, s),
  bib_books2: (c, w, h, s) => G.books(c, w, h, s),
  mirror: (c, w, h) => G.mirror(c, w, h),
  janet_seat: (c, w, h) => { c.fillStyle = '#2a2d33'; c.fillRect(0, 0, w, h); }, // the seats themselves: see interior.js
  janet_screen: drawSafetySlide,
  sign_bib: (c, w, h) => G.plate(c, w, h, 'Bibliothèque'),
  sign_janet: (c, w, h) => G.plate(c, w, h, 'Amphi Janet'),
  sign_mesny: (c, w, h) => G.plate(c, w, h, 'Amphi Mesny'),
  sign_boucherot: (c, w, h) => G.plate(c, w, h, 'Amphi Boucherot'),
  sign_ferrie: (c, w, h) => G.plate(c, w, h, 'Amphi Ferrié'),
  sign_blondel: (c, w, h) => G.plate(c, w, h, 'Amphi Blondel'),
  ...Object.fromEntries(['BDE', 'BDA', 'BDS', 'J2S', 'Forum'].map((n) => [`sign_${n.toLowerCase()}`, (c, w, h) => G.plate(c, w, h, n)])),
  banner_bda: (c, w, h) => G.bannerBda(c, w, h),
  banner_j2s: (c, w, h) => G.bannerJ2s(c, w, h),
  sign_court_circuit: (c, w, h) => G.plate(c, w, h, 'Court-Circuit'),
  une_journal: (c, w, h, s) => G.frontPage(c, w, h, s),
  sign_cesal: (c, w, h) => G.plate(c, w, h, 'CESAL'),
  plan_residence: (c, w, h) => G.sitePlan(c, w, h),
  darts: (c, w, h) => G.darts(c, w, h),
  toss: (c, w, h, s) => G.toss(c, w, h, s),
  fresque_tennis: (c, w, h, s) => G.tennis(c, w, h, s),
  fresque_feu: (c, w, h, s) => G.flames(c, w, h, s),
  tableau_vert: (c, w, h, s) => G.greenBoard(c, w, h, s),
  pop_art: (c, w, h) => G.popArt(c, w, h),
  facade: (c, w, h, s) => G.facade(c, w, h, s),
  facade_bare: (c, w, h, s) => G.facade(c, w, h, s, false), // where trim.js puts true windows: what it leaves out, as where a slope cuts the wall, is concrete
  roof_gravel: (c, w, h, s) => G.ground(c, w, h, s, hex('#a39a88')),
  roof_slate: (c, w, h, s) => G.ground(c, w, h, s, hex('#4c566a')),
  rez_white: (c, w, h, s) => noiseFill(c, w, h, hex('#ece8dd'), 0.08, s, 4, 4),
  rez1_facade: (c, w, h, s) => G.barWindows(c, w, h, s),
  rez1_end: (c, w, h, s) => G.barWindows(c, w, h, s, true),
  rez2_win: (c, w, h, s) => G.recess(c, w, h, s, 2),
  rez2_bay: (c, w, h, s) => G.recess(c, w, h, s, 1),
  rez2_side: (c, w, h, s) => G.sideWindow(c, w, h, s),
  pave_rose: (c, w, h, s) => G.paving(c, w, h, s),
  red_concrete: (c, w, h, s) => G.ground(c, w, h, s, hex('#84544d')),
  asphalt: (c, w, h, s) => G.ground(c, w, h, s, hex('#6b6a69')),
  path_dirt: (c, w, h, s) => G.ground(c, w, h, s, hex('#a58f70')),
  sand: (c, w, h, s) => G.ground(c, w, h, s, hex('#d8c394'), 0.6),
  track_red: (c, w, h, s) => G.ground(c, w, h, s, hex('#a5543f'), 0.6),
  court_green: (c, w, h, s) => G.ground(c, w, h, s, hex('#5c8a70'), 0.4),
  court_tennis: (c, w, h, s) => G.court(c, w, h, s, 'tennis'),
  court_basket: (c, w, h, s) => G.court(c, w, h, s, 'basket'),
  white_line: (c, w, h, s) => G.solid(c, w, h, s, hex('#e6e3da')),
  kerb: (c, w, h, s) => G.concrete(c, w, h, s, hex('#cfcabd')),
  hedge: (c, w, h, s) => G.leaves(c, w, h, s, hex('#6d8a3c')),
  bark: (c, w, h, s) => G.bark(c, w, h, s),
  ...Object.fromEntries(Object.entries({ red: '#8e1f22', blue: '#27406e', grey: '#8d9296', white: '#e4e4e0', black: '#23262a' }).map(([n, k]) => [`car_${n}`, (c, w, h) => { c.fillStyle = k; c.fillRect(0, 0, w, h); }])),
  car_glass: (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2c353b'); g.addColorStop(1, '#171b1f'); c.fillStyle = g; c.fillRect(0, 0, w, h); },
  car_wheel: (c, w, h) => G.wheel(c, w, h),
  sign_rez1: (c, w, h) => G.plate(c, w, h, 'Résidence I'),
  sign_rez2: (c, w, h) => G.plate(c, w, h, 'Résidence II'),
  ...Object.fromEntries(['A', 'B', 'C', 'D'].map((l) => [`sign_rez2${l.toLowerCase()}`, (c, w, h) => G.plate(c, w, h, `Résidence ${l}`)])),
  sign_nord: (c, w, h) => G.northSign(c, w, h),
  sign_drapeau: (c, w, h) => G.logoFlag(c, w, h),
  vitres_nord: (c, w, h, s) => G.northWindows(c, w, h, s),
  acrotere: (c, w, h, s) => G.stainedTop(c, w, h, s),
  sign_supelec: (c, w, h, s) => G.schoolName(c, w, h, s),
  sign_entrance: (c, w, h, s) => G.entranceName(c, w, h, s),
  sign_south: (c, w, h, s) => G.schoolName(c, w, h, s, '#c2bfb6'), // on the concrete of the showcase
  site_a: (c, w, h, s) => G.siteLetter(c, w, h, s, 'A'),
  site_b: (c, w, h, s) => G.siteLetter(c, w, h, s, 'B'),
  ru: (c, w, h) => G.signRU(c, w, h),
  logo: (c, w, h, s) => G.signLogo(c, w, h, s, false),
  logoblak: (c, w, h, s) => G.signLogo(c, w, h, s, true),
  // The original sponsor signs (*enjoy*, bearingpoint) are deliberately not reproduced.
  teamenjoy: (c, w, h, s) => G.corkBoard(c, w, h, s),
  bearingpoint: (c, w, h, s) => G.blankBoard(c, w, h, s),
  ...Object.fromEntries(['enjoy', 'enjoyblak', 'enjoymirror', 'enjoyblakmirror'].map((n) => [n, (c, w, h, s) => G.plaster(c, w, h, s, hex('#e6e0d2'))])),
  score: (c, w, h) => G.signScore(c, w, h),
  horloge: (c, w, h) => G.signClock(c, w, h),
  pano: (c, w, h) => G.signPano(c, w, h),
  momunsch: (c, w, h, s) => G.poster(c, w, h, s),
  vend_drinks: (c, w, h, s) => G.vending(c, w, h, s, 'drinks'),
  vend_snacks: (c, w, h, s) => G.vending(c, w, h, s, 'snacks'),
  vend_coffee: (c, w, h, s) => G.vending(c, w, h, s, 'coffee'),
};

// Strip GoldSrc prefixes: animation (+0, +a), random tiling (-0), transparency ({), light (~), water (!)
export function baseTextureName(name) {
  let n = name.toLowerCase();
  if (/^[+-][0-9a-j]/.test(n)) n = n.slice(2);
  n = n.replace(/^[{~!]+/, '');
  return n;
}

export function isTransparentName(name) { return name.startsWith('{'); }
// '~' marks light textures, but the map also uses ~lab1_comp3f as plain white laminate (tables, counters, frames).
export function isLightName(name) { return name.includes('~') && !/lab1_comp3f/i.test(name); }

const NO_DRAW = new Set(['sky', 'aaatrigger', 'clip', 'null', 'origin', 'bevel', 'hint', 'skip', 'trigger', 'clipbevel']);
export function isNoDraw(name) { return NO_DRAW.has(name.toLowerCase()); }
export function isSky(name) { return name.toLowerCase() === 'sky'; }

// Pixels drawn for each one of the size declared in the map, at most.
let finest = 4;
export function limitDrawing(k) { finest = k; }

export function generateTexture(name, width, height) {
  const base = baseTextureName(name);
  const maxDim = Math.max(width, height);
  const scale = Math.max(1, Math.min(finest, Math.floor(1280 / maxDim)));
  const w = Math.max(8, Math.round(width * scale)), h = Math.max(8, Math.round(height * scale));
  const cv = canvas(w, h);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const seed = hash(name);
  const gen = MAP[base];
  if (base === 'chalkboard' || base.startsWith('board_')) drawBoard(ctx, w, h, base, rng(seed));
  else if (gen) gen(ctx, w, h, seed);
  else {
    // Unknown texture: deterministic neutral color with light noise.
    const r = rng(seed);
    const c = [120 + r() * 80, 110 + r() * 80, 100 + r() * 80];
    noiseFill(ctx, w, h, c, 0.15, seed, 4, 3);
  }
  return cv;
}
