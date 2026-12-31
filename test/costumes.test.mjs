// What stays visible under each costume, up close and from further away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { read } from '../tools/characters/fold.mjs';

const assets = new URL('../client/assets/', import.meta.url);

test('costumes fit the bones of their wearer and leave the other students intact', async () => {
  registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
  globalThis.Path2D ??= class {};
  const { GLTFLoader } = await import('../vendor/jsm/loaders/GLTFLoader.js');
  const { levelsOf, Person } = await import('../client/render/players.js');
  const { costume } = await import('../client/objects/accessories.js');
  const cast = JSON.parse(fs.readFileSync(new URL('../crates/server/data/characters.json', import.meta.url)));
  for (const { model, costume: suit } of cast.filter((p) => p.costume)) {
    const data = read(new URL('models/players/' + model + '.glb', assets));
    const gltf = await new GLTFLoader().parseAsync(data, '');
    const inner = gltf.scene.clone(), mesh = inner.getObjectByProperty('isSkinnedMesh', true);
    const levels = await levelsOf(gltf, mesh.geometry), counts = levels.map((g) => g.index.count), pieces = [];
    const wearer = { wears: model, inner, mesh, levels, attach(bone, piece) {
      assert.ok(inner.getObjectByName('Bip01_' + bone)?.isBone, bone);
      assert.ok(piece.geometry.attributes.position.array.every(Number.isFinite));
      pieces.push(piece);
    } };
    costume(wearer, suit);
    assert.ok(pieces.length > 0);
    assert.equal(levels.length, 4);
    for (const i of [0, 1, 2, 3, 0]) {
      Person.prototype.detail.call(wearer, i);
      assert.equal(levels[i].index.count, counts[i], 'other students keep their clothes');
      assert.equal(mesh.geometry.attributes.position, levels[i].attributes.position);
      const count = mesh.geometry.index.count;
      if (suit === 'gown') assert.ok(count > 0 && count < counts[i], 'no hoodie through the gown at level ' + i);
      else assert.equal(count, counts[i]);
    }
  }
});
