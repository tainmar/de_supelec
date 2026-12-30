// Materials of the real campus (Gif-sur-Yvette, around 2010), redrawn procedurally from reference footage:
// stone-strip floor, metal slat ceiling, coloured wall panels, brown wood panelling, sports floor, dark corridor floor.
// Each one yields tileable albedo and relief maps (normal in red and green, roughness in blue). Nothing here is copied from a photo or a video.

// No dependency on three.js: campus-worker.js runs this away from the main thread.

export const N = 512;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tileable fractal noise; fx / fy are the lattice frequencies across the tile (integers).
function noise(seed, fx, fy, oct = 4) {
  const layers = [];
  for (let o = 0; o < oct; o++) {
    const w = fx << o, h = fy << o, r = rng(seed + o * 977);
    layers.push({ w, h, g: Float32Array.from({ length: w * h }, r) });
  }
  const sm = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (const { w, h, g } of layers) {
      const x = u * w, y = v * h, xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
      const x0 = xi % w, x1 = (xi + 1) % w, y0 = (yi % h) * w, y1 = ((yi + 1) % h) * w;
      const a = g[y0 + x0] + (g[y0 + x1] - g[y0 + x0]) * xf, b = g[y1 + x0] + (g[y1 + x1] - g[y1 + x0]) * xf;
      sum += (a + (b - a) * yf) * amp; norm += amp; amp *= 0.5;
    }
    return sum / norm;
  };
}

