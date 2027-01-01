// Compresses for the graphics card the pictures of client/assets/ that phones show, from their .webp files:
//   npm run pictures                (all those that have changed; -- --all for every one)
// x.webp gives x.ktx2, which client/render/packed.js reads. It needs `ktx`, of KTX-Software 4.4
// (https://github.com/KhronosGroup/KTX-Software/releases, for us and not for the players): KTX=/path/to/ktx if it is not in
// the PATH.
// What was made from what is kept in packed.json, which a test checks (test/pictures.test.mjs).
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { isPacked, LARGE, SIDE } from '../../client/render/packed-list.js';
import { writeMeans } from './means.mjs';

export const ASSETS = fileURLToPath(new URL('../../client/assets/', import.meta.url)), LIST = new URL('./packed.json', import.meta.url);
const FOLDERS = ['tex', 'models/players'];

// ASTC, in blocks of 16 bytes: the larger the block, the smaller the file (which the server sends gzipped) and the coarser
// the picture. 8x8, 2 bits a pixel, does not show, except on the ground outside, which loses its grain. 10x10 is enough
// where the photo is smooth.
const FINE = new Set(['redconcrete_color', 'redconcrete_relief', 'lawn_color', 'lawn_relief']);
const SMOOTH = new Set(['Concrete034_color', 'Metal032_color', 'Metal032_relief', 'Tiles043_relief', 'WoodFloor051_relief', 'corrugated_iron_relief', 'emulsion_color', 'emulsion_relief',
  'minerals_relief', 'precast_color', 'precast_relief', 'stonestrips_color', 'stonestrips_relief', 'treeline_color']);
export function recipe(name) {
  const file = path.basename(name), regions = file === 'regions', relief = regions || name.endsWith('_relief'), photo = name.startsWith('tex/');
  return {
    // As the game shows them: photos upside down, nothing larger than phones take it.
    flip: photo, wide: photo && !LARGE.has(file.split('_')[0]) ? SIDE : Infinity, tall: photo || regions ? Infinity : SIDE, srgb: !relief,
    block: FINE.has(file) ? '8x6' : SMOOTH.has(file) ? '10x10' : photo ? '8x8' : regions ? '10x10' : '10x8', quality: 'thorough',
    ...(regions && { alone: true }), // no smaller sizes: they would mix two characters
  };
}

export const names = () => FOLDERS.flatMap((dir) => fs.readdirSync(ASSETS + dir).filter((f) => f.endsWith('.webp')).map((f) => `${dir}/${f.slice(0, -5)}`)).filter(isPacked).sort();
export const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
// What a compressed file depends on: its source, and how it is made.
export const origin = (name) => ({ from: hash(fs.readFileSync(ASSETS + name + '.webp')), how: hash(JSON.stringify(recipe(name))) });

function png({ width, height, pixels, alpha }) {
  const n = alpha ? 4 : 3, raw = Buffer.alloc((width * n + 1) * height);
  for (let y = 0, o = 0; y < height; y++) { o++; for (let x = 0; x < width; x++) for (let c = 0; c < n; c++) raw[o++] = pixels[(y * width + x) * 4 + c]; }
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), size = Buffer.alloc(4), crc = Buffer.alloc(4); size.writeUInt32BE(data.length); crc.writeUInt32BE(zlib.crc32(b)); return Buffer.concat([size, b, crc]); };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = alpha ? 6 : 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
}

