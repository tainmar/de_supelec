// Bubbles above heads: where the page puts them.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {};
globalThis.document ??= { createElement: () => ({ style: {}, append() {}, remove() {}, offsetWidth: 200, offsetHeight: 60 }) };
const { Labels, typeset } = await import('../client/people.js'), { PerspectiveCamera } = await import('../vendor/three.module.js');

test('a bubble hides neither the key one may press, nor another bubble', () => {
  const labels = new Labels({ clientWidth: 1440, clientHeight: 900, append() {} }), camera = new PerspectiveCamera(60, 1.6, 1, 9000), key = { left: 640, right: 800, top: 594, bottom: 622 };
  camera.updateMatrixWorld();
  labels.set('a', 'speech', 'Élève', 'Tu montes en amphi ?', (v) => v.set(0, -25, -100));  // seated right in front
  labels.set('b', 'speech', 'Élève', 'Oui.', (v) => v.set(4, -20, -100));
  labels.set('c', 'speech', 'Élève', 'À côté.', (v) => v.set(70, -25, -100));
  const box = (id) => { const l = labels.all.get(id); return { left: l.x - l.w * l.k / 2, right: l.x + l.w * l.k / 2, top: l.y - l.h * l.k, bottom: l.y }; };
  const over = (p, q) => p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top;
  labels.update(camera, 0);
  assert.ok(over(box('a'), key), 'it would');
  const aside = box('c');
  labels.update(camera, 0, [key]);
  assert.ok(!over(box('a'), key) && !over(box('b'), key) && !over(box('a'), box('b')));
  assert.deepEqual(box('c'), aside, 'the one beside it stays above its head');
});

test('of two bubbles over neighbours, one reads what was said first above the answer', () => {
  const labels = new Labels({ clientWidth: 844, clientHeight: 390, append() {} }), camera = new PerspectiveCamera(60, 844 / 390, 1, 9000);
  camera.updateMatrixWorld();
  const y = (id) => labels.all.get(id).y, say = (id, text, x) => { labels.set(id, 'speech', 'Élève', text, (v) => v.set(x, id === 'a' ? -10 : -8, -100)); labels.update(camera, 0); };
  say('a', 'Je t’en ai payé un hier !', 0);
  say('b', 'Hier, c’était pour celui de lundi.', 20);
  assert.ok(y('a') < y('b'));
  say('a', 'Faudrait qu’on le note quelque part.', 0);
  assert.ok(y('b') < y('a'));
});

test('while the network is away, no bubble goes behind the banner that says so', () => {
  const labels = new Labels({ clientWidth: 844, clientHeight: 390, append() {} }), camera = new PerspectiveCamera(60, 844 / 390, 1, 9000), banner = { left: 340, right: 505, top: 54, bottom: 82 };
  camera.updateMatrixWorld();
  const box = (id) => { const l = labels.all.get(id); return { left: l.x - l.w * l.k / 2, right: l.x + l.w * l.k / 2, top: l.y - l.h * l.k, bottom: l.y }; };
  const over = (p, q) => p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top;
  // a group that talks, close by: their bubbles are one above the other, up to the banner
  for (const [id, x, y] of [['a', 0, 20], ['b', 4, 23], ['c', -6, 26], ['d', 95, 30]]) labels.set(id, 'speech', 'Élève', 'Salut !', (v) => v.set(x, y, -100));
  labels.update(camera, 0);
  assert.ok(['a', 'b', 'c'].some((id) => over(box(id), banner)), 'one would');
  const aside = box('d');
  labels.update(camera, 0, [banner]);
  for (const id of ['a', 'b', 'c']) assert.ok(!over(box(id), banner) && box(id).top > banner.bottom, id);
  for (const [p, q] of [['a', 'b'], ['b', 'c'], ['a', 'c']]) assert.ok(!over(box(p), box(q)), p + q);
  assert.deepEqual(box('d'), aside, 'the one beside it stays above its head');
});

test('an invitation to a match does not cover what somebody says, with a lost network either', () => {
  const labels = new Labels({ clientWidth: 844, clientHeight: 390, append() {} }), camera = new PerspectiveCamera(60, 844 / 390, 1, 9000);
  const invitation = { left: 214, right: 726, top: 8, bottom: 58 }, cut = { left: 340, right: 505, top: 74, bottom: 102 };
  camera.updateMatrixWorld();
  labels.set('a', 'speech', 'Léo', 'Salut ! Tu viens d’arriver ?', (v) => v.set(0, 45, -100));
  const top = () => { const l = labels.all.get('a'); return l.y - l.h * l.k; };
  labels.update(camera, 0);
  assert.ok(top() < invitation.bottom, 'it would');
  labels.update(camera, 0, [invitation]);
  assert.ok(top() > invitation.bottom && top() < cut.top);
  labels.update(camera, 0, [cut, invitation]);
  assert.ok(top() > cut.bottom, 'below both');
});

test('a bubble goes beside the small map, not behind it', () => {
  const camera = new PerspectiveCamera(60, 844 / 390, 1, 9000);
  camera.updateMatrixWorld();
  for (const [side, map] of [[1, { left: 736, right: 832, top: 8, bottom: 126 }], [-1, { left: 12, right: 108, top: 56, bottom: 174 }]]) {
    const labels = new Labels({ clientWidth: 844, clientHeight: 390, append() {} }), box = () => { const l = labels.all.get('a'); return { left: l.x - l.w * l.k / 2, right: l.x + l.w * l.k / 2, top: l.y - l.h * l.k, bottom: l.y }; };
    const over = (p, q) => p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top;
    labels.set('a', 'speech', 'Élève', 'Salut !', (v) => v.set(side * 100, 35, -100));
    labels.update(camera, 0);
    assert.ok(over(box(), map), 'it would');
    labels.update(camera, 0, [map]);
    assert.ok(!over(box(), map) && box().left > 0 && box().right < 844);
    // low enough, it stays above its head
    labels.set('a', 'speech', 'Élève', 'Salut !', (v) => v.set(side * 100, -20, -100));
    labels.update(camera, 0);
    const alone = box();
    labels.update(camera, 0, [map]);
    assert.deepEqual(box(), alone);
  }
});

