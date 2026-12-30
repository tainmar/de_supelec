// The people one sees on the campus: how many are drawn, with how many triangles, and that nobody vanishes under one's eyes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { ACTS } from '../shared/campus.js';
import { read } from '../tools/characters/fold.mjs';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {};
const THREE = await import('../vendor/three.module.js');
const { PeopleView, Room } = await import('../client/people.js');

const DIR = new URL('../client/assets/models/players/', import.meta.url);
const model = (file) => { const b = Buffer.from(read(new URL(file, DIR))), head = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + head)), data: b.subarray(28 + head) }; };

test('each body has its lighter ones, made from it', () => {
  const bodies = fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !/^(moves|gestures)/.test(f));
  assert.ok(bodies.length >= 34);
  for (const file of bodies) {
    const { json: { meshes, accessors, bufferViews, extras }, data } = model(file), [part] = meshes[0].primitives, vertices = accessors[part.attributes.POSITION].count, whole = accessors[part.indices].count / 3;
    assert.ok(extras?.lighter, file + ' was built again: run tools/characters/lighter.mjs');
    const { view, levels } = extras.lighter, { byteOffset: from = 0, byteLength } = bufferViews[view], list = (start, count) => Array.from({ length: count }, (_, i) => data.readUInt16LE(from + (start + i) * 2));
    assert.equal(levels.length, 2);
    let before = whole;
    levels.forEach(([start, count], i) => {
      assert.ok(count % 3 === 0 && count / 3 <= [2500, 600][i] && count / 3 < before, `${file}: ${count / 3} triangles`);
      before = count / 3;
      assert.ok((start + count) * 2 <= byteLength, file);
      for (const v of list(start, count)) assert.ok(v < vertices);
    });
  }
});

test('as many people as the pictures leave time for', () => {
  const after = (room, seconds, perSecond) => { for (let i = 0; i < seconds * perSecond; i++) room.picture(1 / perSecond); return room.now; };
  const room = new Room(9, 24);
  assert.equal(after(room, 20, 60), 24, 'a phone that follows gets them all');
  assert.equal(after(room, 30, 40), 9, 'one that does not goes back to few');
  assert.equal(after(room, 5, 20), 9, 'never fewer');
  assert.equal(after(room, 20, 120), 24);
  const shaky = new Room(9, 24);
  for (let i = 0; i < 600; i++) shaky.picture(i % 100 ? 1 / 60 : 0.3);
  assert.ok(shaky.now > 9, 'a hiccup is not a slow phone');
});

// People standing where they are told, seen by a camera at the origin that looks east
function view(people, room, phone = true) {
  const labels = { set() {} }, scene = new THREE.Scene(), v = new PeopleView(scene, labels, { room, far: 2600, phone });
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 9000), world = { traceLine: () => ({ fraction: 1 }) };
  v.setRoster(people.map((_, i) => [i, 'eleve1', 'Élève']));
  // bodies without a mesh: only what is asked of them
  for (const p of v.all.values()) p.body = { root: new THREE.Object3D(), level: 0, moved: 0, do() {}, update() { this.moved++; }, detail(l) { this.level = l; } };
  let time = 0;
  return {
    all: v.all, camera,
    shown: () => [...v.all.values()].filter((p) => p.shown).map((p) => p.id),
    picture(yaw = 0) {
      time += 1000 / 60;
      v.news(time, people.map(([x, y], i) => [i, x, y, 0, 0, ACTS.indexOf('stand'), 0]));
      camera.position.set(0, 64, 0);
      camera.lookAt(Math.cos(yaw), 64, -Math.sin(yaw));
      camera.updateMatrixWorld();
      v.update(time, 1 / 60, camera, world);
    },
  };
}

test('those behind take nobody’s place, and whoever is in sight stays there when nearer ones arrive', () => {
  const people = [[600, 0], [700, 60], [800, 90], [-100, 0], [-120, 30]], v = view(people, new Room(2, 2)), later = (yaw) => { for (let i = 0; i < 30; i++) v.picture(yaw); return v.shown(); };
  assert.deepEqual(later(), [0, 1], 'the nearest ones, not counting the two behind');
  people[2] = [300, 0];
  assert.deepEqual(later(), [0, 1, 2], 'one comes nearer: there, and nobody vanished');
  later(Math.PI);
  assert.deepEqual(later(), [0, 2], 'after looking elsewhere, the nearest again');
});

test('a slow phone never draws everybody', () => {
  const people = Array.from({ length: 30 }, (_, i) => [900 + i, 0]), v = view(people, new Room(2, 2));
  for (let n = 29; n >= 0; n--) { // one after the other, each nearer than those before
    people[n] = [300 + n, 0];
    for (let i = 0; i < 15; i++) v.picture();
    assert.ok(v.shown().length <= 8, `${v.shown().length} at once`);
  }
  assert.ok(v.shown().includes(0) && v.shown().includes(1), 'the nearest ones among them');
});

test('lighter bodies with the distance, that move less often', () => {
  const people = [[200, 0], [600, 0], [1500, 0]], v = view(people, new Room(9, 9)), levels = () => [...v.all.values()].map((p) => p.body.level);
  for (let i = 0; i < 40; i++) v.picture();
  assert.deepEqual(levels(), [0, 1, 2]);
  const moved = [...v.all.values()].map((p) => p.body.moved);
  assert.ok(moved[0] === 40 && Math.abs(moved[1] - 20) < 2 && Math.abs(moved[2] - 10) < 2, moved.join());
  people[1] = [385, 0];
  for (let i = 0; i < 40; i++) v.picture();
  assert.equal(levels()[1], 1, 'not back and forth at the limit');
  people[1] = [340, 0];
  for (let i = 0; i < 40; i++) v.picture();
  assert.equal(levels()[1], 0);
  const crowd = view(Array.from({ length: 14 }, (_, i) => [150 + 10 * i, 0]), new Room(20, 20)), whole = () => [...crowd.all.values()].filter((p) => p.level === 0).length;
  crowd.picture();
  assert.equal(whole(), 5, 'in a crowd, the whole body for the nearest ones only');
  const computer = view([[600, 0], [900, 0]], new Room(9, 9), false);
  computer.picture();
  assert.deepEqual([...computer.all.values()].map((p) => p.body.level), [0, 1], 'later on a computer');
});
