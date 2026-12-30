// Where the clothes and the hair are in the picture of each character, so that the game gives them other colours
// (client/render/looks.js): nobody has to meet the same person twice in a corridor.
//   node tools/characters/regions.mjs        (after build.mjs; a minute. Then npm run pictures)
// Writes client/assets/models/players/regions.webp, one cell for each character: red is what is worn above the belt, green
// below, blue the hair. And regions.json: which cell is whose, and how light each of the three is in the original.
// A place of the picture is known by the triangles that use it: which bones carry them, how high they are. What tells a
// sleeve from the arm, or a fringe from the forehead, is the colour.
import './node-three.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { read } from './fold.mjs';
import { launch } from '../check/browser.mjs';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/assets/models/players');
const ASIS = /^(moves|gestures|police|cesal|cuisine)/; // those who keep their clothes
const COVERED = new Set(['eleve5', 'prof4', 'prof7']); // dressed in the colour of their skin, but for the hands
const SHAVED = new Set(['prof8']);
export const CELL = [384, 256], COLUMNS = 6;
const W = CELL[0] * 2, H = CELL[1] * 2; // worked out twice as large

const NONE = 0, TOP = 1, BOTTOM = 2, HAIR = 3;
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// what a colour is told by: two for the hue, one for how light it is
const told = (r, g, b) => { const [x, y, z] = [r + 6, g + 6, b + 6].map(Math.log); return [x - y, z - y, (x + y + z) * 0.25]; };

// The middle and the spread of a set of colours, and how far another one is from them.
class Kind {
  constructor(list, least = 0.02) {
    const n = list.length, m = [0, 1, 2].map((k) => list.reduce((s, v) => s + v[k], 0) / n);
    const c = [0, 1, 2].map((i) => [0, 1, 2].map((j) => list.reduce((s, v) => s + (v[i] - m[i]) * (v[j] - m[j]), 0) / n + (i === j ? least * least : 0)));
    const [[a, b, d], [, e, f], [, , i]] = c, A = e * i - f * f, B = d * f - b * i, C = b * f - d * e;
    this.det = a * A + b * B + d * C;
    this.inverse = [[A, B, C], [B, a * i - d * d, b * d - a * f], [C, b * d - a * f, a * e - b * b]].map((r) => r.map((v) => v / this.det));
    this.middle = m;
  }
  far(v) { const d = v.map((x, k) => x - this.middle[k]); return this.inverse.reduce((s, r, i) => s + d[i] * (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]), 0); }
}

// Runs in Chrome: some of these pictures are transparent in places, which ffmpeg does not read everywhere.
async function pixels({ data, W, H }) {
  const image = await createImageBitmap(await (await fetch('data:image/webp;base64,' + data)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: W, resizeHeight: H, resizeQuality: 'high' });
  const gl = document.createElement('canvas').getContext('webgl2'), out = new Uint8Array(W * H * 4);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, out);
  let text = '';
  for (let i = 0; i < out.length; i += 32768) text += String.fromCharCode(...out.subarray(i, i + 32768));
  return btoa(text);
}

// The triangles that lie together in the picture: a sleeve, a shoe, the face.
function islands(index, U) {
  const up = new Map(), key = (v) => `${U.getX(v).toFixed(4)} ${U.getY(v).toFixed(4)}`;
  const root = (k) => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
  for (let i = 0; i < index.count; i++) { const k = key(index.getX(i)); if (!up.has(k)) up.set(k, k); }
  for (let i = 0; i < index.count; i += 3) { const a = root(key(index.getX(i))); for (const k of [1, 2]) up.set(root(key(index.getX(i + k))), a); }
  const names = new Map();
  return (i) => { const r = root(key(index.getX(i))); if (!names.has(r)) names.set(r, names.size); return names.get(r); };
}

