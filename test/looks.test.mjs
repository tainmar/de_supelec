// The clothes of the people of the campus: nobody meets the same person twice in a corridor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import SITE from '../places/index.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
const { outfit, build, softness, PLACES, COOK, placed, another } = await import('../client/render/looks.js');

const DIR = new URL('../client/assets/models/players/', import.meta.url), has = (f) => fs.existsSync(new URL(f, DIR));
const { columns, rows, people } = JSON.parse(fs.readFileSync(new URL('regions.json', DIR)));
// who the server puts on the campus
const source = fs.readFileSync(new URL('../crates/server/src/people.rs', import.meta.url), 'utf8');
const [students, teachers] = ['STUDENTS', 'TEACHERS'].map((n) => source.match(new RegExp(`const ${n}: [^=]*= \\[([^\\]]*)\\]`))[1].match(/\w+(?=")/g));
const written = (colours) => colours.map((c) => c?.getHexString() ?? '-').join();

test('everybody has their files, and a place in the sheet that says where their clothes are', () => {
  const everybody = [...students, ...teachers];
  assert.equal(new Set(everybody).size, everybody.length, 'each body once');
  assert.ok(students.length >= 22 && teachers.length >= 10);
  for (const name of everybody) {
    for (const end of ['.glb', '.webp', '.ktx2', '_n.webp']) assert.ok(has(name + end), name + end);
    assert.ok(people[name], `${name}: run tools/characters/regions.mjs`);
    const [cell, top, bottom] = people[name];
    assert.ok(cell < columns * rows && top > 0 && bottom > 0, name);
  }
  const cells = Object.values(people).map(([cell]) => cell);
  assert.equal(new Set(cells).size, cells.length, 'to each their own');
  assert.ok(has('regions.webp') && has('regions.ktx2'));
});

test('a hundred people, and no two of them the same', () => {
  const seen = new Map();
  for (let id = 1; id <= 100; id++) {
    const list = id % 7 ? students : teachers, name = list[id % list.length], who = `${name} ${written(outfit(id, name, people[name].slice(1)))}`;
    assert.ok(!seen.has(who), `${id} and ${seen.get(who)}: ${who}`);
    seen.set(who, id);
  }
});

test('two people with the same body never have the same top: from afar, it is all one sees of them', () => {
  const eye = (c) => [c.r, c.g, c.b].map(Math.sqrt), far = (a, b) => Math.hypot(...eye(a).map((v, i) => v - eye(b)[i]));
  for (const name of [...students, ...teachers]) {
    const was = people[name].slice(1), tops = Array.from({ length: 5 }, (_, copy) => outfit(50 + copy * 22, name, was, copy)[0]);
    assert.equal(tops[0], null, 'the first one wears what is in the picture');
    for (let i = 1; i < 5; i++) for (let j = 1; j < i; j++) assert.ok(far(tops[i], tops[j]) > 0.05, `${name}: ${tops[i].getHexString()} and ${tops[j].getHexString()}`);
  }
});

test('the same person is the same for everybody, and stays the size of a person', () => {
  for (let id = 1; id <= 200; id++) {
    const name = students[id % students.length], was = people[name].slice(1);
    assert.equal(written(outfit(id, name, was)), written(outfit(id, name, was)));
    const { tall, broad } = build(id);
    assert.ok(tall >= 0.94 && tall <= 1.06 && broad >= 0.94 && broad <= 1.07 && Math.abs(tall - broad) < 0.12, `${id}: ${tall} ${broad}`);
    assert.deepEqual(build(id), { tall, broad });
  }
});

test('black does not become white, it would show the grain of the picture; nobody has hair where there is none', () => {
  const light = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  for (let id = 1; id <= 300; id++) for (const was of [[0.015, 0.012, 0.01], [0.4, 0.1, 0.2], [0.1, 0.05, 0]]) {
    const now = outfit(id, 'eleve1', was);
    now.forEach((c, k) => assert.ok(!c || light(c) <= was[k] * 6 + 0.016, `${id}: ${c?.getHexString()} from ${was[k]}`));
    if (!was[2]) assert.equal(now[2], null);
  }
});

test('a cloth much lighter than the one of the picture does not show its shine as blots', () => {
  const grey = (v) => ({ r: v, g: v, b: v });
  assert.equal(softness(0.3, grey(0.05)), 1, 'darker: every fold');
  assert.equal(softness(0.1, grey(0.1)), 1);
  const lighter = [2, 4, 6].map((k) => softness(0.05, grey(0.05 * k)));
  assert.ok(lighter[0] < 1 && lighter[1] < lighter[0] && lighter[2] < lighter[1] && lighter[2] >= 0.4, `the lighter, the smoother: ${lighter}`);
  // a reflection three times lighter than the leather around it, on the lightest top that such a jacket may take
  assert.ok(3 ** lighter[2] < 1.8);
});

const hue = (c) => { const { h, s } = c.getHSL({}, 'srgb'); return [h * 360, s]; };

test('denim is blue, grey or black', () => {
  const was = people.etudiant2.slice(1);
  for (let id = 1; id <= 200; id++) for (const copy of [undefined, id % 8]) {
    const [top] = outfit(id, 'etudiant2', was, copy);
    if (!top) continue;
    const [h, s] = hue(top);
    assert.ok(s < 0.1 || (h > 200 && h < 235), `a jacket in #${top.getHexString()}`);
  }
});

test('hair is black, brown, blond or grey, never burgundy', () => {
  for (const name of [...students, ...teachers]) for (let id = 1; id <= 100; id++) {
    const hair = outfit(id, name, people[name].slice(1))[2];
    if (!hair) continue;
    const [h, s] = hue(hair);
    assert.ok(s < 0.1 || (h >= 24 && h < 45), `${name} ${id}: #${hair.getHexString()}, hue ${h.toFixed()}`);
  }
});

test('the parts of a picture that the sheet does not say well are parts of a picture', () => {
  for (const [name, places] of Object.entries(PLACES)) {
    assert.ok(has(name + '.webp') && places.length <= 4, name);
    for (const { at: [x0, y0, x1, y1], is } of places) assert.ok(x0 >= 0 && y0 >= 0 && x0 < x1 && y0 < y1 && x1 <= 1 && y1 <= 1 && is.length === 3, `${name}: ${[x0, y0, x1, y1]}`);
  }
});

test('boots and shoes are not dyed with the trousers, a ribbon and the bottom of a cardigan follow the top', () => {
  const nothing = { eleve16: [[0.1, 0.95], [0.57, 0.95], [0.33, 0.04], [0.33, 0.78]], eleve17: [[0.1, 0.95], [0.55, 0.95], [0.15, 0.12], [0.52, 0.12]], eleve19: [[0.12, 0.93], [0.55, 0.93]], prof9: [[0.14, 0.08], [0.52, 0.08]] };
  const top = { eleve15: [[0.38, 0.9], [0.27, 0.87], [0.22, 0.22], [0.45, 0.22], [0.22, 0.7]], prof9: [[0.33, 0.1], [0.28, 0.72], [0.42, 0.72]] };
  for (const [name, points] of Object.entries(nothing)) for (const [u, v] of points) assert.deepEqual(placed(name, u, v), [0, 0, 0], `${name} at ${u} ${v}`);
  for (const [name, points] of Object.entries(top)) for (const [u, v] of points) assert.deepEqual(placed(name, u, v), [1, 0, 0], `${name} at ${u} ${v}`);
  const shader = fs.readFileSync(new URL('../client/render/evening.js', import.meta.url), 'utf8');
  assert.match(shader, /greaterThan\(vMapUv, at\[i\]\.xy\)[^]*?lessThan\(vMapUv, at\[i\]\.zw\)[^]*?where = isAt\[i\]\.xyz/, 'the picture is drawn with them');
  // and the trousers keep what the sheet says
  for (const name of ['eleve15', 'eleve16', 'eleve17', 'prof9']) for (const u of [0.1, 0.56]) assert.equal(placed(name, u, 0.75), null, `${name}: trousers`);
});

test('a white T-shirt under a dark jacket stays white, the shine of leather and a white shirt do not', () => {
  assert.ok(another(0.7, people.etudiant2[1]) > 0.95, 'a T-shirt under denim');
  assert.ok(another(0.6, people.prof5[1]) > 0.95, 'a blouse under a cardigan');
  assert.ok(another(3 * 0.033, people.eleve16[1]) < 0.05, 'leather that shines');
  for (const name of ['eleve8', 'prof8', 'eleve5']) assert.equal(another(1, people[name][1]), 0, `${name}: the garment itself is light`);
  const shader = fs.readFileSync(new URL('../client/render/evening.js', import.meta.url), 'utf8');
  assert.match(shader, /where\.x \*= 1\.0 - smoothstep\(\$\{PALE\.times[^]*?smoothstep\(\$\{PALE\.light/, 'the picture is drawn with the same numbers');
});

test('no two of the three cooks are twins', () => {
  const cooks = [0, 1, 2].map((copy) => written(outfit(110 + copy, COOK.name, COOK.was, copy)));
  assert.equal(new Set(cooks).size, 3, cooks.join(' / '));
  assert.equal(cooks[0], '-,-,-', 'the first one as in the picture');
  for (const { id } of SITE) {
    const file = new URL(`../places/${id}/people.json`, import.meta.url), { cooks = 0 } = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
    assert.ok(cooks <= 3, `${id}: a fourth one needs her own`);
  }
});

test('whoever is always at the same place has a body, and a thing in hand that exists', () => {
  const made = fs.readFileSync(new URL('../client/objects/accessories.js', import.meta.url), 'utf8'), wrong = [];
  for (const { id } of SITE) {
    const file = new URL(`../places/${id}/characters.json`, import.meta.url);
    for (const { name, model, item, costume } of fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : []) {
      if (!fs.existsSync(new URL(`../client/assets/models/players/${model}.glb`, import.meta.url))) wrong.push(`${name}: no body « ${model} »`);
      for (const thing of [item, costume]) if (thing && !made.includes(`'${thing}'`) && !new RegExp(`\\b${thing}: `).test(made)) wrong.push(`${name}: no « ${thing} »`);
    }
  }
  assert.deepEqual(wrong, []);
});