const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Each recipe returns a function (u, v) -> [r, g, b (0-255), height (0-1), roughness (0-1)].
const RECIPES = {
  // Travertine in long narrow strips, polished: brown and grey veins along the length, tones that vary a lot from one
  // piece to the next, joints that can hardly be seen.
  stoneFloor() {
    const rows = 20, per = 3, r = rng(11), list = (n) => Array.from({ length: n }, r);
    const off = list(rows), tone = list(rows * per), warm = list(rows * per), dark = list(rows * per);
    const vein = noise(3, 5, 64, 4), streak = noise(7, 9, 128, 3), cloud = noise(9, 4, 6, 3), grain = noise(5, 32, 200, 1);
    return (u, v) => {
      const j = Math.floor(v * rows), fv = v * rows - j;
      const x = ((u + off[j]) % 1) * per, i = Math.floor(x), fu = x - i, k = j * per + i;
      const joint = clamp01(Math.min(Math.min(fu, 1 - fu) * N / per, Math.min(fv, 1 - fv) * N / rows) / 0.9);
      const uu = (u + warm[k]) % 1, vv = (v + tone[k]) % 1;
      const brown = clamp01((vein(uu, vv) - 0.5) * 2.6) * (0.25 + dark[k] * 0.9), grey = clamp01((streak(uu, vv) - 0.56) * 4) * dark[k];
      const s = (0.9 + tone[k] * 0.13 + (cloud(uu, vv) - 0.5) * 0.1 + (grain(u, v) - 0.5) * 0.16) * mix(0.86, 1, joint), w = warm[k];
      let c = [mix(204, 216, w), mix(190, 196, w), mix(166, 164, w)];
      c = c.map((q, n) => mix(mix(q, [156, 136, 110][n], brown * 0.55), [120, 113, 103][n], grey * 0.7) * s);
      return [...c, 0.8 + 0.2 * joint, 0.2 + brown * 0.1 + grey * 0.12];
    };
  },
  // South hall: a checkerboard of matte tiles in two close beiges.
  checkCeiling() {
    const n = 8, tone = Array.from({ length: n * n }, rng(81)), fleck = noise(83, 64, 64, 2), dirt = noise(85, 3, 3, 3);
    return (u, v) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      const joint = clamp01(Math.min(fx, 1 - fx, fy, 1 - fy) * N / n / 1.3);
      const t = ((i + j) % 2 ? 0.92 : 1) * (0.97 + tone[j * n + i] * 0.05 + (fleck(u, v) - 0.5) * 0.12 + (dirt(u, v) - 0.5) * 0.06) * mix(0.88, 1, joint);
      return [222 * t, 207 * t, 178 * t, joint, 0.9];
    };
  },
  // Corridors: white metal tiles, each with a groove along its edges.
  tileCeiling() {
    const n = 4, tone = Array.from({ length: n * n }, rng(91)), dirt = noise(93, 4, 4, 3);
    return (u, v) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      const d = Math.min(fx, 1 - fx, fy, 1 - fy) * N / n, gap = clamp01(d / 1.6), groove = 1 - clamp01(1 - Math.abs(d - 9) / 1.6);
      const t = (0.96 + tone[j * n + i] * 0.03 + (dirt(u, v) - 0.5) * 0.04) * mix(0.5, 1, gap) * mix(0.8, 1, groove);
      return [232 * t, 230 * t, 222 * t, gap * 0.6 + groove * 0.4, 0.38];
    };
  },
  // Janet lecture theatre: upright battens of pale wood on a dark ground.
  slatWood() {
    const n = 24, r = rng(101), tone = Array.from({ length: n }, r), off = Array.from({ length: n }, r), fig = noise(103, 48, 3, 3);
    return (u, v) => {
      const x = u * n, i = Math.floor(x), f = x - i, edge = Math.min(f, 0.76 - f);
      if (edge < 0) return [58, 36, 20, 0, 0.9];
      const h = clamp01(edge / 0.12), t = (0.86 + tone[i] * 0.16 + (fig(u, (v + off[i]) % 1) - 0.5) * 0.2) * mix(0.75, 1, h);
      return [214 * t, 164 * t, 102 * t, 0.3 + 0.7 * h, 0.5];
    };
  },
  // Off-white metal slats separated by dark gaps.
  slatCeiling() {
    const n = 16, tone = Array.from({ length: n }, rng(21)), dirt = noise(23, 4, 4, 3);
    return (u, v) => {
      const y = v * n, i = Math.floor(y), f = y - i;
      const edge = Math.min(f, 0.9 - f);
      const t = (0.95 + tone[i] * 0.05) * (0.97 + dirt(u, v) * 0.05);
      if (edge < 0) return [92, 86, 77, 0, 0.9];
      const h = clamp01(edge / 0.09);
      const s = t * mix(0.8, 1, h);
      return [229 * s, 224 * s, 211 * s, 0.4 + 0.6 * h, 0.42];
    };
  },
  // Laminated wall panels with thin vertical joints.
  redPanel() { return panel([182, 66, 30], 31, 2, 0.35, 0.05); },
  olivePanel() { return panel([150, 138, 66], 33, 2, 0.35, 0.06); },
  ochrePanel() { return panel([206, 118, 36], 35, 2, 0.35, 0.05); },
  creamPanel() { return panel([232, 224, 200], 37, 2, 0.4, 0.03); },
  // Pale wood boards laid level: walls of the big lecture theatre.
  paleWood() {
    const n = 8, r = rng(71), tone = Array.from({ length: n }, r), off = Array.from({ length: n }, r), fig = noise(73, 2, 40, 4), fine = noise(75, 6, 128, 2);
    return (u, v) => {
      const y = v * n, j = Math.floor(y), f = y - j, joint = clamp01(Math.min(f, 1 - f) * N / n / 1.5);
      const t = (0.9 + tone[j] * 0.1 + (fig((u + off[j]) % 1, v) - 0.5) * 0.16 + (fine(u, v) - 0.5) * 0.06) * mix(0.72, 1, joint);
      return [226 * t, 186 * t, 128 * t, joint, 0.42];
    };
  },
  // Dark polished floor of the teaching corridors, in large tiles with barely visible joints.
  darkFloor() {
    const n = 4, tone = Array.from({ length: n * n }, rng(61)), wear = noise(63, 3, 3, 4), speck = noise(65, 96, 96, 2);
    return (u, v) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      const joint = clamp01(Math.min(fx, 1 - fx, fy, 1 - fy) * N / n / 1.2);
      const t = (0.9 + tone[j * n + i] * 0.12 + (wear(u, v) - 0.5) * 0.25 + (speck(u, v) - 0.5) * 0.2) * mix(0.75, 1, joint);
      return [80 * t, 79 * t, 76 * t, 0.8 + joint * 0.2, 0.08 + wear(u, v) * 0.2];
    };
  },
  // Brown veneer: gym cladding and classroom doors.
  woodPanel() {
    const n = 2, fig = noise(41, 28, 2, 4), fine = noise(43, 128, 6, 2), tone = [0.96, 1.05];
    return (u, v) => {
      const x = u * n, i = Math.floor(x), f = x - i, d = Math.min(f, 1 - f) * N / n;
      const joint = clamp01(d / 2);
      const t = tone[i] * (0.74 + fig(u, v) * 0.42 + (fine(u, v) - 0.5) * 0.18) * mix(0.35, 1, joint);
      return [134 * t, 82 * t, 54 * t, joint, 0.45];
    };
  },
  // Wall paint laid with a roller: even, with the faint orange peel it leaves.
  paint() {
    const peel = noise(111, 72, 72, 3), broad = noise(113, 3, 3, 3);
    return (u, v) => { const t = 0.975 + (broad(u, v) - 0.5) * 0.01; return [240 * t, 238 * t, 231 * t, peel(u, v) * 0.32, 0.62 + (peel(u, v) - 0.5) * 0.12]; };
  },
  // Woven cloth, off-white: its colour comes from the tint.
  weave() {
    const n = 64, tone = noise(121, 64, 64, 2), broad = noise(123, 4, 4, 3);
    return (u, v) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), over = (i + j) % 2, fx = (x - i) * 2 - 1, fy = (y - j) * 2 - 1;
      const h = over ? (1 - fx * fx) * (0.55 + 0.45 * (1 - fy * fy)) : (1 - fy * fy) * (0.55 + 0.45 * (1 - fx * fx)), t = (0.74 + 0.24 * h) * (0.9 + tone(u, v) * 0.2) * (0.96 + broad(u, v) * 0.08);
      return [235 * t, 233 * t, 228 * t, h * 0.75, 0.92];
    };
  },
  // Point-elastic sports floor: nearly plain, very fine speckle.
  sportsFloor() {
    const wear = noise(51, 3, 3, 4), speck = noise(53, 128, 128, 1);
    return (u, v) => {
      const t = 0.9 + (wear(u, v) - 0.5) * 0.24 + (speck(u, v) - 0.5) * 0.14;
      return [96 * t, 138 * t, 80 * t, 0.5 + speck(u, v) * 0.03, 0.3 + (wear(u, v) - 0.5) * 0.25];
    };
  },
};