test('on a phone, no bubble goes under the buttons, wherever people stand', () => {
  const camera = new PerspectiveCamera(60, 844 / 390, 1, 9000), box = (l) => ({ left: l.x - l.w * l.k / 2, right: l.x + l.w * l.k / 2, top: l.y - l.h * l.k, bottom: l.y });
  camera.updateMatrixWorld();
  const over = (p, q) => p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top;
  const at = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
  // the menus, the plan, the stick, run, jump, crouch, and what one may do
  const buttons = [at(12, 8, 191, 42), at(12, 56, 96, 96), at(42, 250, 104, 104), at(700, 209, 58, 58), at(774, 256, 58, 58), at(777, 327, 53, 53), at(568, 272, 185, 61)];
  let hidden = 0;
  for (let x = -110; x <= 110; x += 5) for (let y = -50; y <= 50; y += 5) {
    const labels = new Labels({ clientWidth: 844, clientHeight: 390, append() {} });
    labels.set('a', 'speech', 'Élève', 'Tu montes en amphi ?', (v) => v.set(x, y, -100));
    labels.set('b', 'speech', 'Élève', 'Oui.', (v) => v.set(x + 25, y - 4, -100));
    labels.update(camera, 0);
    const all = [...labels.all.values()].filter((l) => l.on);
    if (all.some((l) => buttons.some((b) => over(box(l), b)))) hidden++;
    for (let k = 1; k <= 3; k++) labels.update(camera, k, buttons);
    for (const l of all) {
      const b = box(l), where = `${x} ${y}: ${JSON.stringify(b)}`;
      assert.ok(!buttons.some((o) => over(b, o)), where);
      assert.ok(b.left >= 0 && b.right <= 844 && b.top >= 0 && b.bottom <= 390, where);
    }
    if (all.length > 1) assert.ok(!over(box(all[0]), box(all[1])), `${x} ${y}`);
  }
  assert.ok(hidden > 200, `${hidden} would be hidden`);
});

test('a « ? » does not start a line alone', () => {
  assert.equal(typeset('Tu cherches le « vieux PC » ? Moi aussi !'), 'Tu cherches le «\u00a0vieux PC\u00a0»\u00a0? Moi aussi\u00a0!');
  assert.equal(typeset('Oui. Non'), 'Oui. Non');
  assert.equal(typeset(undefined), '');
});

test('a close speaker and one at the edge keep their names and roles in the picture', () => {
  const labels = new Labels({ clientWidth: 720, clientHeight: 360, append() {} });
  const camera = new PerspectiveCamera(60, 2, 1, 9000);
  camera.updateMatrixWorld();
  labels.set('a', 'speech', 'Gui père de l’eau', 'Vous êtes combien ?', (v) => v.set(0, 20, -23), 5000, 'Gérant de la salle polyvalente');
  labels.set('b', 'speech', 'John se l’est collé', 'À genoux, s’il te plaît.', (v) => v.set(105, 0, -100), 5000, 'Chevalier de la réserve');
  labels.update(camera, 0);
  for (const l of labels.all.values()) {
    assert.ok(l.on && l.y >= l.h * l.k);
    assert.ok(l.x >= l.w * l.k / 2 && l.x <= 720 - l.w * l.k / 2);
  }
  // The speaker is still visible, but their overhead anchor is behind the camera.
  camera.rotation.x = -Math.PI / 3;
  camera.updateMatrixWorld();
  labels.update(camera, 1);
  assert.ok(labels.all.get('a').on);
});

test('two long bubbles at the top of a small screen are both whole, names included', () => {
  const taken = (w, h) => [{ left: w - 92, right: w, top: 0, bottom: 92 }, { left: w - 150, right: w, top: h - 130, bottom: h }]; // the plan, the buttons
  for (const [w, h] of [[568, 320], [844, 390]]) for (const apart of [0, 20, 60, 120]) for (const up of [0, 20, 40, 70]) for (const high of [84, 118]) {
    const labels = new Labels({ clientWidth: w, clientHeight: h, append() {} }), camera = new PerspectiveCamera(60, w / h, 1, 9000);
    camera.updateMatrixWorld();
    for (const [id, x] of [['a', -apart / 2], ['b', apart / 2]]) {
      labels.set(id, 'speech', 'Yo ! La laine bourrée d’ail', 'Je peux essayer ?', (v) => v.set(x, up, -130));
      Object.assign(labels.all.get(id).el, { offsetWidth: 250, offsetHeight: high });
    }
    for (let i = 0; i < 3; i++) labels.update(camera, i, taken(w, h));
    const [a, b] = [...labels.all.values()].map((l) => ({ left: l.x - l.w * l.k / 2, right: l.x + l.w * l.k / 2, top: l.y - l.h * l.k, bottom: l.y }));
    const where = `${w}x${h}, ${apart} apart, ${up} up, ${high} high: ${JSON.stringify([a, b])}`;
    for (const p of [a, b]) assert.ok(p.top >= 0 && p.left >= 0 && p.right <= w && p.bottom <= h, where);
    assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, where);
  }
});
