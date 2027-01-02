// What the page asks for later goes through late() of client/page.js: a module that the browser once failed to fetch would otherwise
// stay failed until the page is reloaded (the when-needed and match scenarios of npm run check cut the network to see it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { imports, late } from '../client/page.js';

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

test('late(): a cut leaves nothing behind, each file is asked for once at a time, and what the page has is never asked for', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'late-')), at = (name) => pathToFileURL(path.join(dir, name)).href, here = pathToFileURL(dir + path.sep).href;
  const write = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  write('had.js', 'export const had = 1;\n');
  write('leaf.js', "import { had } from './had.js';\nexport const leaf = had + 1;\n");
  write('a.js', "import { leaf } from './leaf.js';\nexport const a = leaf;\n");
  write('b.js', "import {\n  leaf,\n} from './leaf.js';\nexport { a } from './a.js';\nexport const b = leaf + 1;\n");
  const asked = [], cut = new Set([at('leaf.js')]), busy = new Set(), { performance, fetch } = globalThis, preloaded = [];
  globalThis.document = { // the page, for the files to check all at once before the import
    querySelector: (q) => preloaded.find((href) => q.includes(`"${href}"`)) ?? null,
    createElement: () => ({}),
    head: { append: (link) => { assert.equal(link.rel, 'modulepreload'); preloaded.push(link.href); } },
  };
  t.after(() => { Object.defineProperty(globalThis, 'performance', { value: performance, configurable: true, writable: true }); globalThis.fetch = fetch; delete globalThis.document; });
  // what the page loaded on arrival
  Object.defineProperty(globalThis, 'performance', { value: { getEntriesByType: () => [{ name: at('had.js'), decodedBodySize: 24 }] }, configurable: true, writable: true });
  globalThis.fetch = async (href) => {
    asked.push(path.basename(new URL(href).pathname));
    if (cut.has(href)) throw new TypeError('Failed to fetch');
    if (busy.has(href)) return { ok: false, status: 503, text: async () => 'busy' };
    return { ok: true, text: async () => fs.readFileSync(new URL(href), 'utf8') };
  };
  const both = () => Promise.all([late('./a.js', here), late('./b.js', here)]);

  await assert.rejects(both(), /Failed to fetch/, 'cut off on the way');
  assert.deepEqual(asked.sort(), ['a.js', 'b.js', 'leaf.js'], 'each file once for both, and never the one the page has');

  cut.clear(); asked.length = 0;
  const [{ a }, { b }] = await both();
  assert.deepEqual([a, b], [2, 3]);
  assert.deepEqual(asked, ['leaf.js'], 'the next try asks again for what did not come, and only that');
  assert.deepEqual(preloaded.map((href) => path.basename(href)).sort(), ['a.js', 'b.js', 'leaf.js'], 'all checked at once, once each');

  write('c.js', "import { leaf } from './leaf.js';\nexport const c = leaf + 2;\n");
  busy.add(at('c.js')); asked.length = 0;
  await assert.rejects(late('./c.js', here), /c\.js: 503/, 'the server answers badly');
  busy.clear();
  assert.equal((await late('./c.js', here)).c, 4, 'the next try asks again');
  assert.deepEqual(asked, ['c.js', 'c.js']);

  asked.length = 0;
  assert.equal((await late('./b.js', here)).a, 2);
  assert.deepEqual(asked, [], 'what came with a late import that went well is not asked for again');
});
