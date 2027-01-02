// The first drawing of everything, in a corner that nobody sees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) }); // the addresses of the page
const THREE = await import('../vendor/three.module.js');
const { drawOnce, handOf, repeats, tangents } = await import('../client/render/memory.js');
const { Occlusion } = await import('../client/render/occlusion.js');
const { FACE_FLOATS, parseMap } = await import('../shared/mapdata.js'), { MAPS } = await import('../shared/maps.js');

const seen = (x, y, z) => { const camera = new THREE.PerspectiveCamera(); camera.position.set(x, y, z); return camera; };
const showing = (there) => ({ planes: [], intersectsBox: () => there }); // a picture that sees everything whole, or nothing

test('it draws what is hidden too, but asks nothing about what the walls hide from there', () => {
  let asked = 0;
  const drawn = [], renderer = {
    getContext: () => ({ createQuery: () => ({}), beginQuery: () => asked++, endQuery() {} }), getRenderTarget() {}, setRenderTarget() {},
    render: (scene, camera) => scene.traverseVisible((o) => { if (!o.isMesh) return; o.onBeforeRender(renderer, scene, camera); drawn.push(o.name); o.onAfterRender(renderer, scene, camera); }),
  };
  const occlusion = new Occlusion(renderer), bench = Object.assign(new THREE.Mesh(), { name: 'bench', visible: false }), scene = new THREE.Scene().add(bench, occlusion.group);
  const item = occlusion.add(new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(9, 9, 9)));
  drawOnce(renderer, scene, new THREE.Camera(), new THREE.WebGLRenderTarget(1, 1), occlusion.group);
  assert.deepEqual(drawn, ['bench']);
  assert.equal(asked, 0);
  assert.ok(!item.waiting, 'its answer would hide the furniture of the first pictures');
  assert.ok(!bench.visible && !item.mesh.visible && occlusion.group.visible, 'as before');
});

test('the graphics card is asked once per picture whether it is done, not once per object, and never too early', () => {
  const queries = [], calls = { done: 0, early: 0 }, gl = {
    QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2, createQuery: () => queries[queries.push({ done: false, seen: true }) - 1],
    beginQuery: (_, q) => { q.done = false; }, endQuery() {},
    getQueryParameter: (q, what) => { if (what === 1) { calls.done++; return q.done; } if (!q.done) calls.early++; return q.seen; },
  };
  const occlusion = new Occlusion({ getContext: () => gl }), camera = seen(0, 0, 500), all = showing(true);
  const items = Array.from({ length: 60 }, (_, i) => occlusion.add(new THREE.Box3(new THREE.Vector3(i * 20, 0, 0), new THREE.Vector3(i * 20 + 9, 9, 9))));
  const picture = () => { occlusion.update(camera, all); const tested = items.filter((i) => i.mesh.visible); for (const { mesh } of tested) { mesh.onBeforeRender(null, null, camera); mesh.onAfterRender(); } return tested; };
  const first = picture(), second = picture();
  assert.ok(first.length > 3 && second.length > 3 && !second.some((i) => first.includes(i)), 'a few at a time');
  first[0].query.seen = false;
  for (const { query } of first.slice(0, -1)) query.done = true;
  calls.done = 0;
  picture();
  assert.ok(calls.done === 1 && !first[0].hidden, 'the last one is not done');
  for (const { query } of [...first, ...second]) query.done = true;
  first[1].mesh.onBeforeRender(null, null, camera); // asked again before its answer was read
  first[1].mesh.onAfterRender();
  calls.done = 0;
  picture();
  assert.ok(calls.done <= 3, `${calls.done} questions`);
  assert.ok(first[0].hidden && !second[0].hidden && !first[2].waiting && first[1].waiting);
  assert.equal(calls.early, 0, 'an answer read before it is there makes the page wait, or is wrong');
});

test('of what comes into view, the heaviest is tested at once: a phone does not draw it for long behind a wall', () => {
  const gl = { QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2, createQuery: () => ({}), beginQuery() {}, endQuery() {}, getQueryParameter: (_, what) => what === 1 };
  const occlusion = new Occlusion({ getContext: () => gl }), camera = seen(0, 0, 2000), all = showing(true);
  const weights = Array.from({ length: 100 }, (_, i) => (i * 37) % 100), items = weights.map((w, i) => occlusion.add(new THREE.Box3(new THREE.Vector3(i * 20, 0, 0), new THREE.Vector3(i * 20 + 9, 9, 9)), w));
  const picture = () => { occlusion.update(camera, all); const drawn = items.filter((i) => !i.hidden).reduce((n, i) => n + i.weight, 0), tested = items.filter((i) => i.mesh.visible); for (const { mesh } of tested) { mesh.onBeforeRender(null, null, camera); mesh.onAfterRender(); } return { drawn, tested: tested.length }; };
  const pictures = Array.from({ length: 5 }, picture), whole = weights.reduce((a, b) => a + b);
  assert.equal(pictures[0].drawn, whole);
  assert.ok(pictures[4].drawn < whole * 0.5, `after four pictures, ${pictures[4].drawn} of ${whole} are still drawn`);
  assert.ok(pictures.every(({ tested }) => tested < 25), `a few at a time: ${pictures.map((p) => p.tested)}`);
});

