// The pictures of the clothes, the heaviest ones after the map: a phone closes a page that takes too much memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { LOOKS } from '../shared/campus.js';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {};
const { DefaultLoadingManager } = await import('../vendor/three.module.js');
const { limitTextureSize } = await import('../client/render/materials.js');
DefaultLoadingManager.setURLModifier((url) => 'http://game' + url);

// A page that only counts: which files are decoded, at what height, how many at a time, and what reaches the graphics card.
function page() {
  const decoded = [], sent = [];
  let now = 0;
  globalThis.fetch = async (address) => {
    const file = new URL(address.url ?? address, 'http://game').pathname, data = fs.readFileSync(new URL('..' + file, import.meta.url));
    return { ok: true, status: 200, blob: async () => file, arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.length) };
  };
  globalThis.createImageBitmap = async (file, { resizeHeight = 1024 } = {}) => {
    assert.equal(++now, 1, 'one at a time');
    await new Promise((r) => setTimeout(r, 1));
    now--;
    decoded.push(file.match(/(\w+)\.webp/)[1]);
    return { height: resizeHeight, width: 1.5 * resizeHeight };
  };
  const megabytes = () => sent.reduce((sum, { width, height }) => sum + width * height * 4 * 4 / 3, 0) / 1e6;
  return { decoded, megabytes, renderer: { initTexture: (t) => sent.push(t.image) } };
}

test('a phone gets the clothes of everybody before it sees them, scaled down', async () => {
  for (const [size, most] of [[512, 26], [256, 7]]) {
    limitTextureSize(size);
    const { decoded, megabytes, renderer } = page(), players = await import('../client/render/players.js?phone' + size);
    await players.loadPlayers(renderer, { normals: false, teams: [1], looks: ['eleve3'], people: true, phone: true });
    assert.equal(decoded.length, 12);
    assert.equal(decoded[0], 'eleve3', 'the player first');
    assert.ok(megabytes() < most, `${megabytes()} MB`);
    assert.ok(decoded.every((name) => players.dressed(name)));
    assert.ok(players.personReady('prof5'), 'in the clothes of somebody else');
  }
});

test('a computer only gets the clothes of those it is about to see, at full size', async () => {
  limitTextureSize(Infinity);
  const { decoded, megabytes, renderer } = page(), { loadPlayers, personReady, playersReady, hasBody, Person } = await import('../client/render/players.js?computer');
  await loadPlayers(renderer, { teams: [1], looks: ['prof2'], people: true });
  assert.deepEqual(decoded, ['prof2', 'prof2_n']);
  assert.ok(LOOKS.every(([name]) => hasBody(name)));
  assert.ok(playersReady(1, hasBody));
  assert.ok(!personReady('eleve1'), 'asked for, not there yet');
  const before = megabytes();
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(personReady('eleve1'));
  assert.deepEqual(decoded.slice(2), ['eleve1', 'eleve1_n']);
  assert.ok(megabytes() - before > 16);
  await loadPlayers(renderer, { teams: [1, 2] }); // a match: everybody at once
  assert.ok(playersReady(2));
  assert.equal(decoded.length, 2 * 9, 'each of them once');
});
