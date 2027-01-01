// The pictures that phones receive compressed: made from the .webp of today, and read by the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { ASSETS, LIST, hash, names, origin, recipe } from '../tools/textures/pack.mjs';

registerHooks({ resolve: (name, context, next) => next(name.startsWith('/vendor/') ? new URL('..' + name, import.meta.url).href : name, context) }); // the addresses of the page
const THREE = await import('../vendor/three.module.js'), { arrived, cutOrWrong, fill, isCut, packed, unpack, usePacked } = await import('../client/render/packed.js');
const list = JSON.parse(fs.readFileSync(LIST, 'utf8')), read = (name) => { const b = fs.readFileSync(`${ASSETS}${name}.ktx2`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const card = (...names) => ({ extensions: { has: (name) => names.includes(name) } }), ASTC = 'WEBGL_compressed_texture_astc';

test('the slide of the Janet theatre keeps its sentences apart and within its edges, however wide the letters of the computer', async () => {
  globalThis.Path2D ??= class {};
  const { drawSafetySlide } = await import('../client/render/safety.js'), said = [];
  const c = new Proxy({ font: '', textAlign: '', fillText(s, x, y, most = Infinity) {
    const w = Math.min(most, s.length * parseFloat(this.font.split(' ')[1]) * 0.75), left = this.textAlign === 'left' ? x : this.textAlign === 'right' ? x - w : x - w / 2;
    said.push({ s, y, left, right: left + w });
  } }, { get: (o, k) => k in o ? o[k] : () => {} });
  drawSafetySlide(c, 1280, 360);
  const lines = said.filter(({ y }) => y === 29 || y > 300).filter(({ s }) => s !== '!').sort((p, q) => p.y - q.y || p.left - q.left);
  assert.equal(lines.length, 4, 'the title in three parts, the warning');
  lines.forEach((l, i) => { assert.ok(l.left > 0 && l.right < 1280, `${l.s}: ends at ${l.right}`); if (lines[i + 1]?.y === l.y) assert.ok(l.right < lines[i + 1].left, `${l.s} runs into ${lines[i + 1].s}`); });
});

test('every compressed picture was made from the .webp next to it', () => {
  assert.deepEqual(Object.keys(list), names(), 'run npm run pictures');
  for (const name of names()) assert.deepEqual(list[name], { ...origin(name), to: hash(fs.readFileSync(`${ASSETS}${name}.ktx2`)) }, `${name} has changed: run npm run pictures`);
});

test('the colour shown until a photo has come is the average of that photo', async () => {
  const { MEANS } = await import('../client/render/packed-list.js'), { means } = await import('../tools/textures/means.mjs'), now = means();
  assert.deepEqual(Object.keys(MEANS), Object.keys(now), 'run node tools/textures/means.mjs');
  for (const id of Object.keys(now)) assert.deepEqual(MEANS[id], now[id], `${id} has changed: run node tools/textures/means.mjs`);
  const { PHOTO, GRAIN, FURNITURE } = await import('../client/render/materials.js');
  for (const { id, soil } of Object.values({ ...PHOTO, ...GRAIN, ...FURNITURE })) for (const one of [id, soil]) assert.ok(!one || MEANS[one], `${one} has no colour before it has come`);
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

// A messenger only follows a whole address, and gives up on a heavy picture.
test('a link to the game that is shared shows a picture of the campus', () => {
  const page = fs.readFileSync(new URL('../client/index.html', import.meta.url), 'utf8'), said = (name) => new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)">`).exec(page)?.[1];
  const url = new URL(said('og:image')), file = fs.readFileSync(new URL('..' + url.pathname, import.meta.url));
  assert.equal(url.protocol, 'https:');
  assert.ok(file.length < 300000, `${file.length} bytes`);
  let at = 2; // the frame of a JPEG says its size
  while (!(file[at + 1] >= 0xc0 && file[at + 1] <= 0xc2)) { assert.equal(file[at], 0xff, 'a JPEG'); at += 2 + file.readUInt16BE(at + 2); }
  assert.deepEqual([file.readUInt16BE(at + 7), file.readUInt16BE(at + 5)], [said('og:image:width'), said('og:image:height')].map(Number));
  for (const name of ['og:title', 'og:description', 'og:image:alt', 'twitter:card']) assert.ok(said(name), name);
});

test('a file that the network kept from coming is no mistake, one that is damaged is', async (t) => {
  const caught = async (promise) => { try { await promise; } catch (e) { return e; } assert.fail('nothing was thrown'); };
  const cut = await caught(arrived(Promise.reject(new TypeError('Failed to fetch'))));
  assert.ok(isCut(cut) && cutOrWrong(cut) === console.info);
  assert.equal(cut.message, 'Failed to fetch');
  const damaged = await caught((async () => { const file = await arrived(Promise.resolve({})); return file.meshes[0]; })());
  assert.ok(damaged instanceof TypeError && cutOrWrong(damaged) === console.warn, 'though the code that reads it throws the same');
  // the same through the page: nothing but the network goes unnoticed
  const warned = t.mock.method(console, 'warn', () => {}), told = t.mock.method(console, 'info', () => {});
  usePacked(card(ASTC));
  const url = `/client/assets/${names()[0]}.webp`;
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Load failed'); });
  assert.equal(await packed(url), null);
  assert.deepEqual([warned.mock.callCount(), told.mock.callCount()], [0, 1]);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => undefined })); // reading it throws a TypeError
  assert.equal(await packed(url), null);
  assert.deepEqual([warned.mock.callCount(), told.mock.callCount()], [1, 1]);
});
