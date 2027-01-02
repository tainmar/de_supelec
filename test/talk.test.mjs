// A conversation face to face (client/talk.js), the bubbles of the others (client/people.js), and what the page remembers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {};

// As much of a page as this needs.
class El {
  constructor(tag = 'div') { Object.assign(this, { tag, children: [], on: {}, set: new Set(), dataset: {} }); this.classList = { add: (...c) => c.forEach((x) => this.set.add(x)), remove: (...c) => c.forEach((x) => this.set.delete(x)), contains: (c) => this.set.has(c), toggle: (c, on) => { if (on) this.set.add(c); else this.set.delete(c); } }; }
  set innerHTML(html) { // elements without a text, one in another
    const open = [this];
    this.children = [];
    for (const [, close, tag] of html.matchAll(/<(\/?)(\w+)[^>]*>/g)) { if (close) open.pop(); else { const el = new El(tag); open.at(-1).children.push(el); open.push(el); } }
  }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(t) { this.children = t === '' ? [] : [String(t)]; }
  append(...kids) { this.children.push(...kids); }
  replaceChildren(...kids) { this.children = kids; }
  addEventListener(type, f) { this.on[type] = f; }
  querySelector(tag) { for (const c of this.children) { if (c.tag === tag) return c; const in_ = c.querySelector?.(tag); if (in_) return in_; } return null; }
  setAttribute() {}
}
globalThis.document = { createElement: (tag) => new El(tag), documentElement: new El('html') };
const THREE = await import('../vendor/three.module.js');
const { FaceToFace } = await import('../client/talk.js'), { Labels, PeopleView, reading } = await import('../client/people.js'), { Memory } = await import('../client/answers.js');

const JOHN = { id: 9, name: 'John', role: 'Paladin', pos: [0, 0, 0], body: null };
function facing(host = {}) {
  const el = new El(), sent = [], log = [];
  const face = new FaceToFace(el, { send: (m) => sent.push(m), enter: () => log.push('enter'), left: () => log.push('left'), me: () => null, world: () => null, solids: () => [], ...host });
  let now = performance.now() + 1000;
  const pass = (ms) => { for (const end = now + ms; now < end;) { now += 16; face.update(now); } };
  return { el, face, sent, log, pass, text: () => face.text.textContent, tap: () => face.next(now), now: () => now, answers: () => face.replies.children.map((b) => b.children[1]), play: (m, p = JOHN) => { if (!face.on) face.wants = p.id; face.play(m, p, now); } };
}
const SCENE = { n: 9, s: [['Halte !', 'talk'], ['Qui va là ?', 'talk2']], a: ['Un ami.', 'Personne.'], note: null };

test('they say a line at a time, each stays until one has read it, and the answers come after the last one', () => {
  const t = facing();
  t.play(SCENE);
  assert.deepEqual([t.log, t.face.on, JOHN.plays], [['enter'], true, 'talk']);
  t.pass(60_000);
  assert.equal(t.text(), 'Halte\u00a0!', 'it stays, however long one takes');
  assert.ok(!t.el.set.has('asks'));
  t.tap(); t.pass(32);
  assert.equal(JOHN.plays, 'talk2');
  assert.deepEqual(t.answers(), [], 'not before the end of the question');
  t.tap(); t.pass(32); // in a hurry: the whole line at once
  assert.equal(t.text(), 'Qui va là\u00a0?');
  assert.deepEqual(t.answers(), SCENE.a);
  assert.ok(!t.face.choose(0, t.now() + 100), 'the tap that hurried the line chooses nothing');
  assert.ok(!t.face.choose(2, t.now() + 1000), 'nor what was not offered');
  assert.ok(t.face.choose(1, t.now() + 1000));
  assert.ok(!t.face.choose(0, t.now() + 1000), 'once');
  assert.deepEqual(t.sent, [{ t: 'reply', n: 9, a: 1 }]);
  assert.deepEqual([t.text(), JOHN.plays], ['Personne.', 'listen'], 'one sees what one answers');
});

