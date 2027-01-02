// The host of the mini-games (client/games/index.js), with games made for the test: what it asks of each, and what it
// takes back when one leaves the campus. The real games are entered and left in a browser: `games` in tools/check/scenarios.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, Games, asked } from '../client/games/index.js';

// As much of a page as the host touches.
function page() {
  const element = () => ({ children: [], heard: new Set(), classList: { all: new Set(), add(c) { this.all.add(c); }, remove(c) { this.all.delete(c); } },
    append(e) { this.children.push(e); e.parent = this; }, remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); },
    addEventListener(type, heed) { this.heard.add(heed); }, removeEventListener(type, heed) { this.heard.delete(heed); } });
  const html = element(), root = element(), scene = { children: [] };
  globalThis.document = Object.assign(element(), { createElement: element, documentElement: html });
  const said = [];
  const host = { root, said, stage: () => { const g = { children: [], removeFromParent() { scene.children.splice(scene.children.indexOf(g), 1); } }; scene.children.push(g); return g; }, enter: (g) => said.push(['enter', g]), left: (m) => said.push(['left', m]), toast: (m) => said.push(['toast', m]) };
  return { html, root, scene, host };
}

// A game that keeps its word. It writes what it is asked in `asked`.
class Darts {
  asked = []; playing = false; opening = false; news = 'lance une partie de fléchettes'; awaits = 'la cible t’attend';
  init(game) { this.game = game; this.asked.push('init'); game.on(document, 'keydown', this.key = () => {}); game.root.append(this.board = { parent: null }); game.scene.children.push('board'); }
  update(dt) { this.asked.push(dt); }
  play(code) { this.code = code; this.playing = true; this.game.enter(); }
  end(reason) { this.asked.push(reason); this.playing = false; }
  score() { return this.playing ? { points: [0], side: 0, over: false } : null; }
  dispose() { this.asked.push('dispose'); this.game.scene.children.length = 0; }
  near(at) { return at[0] < 10; }
  label() { return 'Lancer des fléchettes'; }
  hides(room, id) { return this.playing && id === 7; }
}
class Walk extends Darts { walks = true; near() { return false; } hides() { return false; } }
class Broken extends Darts { update() { if (this.playing) throw new Error('broken on purpose'); } }
const list = (all) => Object.fromEntries(Object.entries(all).map(([name, Game]) => [name, async () => ({ default: Game })]));
const quiet = async (work) => { const { error } = console; console.error = () => {}; try { return await work(); } finally { console.error = error; } };

test('the address says which game to start, and whose', () => {
  const ask = (query) => asked(new URLSearchParams(query), ['football', 'darts']);
  assert.deepEqual(ask('game=darts'), { name: 'darts', code: null });
  assert.deepEqual(ask('debug=1&game=football&code=ab-cde'), { name: 'football', code: 'ABCDE' });
  assert.deepEqual(ask('foot'), { name: 'football', code: null }, 'the links of before still work');
  assert.deepEqual(ask('foot=abcde'), { name: 'football', code: 'ABCDE' });
  assert.equal(ask('game=poker'), null);
  assert.equal(ask('cs'), null);
  assert.deepEqual(asked(new URLSearchParams('game=football')), { name: 'football', code: null }, 'football is in the list');
  assert.ok(Object.values(GAMES).every((load) => typeof load === 'function'));
});

test('a game is given its own element, group and ears, and the host takes them back', async () => {
  const { html, root, scene, host } = page(), games = new Games(host, list({ darts: Darts }));
  await games.ready;
  const darts = games.get('darts');
  for (let turn = 0; turn < 20; turn++) {
    games.update(0.016);
    assert.deepEqual([root.children.length, scene.children.length, document.heard.size], [1, 1, 1]);
    assert.equal(games.near([0, 0, 0]), 'darts');
    assert.equal(games.label('darts'), 'Lancer des fléchettes');
    await games.play('darts', 'ABCDE');
    assert.equal(darts.code, 'ABCDE');
    assert.ok(games.playing && games.taken && html.classList.all.has('minigame'));
    assert.equal(games.near([0, 0, 0]), null, 'one is in it already');
    assert.ok(games.hides('ROOM', 7) && !games.hides('ROOM', 8));
    assert.equal(games.news({ g: 'darts' }), null);
    if (turn % 2) games.leave(); else games.dispose();
    assert.ok(!games.playing && !html.classList.all.has('minigame'));
    assert.equal(games.news({ g: 'darts' }), 'lance une partie de fléchettes');
    assert.equal(games.news({ g: 'poker' }), null);
    games.dispose();
    assert.deepEqual([root.children.length, scene.children.length, document.heard.size], [0, 0, 0], 'nothing stays');
  }
  assert.deepEqual(darts.asked.slice(0, 6), ['init', 0.016, 'away', 'dispose', 'init', 0.016]);
  assert.deepEqual(darts.asked.slice(6, 9), ['leave', 'dispose', 'init']);
  assert.deepEqual(host.said.filter(([what]) => what === 'left').length, 10, 'back to the campus when the host takes one out of a game, not when one leaves the campus');
});

