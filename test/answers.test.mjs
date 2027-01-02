// What one answers to a student who asks something: client/answers.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const root = pathToFileURL(new URL('..', import.meta.url).pathname);
registerHooks({ resolve: (name, context, next) => next(name.startsWith('/shared/') ? new URL('.' + name, root + '/').href : name, context) });
const { Answers, Deeds } = await import('../client/answers.js');

class El {
  constructor() { this.kids = []; this.on = {}; this.hidden = true; this.classList = { toggle: (c, on) => { this.hidden = on; } }; }
  append(...kids) { this.kids.push(...kids); }
  replaceChildren(...kids) { this.kids = kids; }
  setAttribute() {}
  addEventListener(type, f) { this.on[type] = f; }
  getBoundingClientRect() { return { left: 0 }; }
}
globalThis.document = { createElement: () => new El() };

const ASK = { n: 7, s: 'Tu le prends comment, ton café ?', a: ['Sucré', 'Noir', 'Je bois du thé'] };
const me = [0, 0, 37], them = [60, 0, 1];
function asked() {
  const el = new El(), sent = [], answers = new Answers(el, (n, a) => sent.push([n, a]));
  answers.ask(ASK, 14000, 1000);
  answers.update(1016, me, them, false);
  return { el, sent, answers };
}

test('two or three words show, the choice is sent once, and they go', () => {
  const { el, sent, answers } = asked();
  assert.ok(answers.on && !el.hidden && answers.box);
  assert.deepEqual(el.kids.map((b) => b.kids), ASK.a.map((text, k) => [b(k), text]), 'each with its key');
  function b(k) { return el.kids[k].kids[0]; }
  assert.deepEqual(el.kids.map((_, k) => b(k).textContent), [1, 2, 3]);
  assert.ok(answers.choose(1, 2000));
  assert.ok(!answers.choose(0, 2100), 'there is nothing left to answer');
  assert.deepEqual(sent, [[7, 1]]);
  assert.ok(!answers.on && el.hidden && !answers.box);
});

test('the thumb that has just pressed « Parler » chooses nothing', () => {
  const { sent, answers } = asked();
  assert.ok(!answers.choose(0, 1300));
  assert.ok(answers.on);
  assert.ok(!answers.choose(3, 2000) && answers.choose(2, 2000), 'only what was offered');
  assert.deepEqual(sent, [[7, 2]]);
});

test('they go when one walks off, when it is too late, and when nobody is there any more', () => {
  for (const [now, one, other] of [[2000, [-90, 0, 37], them], [15001, me, them], [2000, me, undefined], [2000, undefined, them]]) {
    const { el, answers } = asked();
    answers.update(now, one, other, false);
    assert.ok(!answers.on && el.hidden);
  }
});

test('behind a menu they wait, and cannot be chosen', () => {
  const { el, sent, answers } = asked();
  answers.update(2000, me, them, true);
  assert.ok(answers.on && el.hidden && !answers.choose(0, 2000));
  answers.update(3000, me, them, false);
  assert.ok(!el.hidden && !answers.choose(0, 3050), 'the thumb was going to what was there just before');
  answers.update(3500, me, them, false);
  assert.ok(answers.choose(0, 3500));
  assert.equal(sent.length, 1);
});

test('the question stays over their head as long as one may answer; if they say anything else, it is over', () => {
  const { answers } = asked();
  assert.equal(answers.says(8, 'Bonjour.', 2000), null);
  assert.equal(answers.says(7, ASK.s, 2000), 13000);
  assert.equal(answers.says(7, 'J’ai un TP à rendre.', 2500, false), null);
  assert.ok(answers.on, 'they say that to a friend, and still wait for me');
  assert.equal(answers.says(7, 'Bon. Je note « sans opinion ».', 3000), null);
  assert.ok(!answers.on);
});

test('when they no longer wait, even if a friend is then asked the same thing, there is nothing left to press', () => {
  const { el, sent, answers } = asked();
  answers.letGo(8);
  assert.ok(answers.on, 'that was about somebody else');
  answers.letGo(7);
  assert.equal(answers.says(7, ASK.s, 2000), null);
  assert.ok(!answers.on && el.hidden && !answers.choose(0, 2000));
  assert.deepEqual(sent, []);
});

test('what one has done is told until a student speaks of it, then never again', () => {
  const sent = [], deeds = new Deeds((d) => sent.push(d));
  deeds.tell();
  deeds.did('pc');
  deeds.did('foot');
  deeds.spokenOf('pc');
  deeds.tell(); // another visit to the campus
  deeds.did('pc');
  deeds.did('foot');
  assert.deepEqual(sent, [['pc'], ['pc', 'foot'], ['foot'], ['foot']]);
});

test('every answer the server offers fits on a button of a narrow phone', () => {
  const { questions } = JSON.parse(readFileSync(new URL('../places/gif/questions.json', import.meta.url)));
  for (const { answers } of questions) for (const { say } of answers) assert.ok(say.length <= 18, say);
});

test('the deeds that people speak of are those of the quests, or the old computer found', async () => {
  const { QUESTS } = await import('../shared/quests.js'), { deeds } = JSON.parse(readFileSync(new URL('../places/gif/questions.json', import.meta.url)));
  assert.deepEqual(Object.keys(deeds).filter((deed) => deed !== 'pc' && !QUESTS.some((q) => q.id === deed)), []);
});
