// How people sit: each does something that goes with what is on the table, and not what those around do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { readClips } from '../tools/characters/fold.mjs';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // of the browser
const { Tables, Sitter, Lounger, GROUND, SEATED, ONCE, SHARED } = await import('../client/seated.js');
const { CATALOG, drawObject, whatIsOn } = await import('../client/objects/index.js');
const { Mesher } = await import('../client/objects/shape.js');
const { parseMap } = await import('../shared/mapdata.js');
const { MAPS } = await import('../shared/maps.js');

const map = parseMap(fs.readFileSync(new URL(`../maps/${MAPS.campus.file}.dsm`, import.meta.url)));
const { places } = JSON.parse(fs.readFileSync(new URL('../maps/campus.paths.json', import.meta.url)));
const tables = new Tables(map.entities);
const seats = (name) => places.find((p) => p.name === name).seats.map((way) => way.at(-1));
const amphis = places.filter((p) => p.name.startsWith('Amphi') && p.seats).map((p) => p.name);
const crowd = (name) => seats(name).map(([x, y, z, yaw], i) => new Sitter(100 + i, [x, y, z], yaw, tables));
const plain = (name) => name.replace('~', '');

const gestures = new URL('../client/assets/models/players/gestures.glb', import.meta.url), clips = new Map(readClips(gestures).map((c) => [c.name, c]));

test('every way to sit has its clip', () => {
  for (const name of [...SEATED, ...GROUND, ...ONCE]) assert.ok(clips.has(name), `${name}: run tools/characters/build.mjs ... gestures`);
});

test('what lies on a table is known without modelling it, and is where the picture has it', () => {
  const real = (kind, look, seed, coarse) => { // the same, by the way of the picture
    const notes = [], note = Mesher.prototype.note;
    Mesher.prototype.note = (...n) => { notes.push(n); };
    try { drawObject(kind, look, seed, coarse); } finally { Mesher.prototype.note = note; }
    return notes;
  };
  let laptops = 0, trays = 0;
  for (const [kind, card] of Object.entries(CATALOG)) if (card.top) for (const look of card.looks) for (let seed = 0; seed < 7; seed++) {
    const notes = whatIsOn(kind, look, seed);
    for (const coarse of [0, 1, 2]) assert.deepEqual(notes, real(kind, look, seed, coarse), `${kind} ${look} ${seed}, on every quality`);
    laptops += notes.filter(([what]) => what === 'laptop').length; trays += notes.filter(([what]) => what === 'tray').length;
  }
  assert.ok(laptops > 5 && trays > 20, `${laptops} laptops, ${trays} trays`);
});

test('those of the lecture theatres, the classrooms and the restaurant have a table under the hands', () => {
  for (const [name, share] of [...amphis.map((n) => [n, 0.7]), ['Restaurant U', 0.95], ['Bibliothèque', 0.7], ['Salles de TD', 0.5]]) { // some chairs are pushed far back
    const all = seats(name).map(([x, y, z, yaw]) => tables.seat([x, y, z], yaw));
    assert.ok(all.filter((s) => s.reach).length >= all.length * share, `${name}: ${all.filter((s) => s.reach).length} of ${all.length}`);
    for (const s of all) assert.ok(s.shift >= -9 && s.shift <= 8 && Math.abs(s.turn) < 40, JSON.stringify(s));
  }
});

test('in a full lecture theatre two neighbours only do the same when they work, and it changes during the hour', () => {
  for (const name of amphis) {
    const all = crowd(name), seen = new Set(), often = new Map();
    for (let now = 0; now < 600; now += 2) {
      const doing = all.map((s) => s.pose(now, all, () => 6));
      for (const [i, s] of all.entries()) {
        seen.add(`${i} ${plain(s.doing)}`); often.set(plain(s.doing), (often.get(plain(s.doing)) ?? 0) + 1);
        for (const o of all) if (o !== s && Math.hypot(o.pos[0] - s.pos[0], o.pos[1] - s.pos[1]) < 62 && plain(s.doing) !== 'aside' && !SHARED.has(plain(s.doing))) assert.notEqual(plain(o.doing), plain(s.doing), `${name}, at ${now} s`);
      }
      assert.ok(new Set(doing.map(plain)).size >= 7, `${name}, at ${now} s: ${doing}`);
      assert.ok(doing.filter((d) => plain(d) === 'doze').length <= 4, 'they do not all sleep');
    }
    assert.ok(seen.size > all.length * 4, 'each does several things in ten minutes');
    assert.ok([...often.values()].every((n) => n < 0.4 * 300 * all.length), 'nothing is done by nearly everybody');
  }
});

test('one types in front of a computer, eats in front of a tray, and writes on paper', () => {
  for (const [name, needs] of [['Restaurant U', { eat: 'tray' }], ...amphis.map((n) => [n, { type: 'laptop', write: 'paper' }])]) {
    const all = crowd(name), done = new Set();
    for (let now = 0; now < 900; now += 3) for (const s of all) {
      s.pose(now, all, () => 6);
      const need = needs[plain(s.doing)];
      if (need) { assert.equal(s.seat.on, need); done.add(plain(s.doing)); }
      if (!s.seat.reach) assert.ok(!['write', 'type', 'eat', 'read', 'doze', 'lean', 'aside'].includes(plain(s.doing)), `${s.doing} without a table`);
    }
    for (const d of Object.keys(needs)) assert.ok(done.has(d), `${name}: nobody does ${d}`);
  }
});