export function regions(geometry, bones, px, { covered = false, shaved = false } = {}) {
  const { position: P, uv: U, skinIndex: SI, skinWeight: SW } = geometry.attributes, index = geometry.index, N = W * H;
  // which part of the body each bone carries: legs, trunk and arms, hands, feet, head
  const part = bones.map(({ name }) => (/Toe|Foot/.test(name) ? 3 : /Hand|Finger/.test(name) ? 2 : /Pelvis|Thigh|Calf|^Bip01$/.test(name) ? 0 : /Head/.test(name) ? 4 : 1));
  const whose = new Int16Array(N).fill(-1), place = new Float32Array(N * 3), share = new Float32Array(N * 5), of = islands(index, U);
  let top = 0;
  for (let v = 0; v < P.count; v++) top = Math.max(top, P.getY(v));
  for (let i = 0; i < index.count; i += 3) {
    const t = [0, 1, 2].map((k) => index.getX(i + k)), [a, b, c] = t.map((v) => [U.getX(v) * W, U.getY(v) * H]), area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-6) continue;
    const parts = t.map((v) => { const s = [0, 0, 0, 0, 0]; for (let k = 0; k < 4; k++) s[part[SI.getComponent(v, k)]] += SW.getComponent(v, k); return s; }), who = of(i);
    const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]);
    for (let y = Math.max(0, Math.floor(y0 - 0.5)); y <= Math.min(H - 1, y1 + 0.5); y++) for (let x = Math.max(0, Math.floor(x0 - 0.5)); x <= Math.min(W - 1, x1 + 0.5); x++) {
      const wb = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area, wc = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area, w = [1 - wb - wc, wb, wc];
      if (Math.min(...w) < -0.02) continue;
      const n = y * W + x;
      whose[n] = who;
      for (let k = 0; k < 3; k++) place[n * 3 + k] = t.reduce((s, v, j) => s + P.getComponent(v, k) * w[j], 0);
      for (let k = 0; k < 5; k++) share[n * 5 + k] = parts.reduce((s, q, j) => s + q[k] * w[j], 0);
    }
  }
  const body = (n) => (n % W) < W * 1024 / px.width, colour = (n) => told(px[n * 4], px[n * 4 + 1], px[n * 4 + 2]);
  const drawn = [], what = new Uint8Array(N), weight = new Float32Array(N);
  for (let n = 0; n < N; n++) if (whose[n] >= 0 && px[n * 4 + 3] > 100) drawn.push(n);

  // ---- the head. Its skin: the cheeks and the nose. Its hair: the top and the back
  const head = drawn.filter((n) => !body(n)), at = (n) => [place[n * 3], place[n * 3 + 1] - top, place[n * 3 + 2]];
  const front = Math.max(...head.map((n) => place[n * 3 + 2])), oval = (n, k = 1) => { const [x, y, z] = at(n); return z > front - 9 && (x / 5.6) ** 2 + ((y + 15.5) / 7) ** 2 < k; };
  const neck = head.filter((n) => { const [x, y, z] = at(n); return y < -25 && Math.abs(x) < 6 && z > front - 12 && !px.cards(n); });
  const face = new Kind([...head.filter((n) => oval(n, 0.5)), ...neck].map(colour), 0.05), crown = head.filter((n) => { const [, y, z] = at(n); return y > -6 && z < front - 9; });
  const hair = new Kind(crown.map(colour), 0.05), apart = Math.hypot(...hair.middle.map((v, k) => v - face.middle[k]));
  for (const n of head) {
    const [x, y, z] = at(n);
    if (shaved || apart < 0.08 || oval(n) || y < -45) continue; // the hair of somebody bald is their skin
    what[n] = HAIR;
    const v = colour(n), a = face.far(v) + Math.log(face.det), b = hair.far(v) + Math.log(hair.det);
    weight[n] = px.cards(n) ? smooth(60, 30, hair.far(v)) : smooth(0, 6, a - b) * (y < -20 && Math.abs(x) < 7 && z > front - 14 ? 0 : 1);
  }

  // ---- the clothes. The skin of the body is that of the hands, or of the face
  const cloth = drawn.filter(body), hands = cloth.filter((n) => share[n * 5 + 2] > 0.8), groups = new Map();
  const middle = (list) => [0, 1, 2].map((k) => { const all = list.map((n) => colour(n)[k]).sort((a, b) => a - b); return all[all.length >> 1]; });
  const skins = [middle(hands), middle(head.filter((n) => oval(n, 0.5)))], isSkin = (v) => skins.some((s) => Math.hypot((v[0] - s[0]) / 0.2, (v[1] - s[1]) / 0.2, (v[2] - s[2]) / 0.42) < 1);
  const bare = new Uint8Array(N);
  for (const n of cloth) bare[n] = !covered && isSkin(colour(n)) ? 1 : 0;
  for (const n of cloth) { // alone among others, it is only a crease, or a mole
    let around = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) around += bare[n + dy * W + dx] ? 1 : 0;
    if (!groups.has(whose[n])) groups.set(whose[n], []);
    groups.get(whose[n]).push(n);
    weight[n] = around > 24 ? 0 : 1;
  }
  const met = new Uint8Array(N);
  for (const n of cloth) { // the same for the folds of a red sleeve: longer, but still small
    if (weight[n] || met[n]) continue;
    const patch = [n];
    met[n] = 1;
    for (const q of patch) for (const o of [q - 1, q + 1, q - W, q + W]) if (whose[o] === whose[n] && !weight[o] && !met[o]) { met[o] = 1; patch.push(o); }
    if (patch.length < N * 0.0012) for (const q of patch) weight[q] = 1;
  }
  for (const list of groups.values()) {
    const sum = [0, 0, 0, 0, 0];
    for (const n of list) for (let k = 0; k < 5; k++) sum[k] += share[n * 5 + k] / list.length;
    const worn = list.reduce((s, n) => s + weight[n], 0) / list.length;
    const kind = sum[3] > 0.4 || sum[2] > 0.4 || worn < 0.12 || list.length < N * 0.00015 ? NONE : sum[0] > sum[1] ? BOTTOM : TOP;
    for (const n of list) { what[n] = kind; if (!kind) weight[n] = 0; }
  }
  // A garment has one colour, the one it has the most of. What is of another stays: stripes, a print, a belt.
  for (const kind of [TOP, BOTTOM]) {
    const list = cloth.filter((n) => what[n] === kind && weight[n]), bins = new Map();
    if (!list.length) continue;
    for (const n of list) { const k = colour(n).map((v) => Math.round(v / 0.18)).join(); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(n); }
    const most = [...bins.values()].sort((a, b) => b.length - a.length)[0].map(colour), main = [0, 1].map((k) => most.reduce((s, v) => s + v[k], 0) / most.length), strong = Math.hypot(...main), vivid = 0.35 * strong;
    for (const n of list) {
      const v = colour(n), more = Math.max(0, (v[0] * main[0] + v[1] * main[1]) / strong - strong) / strong, // the same hue, more of it: in a fold
        off = Math.hypot(v[0] - main[0] * (1 + more), v[1] - main[1] * (1 + more)), l = light(px[n * 4], px[n * 4 + 1], px[n * 4 + 2]);
      weight[n] *= Math.max(smooth(0.42 + vivid, 0.2 + vivid, off), smooth(0.03, 0.01, l)); // in the dark all are grey
    }
  }
  return { what, weight, drawn };
}

