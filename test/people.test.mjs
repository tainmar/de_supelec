// What the browser needs to draw the people of the campus. What they do is up to the server: crates/server/tests/campus.rs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ACTS, LOOKS } from '../shared/campus.js';

const assets = new URL('../client/assets/', import.meta.url);

test('each act has its clip', () => {
  const clips = new Set(['moves.glb', 'gestures.glb'].flatMap((f) => { const b = fs.readFileSync(new URL('models/players/' + f, assets)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))).animations.map((a) => a.name); }));
  for (const a of ACTS) assert.ok(clips.has(a), a);
});

test('every character one can choose has its files', () => {
  for (const [name] of LOOKS) for (const file of [`models/players/${name}.glb`, `models/players/${name}.webp`, `models/players/${name}_n.webp`, `looks/${name}.webp`]) assert.ok(fs.existsSync(new URL(file, assets)), file);
});