test('two who talk are turned towards each other', () => {
  let pairs = 0, alone = 0;
  for (const name of amphis) {
    const all = crowd(name);
    for (let now = 0; now < 900; now += 1) for (const s of all) {
      const before = s.doing;
      s.pose(now, all, () => 6);
      if (plain(s.doing) !== 'aside' || s.doing === before) continue;
      const side = s.doing.endsWith('~') ? -1 : 1, there = all.filter((o) => s.beside(o) === side);
      if (there.length) pairs++; else alone++;
    }
  }
  assert.ok(pairs > 20, `${pairs} pairs`);
  assert.equal(alone, 0, 'nobody talks to an empty chair');
});

test('at a desk the hands lie on it: neither under, nor above', async () => {
  const THREE = await import('../vendor/three.module.js'), { mirrored } = await import('../client/render/players.js');
  const file = fs.readFileSync(gestures), json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  const body = () => { const all = json.nodes.map((n) => { const o = new THREE.Object3D(); o.name = n.name; if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); return o; }); json.nodes.forEach((n, i) => n.children?.forEach((c) => all[i].add(all[c]))); return all.find((o) => !o.parent && o.getObjectByName('Bip01')); };
  for (const name of ['write', 'type', 'read', 'eat', 'rest', 'aside', 'doze']) {
    const clip = new THREE.AnimationClip(name, -1, clips.get(name).tracks.map((t) => new (t.place ? THREE.VectorKeyframeTrack : THREE.QuaternionKeyframeTrack)(t.name, t.times, t.values)));
    const hands = [clip, mirrored(clip)].map((c) => {
      const root = body(), mixer = new THREE.AnimationMixer(root), out = [];
      mixer.clipAction(c).play();
      for (let t = 0; t < c.duration; t += 0.25) { mixer.setTime(t); root.updateMatrixWorld(true); out.push(['L', 'R'].map((s) => root.getObjectByName(`Bip01_${s}_Hand`).getWorldPosition(new THREE.Vector3()))); }
      return out;
    });
    for (const k of [0, 1]) { // the wrist: a hand is three or four centimetres thick. It may go up, to the mouth or to underline what one says
      const heights = hands[0].map((h) => h[k].y).sort((a, b) => a - b), usual = heights[heights.length >> 1];
      assert.ok(heights[0] > 75.5 && usual < 84, `${name}: a hand ${heights[0].toFixed(1)} to ${usual.toFixed(1)} cm high, the table is at 73.7`);
    }
    // on the other side, the other hand does the same
    hands[0].forEach(([l, r], i) => { const [ml, mr] = hands[1][i]; for (const [p, q] of [[l, mr], [r, ml]]) assert.ok(Math.hypot(p.x + q.x, p.y - q.y, p.z - q.z) < 3, `${name}~ at ${i / 4} s`); });
  }
});

test('on the grass, three in a ring have room for their legs, and sit up to speak', () => {
  const often = new Map(), long = (name) => ['hands', 'lies'].includes(plain(name));
  let changes = 0;
  for (let ring = 0; ring < 60; ring++) {
    const all = [0, 150, 255].map((a, i) => new Lounger(ring * 3 + i, [Math.cos(a * Math.PI / 180) * 38, Math.sin(a * Math.PI / 180) * 38, 60])), was = [];
    for (let now = 0; now < 600; now += 2) {
      const speaks = Math.floor(now / 7) % 4; // nobody, now and then
      all.forEach((one, i) => {
        const does = one.pose(now, all, i === speaks);
        if (i === speaks) assert.equal(plain(does), 'tells');
        else { often.set(plain(does), (often.get(plain(does)) ?? 0) + 1); if (was[i] && was[i] !== does) changes++; was[i] = does; }
      });
      assert.ok(all.filter((one) => long(one.doing)).length < 2, all.map((one) => one.doing).join(' '));
    }
  }
  const total = [...often.values()].reduce((a, b) => a + b);
  for (const name of GROUND) if (!['tells', 'squat'].includes(name)) assert.ok(often.get(name) > total * 0.03, `${name}: ${often.get(name)} of ${total}`);
  assert.ok(changes > 60 * 3 * 4, `they stay as they are: ${changes} changes`);
});

test('one sits down in the grass before one lies there, and sits up before one stands', () => {
  let low = 0;
  for (let id = 0; id < 400; id++) {
    const one = new Lounger(id, [id * 200, 0, 60], true), then = [0, 0.3, 0.6, 1].map((now) => plain(one.pose(now, [one], false)));
    assert.deepEqual(then.slice(0, 2), ['squat', 'squat']);
    assert.ok(['ground', 'round'].includes(then[2]) && then[3] === then[2], then.join(' '));
    for (let now = 2; now < 200; now += 5) {
      const does = plain(one.pose(now, [one], false)), up = one.rises().map(([name]) => plain(name));
      assert.deepEqual(up, ['hands', 'lies'].includes(does) ? ['ground', 'squat'] : ['squat'], `from ${does}`);
      low += up.length > 1;
    }
  }
  assert.ok(low > 1000, 'they lie down all the same');
  assert.ok(new Set(Array.from({ length: 200 }, (_, id) => plain(new Lounger(id, [0, 0, 60]).pose(0, [], false)))).has('lies'), 'those who were there before are as they are');
});
