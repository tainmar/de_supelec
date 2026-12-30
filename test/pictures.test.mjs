// The pictures that phones receive compressed: made from the .webp of today, and read by the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { ASSETS, LIST, hash, names, origin, recipe } from '../tools/textures/pack.mjs';

registerHooks({ resolve: (name, context, next) => next(name.startsWith('/vendor/') ? new URL('..' + name, import.meta.url).href : name, context) }); // the addresses of the page
const THREE = await import('../vendor/three.module.js'), { fill, packed, unpack, usePacked } = await import('../client/render/packed.js');
const list = JSON.parse(fs.readFileSync(LIST, 'utf8')), read = (name) => { const b = fs.readFileSync(`${ASSETS}${name}.ktx2`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const card = (...names) => ({ extensions: { has: (name) => names.includes(name) } }), ASTC = 'WEBGL_compressed_texture_astc';

test('every compressed picture was made from the .webp next to it', () => {
  assert.deepEqual(Object.keys(list), names(), 'run npm run pictures');
  for (const name of names()) assert.deepEqual(list[name], { ...origin(name), to: hash(fs.readFileSync(`${ASSETS}${name}.ktx2`)) }, `${name} has changed: run npm run pictures`);
});

test('the page finds all their sizes, down to one pixel', () => {
  for (const name of names()) {
    const { width, height, mipmaps, format } = unpack(read(name));
    assert.ok(format > THREE.RGBA_ASTC_4x4_Format && format <= THREE.RGBA_ASTC_12x12_Format, name);
    if (recipe(name).alone) { assert.deepEqual([name, mipmaps.length], ['models/players/regions', 1]); continue; } // several characters side by side: smaller, they would mix
    assert.equal(mipmaps.length, Math.floor(Math.log2(Math.max(width, height))) + 1, name);
    const last = mipmaps.at(-1);
    assert.deepEqual([last.width, last.height, last.data.length], [1, 1, 16], name);
  }
  assert.throws(() => unpack(new ArrayBuffer(200)), /not a KTX/);
});

test('a phone short of memory leaves the largest size out, except for the ground and the walls of the showcase', async () => {
  globalThis.fetch = async (url) => ({ ok: true, arrayBuffer: async () => read(url.match(/assets\/(.+)\.ktx2/)[1]) });
  usePacked(card(ASTC));
  const width = async (name, most) => (await packed(`/client/assets/${name}.webp`, most)).width;
  assert.equal(await width('tex/lawn_color', 512), 512);
  assert.equal(await width('tex/lawn_color', 256), 256);
  assert.equal(await width('tex/redconcrete_color', Infinity), 1024);
  assert.equal(await width('models/players/prof1', 512), 768);
});

test('without a compressed copy, or a card that reads it, the .webp is used', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const asked = [], url = '/client/assets/tex/lawn_color.webp';
  globalThis.fetch = async (u) => { asked.push(u); return { ok: false, status: 404 }; };
  usePacked(card('WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_s3tc'));
  assert.equal(await packed(url), null);
  usePacked(card(ASTC));
  assert.equal(await packed('/client/assets/env/sky.webp'), null);
  assert.deepEqual(asked, [], 'nothing is downloaded in vain');
  assert.equal(await packed(url + '?v=3'), null);
  assert.deepEqual(asked, ['/client/assets/tex/lawn_color.ktx2?v=3']);
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(500) });
  assert.equal(await packed(url), null, 'a damaged file');
});

test('a texture takes either kind of picture', () => {
  const small = new THREE.Texture(), plain = new THREE.Texture(), image = { width: 4, height: 4 };
  fill(small, unpack(read('tex/lawn_color')));
  assert.ok(small.isCompressedTexture && small.mipmaps.length === 10 && !small.generateMipmaps && small.version === 1);
  fill(plain, image);
  assert.ok(plain.image === image && !plain.isCompressedTexture && plain.generateMipmaps && plain.version === 1);
});