test('what follows an answer waits for the answer to be read, and the last line closes the conversation', () => {
  const t = facing();
  t.play(SCENE); t.pass(1000); t.tap(); t.pass(2000);
  t.face.choose(0, t.now());
  t.play({ n: 9, s: [['Passe.', null]], a: [], note: 'Tu peux entrer.' });
  t.pass(300);
  assert.equal(t.text(), 'Un ami.');
  t.tap();
  assert.equal(t.text(), 'Un ami.', 'a tap does not skip it');
  t.pass(2500);
  assert.equal(t.text(), 'Passe.');
  assert.deepEqual([t.face.noteEl.textContent, t.face.noteEl.set.has('on')], ['Tu peux entrer.', true]);
  t.tap();
  assert.deepEqual([t.log, t.sent.length, JOHN.plays], [['enter', 'left'], 1, null], 'nothing is left unsaid');
});

test('one may leave at any time, by the button or a key, and they are told when something is left to answer', () => {
  for (const leave of [(f) => f.leave(), (f) => assert.ok(f.key({ code: 'Escape', preventDefault() {} }))]) {
    const t = facing();
    t.play(SCENE); t.pass(200);
    leave(t.face);
    assert.deepEqual([t.sent, t.log, t.el.set.has('hidden')], [[{ t: 'bye' }], ['enter', 'left'], true]);
    leave.length && t.face.leave();
    assert.equal(t.sent.length, 1, 'once');
  }
});

test('once they have left, the hands are free at once, while the picture comes back', () => {
  const t = facing(), camera = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 80, aspect: 2, updateProjectionMatrix() {}, updateMatrixWorld() {} };
  const body = { root: new THREE.Object3D() };
  t.face.host.me = () => ({ pos: [60, 0, 36], body: null });
  t.face.host.world = () => ({ traceLine: () => ({ fraction: 1 }) });
  const film = () => { camera.position.set(200, 80, 0); camera.fov = 80; t.face.film(camera, 0.1); return camera.position.x; };
  const john = { ...JOHN, body };
  t.play(SCENE, john); t.pass(1000);
  for (let i = 0; i < 8; i++) film();
  assert.ok(film() < 100, 'close to them');
  t.face.leave();
  assert.ok(!t.face.on && !t.face.key({ code: 'KeyW', preventDefault() {} }) && !t.face.key({ code: 'Escape', preventDefault() {} }), 'every key is for the walk');
  const back = [film(), film(), film(), film(), film()];
  assert.ok(back[0] < 150 && back.at(-1) === 200 && back.every((x, i) => !i || x >= back[i - 1]), `it comes back little by little: ${back.map(Math.round)}`);
  // spoken to again before it is back: nothing is lost, and it does not start from afar
  t.play(SCENE, john); t.pass(1000);
  for (let i = 0; i < 8; i++) film();
  t.face.leave(); film();
  t.play(SCENE, john);
  assert.ok(t.face.on && film() < 150 && john.plays === 'talk');
  t.pass(1000); film(); film(); film();
  assert.ok(t.face.on, 'and the end of the other one does not end it');
  assert.ok(!t.el.set.has('hidden'));
});

test('a tap too many, just after the end, is not for what is under it', () => {
  const t = facing(), at = performance.now();
  assert.ok(!t.face.justOver());
  t.play(SCENE); t.pass(200); t.face.leave();
  assert.ok(t.face.justOver() && !t.face.justOver(at + 2000));
});

test('what comes after one has left, or from somebody one did not go to, opens nothing', () => {
  const t = facing(), fred = { ...JOHN, id: 12, name: 'Fred' };
  t.play(SCENE); t.pass(1000); t.tap(); t.pass(2000);
  t.face.choose(0, t.now());
  t.face.leave(); // in the middle of one's own answer: what follows is on its way
  assert.deepEqual(t.sent.at(-1), { t: 'bye' });
  t.face.play(SCENE, JOHN, t.now());
  assert.ok(!t.face.on);
  t.play(SCENE); t.face.play(SCENE, fred, t.now());
  assert.equal(t.face.who, JOHN);
  t.face.wants = fred.id; t.face.play(SCENE, fred, t.now()); // one went from one to the other
  assert.deepEqual([t.face.who, JOHN.plays, fred.plays], [fred, null, 'talk']);
});

