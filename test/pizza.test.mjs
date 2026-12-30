// A slice of pizza goes to the mouth, not to the eyes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const THREE = await import('../vendor/three.module.js');
const { biteOf, meal } = await import('../client/render/pizza.js');
const { EAT_MS } = await import('../shared/campus.js');

test('at each bite, what is left of the slice ends between the lips', () => {
  let bites = 0;
  for (let age = 0; age < EAT_MS; age += 10) {
    const m = meal(age);
    if (m.near < 0.999 || !m.left) continue;
    bites++;
    const { at, tilt } = biteOf(m.left), end = new THREE.Vector3(0, 0, m.left).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt).add(at);
    // measured on ten bodies: lips 0.4 above the bone of the head, eyes 4 above it
    assert.ok(Math.abs(end.y - 0.4) < 0.6, `the end is at ${end.y.toFixed(1)}`);
    assert.ok(end.z < -3.8 && end.z > -5, 'neither short of the mouth nor through the head');
  }
  assert.ok(bites >= 5);
});
