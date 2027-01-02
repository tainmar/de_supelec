// What can be seen from where on each campus is computed ahead for its map: client/render/sight.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
const { parseMap, isPane, FACE_INTS, FACE_FLOATS } = await import('../shared/mapdata.js');
const { World } = await import('../shared/collision.js');
const { boxesOf, sightPrint, sightFile, Sight, sees, both } = await import('../client/render/sight.js');
const { Walls, Lists, MOVE } = await import('../client/render/walls.js');
const { ChaseCamera } = await import('../client/chase.js');
const THREE = await import('/vendor/three.module.js');

const { MAPS } = await import('../shared/maps.js');

const open = (id) => {
  const file = gunzipSync(fs.readFileSync(new URL(`../client/assets/${sightFile(id)}`, import.meta.url)));
  return {
    map: parseMap(fs.readFileSync(new URL(`../maps/${MAPS[id].file}.dsm`, import.meta.url))), data: () => file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
    paths: JSON.parse(fs.readFileSync(new URL(`../maps/${id}.paths.json`, import.meta.url))), stale: `the map has changed: ${id === 'campus' ? '' : `MAP=${id} `}npm run sight`,
  };
};
const { map, data, paths } = open('campus');

for (const id of Object.keys(MAPS).filter((id) => MAPS[id].fine)) {
  const { map, data, paths, stale } = open(id);

  test(`${id}: what is seen from where was computed for the walls that the map has now`, () => {
    assert.equal(new Uint32Array(data(), 8, 1)[0], sightPrint(map), stale);
  });

  test(`${id}: nothing in sight is left out, from anywhere people walk`, () => {
    const sight = new Sight(boxesOf(map), data()), solid = new World(map).sets[0];
    const places = [...new Set(JSON.stringify(paths).match(/\[-?[\d.]+,-?[\d.]+,-?[\d.]+(?=,\d+\])/g))].map((p) => JSON.parse(`${p}]`)); // the feet
    assert.ok(places.length > 500, 'places to look from');
    let seed = 1, rays = 0, missed = 0;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const [x, y, z] of places) {
      const eye = [x + 0.3, y + 0.3, z + 64], row = sight.from(...eye);
      assert.ok(row, `nothing known of ${x}, ${y}, ${z}: ${stale}`);
      for (let k = 0; k < 40; k++) {
        const w = rnd() * 2 - 1, a = rnd() * 2 * Math.PI, r = Math.sqrt(1 - w * w), to = eye.map((v, i) => v + 9000 * [r * Math.cos(a), r * Math.sin(a), w][i]), t = solid.trace(eye, to, null);
        if (t.fraction === 0 || t.fraction === 1) continue;
        const hit = eye.map((v, i) => v + (to[i] - v) * t.fraction);
        rays++;
        if (!sees(row, sight.touched(hit, hit))) missed++;
      }
    }
    assert.ok(rays > 10000);
    assert.ok(missed / rays < 0.001, `${missed} of ${rays} walls are not drawn`);
  });

  test(`${id}: nothing in sight is left out from the camera behind the player either, which goes where nobody stands`, () => {
    const sight = new Sight(boxesOf(map), data()), world = new World(map), solid = world.sets[0], chase = new ChaseCamera(), holes = [];
    let seed = 3, views = 0;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const [x, y, z] of Object.values(paths.routes).flat().filter((_, i) => i % 4 === 0)) for (let turn = 0; turn < 360; turn += 120) {
      chase.reset();
      const eye = chase.place(world, [x + 0.3, y + 0.3, z + 64], rnd() * 50 - 15, turn + rnd() * 120, 1), row = sight.from(...eye);
      let rays = 0, missed = 0;
      for (let k = 0; k < 40; k++) {
        const w = rnd() * 2 - 1, a = rnd() * 2 * Math.PI, r = Math.sqrt(1 - w * w), to = eye.map((v, c) => v + 9000 * [r * Math.cos(a), r * Math.sin(a), w][c]), t = solid.trace(eye, to, null);
        if (t.fraction === 0 || t.fraction === 1) continue;
        const hit = eye.map((v, c) => v + (to[c] - v) * t.fraction);
        rays++;
        if (!sees(row, sight.touched(hit, hit))) missed++;
      }
      views++;
      if (missed > 1 && missed > rays * 0.05) holes.push(eye.map(Math.round).join(' '));
    }
    assert.ok(views > { campus: 5000, rennes: 1000 }[id], `${views} views`);
    assert.deepEqual(holes, [], 'cameras that see a hole');
  });
}

