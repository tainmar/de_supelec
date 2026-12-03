// Procedural stand-ins for the map's WAD textures (the original .wad files are not available).
// Every texture tiles seamlessly and keeps the aspect ratio declared in the BSP.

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

// Tileable value noise on a period x period lattice.
function makeNoise(seed, period) {
  const r = rng(seed);
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = sm(x - xi), yf = sm(y - yi);
    const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const a = g[y0 * period + x0], b = g[y0 * period + x1], c = g[y1 * period + x0], d = g[y1 * period + x1];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}

function fbm(noise, x, y, oct, period) {
  let v = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    v += noise(x * f, y * f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return v / norm;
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

// Fill with base color modulated by tileable noise.
function noiseFill(ctx, w, h, base, amount, seed, scale = 8, oct = 4, base2 = null) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const period = scale * 2 ** (oct - 1);
  const n = makeNoise(seed, period);
  const fine = makeNoise(seed ^ 0x5bd1e995, 64);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x / w) * scale, v = (y / h) * scale;
      let k = fbm(n, u, v, oct, period);
      const grain = fine((x / w) * 64, (y / h) * 64);
      const t = k;
      k = 1 + (k - 0.5) * amount + (grain - 0.5) * amount * 0.35;
      const c = base2 ? [base[0] + (base2[0] - base[0]) * t, base[1] + (base2[1] - base[1]) * t, base[2] + (base2[2] - base[2]) * t] : base;
      const i = (y * w + x) * 4;
      d[i] = Math.max(0, Math.min(255, c[0] * k));
      d[i + 1] = Math.max(0, Math.min(255, c[1] * k));
      d[i + 2] = Math.max(0, Math.min(255, c[2] * k));
      d[i + 3] = 255;
    }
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

G.ladder = (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#7d7f7a';
  const rail = Math.max(2, w * 0.14);
  ctx.fillRect(0, 0, rail, h);
  ctx.fillRect(w - rail, 0, rail, h);
  ctx.fillStyle = '#8f918b';
  const rh = Math.max(2, h * 0.14);
  ctx.fillRect(0, h * 0.43, w, rh);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, h * 0.43 + rh - 1, w, 1);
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
  frame(ctx, w, h, Math.max(1, w / 64), 'rgba(40,60,80,0.6)');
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
  ctx.fillStyle = '#dad6c8';
  ctx.fillRect(0, 0, w, h);
  frame(ctx, w, h, Math.max(1, w / 16), '#8d8a80');
};

G.screen = (ctx, w, h, seed) => {
  ctx.fillStyle = '#d9dcd8';
  ctx.fillRect(0, 0, w, h);
  frame(ctx, w, h, w * 0.06, '#9ea29d');
  ctx.fillStyle = '#f6f8f5';
  ctx.fillRect(w * 0.08, h * 0.1, w * 0.84, h * 0.8);
  const r = rng(seed);
  const cols = ['#2a5db0', '#b02a2a', '#2a8a3a'];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = cols[i % 3];
    ctx.globalAlpha = 0.5;
    ctx.fillRect(w * 0.14, h * (0.18 + i * 0.11), w * (0.2 + r() * 0.5), Math.max(1, h * 0.03));
  }
  ctx.globalAlpha = 1;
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

G.signCafet = (ctx, w, h) => {
  signBase(ctx, w, h, '#2b3a55', '#c9a227');
  text(ctx, "CAFET'", w * 0.5, h * 0.52, h * 0.62, '#f2d36b', { shadow: '#0008' });
};

G.signRU = (ctx, w, h) => {
  signBase(ctx, w, h, '#f1efe8', '#c0392b');
  text(ctx, 'RU', w * 0.5, h * 0.42, h * 0.5, '#c0392b');
  text(ctx, 'RESTAURANT UNIVERSITAIRE', w * 0.5, h * 0.8, h * 0.09, '#333', { weight: '700', maxWidth: w * 0.9 });
};