test('a late answer from before a half turn cannot hide the first frame back', () => {
  const gl = {
    QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2, createQuery: () => ({}),
    beginQuery: (_, q) => { q.done = false; }, endQuery() {},
    getQueryParameter: (q, what) => what === 1 ? q.done : q.seen,
  };
  const occlusion = new Occlusion({ getContext: () => gl });
  const item = occlusion.add(new THREE.Box3(new THREE.Vector3(-15, 0, -15), new THREE.Vector3(15, 38, 15)));
  const camera = new THREE.PerspectiveCamera(70, 844 / 390, 1, 4000), frustum = new THREE.Frustum();
  function picture(back = false) {
    camera.position.set(occlusion.frame * 5, 55, 500);
    camera.rotation.y = back ? Math.PI : 0;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    occlusion.update(camera, frustum);
    if (item.mesh.visible) { item.mesh.onBeforeRender(null, null, camera); item.mesh.onAfterRender(); }
  }
  for (let i = 0; i < 12; i++) picture();
  assert.ok(item.waiting);
  picture(true);
  picture(true);
  Object.assign(item.query, { done: true, seen: false });
  picture();
  assert.ok(!item.hidden, 'the old answer reached us on the way back');
  for (let i = 0; i < 12 && !item.waiting; i++) picture();
  assert.ok(item.waiting, 'the new view is tested again');
  Object.assign(item.query, { done: true, seen: false });
  picture();
  assert.ok(item.hidden, 'a wall still hides the object in a steady view');
  picture(true);
  assert.ok(!item.hidden, 'nearby furniture is available to the mirror when behind the player');
  picture();
  assert.ok(!item.hidden, 'an answer already read before the turn is stale too');
});

test('a wall hides the corner of a machine at the edge of the picture: the machine is there as soon as one turns to it', () => {
  const gl = { QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2, createQuery: () => ({}), beginQuery() {}, endQuery() {}, getQueryParameter: (_, what) => what === 1 };
  const occlusion = new Occlusion({ getContext: () => gl }), camera = new THREE.PerspectiveCamera(60, 2, 1, 4000), frustum = new THREE.Frustum();
  const at = (x) => occlusion.add(new THREE.Box3(new THREE.Vector3(x - 100, -50, -1000), new THREE.Vector3(x + 100, 50, -900)), 10);
  const machine = at(1100), ahead = at(0); // every answer is « hidden »
  function picture(degrees) {
    camera.rotation.y = -degrees * Math.PI / 180;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    occlusion.update(camera, frustum);
    for (const { mesh } of [machine, ahead]) if (mesh.visible) { mesh.onBeforeRender(null, null, camera); mesh.onAfterRender(); }
  }
  picture(0);
  picture(0.5);
  assert.ok(machine.hidden, 'nothing of it is seen in a still picture');
  assert.ok(ahead.hidden);
  picture(12);
  assert.ok(!machine.hidden, 'the rest of it comes into the picture');
  assert.ok(ahead.hidden, 'the wall hid the whole of that one: turning changes nothing');
});

test('a swing behind the player keeps the wall hiding a distant object only on a short return', () => {
  const gl = {
    QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2, createQuery: () => ({}),
    beginQuery() {}, endQuery() {}, getQueryParameter: (_, what) => what === 1,
  };
  const occlusion = new Occlusion({ getContext: () => gl });
  const item = occlusion.add(new THREE.Box3(new THREE.Vector3(-15, 0, -15), new THREE.Vector3(15, 38, 15)));
  const camera = seen(0, 0, 0);
  function picture(z, facing) {
    camera.position.set(0, 55, z);
    occlusion.update(camera, showing(facing));
    if (item.mesh.visible) { item.mesh.onBeforeRender(null, null, camera); item.mesh.onAfterRender(); }
  }
  for (let i = 0; i < 13; i++) picture(1500, true);
  assert.ok(item.hidden);
  picture(1250, false); // the camera swings to the other side of the player
  picture(1450, true);
  assert.ok(item.hidden, 'the camera came back to almost the same place');
  picture(1450, false);
  picture(1200, true);
  assert.ok(!item.hidden, 'the player moved a long way before looking back');
});