test('a game played in the room of the campus speaks to it, hears it and poses its bodies', async () => {
  class Lift extends Darts { hear(event) { this.heard = event; } see(state) { this.state = state; } poses(id) { return id === this.state?.[0] ? [1, 2, 3] : null; } }
  const { host } = page(), sent = [], games = new Games({ ...host, send: (m) => sent.push(m) }, list({ darts: Darts, lift: Lift }));
  await games.ready;
  games.hear({ e: 'play', g: 'lift', ok: 1 }); games.see({ lift: [7] });
  const lift = games.get('lift');
  assert.ok(!lift.heard && !lift.state, 'not before it is set up');
  games.update(0.016);
  lift.game.send({ b: 1 });
  assert.deepEqual(sent, [{ t: 'play', g: 'lift', b: 1 }]);
  games.hear({ e: 'play', g: 'lift', ok: 1 }); games.see({ lift: [7] });
  assert.deepEqual([lift.heard, games.poses(7), games.poses(8)], [{ e: 'play', ok: 1 }, [1, 2, 3], null]);
  games.see();
  assert.equal(games.poses(7), null, 'nobody plays any more');
});

test('a game played while walking leaves the screen to the campus', async () => {
  const { html, host } = page(), games = new Games(host, list({ darts: Darts, walk: Walk }));
  await games.ready;
  games.update(0.016);
  await games.play('walk');
  assert.ok(games.playing && !games.taken && !html.classList.all.has('minigame'));
  await games.play('darts');
  assert.equal(games.get('walk').asked.at(-1), 'other', 'one game at a time');
  assert.equal(games.current, games.get('darts'));
  assert.ok(games.taken);
});

test('a game that fails is put away, and the others go on', () => quiet(async () => {
  const { root, scene, host } = page(), games = new Games(host, { ...list({ broken: Broken, darts: Darts }), absent: async () => { throw new Error('no such file'); } });
  await games.ready;
  assert.deepEqual([...games.all.keys()], ['broken', 'darts']);
  games.update(0.016);
  games.get('broken').playing = true;
  games.update(0.016);
  assert.deepEqual([root.children.length, scene.children.length, document.heard.size], [1, 1, 1], 'only what the other one has');
  assert.deepEqual(host.said.at(-1), ['left', 'Le jeu a planté. Retour sur le campus.']);
  assert.ok(!games.playing, 'whatever it says of itself');
  games.update(0.016);
  assert.equal(games.get('broken').asked.filter((a) => a === 'init').length, 1, 'not set up again at once');
  assert.equal(games.get('darts').asked.at(-1), 0.016);
  games.dispose();
  games.update(0.016);
  assert.equal(games.get('broken').asked.filter((a) => a === 'init').length, 2, 'another chance at the next visit');
}));

test('whoever follows an invitation to a game that is not there is told so', () => quiet(async () => {
  class Crooked extends Darts { init() { throw new Error('crooked'); } }
  const { html, host } = page(), games = new Games(host, { ...list({ broken: Broken, crooked: Crooked, darts: Darts }), absent: async () => { throw new Error('no such file'); } });
  const sorry = ['toast', 'Impossible de jouer pour le moment.'];
  await games.play('absent', 'ABCDE');
  assert.deepEqual(host.said, [sorry], 'its file could not be downloaded');
  await games.play('crooked');
  assert.deepEqual(host.said, [sorry, sorry], 'it could not be set up');
  await games.play('broken');
  games.update(0.016);
  host.said.length = 0;
  await games.play('broken');
  assert.deepEqual(host.said, [sorry], 'it has just failed');
  assert.ok(!games.playing && !html.classList.all.has('minigame'));
  await games.play('darts');
  await games.play('darts');
  assert.deepEqual(host.said.slice(1).map(([what]) => what), ['enter'], 'nothing to say when it works');
}));

test('away from the campus, a game that is not set up is asked nothing', async () => {
  class Shy extends Darts { hides() { return this.game.name === 'shy'; } clears() { return this.game.name === 'shy'; } near() { return !!this.game; } }
  const { host } = page(), games = new Games(host, list({ shy: Shy }));
  await games.ready;
  assert.ok(!games.hides('ROOM', 7) && !games.clears([0, 0, 0]) && games.near([0, 0, 0]) === null && !games.playing && !games.cut);
  games.update(0.016);
  assert.ok(games.hides('ROOM', 7) && games.clears([0, 0, 0]));
  games.dispose();
  assert.ok(!games.hides('ROOM', 7) && !games.clears([0, 0, 0]));
});

test('a game says what it is from the moment it opens, and both end when one is expected elsewhere', async () => {
  class Slow extends Darts { play() { this.opening = true; } end(reason) { super.end(reason); this.opening = false; } }
  const { html, host } = page(), games = new Games(host, list({ darts: Darts, slow: Slow }));
  await games.ready;
  games.update(0.016);
  assert.equal(games.doing, null);
  await games.play('slow');
  assert.equal(games.doing, 'slow');
  assert.equal(games.near([0, 0, 0]), null, 'no button for another one meanwhile');
  await games.play('darts');
  assert.deepEqual([games.doing, games.get('slow').opening], ['darts', false], 'the last one chosen, alone');
  games.stop();
  await games.play('slow');
  games.stop();
  assert.deepEqual([games.doing, games.busy, games.get('slow').asked.at(-1)], [null, false, 'other']);
  await games.play('darts');
  assert.equal(games.doing, 'darts');
  games.stop();
  assert.deepEqual([games.doing, html.classList.all.has('minigame')], [null, false]);
  games.dispose();
});
