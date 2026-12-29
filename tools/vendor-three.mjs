// Copies the parts of three.js the browser loads into vendor/, so that the server has nothing to install.
//   node tools/vendor-three.mjs
// Run it after changing the version of three in package.json, or using another add-on: test/vendor.test.mjs checks it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE = path.join(ROOT, 'node_modules/three');

const jsFiles = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => path.join(dir, f));

// What vendor/ should hold: name -> content. Add-ons import three by its bare name, which browsers do not know.
export function vendored() {
  const files = { 'LICENSE-three': 'LICENSE', 'three.module.js': 'build/three.module.min.js' };
  const out = Object.fromEntries(Object.entries(files).map(([to, from]) => [to, fs.readFileSync(path.join(THREE, from), 'utf8')]));
  const add = (name) => {
    if (out[`jsm/${name}`]) return;
    const text = fs.readFileSync(path.join(THREE, 'examples/jsm', name), 'utf8');
    out[`jsm/${name}`] = text.replace(/from\s*(['"])three\1/g, "from '/vendor/three.module.js'");
    for (const [, to] of text.matchAll(/from\s*['"](\.[^'"]+)['"]/g)) add(path.posix.join(path.posix.dirname(name), to));
  };
  for (const file of jsFiles(path.join(ROOT, 'client'))) {
    for (const [, name] of fs.readFileSync(file, 'utf8').matchAll(/['"]\/vendor\/jsm\/([^'"]+)['"]/g)) add(name);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.rmSync(path.join(ROOT, 'vendor'), { recursive: true, force: true });
  for (const [name, text] of Object.entries(vendored())) {
    const to = path.join(ROOT, 'vendor', name);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
  }
}
