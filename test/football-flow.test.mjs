// What the end of a football match says: the scorers of each team, and the best action.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL(`..${name}`, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {}; // drawn textures are described with it
const { best, scorers, LEVELS } = await import('../client/football/flow.js');
const { ACT, REMATCH } = await import('../client/football/match.js');

test('each goal is under the team it counts for', () => {
  const all = [{ who: 'Alice', team: 0, own: false, goals: 2 }, { who: 'Haut rouge', team: 1, own: false, goals: 1 }, { who: 'Haut rouge', team: 0, own: true, goals: 1 }];
  assert.equal(scorers(all, 0), 'Alice ×2, Haut rouge (contre son camp)');
  assert.equal(scorers(all, 1), 'Haut rouge');
  assert.equal(scorers([], 0), '');
});

test('every action the server tells has its words', () => {
  const told = [...fs.readFileSync(new URL('../crates/football-server/src/story.rs', import.meta.url), 'utf8').matchAll(/"k": "(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(told)].sort(), ['far', 'goal', 'pass', 'solo', 'super', 'trick']);
  for (const move of [ACT.NUTMEG, ACT.ELASTICO, ACT.ROULETTE, ACT.FLICK]) {
    for (const k of told) assert.doesNotMatch(best({ k, who: 'Alice', move, beaten: 2, m: 17, mate: 'Bob', late: true }), /undefined|NaN/);
  }
  assert.equal(best({ k: 'solo', who: 'Alice', move: ACT.NUTMEG }), 'Alice : petit pont puis but');
  assert.equal(best({ k: 'pass', who: 'Alice', mate: 'Bob', late: true }), 'Alice : but sur une passe de Bob, dans les dernières secondes');
  assert.equal(best({ k: 'far', who: 'Alice', m: 17 }), 'Alice : but à 17 m');
  assert.equal(best(null), '', 'a match without anything to tell');
  assert.equal(best({ k: 'new', who: 'Alice' }), '', 'a server that knows more than the page');
});

test('the page and the rules agree on the levels and on the time between two matches', () => {
  const rules = (file) => fs.readFileSync(new URL(`../crates/football/src/${file}.rs`, import.meta.url), 'utf8');
  assert.equal(Number(rules('lib').match(/REMATCH: f32 = ([\d.]+)/)[1]), REMATCH);
  assert.equal(Number(rules('level').match(/SKILLS: \[Skill; (\d)\]/)[1]), LEVELS.length);
});