G.signLogo = (ctx, w, h, seed, dark = false) => {
  signBase(ctx, w, h, dark ? '#101418' : '#f4f2ec', dark ? '#3c4a5a' : '#1f3b6e');
  ctx.fillStyle = dark ? '#d8b04a' : '#1f3b6e';
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.38, Math.min(w, h) * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dark ? '#101418' : '#f4f2ec';
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.38, Math.min(w, h) * 0.14, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'SUPÉLEC', w * 0.5, h * 0.78, h * 0.16, dark ? '#d8b04a' : '#1f3b6e', { maxWidth: w * 0.9 });
};

G.signEnjoy = (ctx, w, h, seed, { dark = false, mirror = false, team = false } = {}) => {
  const bg = dark ? '#141414' : '#ffcf2e';
  signBase(ctx, w, h, bg, dark ? '#ffcf2e' : '#141414');
  const fg = dark ? '#ffcf2e' : '#141414';
  if (team) {
    text(ctx, 'TEAM', w * 0.5, h * 0.3, h * 0.26, fg, { mirror });
    text(ctx, 'ENJOY', w * 0.5, h * 0.66, h * 0.4, fg, { mirror });
  } else {
    text(ctx, 'ENJOY', w * 0.5, h * 0.5, h * 0.36, fg, { mirror, maxWidth: w * 0.9 });
  }
};

G.signBearing = (ctx, w, h) => {
  signBase(ctx, w, h, '#ffffff', '#cccccc');
  text(ctx, 'BearingPoint', w * 0.5, h * 0.5, h * 0.3, '#2c2c2c', { weight: '700', font: 'Helvetica, Arial, sans-serif', maxWidth: w * 0.9 });
};

G.signClub = (ctx, w, h) => {
  signBase(ctx, w, h, '#3d6b35', '#e8e2c8');
  text(ctx, 'CLUB', w * 0.5, h * 0.32, h * 0.22, '#f3ecd0');
  text(ctx, 'NAIN', w * 0.5, h * 0.66, h * 0.3, '#f3ecd0');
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

G.machine = (ctx, w, h, seed, top = false) => {
  ctx.fillStyle = '#b3262d';
  ctx.fillRect(0, 0, w, h);
  if (top) {
    text(ctx, 'BOISSONS · SNACKS', w * 0.5, h * 0.5, h * 0.5, '#fff', { maxWidth: w * 0.92 });
    return;
  }
  ctx.fillStyle = '#1b2430';
  ctx.fillRect(w * 0.06, h * 0.08, w * 0.6, h * 0.84);
  const r = rng(seed);
  const cols = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71', '#e67e22', '#9b59b6'];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
    ctx.fillStyle = cols[Math.floor(r() * cols.length)];
    ctx.fillRect(w * (0.09 + i * 0.095), h * (0.13 + j * 0.2), w * 0.06, h * 0.12);
  }
  ctx.fillStyle = '#d9d9d9';
  ctx.fillRect(w * 0.72, h * 0.15, w * 0.2, h * 0.3);
  ctx.fillStyle = '#222';
  ctx.fillRect(w * 0.72, h * 0.6, w * 0.2, h * 0.12);
};

// ------------------------------------------------------------------ name -> generator

