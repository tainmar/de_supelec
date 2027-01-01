// The engine must run in any place: another campus, a hospital, a family house. What belongs to this school goes in places/
// (places/README.md), but much of it is still written in the engine. This counts, file by file, the names and the
// coordinates of this school that are left. The numbers of reuse.json may only go down:
//   node test/reuse.test.mjs --lower   writes those that went down, never one that went up
// Not counted: comments, what is about this place and waits to be moved as a whole (LATER), and the tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import SITE from '../places/index.js';

const ROOT = new URL('../', import.meta.url), LIST = new URL('reuse.json', import.meta.url);
const ENGINE = ['client', 'shared', 'crates', 'tools'], CODE = /\.(m?js|cjs|rs|html|css|py)$/;
const LATER = /^(client\/(objects|assets)\/|client\/render\/(textures|boards|fine-print)\.js$|shared\/lists\.js$|crates\/server\/data\/|crates\/[\w-]+\/tests\/|tools\/check\/)/;

// Anywhere, even inside a word: taste_rennes.
const PROPER = ['supelec', 'supélec', 'rennes', 'janet', 'ferrié', 'ferrie', 'blondel', 'mesny', 'boucherot', 'cesson', 'breguet', 'coopé', 'cratère'];
const NAMES = SITE.flatMap(({ places }) => places.map(([name]) => name)), ordinary = (name) => /^\p{Lu}\p{Ll}+$/u.test(name);
// Whole words.
const WORDS = ['gif', 'Gif', 'GIF', 'BDE', 'Amphi', 'amphi', ...SITE.flatMap(({ id, name }) => [id, name]), ...NAMES.filter((name) => !ordinary(name))];
// Between quotes only: « campus », « Parking » and « Hall » are also ordinary words.
const QUOTED = [...SITE.flatMap(({ maps }) => maps.map(({ id }) => id)), ...NAMES.filter(ordinary)];
// Far from the middle of the map, as only a place is, and below zero, as sizes, sounds and delays never are: -2400, [-96, 1540].
// A round number is rather a limit: -1000.
const COORDINATES = String.raw`-\d{4,5}(?![\d\w])(?:\.\d+)?|-\d+(?:\.\d+)?, ?\d{4,5}(?!\w)|(?<![\w.])\d{4,5}(?:\.\d+)?, ?-\d+(?!\w)`;
const any = (list) => [...new Set(list)].sort((a, b) => b.length - a.length).join('|');
const ALL = new RegExp(`(?<name>(?<![\\p{L}\\p{N}_])(?:${any(WORDS)})(?![\\p{L}\\p{N}_])|(?<=['"\`])(?:${any(QUOTED)})(?=['"\`])|(?:${any(PROPER)}|${any(PROPER.map((w) => w[0].toUpperCase() + w.slice(1)))}|${any(PROPER.map((w) => w.toUpperCase()))}))|(?<![\\w.#])(?:${COORDINATES})`, 'gu');

// Where a file names this school: [line, what].
export function found(text) {
  return text.split('\n').flatMap((line, i) => {
    if (/^\s*(\/\/|\/?\*|#|<!--)/.test(line)) return [];
    const code = line.replace(/\s(\/\/|#|\/\*) .*$/, '').replace(/de_?supelec/g, ''); // that one is the name of the project
    return [...code.matchAll(ALL)].filter(([what, name]) => name || what.split(',').some((n) => n % 1000)).map(([what]) => [i + 1, what]);
  });
}

const engine = () => execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', ...ENGINE], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter((f) => CODE.test(f) && !LATER.test(f) && fs.existsSync(new URL(f, ROOT)));
const count = () => new Map(engine().map((f) => [f, found(fs.readFileSync(new URL(f, ROOT), 'utf8'))]).filter(([, all]) => all.length));
const most = JSON.parse(fs.readFileSync(LIST, 'utf8'));

if (process.argv.includes('--lower')) {
  const now = count(), lower = Object.entries(most).map(([f, n]) => [f, Math.min(n, now.get(f)?.length ?? 0)]).filter(([, n]) => n);
  fs.writeFileSync(LIST, `{\n${lower.map(([f, n]) => `  ${JSON.stringify(f)}: ${n}`).join(',\n')}\n}\n`);
  const sum = (list) => list.reduce((a, n) => a + n, 0);
  console.log(`${sum(Object.values(most))} → ${sum(lower.map(([, n]) => n))}`);
} else {
  test('the engine does not name this school more than it did', (t) => {
    const now = count(), more = [...now].filter(([f, all]) => all.length > (most[f] ?? 0));
    const fewer = Object.entries(most).filter(([f, n]) => (now.get(f)?.length ?? 0) < n);
    if (fewer.length) t.diagnostic(`fewer than before in ${fewer.map(([f]) => f).join(', ')}, thank you: node test/reuse.test.mjs --lower`);
    assert.ok(!more.length, more.map(([f, all]) => `${f} names this school ${all.length} times, ${most[f] ?? 0} at most until now:\n${all.map(([line, what]) => `  line ${line}: ${what}`).join('\n')}`).join('\n') + `

The same engine will run in another campus, a hospital, a house. A name, a position or a list that is only true here goes in
places/<place>/place.js, and the code reads it from there: places/README.md says where each thing goes, and what to do when it has no
place yet. Code that only moved from a file to another: move its number in test/reuse.json too. Never raise one otherwise.`);
  });

  test('it sees names and coordinates, and leaves comments and ordinary words alone', () => {
    const seen = (line) => found(line).map(([, what]) => what);
    assert.deepEqual(seen("if (id === 'rennes') go('BDE', [-1489, 257]);"), ['rennes', 'BDE', '-1489']);
    assert.deepEqual(seen('let t = taste_rennes(); const EDGE = -2300;'), ['rennes', '-2300']);
    assert.deepEqual(seen("// the door of the BDE\nconst KEY = 'desupelec.look', campus = 'campuses', s = [[800, 2500], 2000 - 1000];"), []);
    assert.deepEqual(seen("const a = 1; // rennes, at -2300\nconst Hall = [0, -10000], LOW = -1000, text = 'Parking complet';"), []);
    assert.deepEqual(seen("if (place === 'Parking') open('https://rennes.example');"), ['Parking', 'rennes']);
  });
}
