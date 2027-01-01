// What the walls hide: the box that the graphics card is asked about.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const THREE = await import('../vendor/three.module.js');
const { Occlusion } = await import('../client/render/occlusion.js');

// A chair of the hall of Metz was smaller than a pixel from the road: drawn, it hid its own box, and it came and went for ever.
test('however far an object is, the box around it is wider by a pixel, and hardly more from close by', () => {
  const HEIGHT = 98, camera = new THREE.PerspectiveCamera(60, 2, 2, 24000), frustum = new THREE.Frustum();
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(camera.projectionMatrix);
  const inPixels = (size, away) => size / (2 * away * Math.tan(Math.PI / 6)) * HEIGHT;
  for (const away of [100, 2430, 9000]) {
    const occlusion = new Occlusion({ getContext: () => ({ drawingBufferHeight: HEIGHT }) });
    const item = occlusion.add(new THREE.Box3(new THREE.Vector3(-9, -9, -away - 22), new THREE.Vector3(9, 9, -away - 4))), size = item.box.getSize(new THREE.Vector3());
    for (let i = 0; i < 2; i++) { // it does not grow from one test to the next
      occlusion.update(camera, frustum);
      assert.ok(item.mesh.visible, 'it is tested');
      for (const side of ['x', 'y', 'z']) assert.ok(Math.abs(inPixels(item.mesh.scale[side] - size[side], away) - 1) < 0.01, `${side}, at ${away}`);
    }
  }
});
