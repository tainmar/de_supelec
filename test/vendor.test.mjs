// three.js is copied into the repository, so that the server needs nothing from npm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { vendored } from '../tools/vendor-three.mjs';

test('vendor/ is up to date with the version of three in package.json', () => {
  for (const [file, text] of Object.entries(vendored())) assert.ok(fs.readFileSync(new URL('../vendor/' + file, import.meta.url), 'utf8') === text, file + ' differs: run node tools/vendor-three.mjs');
});