test('nobody stays in front of somebody who will not answer any more', () => {
  const t = facing();
  t.play(SCENE); t.pass(1000); t.tap(); t.pass(2000);
  t.face.choose(0, t.now());
  t.pass(8000);
  assert.ok(t.face.on, 'the network may be slow');
  t.pass(8000);
  assert.ok(!t.face.on);
});

test('the keyboard reads and answers too, and nothing else gets these keys', () => {
  const t = facing(), key = (code, repeat = false) => t.face.key({ code, repeat, preventDefault() {} });
  assert.ok(!key('Space'), 'nobody is there');
  t.play(SCENE); t.pass(1000);
  assert.ok(key('Space')); t.pass(3000);
  assert.ok(!key('KeyW') && !key('Space', true));
  const choose = t.face.choose.bind(t.face);
  t.face.choose = (i) => choose(i, t.now());
  assert.ok(key('Digit1'));
  assert.deepEqual(t.sent, [{ t: 'reply', n: 9, a: 0 }]);
});

test('the camera goes where neither a wall nor a piece of furniture hides the face', () => {
  const head = new THREE.Vector3(0, 64, 0), shot = { far: 52, aside: 0.34, over: 1, fov: 33, x: 0.34, y: 0.4 };
  const free = { traceLine: () => ({ fraction: 1 }) };
  const best = (world, solids) => { const { face } = facing({ world: () => world, solids: () => solids }); return { face, ...face.best(head, 0, shot, 2) }; };
  const open = best(free, []);
  assert.deepEqual([open.aside, open.near], [0.34, 1], 'with nothing there, the finest place');
  // a panel in front of that place, as tall as a rack
  const at = open.face.stand(head, open.aside, 30, shot, 2).p, right = new THREE.Vector3(-Math.sin(open.aside), 0, -Math.cos(open.aside));
  const corner = (a, y) => [at.x + right.x * a, y, at.z + right.z * a];
  const panel = [...corner(-14, 0), ...corner(14, 0), ...corner(14, 90), ...corner(-14, 0), ...corner(14, 90), ...corner(-14, 90)];
  const beside = best(free, panel), p = beside.face.stand(head, beside.aside, shot.far * beside.near, shot, 2).p;
  assert.notDeepEqual([beside.aside, beside.near], [open.aside, open.near]);
  assert.ok(!beside.face.hides(p, head, panel));
  // a wall on that whole side, at 20 units: points of the world have y where the picture has -z
  const wall = { traceLine: (a, b) => ({ fraction: (a[1] < 12) === (b[1] < 12) ? 1 : 0.5 }) };
  const inside = best(wall, []), q = inside.face.stand(head, inside.aside, shot.far * inside.near, shot, 2).p;
  assert.ok(-q.z < 12, 'on the side of the room');
});

// Students around somebody, and the bubbles over their heads.
function around(places) {
  const labels = new Labels({ clientWidth: 844, clientHeight: 390, append() {} }), v = new PeopleView(new THREE.Scene(), labels, { room: null, far: 2600, phone: true });
  document.createElement = () => Object.assign(new El(), { style: {}, remove() {}, offsetWidth: 200, offsetHeight: 60 });
  v.setRoster(places.map((_, i) => [i + 1, 'eleve1', `Élève ${i + 1}`, '']));
  places.forEach(([x, y], i) => Object.assign(v.all.get(i + 1), { pos: [x, y, 0], act: 0, body: {} }));
  const bubble = (id) => labels.all.get('p' + id)?.text ?? null;
  return { v, bubble, labels };
}