const MAP = {
  fifties_wall03: (c, w, h, s) => G.creamWall(c, w, h, s),
  tnnl_crt1b: (c, w, h, s) => G.floorTiles(c, w, h, s, hex('#8e8b84')),
  core_urban_027: (c, w, h, s) => G.ceilingTiles(c, w, h, s),
  tk_fabricblu: (c, w, h, s) => G.carpet(c, w, h, s, hex('#33507e')),
  tk_fabric: (c, w, h, s) => G.carpet(c, w, h, s, hex('#a8977a')),
  cstrike_fj2dock: (c, w, h, s) => G.wood(c, w, h, s, hex('#6e4a2c'), 4, false),
  generic99: (c, w, h, s) => G.plaster(c, w, h, s, hex('#c9c6bd')),
  glassblue1: (c, w, h, s) => G.glass(c, w, h, s, hex('#86b2d6')),
  c3a2a_tnk1b: (c, w, h, s) => G.tank(c, w, h, s),
  c1a4_silo2b: (c, w, h, s) => G.concretePanels(c, w, h, s, hex('#8c8c86')),
  ikgrndte: (c, w, h, s) => G.floorTiles(c, w, h, s, hex('#a0623f')),
  murrouge: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#b23a32')),
  murorange: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#d9822b')),
  murvert: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#4f8a3c')),
  murblanc: (c, w, h, s) => G.paintedWall(c, w, h, s, hex('#e6e3da')),
  lab1_comp3f: (c, w, h, s) => G.compLights(c, w, h, s),
  tnnl_flr1: (c, w, h, s) => G.metalFloor(c, w, h, s),
  ladder2b: (c, w, h) => G.ladder(c, w, h),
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
  cafet: (c, w, h) => G.signCafet(c, w, h),
  ru: (c, w, h) => G.signRU(c, w, h),
  logo: (c, w, h, s) => G.signLogo(c, w, h, s, false),
  logoblak: (c, w, h, s) => G.signLogo(c, w, h, s, true),
  enjoy: (c, w, h, s) => G.signEnjoy(c, w, h, s, {}),
  enjoyblak: (c, w, h, s) => G.signEnjoy(c, w, h, s, { dark: true }),
  enjoymirror: (c, w, h, s) => G.signEnjoy(c, w, h, s, { mirror: true }),
  enjoyblakmirror: (c, w, h, s) => G.signEnjoy(c, w, h, s, { dark: true, mirror: true }),
  teamenjoy: (c, w, h, s) => G.signEnjoy(c, w, h, s, { team: true }),
  bearingpoint: (c, w, h) => G.signBearing(c, w, h),
  clubnain: (c, w, h) => G.signClub(c, w, h),
  score: (c, w, h) => G.signScore(c, w, h),
  horloge: (c, w, h) => G.signClock(c, w, h),
  pano: (c, w, h) => G.signPano(c, w, h),
  momunsch: (c, w, h, s) => G.poster(c, w, h, s),
  machine: (c, w, h, s) => G.machine(c, w, h, s, false),
  hautmachine: (c, w, h, s) => G.machine(c, w, h, s, true),
};

// Strip GoldSrc prefixes: animation (+0, +a), random tiling (-0), transparency ({), light (~), water (!)
export function baseTextureName(name) {
  let n = name.toLowerCase();
  if (/^[+-][0-9a-j]/.test(n)) n = n.slice(2);
  n = n.replace(/^[{~!]+/, '');
  return n;
}

export function isTransparentName(name) { return name.startsWith('{'); }
export function isLightName(name) { return name.includes('~'); }

const NO_DRAW = new Set(['sky', 'aaatrigger', 'clip', 'null', 'origin', 'bevel', 'hint', 'skip', 'trigger', 'clipbevel']);
export function isNoDraw(name) { return NO_DRAW.has(name.toLowerCase()); }
export function isSky(name) { return name.toLowerCase() === 'sky'; }

export function generateTexture(name, width, height) {
  const base = baseTextureName(name);
  const maxDim = Math.max(width, height);
  const scale = Math.max(1, Math.min(4, Math.floor(512 / maxDim)));
  const w = Math.max(8, Math.round(width * scale)), h = Math.max(8, Math.round(height * scale));
  const cv = canvas(w, h);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const seed = hash(name);
  const gen = MAP[base];
  if (gen) gen(ctx, w, h, seed);
  else {
    // Unknown texture: deterministic neutral color with light noise.
    const r = rng(seed);
    const c = [120 + r() * 80, 110 + r() * 80, 100 + r() * 80];
    noiseFill(ctx, w, h, c, 0.15, seed, 4, 3);
  }
  return { canvas: cv, transparent: isTransparentName(name), light: isLightName(name) };
}
