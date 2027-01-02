// What the page asks for later goes through late() of client/page.js: a module that the browser once failed to fetch would otherwise
// stay failed until the page is reloaded (the when-needed and match scenarios of npm run check cut the network to see it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { imports } from '../client/page.js';

const root = new URL('../client/', import.meta.url).pathname;
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []);
const all = files(root);

test('the addresses that a module imports are all read, over one line or several, and only those', () => {
  const text = [
    "import * as THREE from '/vendor/three.module.js';",
    'import {',
    '  a,',
    '  b,',
    "} from './a.js';",
    "export { c } from '../c.js';",
    "export * from \"./d.js\";",
    "import './e.js';",
    "// import { f } from './f.js';",
    "const g = 'from './g.js'';",
    "import { h } from 'three';",
    "export const i = 1; const j = await import('./j.js');",
  ].join('\n');
  assert.deepEqual(imports(text), ['/vendor/three.module.js', './a.js', '../c.js', './d.js', './e.js']);
});

test('in every file of the page, each import is read', () => {
  for (const file of all) {
    const text = fs.readFileSync(file, 'utf8');
    // every line that ends an import: `… from '…'` and `import '…'`, at the start of a line or after the closing brace, and
    // before a comment perhaps
    const ends = text.split('\n').filter((l) => /^(?:(?:import|export)\s.*|\})\s*from\s*['"][^'"]+['"];?\s*(?:\/\/.*)?$|^import\s*['"][^'"]+['"];?\s*(?:\/\/.*)?$/.test(l)).length;
    const bare = (text.match(/^(?:(?:import|export)\s.*|\})\s*from\s*['"][^./][^'"]*['"]/gm) ?? []).length;
    assert.equal(imports(text).length, ends - bare, path.relative(root, file));
  }
});

test('no late import of the page bypasses late(): a cut on the way would leave it failed until the page is reloaded', () => {
  // the mini-games come once, with the page, and nothing asks for them again: late() would only ask for their files twice
  const once = ['page.js', path.join('games', 'index.js')];
  const bypass = all.filter((f) => !once.includes(path.relative(root, f))).flatMap((file) => fs.readFileSync(file, 'utf8').split('\n')
    .map((l, i) => [l.replace(/\/\/.*$/, ''), i + 1]).filter(([l]) => /(?<![\w.$])import\s*\(/.test(l)).map(([, n]) => `${path.relative(root, file)}:${n}`));
  assert.deepEqual(bypass, []);
});
