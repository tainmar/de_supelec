// The average colour of every photo of the surfaces, and of its relief: what client/render/materials.js shows until the photo
// has come. They go in client/render/packed-list.js:
//   node tools/textures/means.mjs      (npm run pictures does it too)
// Nothing to install for it: a compressed photo ends with its smallest size, a single pixel, and that is its average.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drawCampus, drawnIds } from '../../client/render/campus.js';

const TEX = new URL('../../client/assets/tex/', import.meta.url), PAGE = new URL('../../client/render/packed-list.js', import.meta.url);

// The last pixel of a .ktx2 in ASTC: a block of one colour, written as it is (see « void-extent » in the specification).
function lastPixel(name) {
  const file = fs.readFileSync(new URL(`${name}.ktx2`, TEX)), entry = 80 + (file.readUInt32LE(40) - 1) * 24, at = file.readUInt32LE(entry);
  if (file.readUInt16LE(at) !== 0xfdfc) throw new Error(`${name}.ktx2: its last size is not a single colour`);
  return [0, 1, 2].map((i) => Math.round(file.readUInt16LE(at + 8 + i * 2) / 257));
}

// Light adds up, the numbers of a colour do not: as the graphics card does when it makes the smaller sizes.
const light = Float64Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4)), plain = Float64Array.from({ length: 256 }, (_, i) => i);
const colour = (l) => 255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);
function average(pixels, amount, back) {
  const sum = [0, 0, 0];
  for (let i = 0; i < pixels.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += amount[pixels[i + c]];
  return sum.map((s) => Math.round(back(s / (pixels.length / 4))));
}

export function means() {
  const photos = fs.readdirSync(TEX).filter((f) => f.endsWith('_relief.ktx2')).map((f) => f.slice(0, -'_relief.ktx2'.length)).map((id) => [id, lastPixel(`${id}_color`), lastPixel(`${id}_relief`)]);
  const drawn = drawnIds().map((id) => { const { color, relief } = drawCampus(id); return [id, average(color, light, colour), average(relief, plain, (v) => v)]; });
  return Object.fromEntries([...photos, ...drawn].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, color, relief]) => [id, { color, relief }]));
}

const HEAD = 'export const MEANS = {\n', LINES = /export const MEANS = \{\n[^]*?\n\};\n/;
export function writeMeans() {
  const page = fs.readFileSync(PAGE, 'utf8'), lines = Object.entries(means()).map(([id, { color, relief }]) => `  ${id}: { color: [${color.join(', ')}], relief: [${relief.join(', ')}] },`);
  if (!LINES.test(page)) throw new Error('packed-list.js has no MEANS any more');
  fs.writeFileSync(PAGE, page.replace(LINES, `${HEAD}${lines.join('\n')}\n};\n`));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeMeans();