function panel(rgb, seed, n, rough, vary) {
  const mottled = noise(seed, 3, 3, 4), tone = Array.from({ length: n }, rng(seed + 1));
  return (u, v) => {
    const x = u * n, i = Math.floor(x), f = x - i, joint = clamp01(Math.min(f, 1 - f) * N / n / 2 - 2.6);
    const t = 1 - vary + tone[i] * vary * 2 + (mottled(u, v) - 0.5) * 0.08;
    const wood = 0.8 + mottled((u * 7) % 1, v) * 0.5; // the panels are held by brown wooden battens
    return [mix(104 * wood, rgb[0] * t, joint), mix(62 * wood, rgb[1] * t, joint), mix(38 * wood, rgb[2] * t, joint), 1 - joint * 0.7, rough];
  };
}

// Average colour of each one, shown until it is drawn.
export const TONES = {
  stoneFloor: [196, 180, 151], slatCeiling: [205, 200, 188], redPanel: [176, 63, 29], olivePanel: [145, 133, 63], ochrePanel: [199, 114, 35],
  creamPanel: [224, 216, 193], paleWood: [205, 168, 115], darkFloor: [68, 67, 64], woodPanel: [122, 75, 49], sportsFloor: [86, 124, 72],
  checkCeiling: [203, 189, 163], tileCeiling: [222, 220, 212], slatWood: [168, 126, 78], paint: [234, 232, 225], weave: [205, 203, 198],
};

export function isCampus(id) { return Object.hasOwn(RECIPES, id); }

// (u, v) -> [r, g, b, height, roughness], to draw one finer than here: tools/textures/build.mjs.
export const recipe = (id) => RECIPES[id]();

// { color, relief }: RGBA pixels, N x N.
export function drawCampus(id) {
  const f = RECIPES[id]();
  const color = new Uint8ClampedArray(N * N * 4), relief = new Uint8ClampedArray(N * N * 4);
  const height = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = f(x / N, y / N), i = y * N + x, o = i * 4;
    for (let c = 0; c < 3; c++) color[o + c] = Math.max(0, Math.min(255, p[c]));
    height[i] = p[3];
    relief[o + 2] = clamp01(p[4]) * 255;
    color[o + 3] = relief[o + 3] = 255;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (a, b) => height[((b + N) % N) * N + ((a + N) % N)];
    const dx = (at(x - 1, y) - at(x + 1, y)) * 0.8, dy = (at(x, y - 1) - at(x, y + 1)) * 0.8;
    const l = Math.hypot(dx, dy, 1), o = (y * N + x) * 4;
    relief[o] = (dx / l * 0.5 + 0.5) * 255; relief[o + 1] = (dy / l * 0.5 + 0.5) * 255;
  }
  return { color, relief };
}
