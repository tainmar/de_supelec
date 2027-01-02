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

test('each body of the campus has its lighter ones, made from it', () => {
  const bodies = fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !/^(moves|gestures|police)/.test(f));
  assert.ok(bodies.length >= 34);
  for (const file of bodies) {
    const { json: { meshes, accessors, bufferViews, extras }, data } = model(file), [part] = meshes[0].primitives, vertices = accessors[part.attributes.POSITION].count, whole = accessors[part.indices].count / 3;
    assert.ok(extras?.lighter, file + ' was built again: run tools/characters/lighter.mjs');
    const { view, levels } = extras.lighter, { byteOffset: from = 0, byteLength } = bufferViews[view], list = (start, count) => Array.from({ length: count }, (_, i) => data.readUInt16LE(from + (start + i) * 2));
    assert.equal(levels.length, 3);
    let before = whole;
    levels.forEach(([start, count], i) => {
      assert.ok(count % 3 === 0 && count / 3 <= [5200, 2500, 600][i] && count / 3 < before, `${file}: ${count / 3} triangles`);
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
function view(people, room, phone = true, act = 'stand', model = () => 'eleve1') {
  const labels = { set() {} }, scene = new THREE.Scene(), v = new PeopleView(scene, labels, { room, far: 2600, phone });
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 9000), world = { traceLine: () => ({ fraction: 1 }) };
  v.setRoster(people.map((_, i) => [i, model(i), 'Élève']));
  // bodies without a mesh: only what is asked of them
  for (const p of v.all.values()) p.body = { root: new THREE.Object3D(), level: 0, moved: 0, do() {}, settle() {}, lasts: () => 1, look(yaw) { this.gaze = yaw; }, update() { this.moved++; }, detail(l) { this.level = l; } };
  let time = 0;
  return {
    all: v.all, camera, view: v,
    shown: () => [...v.all.values()].filter((p) => p.shown).map((p) => p.id),
    picture(yaw = 0) {
      time += 1000 / 60;
      v.news(time, people.map(([x, y], i) => [i, x, y, 0, 0, ACTS.indexOf(act), 0]));
      camera.position.set(0, 64, 0);
      camera.lookAt(Math.cos(yaw), 64, -Math.sin(yaw));
      camera.updateMatrixWorld();
      v.update(time, 1 / 60, camera, world, null, this.me);
    },
  };
}

test('whoever comes into sight has a pose in the first picture, however far they are', () => {
  const v = view([[200, 0], [700, 40], [900, -80], [1200, 30], [1500, 60], [1900, -90]], new Room(9, 24));
  v.picture();
  assert.deepEqual([...v.all.values()].filter((p) => p.shown && !p.body.moved).map((p) => p.id), [], 'seen with their arms out');
  const before = [...v.all.values()].map((p) => p.body.moved);
  for (let i = 0; i < 12; i++) v.picture();
  assert.ok(v.all.get(5).body.moved - before[5] <= 4, 'then the far ones move in one picture out of four, as before');
});

test('those behind take nobody’s place, and whoever is in sight stays there when nearer ones arrive', () => {
  const people = [[600, 0], [700, 60], [800, 90], [-100, 0], [-120, 30]], v = view(people, new Room(2, 2)), later = (yaw) => { for (let i = 0; i < 30; i++) v.picture(yaw); return v.shown(); };
  assert.deepEqual(later(), [0, 1], 'the nearest ones, not counting the two behind');
  people[2] = [300, 0];
  assert.deepEqual(later(), [0, 1, 2], 'one comes nearer: there, and nobody vanished');
  later(Math.PI);
  assert.deepEqual(later(), [0, 2], 'after looking elsewhere, the nearest again');
});

test('nobody vanishes under one’s eyes when the pictures become slow', () => {
  const people = Array.from({ length: 24 }, (_, i) => [300 + 20 * i, 0]), room = new Room(9, 24), v = view(people, room);
  room.now = 24;
  v.picture();
  assert.equal(v.shown().length, 24);
  room.picture = () => { room.now = room.least; };
  for (let i = 0; i < 200; i++) { v.picture(); assert.equal(v.shown().length, 24); }
  const moved = () => [...v.all.values()].map((p) => p.body.moved), before = moved();
  for (let i = 0; i < 40; i++) v.picture();
  assert.deepEqual(moved().map((n, i) => n - before[i]).slice(9), Array(15).fill(10), 'but they cost less');
  for (let i = 0; i < 30; i++) v.picture(Math.PI);
  for (let i = 0; i < 30; i++) v.picture();
  assert.equal(v.shown().length, 9, 'fewer once one has looked elsewhere');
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
  const people = [[150, 0], [300, 0], [600, 0], [1500, 0]], v = view(people, new Room(9, 9)), levels = () => [...v.all.values()].map((p) => p.body.level);
  for (let i = 0; i < 40; i++) v.picture();
  assert.deepEqual(levels(), [0, 1, 2, 3]);
  const moved = [...v.all.values()].map((p) => p.body.moved);
  assert.ok(moved[0] === 40 && moved[1] === 40 && Math.abs(moved[2] - 20) < 2 && Math.abs(moved[3] - 10) < 2, moved.join());
  people[2] = [385, 0];
  for (let i = 0; i < 40; i++) v.picture();
  assert.equal(levels()[2], 2, 'not back and forth at the limit');
  people[2] = [340, 0];
  for (let i = 0; i < 40; i++) v.picture();
  assert.equal(levels()[2], 1);
  // side by side, a few steps away
  const count = (v, level) => [...v.all.values()].filter((p) => p.shown && p.level === level).length, row = (n) => Array.from({ length: n }, (_, i) => [150 + i, 0]);
  const crowd = view(row(30), new Room(24, 24));
  crowd.picture();
  assert.deepEqual([0, 1, 2, 3].map((l) => count(crowd, l)), [2, 8, 14, 0], 'in a crowd, the whole body and the whole head for the nearest ones');
  const computer = view(row(20), new Room(24, 24), false);
  computer.picture();
  assert.equal(count(computer, 0), 20, 'a computer has time for them all');
  const far = view([[600, 0], [900, 0]], new Room(9, 9), false);
  far.picture();
  assert.deepEqual([...far.all.values()].map((p) => p.body.level), [1, 2], 'later on a computer');
});

test('each knows how many have the same body before them, and the regulars keep their clothes however many passers-by there are', () => {
  const roster = (passers) => {
    const v = new PeopleView(new THREE.Scene(), { set() {} }, { room: new Room(9, 9), far: 2600 });
    v.setRoster([...Array.from({ length: passers }, (_, i) => [i + 1, ['eleve1', 'eleve2'][i % 2], 'Élève']), [passers + 1, 'eleve1', 'Alix', 'au bar'], [passers + 2, 'prof1', 'Dominique', 'au labo']]);
    return [...v.all.values()];
  };
  assert.deepEqual(roster(5).slice(0, 5).map((p) => [p.model, p.copy]), [['eleve1', 0], ['eleve2', 0], ['eleve1', 1], ['eleve2', 1], ['eleve1', 2]]);
  for (const passers of [46, 100]) assert.deepEqual(roster(passers).slice(-2).map((p) => [p.name, p.number, p.copy]), [['Alix', 47, undefined], ['Dominique', 48, undefined]]);
});

test('somebody seated turns the head to the player they speak to, wherever the camera is', () => {
  const v = view([[200, 0]], new Room(9, 9), true, 'sit'), [p] = v.all.values(); // they look east
  v.view.furnish([]);
  v.me = [200, 60, 36]; // on their left; the camera is 200 units behind
  v.picture();
  assert.equal(p.body.gaze, undefined, 'nobody has said anything');
  p.speaks = performance.now() + 5000;
  v.picture();
  assert.ok(Math.abs(p.body.gaze - Math.PI / 2) < 0.2, `${p.body.gaze}`);
  v.me = [200, 600, 36];
  v.picture();
  assert.equal(p.body.gaze, null, 'too far away to be spoken to');
});

test('while the campus is coming, the network only brings the bodies of the nearest people, and whoever has one of these comes too', () => {
  const row = Array.from({ length: 12 }, (_, i) => [300 + 20 * i, 0]), people = [...row, [-100, 0]]; // the last one behind the player, and nearer than anybody
  const v = view(people, new Room(3, 24), true, 'stand', (i) => (i < 12 ? 'eleve' + (i % 6) : 'prof1')), all = [...v.all.values()];
  for (const p of all) p.body = null;
  v.view.building = true;
  const some = (seconds) => { for (let i = 0; i < seconds * 60; i++) v.picture(); return [...v.view.first].sort(); };
  assert.deepEqual(some(10), ['eleve0', 'eleve1', 'eleve2'], 'three bodies for the three nearest, nobody else is asked for');
  // their bodies have come: the seventh, eighth and ninth have the same
  for (const p of all) if (v.view.first.has(p.model)) p.body = { root: new THREE.Object3D(), level: 0, do() {}, settle() {}, lasts: () => 1, look() {}, update() {}, detail(l) { this.level = l; } };
  some(1);
  assert.deepEqual(v.shown(), [0, 1, 2, 6, 7, 8]);
  v.view.building = false;
  v.picture();
  assert.equal(v.view.arrival, 0, 'everybody else, once the campus is there');
  v.view.building = true;
  v.picture();
  assert.equal(v.view.arrival, 0, 'one arrives only once');
  const stuck = view(row, new Room(3, 24));
  stuck.view.building = true;
  for (let i = 0; i < 21 * 60; i++) stuck.picture();
  assert.equal(stuck.view.arrival, 0, 'something never comes');
});

test('between two rows, one looks at the board and can still speak to whoever sits at one’s side', () => {
  const near = (act, [x, y], beside) => { const v = view([[x, y]], new Room(9, 9), true, act); for (let i = 0; i < 20; i++) v.picture(); return v.view.nearest([0, 0, 36], 0, 0, { beside })?.id ?? null; };
  assert.equal(near('sit', [5, 70], true), 0);
  assert.equal(near('sit', [5, 70], false), null, 'elsewhere one faces them');
  assert.equal(near('idle', [5, 70], true), null, 'nor somebody who passes');
  assert.equal(near('sit', [-70, 20], true), null, 'nor somebody behind');
});

test('whoever is sent to somebody is offered a word with nobody else', () => {
  const v = view([[50, 0], [85, 0]], new Room(9, 9), true, 'idle');
  for (let i = 0; i < 20; i++) v.picture();
  const near = (only) => v.view.nearest([0, 0, 36], 0, 0, { only })?.id ?? null;
  assert.equal(near(null), 0, 'the closest one');
  assert.equal(near(1), 1, 'that one, behind somebody who passes');
  assert.equal(near(7), null, 'still far: nobody');
});

test('one speaks over a counter, never through a wall', () => {
  const near = (high) => {
    const v = view([[70, 0]], new Room(9, 9), true, 'idle');
    for (let i = 0; i < 20; i++) v.picture();
    // something that high, half-way
    v.view.world = { traceLine: (a, b) => ({ fraction: a[2] + (b[2] - a[2]) / 2 < high ? 0.5 : 1 }) };
    return v.view.nearest([0, 0, 36], 0, 0)?.id ?? null;
  };
  assert.equal(near(0), 0);
  assert.equal(near(44), 0, 'a counter');
  assert.equal(near(120), null, 'a wall');
});
