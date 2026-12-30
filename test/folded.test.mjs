// The bodies travel folded: what comes out of them is a body, the one that was folded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { unfold, unfoldClips } from '../client/render/folded.js';
import { fold, foldClips, parts, read } from '../tools/characters/fold.mjs';

const DIR = new URL('../client/assets/models/players/', import.meta.url), names = fs.readdirSync(DIR).filter((f) => f.endsWith('.glb') && !/^(moves|gestures)/.test(f));
const buffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);

test('every body is folded, and whole once unfolded', () => {
  for (const name of names) {
    const file = fs.readFileSync(new URL(name, DIR));
    assert.ok(JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12))).extras.folded, `${name} was built again: run tools/characters/fold.mjs`);
    assert.ok(gzipSync(file).length < 115000, `${name}: ${gzipSync(file).length} bytes to download`);
    const { json, part, position, normal, corners, bytes } = parts(read(new URL(name, DIR))), { count, min, max } = json.accessors[part.attributes.POSITION];
    assert.equal(json.extras.folded, undefined);
    assert.equal(corners.reduce((a, b) => Math.max(a, b)), count - 1, 'each corner is in a triangle');
    const box = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
    for (let i = 0; i < count; i++) {
      for (const k of [0, 1, 2]) box[k] = [Math.min(box[k][0], position.get(i, k)), Math.max(box[k][1], position.get(i, k))];
      assert.ok(Math.abs(Math.hypot(normal.get(i, 0), normal.get(i, 1), normal.get(i, 2)) - 127) < 2, name);
    }
    box.forEach(([a, b], k) => assert.ok(Math.abs(a - min[k]) < 0.01 && Math.abs(b - max[k]) < 0.01, name));
    const weights = new Uint8Array(bytes(json.accessors[part.attributes.WEIGHTS_0].bufferView));
    for (let i = 0; i < count; i++) assert.equal(weights.subarray(i * 4, i * 4 + 4).reduce((a, b) => a + b), 255, name);
  }
});

// Whatever number the corners have: what each triangle is made of.
function triangles({ json, part, bytes, position, normal, uv, corners, lighter }) {
  const [J, W] = ['JOINTS_0', 'WEIGHTS_0'].map((k) => new Uint8Array(bytes(json.accessors[part.attributes[k]].bufferView)));
  const corner = (v) => [...[0, 1, 2].map((k) => Math.round(position.get(v, k) * 20)), ...[0, 1, 2].map((k) => normal.get(v, k)), uv.get(v, 0), uv.get(v, 1), ...J.subarray(v * 4, v * 4 + 4), ...W.subarray(v * 4, v * 4 + 4)].join();
  const all = (list) => Array.from({ length: list.length / 3 }, (_, t) => [0, 1, 2].map((k) => corner(list[t * 3 + k])).join(' ')).sort();
  return [corners, ...(lighter?.levels ?? []).map(([start, count]) => lighter.list.subarray(start, start + count))].map(all);
}

test('folding again what was unfolded changes nothing: triangles, clothes, bones', () => {
  for (const name of ['eleve1.glb', 'police1.glb']) { // an even number of corners, an odd one
    const once = read(new URL(name, DIR));
    assert.deepEqual(triangles(parts(unfold(buffer(fold(once))))), triangles(parts(once)), name);
    assert.equal(unfold(once), once, 'what is not folded stays as it is');
  }
});

test('movements come back with their keys, and one between two pictures is refused', () => {
  const file = fs.readFileSync(new URL('moves.glb', DIR)), turn = (a) => [0, 0, Math.sin(a), Math.cos(a)];
  const clip = { name: 'a', duration: 2, tracks: [{ name: 'Bip01.quaternion', times: [0, 0.25, 2], values: [...turn(0), ...turn(-1), ...turn(1.5)] }, { name: 'Bip01.position', times: [0, 2], values: [1, 2.5, 3, 4, 5, 6] }, { name: 'Bip01_Head.quaternion', times: [0], values: turn(0.3) }] };
  const [back] = unfoldClips(buffer(foldClips(file, [clip], () => 12)));
  assert.deepEqual([back.name, back.duration], ['a', 2]);
  back.tracks.forEach((t, i) => {
    const was = clip.tracks[i];
    assert.equal(t.name, was.name);
    for (const what of ['times', 'values']) { assert.equal(t[what].length, was[what].length); t[what].forEach((x, k) => assert.ok(Math.abs(x - was[what][k]) < 1e-4)); }
  });
  assert.throws(() => foldClips(file, [{ ...clip, tracks: [{ name: 'Bip01.quaternion', times: [0, 0.3], values: [...turn(0), ...turn(1)] }] }], () => 12), /between two pictures/);
});