test('a room behind a wall is not drawn, and someone nowhere sees everything', () => {
  const sight = new Sight(boxesOf(map), data()), row = sight.from(0, -1500, 264), all = sight.boxes.count;
  let seen = 0;
  for (let k = 0; k < all; k++) seen += sees(row, [k]);
  assert.ok(seen > 50 && seen < all / 2, `${seen} boxes seen out of ${all}`);
  assert.equal(sight.from(99999, 99999, 9999), null);
  assert.ok(sees(null, [3]) && sees(row, null));
});

test('from the windows that the map closes with sky, one sees what stands outside', () => {
  const panesOf = ({ textures, faceInts: I, verts, models: [{ firstface, numfaces }] }) => Array.from({ length: numfaces }, (_, i) => (firstface + i) * FACE_INTS).filter((o) => textures[I[o + 2]].name.toLowerCase() === 'sky')
    .map((o) => Array.from({ length: I[o + 1] }, (_, k) => [...verts.subarray((I[o] + k) * 3, (I[o] + k) * 3 + 3)])).filter(isPane);
  for (const id of Object.keys(MAPS).filter((id) => MAPS[id].fine)) {
    const panes = panesOf(open(id).map);
    assert.equal(panes.length, { campus: 2 }[id] ?? 0, `${id}: the edge of the sky is not a window`);
    assert.ok(panes.flat().every(([x]) => Math.round(x) === 1594), 'the windows of the east wing');
  }
  const sight = new Sight(boxesOf(map), data());
  // what one sees from [1560, y]: the lawn and the front across it, then the lawn and the woods
  for (const [y, ...spots] of [[-800, [1900, -800, 140], [1991, -800, 300]], [-430, [2000, -100, 140], [3696, 600, 300]]])
    for (const spot of spots) assert.ok(sees(sight.from(1560, y, 301), sight.touched(spot, spot)), `${spot} from 1560, ${y}`);
});

test('no hole in the walls across the lawn, seen from the windows of the east wing', () => {
  const { verts, faceInts: I, models, entities } = map, faces = [];
  for (const m of [models[0], ...entities.filter((e) => e.classname === 'func_wall').map((e) => models[Number(e.model.slice(1))])]) for (let f = m.firstface; f < m.firstface + m.numfaces; f++) {
    const o = f * FACE_INTS, p = Array.from({ length: I[o + 1] }, (_, k) => new THREE.Vector3().fromArray(verts, (I[o] + k) * 3));
    if (map.textures[I[o + 2]].name.startsWith('{') || p.every((q) => q.x < 1600) || p.every((q) => q.x > 2100) || p.every((q) => q.y < -1130) || p.every((q) => q.y > -300)) continue;
    for (let k = 1; k + 1 < p.length; k++) faces.push([p[0], p[k], p[k + 1], new THREE.Vector3().fromArray(map.faceFloats, f * FACE_FLOATS)]);
  }
  const ray = new THREE.Ray(), to = new THREE.Vector3(), at = new THREE.Vector3(), holes = [];
  for (const y of [-950, -800]) for (let z = 210; z < 469; z += 6.3) for (let side = -1112; side < -1070; side += 0.37) {
    ray.origin.set(1598, y, 301);
    ray.direction.copy(to.set(1991, side, z)).sub(ray.origin).normalize();
    if (!faces.some(([a, b, c, n]) => n.dot(ray.direction) < 0 && ray.intersectTriangle(a, b, c, false, at))) holes.push([y, side.toFixed(1), z.toFixed()].join(' '));
  }
  assert.deepEqual(holes, [], 'from y, towards y and z of the corner');
});

