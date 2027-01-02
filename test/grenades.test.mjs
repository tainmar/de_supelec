// The grenades in flight and the smoke of a match, as the page draws them from what the server sends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) }); // the addresses of the page
const pen = new Proxy({}, { get: (t, k) => t[k] ?? (() => pen), set: (t, k, v) => { t[k] = v; return true; } }); // draws nothing
globalThis.document = { createElement: () => ({ getContext: () => pen, style: {} }) };
globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} rect() {} };
const THREE = await import('../vendor/three.module.js');
const { WEAPON_IDS, SMOKE_LIFE } = await import('../shared/constants.js');
const { UtilityEffects } = await import('../client/render/utility.js');
const { Effects } = await import('../client/render/effects.js');

const SMOKE = WEAPON_IDS.indexOf('smokegrenade'), FLASH = WEAPON_IDS.indexOf('flashbang');
const open = { traceLine: (from, to) => ({ fraction: 1, endpos: to }) };
const stage = () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), utility = new UtilityEffects(scene, { style: {} });
  const bare = scene.children.length;
  return { scene, camera, utility, shown: () => scene.children.length - bare };
};
// id, kind, place, when it was thrown, since when it smokes, whether it lies on the ground
const row = (id, kind, at, { born = 1000, smoke = 0, rest = 0 } = {}) => [id, kind, ...at, born, smoke, rest];

test('a grenade that was thrown is there, and moves; two of the same kind are two', () => {
  const { scene, camera, utility, shown } = stage();
  utility.sync([row(7, FLASH, [0, 0, 50]), row(8, FLASH, [300, 0, 50])], 1000, open);
  utility.sync([row(7, FLASH, [100, 0, 90]), row(8, FLASH, [300, 200, 50])], 1050, open);
  utility.update(1200, camera, open);
  assert.equal(shown(), 2);
  assert.deepEqual([7, 8].map((id) => utility.active.get(id).model.position.toArray()), [[100, 90, 0], [300, 50, -200]]);
  utility.sync([row(8, FLASH, [300, 200, 50])], 1100, open);
  assert.equal(shown(), 1, 'the one that went off is gone');
  utility.clear();
  assert.deepEqual([shown(), scene.children.length], [0, 1]);
});

test('the smoke rises where the grenade lies, hides who is behind it, then goes away', () => {
  const { camera, utility, shown } = stage(), eye = [-500, 0, 60], behind = [500, 0, 60], beside = [-500, 400, 60];
  const at = (time, smoke = 4000) => {
    utility.sync([row(3, SMOKE, [0, 0, 1], { smoke, rest: 1 })], time, open);
    utility.update(time, camera, open);
  };
  at(3000, 0);
  assert.equal(shown(), 1, 'the grenade alone');
  assert.equal(utility.obscured(eye, behind), false);
  at(4000);
  assert.equal(shown(), 2, 'and its smoke');
  at(7000);
  assert.ok(utility.active.get(3).density > 0.99);
  assert.equal(utility.obscured(eye, behind), true);
  assert.equal(utility.obscured(eye, beside), false);
  at(4000 + SMOKE_LIFE * 1000);
  assert.equal(utility.obscured(eye, behind), false, 'it has cleared');
  utility.sync([], 26000, open);
  assert.equal(shown(), 0);
});

test('one cannot see out of the smoke', () => {
  const { camera, utility } = stage();
  camera.position.set(20, 50, 0);
  utility.sync([row(3, SMOKE, [0, 0, 1], { smoke: 4000, rest: 1 })], 8000, open);
  utility.update(8000, camera, open);
  assert.ok(utility.veil.visible && utility.veil.material.opacity > 0.95, String(utility.veil.material.opacity));
  assert.equal(utility.active.get(3).cloud.visible, false, 'what nobody sees is not drawn');
  camera.position.set(600, 50, 0);
  utility.update(8100, camera, open);
  assert.ok(!utility.veil.visible && utility.active.get(3).cloud.visible, 'from outside again');
});

test('no sign of the school shows through the smoke, and a shot before it is not behind it', () => {
  const { scene, utility } = stage(), effects = new Effects(scene);
  utility.sync([row(3, SMOKE, [0, 0, 1], { smoke: 4000, rest: 1 })], 8000, open);
  effects.tracer([0, 0, 0], [500, 0, 0]);
  effects.grenadeBlast([0, 0, 0]);
  const source = fs.readFileSync(new URL('../client/render/world.js', import.meta.url), 'utf8'), world = [...source.matchAll(/renderOrder(?: =|:) (\d+)/g)].map((m) => Number(m[1]));
  const floating = [...utility.active.get(3).cloud.children, ...effects.items.map((i) => i.obj)].map((o) => o.renderOrder);
  assert.ok(world.length >= 4 && floating.length > 30);
  assert.equal(new Set(floating).size, 1, 'sorted by their distance');
  assert.ok(floating[0] > Math.max(...world), `${floating[0]}, and the world goes up to ${Math.max(...world)}`);
  assert.ok(floating[0] < utility.veil.renderOrder);
});
