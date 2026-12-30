// The frame of the large plan: everything around the player fits, and fingers move it. client/radar.js draws it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PlanView, apart, areaOf, atHome, placeNames } from '../client/plan.js';
import { PLACES } from '../shared/places.js';
import { QUESTS, cleanProgress, goalsLeft } from '../shared/quests.js';

const WIDE = [743 * 2, 304 * 2], TALL = [343 * 2, 658 * 2]; // the panel of a phone, lying and standing, in pixels
const centre = (name) => { const [, x0, y0, x1, y1] = PLACES.find((p) => p[0] === name); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; };
const wings = PLACES.filter((p) => p[1] > 3000), school = PLACES.filter((p) => p[3] >= -2300 && !wings.includes(p)), homes = PLACES.filter((p) => p[3] < -2300);
const inside = (view, [, x0, y0, x1, y1]) => [[x0, y0], [x1, y1]].every(([x, y]) => { const [px, py] = view.at(x, y); return px >= 0 && py >= 0 && px <= view.width && py <= view.height; });

test('from five places, the whole school or all the halls of residence fit, and the player too', () => {
  for (const [name, all] of [['Entrée sud', school], ['Amphi Janet', school], ['BDE', school], ['Self du RU', school], ['Résidence I', homes]]) {
    for (const [w, h] of [WIDE, TALL]) {
      const me = centre(name), view = new PlanView().frame(areaOf(PLACES, me), w, h);
      for (const place of all) assert.ok(inside(view, place), `${place[0]} from ${name} in ${w}x${h}`);
      const [x, y] = view.at(me.x, me.y);
      assert.ok(x > 0 && y > 0 && x < w && y < h, name);
    }
  }
});

test('what is at the end of a wing does not make the school smaller: whoever is there sees both, the others drag it into sight', () => {
  assert.deepEqual(wings.map((p) => p[0]), ['La fosse']);
  for (const [w, h] of [WIDE, TALL]) for (const place of wings) {
    const there = centre(place[0]), from = new PlanView().frame(areaOf(PLACES, there), w, h);
    for (const p of [...school, place]) assert.ok(inside(from, p), `${p[0]} from ${place[0]} in ${w}x${h}`);
    const me = centre('Grand hall'), all = areaOf(PLACES, me, undefined, true), view = new PlanView();
    const drag = (dx, dy) => { for (let i = 0; i < 20; i++) { view.fingers([[0.5, 0.5]], [[0.5 + dx, 0.5 + dy]]); view.frame(areaOf(PLACES, me), w, h, true, all); } };
    drag(0, 0);
    assert.ok(!inside(view, place) && school.every((p) => inside(view, p)));
    drag(-0.1, -0.1);
    assert.ok(inside(view, place), `${place[0]} dragged into sight in ${w}x${h}`);
    drag(0.1, 0.1);
    assert.ok(school.every((p) => inside(view, p)), 'and back, no further than the school');
  }
});

test('on a wide screen the school lies on its side and fills the panel; standing, the north is up', () => {
  const area = areaOf(PLACES, centre('Grand hall')), south = centre('Entrée sud'), north = centre('Entrée nord');
  const lying = new PlanView().frame(area, ...WIDE), a = lying.at(south.x, south.y), b = lying.at(north.x, north.y);
  assert.ok(lying.turned && b[0] - a[0] > WIDE[0] * 0.5, 'the north to the right, over half of the panel');
  const [east, west] = [lying.at(1900, 0), lying.at(-1900, 0)];
  assert.ok(east[1] > west[1], 'the east below: turned, not mirrored');
  assert.ok(Math.abs(lying.angle(Math.PI / 2) - Math.PI / 2) < 1e-9, 'somebody who faces the north points to the right');
  const standing = new PlanView().frame(area, ...TALL), up = standing.at(north.x, north.y), down = standing.at(south.x, south.y);
  assert.ok(!standing.turned && up[1] < down[1]);
  assert.equal(standing.angle(Math.PI / 2), 0);
});

test('two fingers zoom around the point between them, one finger drags, and the plan cannot be lost', () => {
  const area = areaOf(PLACES, centre('BDE')), view = new PlanView().frame(area, ...WIDE);
  const under = (px, py) => { // the place of the map under a point of the panel, found from two known ones
    const [ox, oy] = view.at(0, 0), [ax, ay] = view.at(1000, 0), [bx, by] = view.at(0, 1000), det = (ax - ox) * (by - oy) - (bx - ox) * (ay - oy);
    const dx = px * WIDE[0] - ox, dy = py * WIDE[1] - oy;
    return [((dx * (by - oy) - dy * (bx - ox)) / det) * 1000, ((dy * (ax - ox) - dx * (ay - oy)) / det) * 1000];
  };
  const before = under(0.5, 0.5);
  view.fingers([[0.4, 0.5], [0.6, 0.5]], [[0.3, 0.5], [0.7, 0.5]]);
  view.frame(area, ...WIDE);
  assert.ok(Math.abs(view.zoom - 2) < 1e-9);
  assert.ok(Math.hypot(under(0.5, 0.5)[0] - before[0], under(0.5, 0.5)[1] - before[1]) < 1, 'what is between the fingers stays there');
  const [x0] = view.at(0, 0);
  view.fingers([[0.5, 0.5]], [[0.6, 0.5]]);
  view.frame(area, ...WIDE);
  assert.ok(Math.abs(view.at(0, 0)[0] - x0 - 0.1 * WIDE[0]) < 1, 'the plan follows the finger');
  for (let i = 0; i < 50; i++) { view.fingers([[0.1, 0.1]], [[0.9, 0.9]]); view.frame(area, ...WIDE); }
  const [mx, my] = under(0.5, 0.5);
  assert.ok(mx >= area[0] && mx <= area[2] && my >= area[1] && my <= area[3], 'the middle of the panel is still on the plan');
  view.fingers([[0.1, 0.5], [0.9, 0.5]], [[0.49, 0.5], [0.51, 0.5]]);
  assert.equal(view.zoom, 1, 'never smaller than the whole');
  view.frame(area, ...WIDE);
  assert.ok(school.every((p) => inside(view, p)), 'and back to the whole, everything fits again');
});

