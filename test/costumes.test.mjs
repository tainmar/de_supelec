// What stays visible under each costume, up close and from further away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { read } from '../tools/characters/fold.mjs';

const assets = new URL('../client/assets/', import.meta.url);

// How many triangles of their mesh show a sleeve, a hand, the head: told apart by their place in the picture of the clothes.
const SLEEVES = { // [u, v, u, v]
  gown: [[0, 0.3, 0.2, 0.49], [0.47, 0.3, 0.66, 0.49]],
  knight: [[0, 0.44, 0.2, 0.57], [0.47, 0.44, 0.66, 0.57]],
};
function clothes({ geometry: { index, attributes: { uv } } }, suit) {
  const seen = { sleeves: 0, hands: 0, head: 0 };
  for (let i = 0; i < index.count; i += 3) {
    const [u, v] = ['getX', 'getY'].map((get) => [0, 1, 2].reduce((sum, k) => sum + uv[get](index.array[i + k]) / 3, 0));
    if (SLEEVES[suit].some(([a, b, c, d]) => u > a && u < c && v > b && v < d)) seen.sleeves++;
    if (u > 2 / 3 && v < 0.5) seen.head++;
    if (suit === 'gown' ? v < 0.25 && u < 0.12 : v > 0.83 && u < 0.12) seen.hands++;
  }
  return seen;
}

// Whether the collar closes around the neck, higher than the skin begins: under the skin there is nothing, and one would see through.
// The piece is in units, the body in centimetres and turned round.
const MIDDLE = { knight: 0, gown: 2 };
function closed(collar, { geometry: { index, attributes: { position } } }, suit) {
  const middle = MIDDLE[suit], p = collar.geometry.attributes.position, tops = [];
  for (let i = 0; i < p.count; i++) tops.push([p.getY(i), Math.hypot(p.getX(i), p.getZ(i) - middle)]);
  const lid = tops.filter(([, far]) => far < 1).map(([y]) => y), low = Array(12).fill(Infinity);
  // along the edges of the triangles: those seen from afar are large
  const point = (i) => [position.getX(i) / 2.54, position.getY(i) / 2.54, -position.getZ(i) / 2.54 - middle];
  for (let t = 0; t < index.count; t++) {
    const a = point(index.array[t]), b = point(index.array[t % 3 === 2 ? t - 2 : t + 1]);
    for (let f = 0; f < 1; f += 0.125) {
      const [x, y, z] = a.map((v, k) => v + (b[k] - v) * f);
      if (y < 54 || Math.hypot(x, z) > 4.5) continue;
      const k = Math.floor((Math.atan2(x, z) / Math.PI + 1) * 6) % 12;
      low[k] = Math.min(low[k], y);
    }
  }
  return { lid: Math.max(-Infinity, ...lid), skin: Math.max(...low) };
}

test('costumes fit the bones of their wearer and leave the other students intact', async () => {
  registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
  globalThis.Path2D ??= class {};
  const { GLTFLoader } = await import('../vendor/jsm/loaders/GLTFLoader.js');
  const { levelsOf, Person } = await import('../client/render/players.js');
  const { costume, costumeReady } = await import('../client/objects/accessories.js');
  const cast = JSON.parse(fs.readFileSync(new URL('../crates/server/data/characters.json', import.meta.url)));
  for (const { model, costume: suit } of cast.filter((p) => p.costume)) {
    const data = read(new URL('models/players/' + model + '.glb', assets));
    const gltf = await new GLTFLoader().parseAsync(data, '');
    const inner = gltf.scene.clone(), mesh = inner.getObjectByProperty('isSkinnedMesh', true);
    const levels = await levelsOf(gltf, mesh.geometry), counts = levels.map((g) => g.index.count), pieces = [], bones = [];
    const wearer = { wears: model, inner, mesh, levels, attach(bone, piece) {
      assert.ok(inner.getObjectByName('Bip01_' + bone)?.isBone, bone);
      assert.ok(piece.geometry.attributes.position.array.every(Number.isFinite));
      pieces.push(piece); bones.push(bone);
    } };
    for (const g of levels) assert.ok(clothes({ geometry: g }, suit).sleeves > 0, 'there are sleeves to hide');
    let steps = 1;
    while (!costumeReady(suit)) steps++;
    assert.ok(steps > 7, 'one piece at a time');
    costume(wearer, suit);
    assert.ok(pieces.length > 0);
    assert.equal(levels.length, 4);
    for (const i of [0, 1, 2, 3, 0]) {
      Person.prototype.detail.call(wearer, i);
      assert.equal(levels[i].index.count, counts[i], 'other students keep their clothes');
      assert.equal(mesh.geometry.attributes.position, levels[i].attributes.position);
      const count = mesh.geometry.index.count;
      assert.ok(count > 0 && count < counts[i], `nothing of the clothes of every day through the ${suit} at level ${i}`);
      const light = pieces.reduce((n, p) => n + p.geometry.index.count / 3, 0);
      if (i >= 2) assert.ok(light < 2500, `${light} triangles from afar`); else assert.ok(light > 5000);
      const { lid, skin } = closed(pieces.find((_, k) => bones[k] === 'Spine1'), mesh, suit);
      assert.ok(lid >= skin, `daylight under the neck of the ${suit} at level ${i}: closed at ${lid}, skin from ${skin}`);
      const seen = clothes(mesh, suit);
      assert.equal(seen.sleeves, 0, `${seen.sleeves} triangles of a sleeve at level ${i}`);
      assert.ok(seen.hands > 8 && seen.head > 20, `the hands and the head stay: ${JSON.stringify(seen)}`);
    }
  }
});