function shrink({ what, weight, drawn }, px) {
  const [w, h] = CELL, out = new Float32Array(w * h * 3), filled = new Uint8Array(w * h), n4 = new Float32Array(w * h), means = [0, 1, 2].map(() => [0, 0]);
  for (const n of drawn) {
    const x = n % W, y = (n / W) | 0, c = (y >> 1) * w + (x >> 1);
    n4[c]++; filled[c] = 1;
    if (!what[n]) continue;
    out[c * 3 + what[n] - 1] += weight[n];
    if (weight[n] > 0.5) { const m = means[what[n] - 1]; m[0] += light(px[n * 4], px[n * 4 + 1], px[n * 4 + 2]); m[1]++; }
  }
  for (let c = 0; c < w * h; c++) for (let k = 0; k < 3; k++) out[c * 3 + k] = n4[c] ? out[c * 3 + k] / n4[c] : 0;
  for (let round = 0; round < 6; round++) { // over the edges, or the old colour would show there
    const was = filled.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!was[y * w + x]) {
      let n = 0;
      const sum = [0, 0, 0];
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const q = (y + dy) * w + x + dx; if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && was[q]) { n++; for (let k = 0; k < 3; k++) sum[k] += out[q * 3 + k]; } }
      if (n) { filled[y * w + x] = 1; for (let k = 0; k < 3; k++) out[(y * w + x) * 3 + k] = sum[k] / n; }
    }
  }
  return { cell: out, means: means.map(([s, n]) => (n > 200 ? +(s / n).toFixed(4) : 0)) };
}

async function all() {
  const names = fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !ASIS.test(f)).map((f) => path.basename(f, '.glb')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const rows = Math.ceil(names.length / COLUMNS), sheet = Buffer.alloc(CELL[0] * COLUMNS * CELL[1] * rows * 3), table = {};
  const browser = await launch(), page = await browser.newPage();
  for (const [i, name] of names.entries()) {
    const file = fs.readFileSync(path.join(DIR, name + '.webp')), { scene } = await new GLTFLoader().parseAsync(read(path.join(DIR, name + '.glb')), '');
    const { geometry, skeleton } = scene.getObjectByProperty('isSkinnedMesh', true);
    const px = Buffer.from(await page.evaluate(pixels, { data: file.toString('base64'), W, H }), 'base64');
    // the width of the original: 1024 for the body, then the head, then the locks, 512 each, one over the other
    px.width = file.toString('latin1', 12, 16) === 'VP8X' ? file.readUIntLE(24, 3) + 1 : file.readUInt16LE(26) & 0x3fff;
    const seeThrough = new Set();
    const block = (n) => `${Math.floor((n % W) / W * px.width / 512)} ${Math.floor(n / W / H * 2)}`;
    for (let n = 0; n < W * H; n++) if (px[n * 4 + 3] < 60) seeThrough.add(block(n));
    px.cards = (n) => seeThrough.has(block(n));
    const { cell, means } = shrink(regions(geometry, skeleton.bones, px, { covered: COVERED.has(name), shaved: SHAVED.has(name) }), px), x0 = (i % COLUMNS) * CELL[0], y0 = Math.floor(i / COLUMNS) * CELL[1];
    for (let y = 0; y < CELL[1]; y++) for (let x = 0; x < CELL[0]; x++) for (let k = 0; k < 3; k++) sheet[((y0 + y) * CELL[0] * COLUMNS + x0 + x) * 3 + k] = Math.round(cell[(y * CELL[0] + x) * 3 + k] * 255);
    table[name] = [i, ...means];
    console.log(name, means.join(' '));
  }
  await browser.close();
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${CELL[0] * COLUMNS}x${CELL[1] * rows}`, '-i', '-', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', '-compression_level', '6', path.join(DIR, 'regions.webp')], { input: sheet });
  fs.writeFileSync(path.join(DIR, 'regions.json'), JSON.stringify({ columns: COLUMNS, rows, people: table }) + '\n');
  console.log('regions.webp', (fs.statSync(path.join(DIR, 'regions.webp')).size / 1024).toFixed(0), 'KB');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await all();