test('names never overlap, nor leave the panel', () => {
  const view = new PlanView().frame(areaOf(PLACES, centre('BDE')), ...WIDE);
  const all = PLACES.map(([text, x0, y0, x1, y1]) => { const [x, y] = view.at((x0 + x1) / 2, (y0 + y1) / 2); return { text, x, y, half: text.length * 6 }; });
  const shown = placeNames(all, ...WIDE, 26, [[700, 300, 20, 20]]);
  assert.ok(shown.length >= 8, `${shown.length} names`);
  for (const [i, a] of shown.entries()) {
    assert.ok(a.x >= a.half && a.x <= WIDE[0] - a.half && a.y >= 13 && a.y <= WIDE[1] - 13, a.text);
    assert.ok(Math.abs(a.x - 700) >= a.half + 20 || Math.abs(a.y - 300) >= 33, `${a.text} on the mark`);
    for (const b of shown.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= a.half + b.half || Math.abs(a.y - b.y) >= 26, `${a.text} / ${b.text}`);
  }
});

test('marks make way for each other, and stay on the panel', () => {
  const free = (points) => points.every(([x, y], i) => x >= 28 && x <= WIDE[0] - 28 && y >= 28 && y <= WIDE[1] - 28 && points.slice(i + 1).every((p) => Math.hypot(p[0] - x, p[1] - y) >= 47.9));
  for (const points of [[[700, 300], [700, 300], [702, 296]], [[-500, 200], [-900, 210], [-300, 190], [-80, 205]], [[3000, -400], [2800, -600], [9999, -9999]]]) assert.ok(free(apart(points, ...WIDE, 28, 48)), points.join(' / '));
  assert.deepEqual(apart([[700, 300], [100, 100]], ...WIDE, 28, 48), [[700, 300], [100, 100]], 'nothing moves without a reason');
  // all the quests, at every zoom and wherever the fingers go
  const me = centre('BDE'), goals = goalsLeft(cleanProgress(null), me), view = new PlanView();
  for (let i = 0; i < 300; i++) {
    view.zoom = 1 + (i % 6); view.dx = Math.sin(i) * 9; view.dy = Math.cos(i * 1.7) * 9;
    view.frame(areaOf(PLACES, me), ...WIDE);
    assert.ok(free(apart([me, ...goals].map((g) => view.at(g.x, g.y)), ...WIDE, 28, 48)), `zoom ${view.zoom}, moved by ${view.dx}, ${view.dy}`);
  }
});

test('one who walks along the edge between the school and the halls of residence keeps the same plan', () => {
  let home = atHome({ x: -1000 }), changes = 0;
  for (const x of [-2200, -2310, -2290, -2400, -2250, -2350]) { const now = atHome({ x }, home); if (now !== home) changes++; home = now; }
  assert.equal(changes, 0);
  assert.ok(atHome({ x: -2700 }, false) && !atHome({ x: -1900 }, true));
});

test('the fingers have the whole of the open plan, up to its corners', () => {
  const css = fs.readFileSync(new URL('../client/style.css', import.meta.url), 'utf8'), rule = css.match(/html:has\(#plan:not\(\.hidden\)\) \.t-map \{([^}]*)\}/)[1];
  assert.match(rule, /border-radius: 0/, 'round, as the small plan is, its corners would let the fingers through to the stick and to the view');
});

test('the quests that are left are on the plan, each at its nearest place', () => {
  for (const { id, at } of QUESTS) for (const name of at) assert.ok(PLACES.some((p) => p[0] === name), `${id}: ${name}`);
  const none = cleanProgress(null), near = centre('Amphi Janet'), goals = goalsLeft(none, near);
  assert.deepEqual(goals.map((g) => g.text), QUESTS.map((q) => q.where));
  assert.deepEqual(goals.at(-1), { text: 'amphis hors Janet', ...centre('Amphi Mesny') });
  assert.deepEqual(goalsLeft({ ...none, cs: true }, near).map((g) => g.text), ['Cratère', 'amphis hors Janet']);
  for (const room of ['Amphi Mesny', 'Amphi Ferrié', 'Amphi Blondel', 'Amphi Boucherot']) {
    const here = centre(room);
    assert.deepEqual(goalsLeft(none, here).at(-1), { text: 'amphis hors Janet', ...here });
  }
});
