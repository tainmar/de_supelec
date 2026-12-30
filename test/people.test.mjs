// What the browser needs to draw the people of the campus. What they do is up to the server: crates/server/tests/campus.rs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ACTS, LOOKS } from '../shared/campus.js';
import { readClips } from '../tools/characters/fold.mjs';

const assets = new URL('../client/assets/', import.meta.url);

test('each act has its clip', () => {
  const clips = new Set(['moves.glb', 'gestures.glb'].flatMap((f) => readClips(new URL('models/players/' + f, assets)).map((c) => c.name)));
  for (const a of ACTS) assert.ok(clips.has(a), a);
});

test('every character one can choose has its files', () => {
  for (const [name] of LOOKS) for (const file of [`models/players/${name}.glb`, `models/players/${name}.webp`, `models/players/${name}_n.webp`, 'looks.webp']) assert.ok(fs.existsSync(new URL(file, assets)), file);
});