test('what is seen from two places is seen from either, and is the same row the next time', () => {
  const a = Uint8Array.of(1, 0), b = Uint8Array.of(0, 2), row = both(a, b);
  assert.deepEqual([...row], [1, 2]);
  assert.equal(both(a, b), row);
  assert.equal(both(a, null), null);
});

test('the triangles drawn are those in sight, worked out ahead or not, even when a mesh has none', () => {
  const sight = new Sight(boxesOf(map), data()), { verts, faceInts: I, models: [{ firstface, numfaces }] } = map, pos = new Float32Array(verts.length), idx = [];
  for (let i = 0; i < verts.length; i += 3) pos.set([verts[i], verts[i + 2], -verts[i + 1]], i);
  for (let f = firstface; f < firstface + numfaces; f += 5) idx.push(I[f * FACE_INTS], I[f * FACE_INTS] + 1, I[f * FACE_INTS] + 2);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), lists = new Lists(), material = new THREE.MeshBasicMaterial();
  const near = [{ idx: Uint32Array.from(idx), when: (eye) => !eye || eye.x < 0 }, { idx: Uint32Array.from(idx), when: (eye) => !!eye && eye.x >= 0 }];
  const plain = new Walls(g, [{ idx: Uint32Array.from(idx) }], material, sight, lists), two = new Walls(g, near, material, sight, lists), none = new Walls(g, [], material, sight, lists);
  const drawn = ({ mesh, index }) => { const { count } = mesh.geometry.drawRange, list = []; for (let i = 0; i < count; i += 3) list.push(index.array.slice(i, i + 3).join()); return list.sort(); };
  const point = new THREE.Vector3(), around = ({ mesh, index }) => { for (let i = 0; i < mesh.geometry.drawRange.count; i++) if (mesh.boundingSphere.distanceToPoint(point.fromArray(pos, index.array[i] * 3)) > 0.1) return false; return true; };
  assert.equal(drawn(plain).length, idx.length / 3);
  const spots = Object.values(paths.routes).flat().filter((_, i) => i % 300 === 0);
  for (const [i, [x, y, z]] of spots.entries()) {
    const row = sight.from(x, y, z + 64), eye = new THREE.Vector3(x, z + 64, -y);
    if (i % 2) for (let k = 0; k < 3; k++) lists.prepare(row); // cut short
    for (const walls of [plain, two, none]) walls.show(lists.of(row), eye);
    const wanted = [];
    for (let k = 0; k < idx.length; k += 3) {
      const v = idx.slice(k, k + 3).map((n) => verts.subarray(n * 3, n * 3 + 3)), [lo, hi] = [Math.min, Math.max].map((most) => [0, 1, 2].map((c) => most(...v.map((p) => p[c]))));
      if (sees(row, sight.touched(lo, hi))) wanted.push(idx.slice(k, k + 3).join());
    }
    wanted.sort();
    assert.ok(wanted.length && wanted.length < idx.length / 3);
    assert.deepEqual(drawn(plain), wanted);
    assert.deepEqual(drawn(two), wanted);
    assert.equal(drawn(none).length, 0);
    assert.ok(around(plain) && around(two), 'a mesh is left out when its sphere is not in the picture: all that is shown must be in it');
    assert.ok(!none.mesh.layers.mask && plain.mesh.layers.mask, 'nothing is asked for a mesh without triangles');
  }
});

