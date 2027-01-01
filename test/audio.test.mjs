// The footsteps are in one file: each must be whole in its own part of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { STEP } from '../client/audio.js';

test('the six footsteps are whole, each in its part of the file', () => {
  const file = fs.readFileSync(new URL('../client/assets/sfx/steps.wav', import.meta.url)), rate = file.readUInt32LE(24);
  const sound = new Int16Array(file.buffer.slice(file.byteOffset + 44, file.byteOffset + file.length)), part = Math.round(STEP * rate);
  assert.equal(sound.length, part * 6);
  for (let i = 0; i < 6; i++) {
    const one = sound.subarray(i * part, (i + 1) * part), loud = (from, to) => one.subarray(from, to).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(loud(0, part / 2) > 3000, `step ${i + 1} is heard`);
    assert.equal(loud(part - 200, part), 0, `step ${i + 1} ends before the next one starts`);
  }
});
