// The quests as the page sees them. Exams and matches are up to the server: crates/server/tests/quests.rs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { EXAMS, EXAM_QUESTIONS, EXAM_POINTS, QUESTS, cleanProgress, errandTarget, goalsLeft, passed, questDone, questState } from '../shared/quests.js';
import { PLACES, placeAt } from '../shared/places.js';
import { Quests } from '../client/quests.js';
import { ROOT, SERVER, listening } from './server.mjs';

// Enough of the menu to switch tabs before an answer arrives, or enter a match at the PC.
function menu(t) {
  const nodes = {}, old = globalThis.document;
  const element = () => ({
    children: [], parentElement: {},
    classList: {
      names: new Set(), contains(c) { return this.names.has(c); },
      add(c) { this.names.add(c); }, remove(c) { this.names.delete(c); },
      toggle(c, yes) { if (yes) this.add(c); else this.remove(c); },
    },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
  });
  const get = (id) => nodes[id] ??= element();
  get('errandTouch').parentElement = element();
  globalThis.document = { createElement: element, getElementById: get };
  t.after(() => { if (old) globalThis.document = old; else delete globalThis.document; });
  const book = Object.assign(Object.create(Quests.prototype), { progress: cleanProgress(), send() {}, banner() {} });
  book.arrive([{ q: 'annales', n: 3, place: 'Amphi Ferrié' }]);
  return { book, get };
}

test('entering a match through the PC leaves the classic missions available', (t) => {
  const { book, get } = menu(t);
  book.visit(book.errands[0]);
  get('errandTouch').textContent = 'Parler';
  book.arrive();
  book.open();
  assert.ok(get('errands').classList.contains('hidden'));
  assert.equal(get('errands').children.length, 0);
  assert.equal(get('errandTouch').textContent, '');
  assert.equal(get('questList').children.length, QUESTS.length);
});

test('a late badge updates the list without reopening the mission or switching tabs', (t) => {
  const { book, get } = menu(t);
  book.visit(book.errands[0]);
  get('switchMissions').onclick();
  const won = { q: 'annales', n: 4, badge: 'Marge de sécurité' };
  book.onErrand(won);
  const button = get('errands').children.at(-1).children[0];
  assert.ok(button.disabled);
  assert.match(button.children.at(-1).textContent, /Marge de sécurité/);
  get('switchMissions').onclick();
  book.onErrand(won);
  assert.ok(get('errands').classList.contains('hidden'));
});

test('the page and the server have the same subjects, and an exam is out of 20', () => {
  const pools = JSON.parse(fs.readFileSync(path.join(ROOT, 'crates/server/data/exams.json')));
  assert.deepEqual(Object.keys(pools), Object.keys(EXAMS));
  assert.equal(EXAM_QUESTIONS * EXAM_POINTS, 20);
  assert.deepEqual([10, 11].map(passed), [false, true]);
});

// ------------------------------------------------------------------ progress kept by the browser

test('a quest is done with every exam above 10; what the browser kept is never trusted blindly', () => {
  const [cs, foot, exams] = QUESTS, all = (g) => ({ exams: Object.fromEntries(Object.keys(EXAMS).map((s) => [s, g])) });
  assert.equal(questDone(exams, all(12)), true);
  assert.equal(questDone(exams, all(10)), false);
  assert.equal(questDone(exams, { exams: { ...all(20).exams, maths: 8 } }), false);
  assert.equal(questDone(cs, { cs: true }), true);
  assert.deepEqual(cleanProgress({ foot: true }), { foot: true, exams: {} });
  assert.deepEqual([questState(foot, {}), questState(foot, { foot: true })], ['–', '✓']);
  assert.deepEqual([{}, { exams: { maths: 12, signal: 10 } }, all(12)].map((p) => questState(exams, p)), ['0/8', '1/8', '✓']);
  for (const x of [null, 3, 'a', [], { cs: 'oui', exams: 4 }, { exams: { maths: 'x', poterie: 20 } }]) assert.deepEqual(cleanProgress(x), { exams: {} });
});