test('of what is in sight, only what turns its back is left out, and it still does until the next list', () => {
  const { verts, faceInts: I, models: [{ firstface, numfaces }] } = map, pos = [], idx = [];
  for (let i = 0; i < verts.length; i += 3) pos.push(verts[i], verts[i + 2], -verts[i + 1]);
  for (let f = firstface; f < firstface + numfaces; f += 3) idx.push(I[f * FACE_INTS], I[f * FACE_INTS] + 2, I[f * FACE_INTS] + 1);
  let seed = 1;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 3000; k++) { // the map has few slopes
    idx.push(pos.length / 3, pos.length / 3 + 1, pos.length / 3 + 2);
    const [x, y, z] = [rnd() * 9000 - 6000, rnd() * 400, rnd() * 9000 - 5000];
    for (let i = 0; i < 9; i++) pos.push([x, y, z][i % 3] + (rnd() - 0.5) * (k % 2 ? 60 : [60, 1, 60][i % 3])); // half of them nearly flat
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3)), sight = new Sight(boxesOf(map), data()), lists = new Lists();
  const [walls, panes] = [THREE.FrontSide, THREE.DoubleSide].map((side) => new Walls(g, [{ idx: Uint32Array.from(idx) }], new THREE.MeshBasicMaterial({ side }), sight, lists));
  const drawn = ({ mesh, index }) => { const out = new Set(); for (let i = 0; i < mesh.geometry.drawRange.count; i += 3) out.add(index.array.slice(i, i + 3).join()); return out; };
  const [a, b, c, n, to] = Array.from({ length: 5 }, () => new THREE.Vector3());
  let left = 0, backs = 0;
  for (const [x, y, z] of Object.values(paths.routes).flat().filter((_, i) => i % 300 === 0)) {
    const eye = new THREE.Vector3(x, z + 64, -y);
    walls.show(null, eye, eye);
    panes.show(null, eye, eye);
    const some = drawn(walls);
    assert.equal(drawn(panes).size, idx.length / 3, 'a pane is seen from both sides');
    for (let i = 0; i < idx.length; i += 3) {
      [a, b, c].forEach((v, k) => v.fromArray(pos, idx[i + k] * 3));
      n.copy(b).sub(a).cross(to.copy(c).sub(a)).normalize();
      const away = -n.dot(to.copy(eye).sub(a)); // how far behind it the eye is
      if (away > 0) backs++;
      if (some.has(idx.slice(i, i + 3).join())) continue;
      left++;
      assert.ok(away > MOVE, `a triangle at ${a.toArray()} is left out from ${eye.toArray()}, ${away.toFixed()} behind it`);
    }
    walls.show(null, eye);
    assert.equal(drawn(walls).size, idx.length / 3, 'without a camera, for a mirror or the shadows, nothing is left out');
    const seen = lists.of(sight.from(x, y, z + 64)), [less, whole] = [eye, null].map((camera) => { walls.show(seen, eye, camera); return walls.mesh.boundingSphere.clone(); });
    assert.ok(less.equals(whole), 'around what turns its back as well: another sphere may be in the picture when that of the whole is not');
  }
  // from one step to the next as well, when the triangles stay the same and what is in sight does not: small pieces, as the page has them
  const tiles = Map.groupBy(Array.from({ length: idx.length / 3 }, (_, i) => idx.slice(i * 3, i * 3 + 3)), ([v]) => [0, 2].map((c) => Math.floor(pos[v * 3 + c] / 800)).join());
  const pairs = [...tiles.values()].slice(0, 40).map((list) => [0, 1].map(() => new Walls(g, [{ idx: Uint32Array.from(list.flat()) }], new THREE.MeshBasicMaterial(), sight, lists)));
  for (const way of Object.values(paths.routes).slice(0, 8)) {
    for (const [x, y, z] of way) {
      const eye = new THREE.Vector3(x, z + 64, -y), seen = lists.of(sight.from(x, y, z + 64));
      for (const [less, whole] of pairs) {
        less.show(seen, eye, eye);
        whole.show(seen, eye);
        assert.ok(!less.mesh.layers.mask || less.mesh.boundingSphere.equals(whole.mesh.boundingSphere), `another sphere from ${eye.toArray().map(Math.round)}`);
      }
    }
  }
  assert.ok(left > backs * 0.3, `only ${left} of the ${backs} that turn their back are left out`);
});