test('a bubble grows until the end of what they tell: nothing of it goes away before', () => {
  const { v, bubble } = around([[60, 0]]), p = v.all.get(1), lines = ['Tu as vu la mer ?', 'Moi non.', 'Il y avait du brouillard.'];
  const now = performance.now();
  v.say(1, lines[0], { then: lines.slice(1), mine: true });
  assert.equal(bubble(1), lines[0]);
  assert.ok(v.tells(p), 'the button says that there is more');
  v.tell(p.story, now + reading(lines[0]) + 50);
  assert.equal(bubble(1), lines.slice(0, 2).join('\n'));
  v.hurry(p, now + reading(lines[0]) + 100);
  assert.equal(bubble(1), lines.join('\n'));
  assert.ok(!v.tells(p));
  assert.ok(p.speaks > now + 2000, 'and one has time to read the last one');
});

test('two friends share one bubble, a dash before each line', () => {
  const { v, bubble } = around([[60, 0], [90, 0]]);
  v.say(1, 'On y va ?', { then: ['Non.'], other: 2, mine: true });
  v.hurry(v.all.get(1));
  assert.equal(bubble(1), '– On y va ?\n– Non.');
  assert.equal(bubble(2), null);
});

test('one conversation at a time: what is said to others does not come over it, and another one ends it', () => {
  const { v, bubble } = around([[60, 0], [90, 0], [0, 80]]);
  v.say(1, 'À toi.', { then: ['La suite.'], mine: true });
  v.say(3, 'À quelqu’un d’autre.', { then: [] });
  assert.deepEqual([bubble(1), bubble(3)], ['À toi.', null]);
  v.say(2, 'À toi aussi.', { mine: true });
  assert.deepEqual([bubble(1), bubble(2)], [null, 'À toi aussi.']);
  v.silence(); // face to face with somebody
  assert.equal(bubble(2), null);
  v.say(3, 'À quelqu’un d’autre.', {});
  assert.equal(bubble(3), 'À quelqu’un d’autre.', 'heard again once nobody speaks to this player');
});

test('whoever has just told something is not offered again at once', () => {
  const { v } = around([[60, 0]]), near = () => v.nearest([0, 0, 36], 0, 0)?.id;
  assert.equal(near(), 1);
  v.say(1, 'Salut.', { then: ['Ça va ?'], mine: true });
  assert.equal(near(), 1, 'to hear the rest faster');
  v.hurry(v.all.get(1));
  assert.equal(near(), undefined);
  v.expected = 1;
  assert.equal(near(), 1, 'but whoever shows one around');
  v.expected = null;
  v.all.get(1).said -= 46_000;
  assert.equal(near(), 1);
});

test('whoever reads on with a thumb on « Parler » does not start the same conversation again', () => {
  const { v } = around([[60, 0], [70, 30]]), near = () => v.nearest([0, 0, 36], 0, 0)?.id, t = facing(), them = v.all.get(1);
  assert.equal(near(), 1);
  t.play({ n: 1, s: [['Salut.', 'talk']] }, them);
  t.face.leave();
  assert.equal(near(), 2, 'somebody else may be spoken to');
  them.rest -= 1000;
  assert.equal(near(), 1);
});

test('the page remembers from one visit to the next, and lives without storage', () => {
  const kept = {}, store = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, told = [];
  const first = new Memory(store, (facts) => told.push(facts));
  first.keep(['a', 'b']); first.keep(['b', 'c']); first.keep([]); first.keep(undefined);
  new Memory(store, (facts) => told.push(facts)).tell();
  assert.deepEqual(told, [['a', 'b', 'c']]);
  const shut = new Memory({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }, (facts) => told.push(facts));
  shut.keep(['d']); shut.tell();
  assert.deepEqual(told.at(-1), ['d']);
  new Memory({ getItem: () => '{broken', setItem() {} }, (facts) => told.push(facts)).tell();
  assert.deepEqual(told.at(-1), []);
});
