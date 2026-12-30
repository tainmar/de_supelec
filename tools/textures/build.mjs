// Makes the pictures of the showcase (client/render/area.js) in client/assets/tex/ from CC0 photo scans:
//   node tools/textures/build.mjs <folder>
// The folder holds the 2K JPG files of Poly Haven (asphalt_05, marble_01, beige_wall_001, plastered_wall_04: diffuse,
// nor_gl, rough) and of ambientCG (Concrete040), each named <id>_color.jpg, <id>_normal.jpg, <id>_rough.jpg.
import fs from 'node:fs';
import path from 'node:path';
import { launch } from '../check/browser.mjs';

const from = process.argv[2], to = new URL('../../client/assets/tex/', import.meta.url);
if (!from) throw new Error('usage: node tools/textures/build.mjs <folder of the photo scans>');
const browser = await launch(), page = await browser.newPage();
page.on('console', (m) => console.log(m.text()));
await page.exposeFunction('read', (name) => fs.readFileSync(path.join(from, name + '.jpg')).toString('base64'));
const files = await page.evaluate(async (campus) => {
  const S = 2048;
  const canvas = (n) => new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true });
  async function load(name) {
    const bytes = Uint8Array.from(atob(await window.read(name)), (c) => c.charCodeAt(0)), c = canvas(S);
    c.drawImage(await createImageBitmap(new Blob([bytes]), { colorSpaceConversion: 'none' }), 0, 0, S, S);
    return c.getImageData(0, 0, S, S).data;
  }
  const scan = async (id) => ({ color: await load(id + '_color'), normal: await load(id + '_normal'), rough: await load(id + '_rough') });
  const files = {};
  async function save(name, data, size, quality) {
    const big = canvas(S), small = canvas(size);
    big.putImageData(new ImageData(data, S, S), 0, 0);
    small.imageSmoothingQuality = 'high';
    small.drawImage(big.canvas, 0, 0, size, size);
    const blob = await small.canvas.convertToBlob({ type: 'image/webp', quality }), b = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    files[name] = btoa(s);
  }
  let seed = 5;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // The photo around the colour mean: its large stains, which would show the repetition, kept at the share large, its
  // grain at the share fine, and less or more of its own hue.
  function calm(data, mean, { large = 0.25, fine = 1, hue = 1 } = {}) {
    const n = 64, k = S / n, low = new Float32Array(n * n * 3), all = [0, 0, 0], out = new Uint8ClampedArray(data.length);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 3; c++) low[((y / k | 0) * n + (x / k | 0)) * 3 + c] += data[(y * S + x) * 4 + c] / k / k;
    for (let i = 0; i < low.length; i++) all[i % 3] += low[i] / n / n;
    const wide = new Float32Array(low.length), r = 5;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) for (let c = 0; c < 3; c++) wide[(y * n + x) * 3 + c] += low[(((y + j + n) % n) * n + (x + i + n) % n) * 3 + c] / (2 * r + 1) ** 2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / k - 0.5 + n, v = y / k - 0.5 + n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (p, q, c) => wide[((q % n) * n + p % n) * 3 + c], o = (y * S + x) * 4;
      const q = [0, 1, 2].map((c) => { const w = (at(i, j, c) * (1 - a) + at(i + 1, j, c) * a) * (1 - b) + (at(i, j + 1, c) * (1 - a) + at(i + 1, j + 1, c) * a) * b; return 1 + (data[o + c] / w - 1) * fine + (w / all[c] - 1) * large; });
      const grey = (q[0] + q[1] + q[2]) / 3;
      for (let c = 0; c < 3; c++) out[o + c] = mean[c] * (grey + (q[c] - grey) * hue);
      out[o + 3] = 255;
    }
    return out;
  }
  // Normal in red and green, roughness in blue: mean, and how much of the variations of the photo.
  function relief({ normal, rough }, mean, vary = 1, strength = 1) {
    let all = 0;
    for (let i = 0; i < rough.length; i += 4) all += rough[i];
    all /= S * S;
    const out = new Uint8ClampedArray(normal.length);
    for (let i = 0; i < out.length; i += 4) { out[i] = 127.5 + (normal[i] - 127.5) * strength; out[i + 1] = 127.5 + (normal[i + 1] - 127.5) * strength; out[i + 2] = mean * 255 + (rough[i] - all) * vary; out[i + 3] = 255; }
    return out;
  }

  // The red concrete of the paths: the grain of the scan, worn pale here and there, and long thin cracks that go nowhere in
  // particular. No slabs: it was poured in one go.
  const ground = await scan('asphalt_05'), red = calm(ground.color, [150, 86, 74], { large: 0.55, fine: 0.62, hue: 0.45 }), gritty = relief(ground, 0.84, 1.1, 0.85);
  const cracks = canvas(S);
  cracks.fillStyle = '#000'; cracks.fillRect(0, 0, S, S); cracks.lineCap = 'round';
  // One crack, and those that leave it. It wraps around the edges of the picture.
  const crack = (x, y, turn, long, wide) => {
    let aim = turn;
    for (let l = 0; l < long; l += 14) {
      turn += (rnd() - 0.5) * 0.9 + (aim - turn) * 0.25; aim += (rnd() - 0.5) * 0.12;
      const x1 = x + Math.cos(turn) * 14, y1 = y + Math.sin(turn) * 14, w = wide * (0.5 + rnd() * 0.9) * Math.min(1, (long - l) / 160);
      cracks.lineWidth = w; cracks.strokeStyle = `rgba(255,255,255,${0.55 + rnd() * 0.45})`;
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { cracks.beginPath(); cracks.moveTo(x + dx, y + dy); cracks.lineTo(x1 + dx, y1 + dy); cracks.stroke(); }
      if (rnd() < 0.022) crack(x1, y1, turn + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.7), (long - l) * (0.25 + rnd() * 0.4), wide * 0.65);
      x = (x1 + S) % S; y = (y1 + S) % S;
    }
  };
  crack(S * 0.13, S * 0.2, 1.1, S * 1.15, 5.5); crack(S * 0.62, S * 0.05, 2.0, S * 0.8, 4.5); crack(S * 0.8, S * 0.62, 0.35, S * 0.55, 4);
  const open = cracks.getImageData(0, 0, S, S).data, deep = (x, y) => open[(((y + S) % S) * S + (x + S) % S) * 4] / 255;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, d = deep(x, y), rim = Math.max(deep(x + 5, y), deep(x - 5, y), deep(x, y + 5), deep(x, y - 5));
    for (let c = 0; c < 3; c++) red[o + c] *= (1 - 0.75 * d) * (1 - 0.2 * rim);
    gritty[o] += (deep(x + 3, y) - deep(x - 3, y)) * 60; gritty[o + 1] += (deep(x, y - 3) - deep(x, y + 3)) * 60; gritty[o + 2] += d * 40;
  }
  await save('redconcrete_color', red, 1024, 0.74);
  await save('redconcrete_relief', gritty, 1024, 0.7);
  const wall = await scan('plastered_wall_04');
  await save('precast_color', calm(wall.color, [206, 203, 194], { large: 0.7, fine: 1.4, hue: 0.7 }), 1024, 0.86);
  await save('precast_relief', relief(wall, 0.7, 1.5, 1.6), 512, 0.8);
  const paint = await scan('beige_wall_001');
  await save('emulsion_color', calm(paint.color, [226, 221, 208], { large: 0.6, fine: 1.2, hue: 0.6 }), 512, 0.86);
  await save('emulsion_relief', relief(paint, 0.62, 1.5, 1.4), 512, 0.8);

  // The floors of the school: the drawing of client/render/campus.js, as those who studied there know it, four times finer,
  // with the grain of a real marble, joints in relief and a polish that is duller along the veins.
  const slab = await scan('marble_01'), draw = (await import(URL.createObjectURL(new Blob([campus], { type: 'text/javascript' })))).recipe('stoneFloor');
  const color = new Uint8ClampedArray(S * S * 4), bumps = new Uint8ClampedArray(S * S * 4), high = new Float32Array(S * S);
  // the photo has joints of its own: only the inside of one of its slabs is used, back and forth
  const [a0, b0, across, along] = [1360, 40, 640, 330], fold = (v, n) => { const m = v % (2 * n); return m < n ? m : 2 * n - 1 - m; }, inside = (x, y) => ((b0 + fold(y, along)) * S + a0 + fold(x, across)) * 4;
  let grey = 0, shine = 0;
  for (let y = 0; y < along; y++) for (let x = 0; x < across; x++) { const i = inside(x, y); grey += (slab.color[i] + slab.color[i + 1] + slab.color[i + 2]) / 3 / across / along; shine += slab.rough[i] / across / along; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, o = i * 4, q = inside(x, y), p = draw(x / S, y / S), grain = Math.pow((slab.color[q] + slab.color[q + 1] + slab.color[q + 2]) / 3 / grey, 0.35);
    for (let c = 0; c < 3; c++) color[o + c] = p[c] * grain;
    high[i] = p[3];
    bumps[o + 2] = p[3] < 0.9 ? 180 : 74 + (slab.rough[q] - shine) + (p[4] - 0.2) * 300;
    color[o + 3] = bumps[o + 3] = 255;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const at = (a, b) => high[((y + b + S) % S) * S + (x + a + S) % S], o = (y * S + x) * 4, q = inside(x, y);
    bumps[o] = 127.5 + (slab.normal[q] - 127.5) * 0.4 + (at(-2, 0) - at(2, 0)) * 110;
    bumps[o + 1] = 127.5 + (slab.normal[q + 1] - 127.5) * 0.4 + (at(0, -2) - at(0, 2)) * 110;
  }
  await save('stonestrips_color', color, 1024, 0.78);
  await save('stonestrips_relief', bumps, 1024, 0.76);

  // Its ceiling: a checkerboard of matte mineral tiles in two close beiges, with the grain of a concrete.
  const grain = await scan('Concrete040'), flecks = calm(grain.color, [214, 203, 180], { large: 0, fine: 0.42, hue: 0.3 }), rough = relief(grain, 0.92, 0.4, 0.5), tiles = 8, side = S / tiles;
  const tones = Array.from({ length: tiles * tiles }, () => 0.985 + rnd() * 0.03), leans = tones.map(() => [(rnd() - 0.5) * 5, (rnd() - 0.5) * 5]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = x / side | 0, j = y / side | 0, fx = x % side, fy = y % side, d = Math.min(fx, side - 1 - fx, fy, side - 1 - fy), o = (y * S + x) * 4, id = j * tiles + i;
    const gap = Math.min(1, Math.max(0, d - 2) / 2), slope = d < 14 ? (1 - d / 14) * 58 : 0, t = ((i + j) % 2 ? 0.93 : 1) * tones[id] * (0.45 + 0.55 * gap);
    for (let c = 0; c < 3; c++) flecks[o + c] *= t;
    if (Math.min(fx, side - 1 - fx) < Math.min(fy, side - 1 - fy)) rough[o] += fx < side / 2 ? -slope : slope; else rough[o + 1] += fy < side / 2 ? slope : -slope;
    rough[o] += leans[id][0]; rough[o + 1] += leans[id][1];
  }
  await save('minerals_color', flecks, 512, 0.8);
  await save('minerals_relief', rough, 512, 0.8);
  return files;
}, fs.readFileSync(new URL('../../client/render/campus.js', import.meta.url), 'utf8'));
for (const [name, data] of Object.entries(files)) {
  fs.writeFileSync(new URL(name + '.webp', to), Buffer.from(data, 'base64'));
  console.log(name, Math.round(data.length * 0.75 / 1000), 'KB');
}
await browser.close();
process.exit(0);