// Runs in Chrome, which reads the pictures and makes them smaller exactly as it does in the game.
async function decode({ data, flip, wide, tall }) {
  const how = { imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, blob = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]);
  let image = await createImageBitmap(blob, how);
  const k = Math.min(wide / image.width, tall / image.height);
  if (k < 1) image = await createImageBitmap(blob, { ...how, resizeWidth: Math.round(image.width * k), resizeHeight: Math.round(image.height * k), resizeQuality: 'high' });
  // a 2D canvas would lose the colours of what is transparent
  const { width, height } = image, gl = window.gl ??= document.createElement('canvas').getContext('webgl2'), t = gl.createTexture(), pixels = new Uint8Array(width * height * 4);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.bindFramebuffer(gl.FRAMEBUFFER, window.fb ??= gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  gl.deleteTexture(t);
  let text = '';
  for (let i = 0; i < pixels.length; i += 32768) text += String.fromCharCode(...pixels.subarray(i, i + 32768));
  return { width, height, alpha: pixels.some((v, i) => i % 4 === 3 && v < 250), pixels: btoa(text) };
}

async function main() {
  const ktx = process.env.KTX || 'ktx', run = promisify(execFile), all = process.argv.includes('--all');
  const { stdout } = await run(ktx, ['--version']).catch(() => { throw new Error('ktx is missing: see the top of tools/textures/pack.mjs'); });
  if (!/v?4\.4\./.test(stdout)) throw new Error(`KTX-Software 4.4 is needed, for the same files everywhere: this is ${stdout.trim()}`);
  const made = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : {}, wanted = names(), todo = [];
  for (const name of wanted) {
    const { from, how } = origin(name), was = made[name], file = ASSETS + name + '.ktx2';
    if (all || was?.from !== from || was.how !== how || !fs.existsSync(file) || hash(fs.readFileSync(file)) !== was.to) todo.push({ name, from, how });
  }
  const save = () => fs.writeFileSync(LIST, JSON.stringify(Object.fromEntries(Object.entries(made).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + '\n');
  // those whose picture is gone, or no longer to be compressed
  for (const name of Object.keys(made)) if (!wanted.includes(name)) delete made[name];
  for (const dir of FOLDERS) for (const f of fs.readdirSync(ASSETS + dir)) if (f.endsWith('.ktx2') && !wanted.includes(`${dir}/${f.slice(0, -5)}`)) fs.rmSync(path.join(ASSETS, dir, f));
  const count = todo.length;
  if (count) {
    const { launch } = await import('../check/browser.mjs'), browser = await launch(), page = await browser.newPage(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-'));
    const compress = async ({ name, from, how }) => {
      const r = recipe(name), picture = await page.evaluate(decode, { data: fs.readFileSync(ASSETS + name + '.webp', 'base64'), flip: r.flip, wide: r.wide, tall: r.tall });
      const input = path.join(tmp, name.replaceAll('/', '-') + '.png'), output = ASSETS + name + '.ktx2';
      fs.writeFileSync(input, png({ ...picture, pixels: Buffer.from(picture.pixels, 'base64') }));
      // box: the smaller sizes, as graphics cards make them
      await run(ktx, ['create', '--format', `ASTC_${r.block}_${r.srgb ? 'SRGB' : 'UNORM'}_BLOCK`, '--astc-quality', r.quality, '--assign-tf', r.srgb ? 'srgb' : 'linear', '--assign-primaries', r.srgb ? 'bt709' : 'none',
        ...(r.alone ? [] : ['--generate-mipmap', '--mipmap-filter', 'box', '--mipmap-wrap', r.flip ? 'wrap' : 'clamp']), input, output]);
      const file = fs.readFileSync(output);
      made[name] = { from, how, to: hash(file) };
      save();
      console.log(name.padEnd(32), `${picture.width}x${picture.height}${picture.alpha ? ' with alpha' : ''}`.padEnd(22), `${Math.round(fs.statSync(ASSETS + name + '.webp').size / 1000)} KB -> ${Math.round(zlib.gzipSync(file, { level: 9 }).length / 1000)} KB`);
    };
    try {
      await Promise.all(Array.from({ length: 4 }, async () => { while (todo.length) await compress(todo.shift()); }));
    } finally { await browser.close(); fs.rmSync(tmp, { recursive: true }); }
  }
  save();
  writeMeans();
  console.log(`${count} compressed, ${wanted.length - count} already were`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