test('a door far away is drawn once nothing hides it, and then does not blink as one turns; a close one at once', async () => {
  globalThis.Path2D ??= class {};
  const { WorldRenderer } = await import('../client/render/world.js');
  const door = (x) => ({ hinges: [{ visible: null, userData: {} }], test: { box: new THREE.Box3(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x + 50, 100, 5)), hidden: false, out: false, valid: false, waiting: null } });
  const near = door(500), far = door(4000), world = Object.assign(Object.create(WorldRenderer.prototype), { row: null, fine: {}, shown: [], details: [], walls: [], doors: [near, far] });
  const drawn = (answer) => { for (const { test } of world.doors) Object.assign(test, answer); world.showSeen({ position: new THREE.Vector3() }); return world.doors.map(({ hinges: [h] }) => h.visible); };
  assert.deepEqual(drawn({}), [true, false], 'nobody knows yet');
  assert.deepEqual(drawn({ valid: true, waiting: [] }), [true, false], 'asked, not answered');
  assert.deepEqual(drawn({ waiting: null }), [true, true]);
  assert.deepEqual(drawn({ valid: false }), [true, true], 'one turns: as it was');
  assert.deepEqual(drawn({ valid: true, hidden: true }), [false, false]);
  assert.deepEqual(drawn({ valid: false, hidden: false }), [true, false], 'and there too');
  assert.deepEqual(drawn({ valid: true, out: true }), [false, false]);
  world.fine = { models: {} };
  assert.deepEqual(drawn({ valid: false }), [true, true], 'in high quality, all of them');
});

test('what the furniture is painted with goes away with its map', async () => {
  globalThis.Path2D ??= class {};
  const { WorldRenderer } = await import('../client/render/world.js'), gone = [], nothing = { dispose() {} };
  const context = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : () => context), set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  globalThis.HTMLCanvasElement ??= class {};
  try {
    const world = Object.assign(Object.create(WorldRenderer.prototype), {
      map: { models: [{ firstface: 0, numfaces: 0 }] }, renderer: { initTexture() {} }, group: new THREE.Group(), textures: new Map(), drawn: [], probes: nothing, sun: nothing, occlusion: nothing,
      atlas: { tex: nothing }, soil: { tex: nothing }, skyUniforms: { skyMap: { value: nothing } }, material: ({ tex, relief }) => ({ uniforms: { map: { value: tex }, relief: { value: relief }, minLight: {} }, defines: {} }),
    });
    const { materialOf } = world.furnitureLight(), painted = ['cafe', 'palette', 'cars'].flatMap((name) => { const { map, relief } = materialOf(name).uniforms; return [map.value, relief.value].filter(Boolean); });
    assert.equal(painted.length, 5);
    for (const t of painted) t.addEventListener('dispose', () => gone.push(t));
    world.dispose();
    assert.equal(gone.length, 5);
  } finally { delete globalThis.document; }
});

test('places in a picture that repeats: whoever reads them finds what was given, whichever way it asks', () => {
  const given = [0, 1, -86.25, 111.5, 0.333, 3.75, -0.001, 204.4], read = repeats(Float32Array.from(given));
  assert.equal(read.array.byteLength, given.length * 2);
  given.forEach((v, n) => {
    const i = n >> 1, k = n & 1, near = Math.abs(v) / 1024 + 1e-6;
    for (const [how, got] of [['getX, getY', k ? read.getY(i) : read.getX(i)], ['getComponent', read.getComponent(i, k)], ['a vector', new THREE.Vector2().fromBufferAttribute(read, i).getComponent(k)]]) {
      assert.ok(Math.abs(got - v) <= near, `${how}: ${got} instead of ${v}`);
    }
  });
});

test('the chalk of the lines is drawn on paper: the browser may empty any other canvas before it is sent', async () => {
  const { chalk } = await import('../client/render/materials.js'), asked = [];
  const context = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, canvas: {} };
  globalThis.document = { createElement: () => ({ getContext: (...how) => { asked.push(how); return context; } }) };
  try { chalk(); } finally { delete globalThis.document; }
  assert.deepEqual(asked, [['2d', { willReadFrequently: true }]]);
});

// A phone keeps one direction per point and the card works out the other: the texture and its relief must not turn over.
test('the top of a texture is where the map puts it, without being sent', () => {
  for (const { file } of Object.values(MAPS)) {
    const F = parseMap(fs.readFileSync(new URL(`../maps/${file}.dsm`, import.meta.url))).faceFloats;
    for (let o = 0; o < F.length; o += FACE_FLOATS) {
      const [n, s, t] = [0, 3, 7].map((k) => [...F.subarray(o + k, o + k + 3)]), size = Math.hypot(...t), hand = handOf(n, s, t);
      const top = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]].map((v) => v * hand), l = Math.hypot(...top);
      const same = -(top[0] * t[0] + top[1] * t[1] + top[2] * t[2]) / l / size;
      // on a slope, the map lays the texture upright and the card lays it along the slope
      assert.ok(same > (Math.max(...n.map(Math.abs)) > 0.9999 ? 0.9999 : 0.35), `${file}, face ${o / FACE_FLOATS}: ${same}`);
    }
  }
  const { array, itemSize } = tangents([1, 0, 0, -1, 0, -1, 0, 1]);
  assert.deepEqual([[...array], itemSize], [[127, 0, 0, -127, 0, -127, 0, 127], 4]);
});