test('both routes of each errand use connected places, short lines and distinct rewards', () => {
  const quests = JSON.parse(fs.readFileSync(path.join(ROOT, 'crates/server/data/quests.json')));
  const { places, routes } = JSON.parse(fs.readFileSync(path.join(ROOT, 'maps/campus.paths.json')));
  const ids = new Set(), badges = new Set(), stops = new Set();
  for (const q of quests) {
    assert.ok(!ids.has(q.id) && !QUESTS.some(({ id }) => id === q.id));
    ids.add(q.id);
    assert.equal(new Set(q.paths.map((p) => p.take)).size, 2);
    for (const p of q.paths) {
      assert.ok(!badges.has(p.badge));
      badges.add(p.badge);
      assert.ok(p.choices[p.right] && p.choices[0] !== p.choices[1]);
      assert.ok([p.take, ...p.choices].every((label) => label.length > 0 && label.length <= 55));
      let prev;
      for (const [name, who, line] of [q.offer, p.clue, p.ask, p.end]) {
        assert.ok(who && line && line.length <= 120, line);
        const i = places.findIndex((place) => place.name === name);
        assert.ok(i >= 0, name);
        const at = places[i].spots[0][0];
        assert.equal(placeAt(PLACES, ...at), name);
        if (prev !== undefined) assert.ok(routes[`${Math.min(i, prev)}-${Math.max(i, prev)}`]?.length > 1, name);
        prev = i;
        stops.add(i);
      }
    }
  }
  assert.ok(ids.size >= 6 && stops.size >= 5);
});

test('the flag tells a visitor in the library to go down to the TD rooms, then to talk', () => {
  const stop = { place: 'Salles de TD', at: [-1120, 2896, 16] }, me = { x: -1120, y: 2896, feet: 237 };
  const down = errandTarget(stop, me);
  assert.equal(down.level, '↓');
  assert.equal(errandTarget(stop, { x: -1056, y: 2512, feet: 238 }).level, '↓');
  assert.equal(errandTarget({ place: 'Résidence B', at: [-4656, 704, 62] }, { x: 30, y: -2150, feet: 237 }).level, '', 'no stairs on the forecourt');
  assert.equal(down.near, false);
  assert.deepEqual(goalsLeft({}, me, down), [down]);
  assert.equal(errandTarget(stop, { ...me, feet: 16 }).near, true);
  assert.equal(errandTarget(stop, { ...me, feet: 16, x: -1400 }).near, false);
  assert.equal(errandTarget({ ...stop, badge: 'Fini' }, me), null);
  assert.equal(errandTarget(null, me), null);
});

// ------------------------------------------------------------------ over the network

let server, port;
before(async () => {
  port = 9100 + Math.floor(Math.random() * 800);
  server = spawn(SERVER, { env: { ...process.env, PORT: String(port), NODE_ENV: 'production' } });
  await listening(server);
});
after(() => server.kill());

test('the questions and their answers cannot be downloaded', async () => {
  assert.equal((await fetch(`http://localhost:${port}/crates/server/data/quests.json`)).status, 404);
  for (const url of ['/crates/server/data/exams.json', '/server/exams.json', '/client/../server/exams.json', '/shared/%2e%2e/server/exams.json', '/exams.json']) {
    assert.equal((await fetch(`http://localhost:${port}${url}`)).status, 404, url);
  }
});

test('over the network: refused in the hall where one arrives', async () => {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  await new Promise((r) => ws.on('open', r));
  const reply = new Promise((resolve) => ws.on('message', (d) => {
    const m = JSON.parse(String(d));
    if (m.t === 'welcome') ws.send(JSON.stringify({ t: 'exam', s: 'maths' }));
    if (m.t === 'exam') resolve(m);
  }));
  ws.send(JSON.stringify({ t: 'campus', name: 'Alice' }));
  assert.deepEqual(await reply, { t: 'exam', s: 'maths', no: 'place' });
  ws.close();
});
