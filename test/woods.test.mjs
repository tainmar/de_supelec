// The woods that close the campuses: panels as high as their picture, which goes on sideways and never upwards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { openMap } from './map-tools.mjs';
import { FACE_INTS, FACE_FLOATS } from '../shared/mapdata.js';
import { MAPS } from '../shared/maps.js';

registerHooks({ resolve: (name, context, next) => next(name.startsWith('/vendor/') || name.startsWith('/shared/') ? new URL('..' + name, import.meta.url).href : name, context) }); // the addresses of the page
globalThis.Path2D ??= class {};
globalThis.ImageData ??= class {};
const THREE = await import('../vendor/three.module.js'), { loadWoods, heightOn } = await import('../client/render/materials.js');

test('the foot of the woods does not come back above their tops', async () => {
  const { fetch, console: { warn } } = globalThis;
  globalThis.fetch = async () => { throw new Error('no network here'); };
  console.warn = () => {};
  try {
    const t = loadWoods(8);
    await new Promise((done) => setTimeout(done, 20));
    assert.equal(t.wrapS, THREE.RepeatWrapping);
    assert.equal(t.wrapT, THREE.ClampToEdgeWrapping);
  } finally { Object.assign(globalThis, { fetch }); console.warn = warn; }
});

test('on every panel of the woods, the whole picture is used, and nothing past its edges', () => {
  for (const id of Object.keys(MAPS)) {
    const { map } = openMap(id), { faceInts: I, faceFloats: F, verts, textures } = map;
    let panels = 0;
    for (let f = 0; f < I.length / FACE_INTS; f++) {
      const o = f * FACE_INTS, { name, height } = textures[I[o + 2]], t = F.subarray(f * FACE_FLOATS + 7, f * FACE_FLOATS + 11);
      if (name !== '{treeline') continue;
      const pts = Array.from({ length: I[o + 1] }, (_, k) => verts.subarray((I[o] + k) * 3, (I[o] + k) * 3 + 3)), wide = Math.max(...pts.map((p) => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1])));
      if (wide < 8) continue; // the thickness of a panel
      panels++;
      for (const p of pts) { const v = heightOn(name, (p[0] * t[0] + p[1] * t[1] + p[2] * t[2] + t[3]) / height); assert.ok(v > -0.01 && v < 1.01, `${id}: ${[...p]} falls at ${v.toFixed(2)}`); }
    }
    assert.ok(panels || !MAPS[id].stroll, `${id}: no woods`);
  }
});
