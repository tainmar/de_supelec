// The frame of the large plan: everything around the player fits, and fingers move it. client/radar.js draws it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { PlanView, apart, areaOf, atHome, choices, namesOf, pinned, placeNames } from '../client/plan.js';
import { PLACES, RENNES, placeAt } from '../shared/places.js';
import { QUESTS, cleanProgress, goalsLeft } from '../shared/quests.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) }); // the addresses of the page
const { Radar } = await import('../client/radar.js');

const WIDE = [743 * 2, 304 * 2], TALL = [343 * 2, 658 * 2]; // the panel of a phone, lying and standing, in pixels
const centre = (name) => { const [, x0, y0, x1, y1] = PLACES.find((p) => p[0] === name); return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; };
const wings = PLACES.filter((p) => p[1] > 3000 || (p[1] < -2300 && p[3] >= -2300)), school = PLACES.filter((p) => p[3] >= -2300 && !wings.includes(p)), homes = PLACES.filter((p) => p[3] < -2300);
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
  assert.deepEqual(wings.map((p) => p[0]), ['Parking', 'La fosse']);
  for (const [w, h] of [WIDE, TALL]) for (const place of wings) {
    const there = centre(place[0]), from = new PlanView().frame(areaOf(PLACES, there), w, h);
    for (const p of [...school, place]) assert.ok(inside(from, p), `${p[0]} from ${place[0]} in ${w}x${h}`);
    const me = centre('Grand hall'), all = areaOf([...school, place], me, undefined, true), view = new PlanView();
    const drag = (dx, dy) => { for (let i = 0; i < 20; i++) { view.fingers([[0.5, 0.5]], [[0.5 + dx, 0.5 + dy]]); view.frame(areaOf(PLACES, me), w, h, true, all); } };
    drag(0, 0);
    assert.ok(!inside(view, place) && school.every((p) => inside(view, p)));
    const [x, y] = view.at(there.x, there.y), to = [x < w / 2 ? 0.1 : -0.1, y < h / 2 ? 0.1 : -0.1]; // it comes from there
    drag(...to);
    assert.ok(inside(view, place), `${place[0]} dragged into sight in ${w}x${h}`);
    drag(-to[0], -to[1]);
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

// As client/radar.js does, on the screen of a phone with two pixels to a point: the names it writes, for somebody at this height.
const DOT = 1.9, LINE = 13 * DOT, half = (text) => (text.length * 3.4 + 3) * DOT;
const at = (feet) => PLACES.filter(([, , , , , lo = -1e9, hi = 1e9]) => feet >= lo && feet < hi);
const written = (view, places, feet, taken = []) => placeNames(choices(view, namesOf(places, (all, x, y) => placeAt(all, x, y, feet)), half, LINE), view.width, view.height, LINE, taken);
const PHONES = [WIDE, [805 * 2, 321 * 2], TALL]; // 844x390, 915x412, and standing

test('names never overlap, nor leave the panel', () => {
  for (const [w, h] of PHONES) for (const name of ['BDE', 'Restaurant U', 'Résidence I', 'La poly']) for (const zoom of [1, 2.3, 5]) for (const feet of [17, 62, 237]) {
    const view = new PlanView(), area = areaOf(PLACES, centre(name));
    view.zoom = zoom; view.frame(area, w, h);
    const box = [w / 2, h / 2, 20, 20], shown = written(view, at(feet), feet, [box]);
    if (zoom === 1) assert.ok(shown.length >= 8, `${shown.length} names from ${name}`);
    for (const [i, a] of shown.entries()) {
      assert.ok(a.x >= a.half && a.x <= w - a.half && a.y >= LINE / 2 && a.y <= h - LINE / 2, a.text);
      assert.ok(Math.abs(a.x - box[0]) >= a.half + 20 || Math.abs(a.y - box[1]) >= 20 + LINE / 2, `${a.text} on the mark`);
      for (const b of shown.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= a.half + b.half || Math.abs(a.y - b.y) >= LINE, `${a.text} / ${b.text}`);
    }
  }
});

test('each name of the plan is written over the place that has it, on every storey', () => {
  for (const feet of [17, 62, 237, 300]) {
    const places = at(feet), names = namesOf(places, (all, x, y) => placeAt(all, x, y, feet));
    for (const { text, spot } of names) assert.equal(placeAt(PLACES, ...spot, feet), text, `« ${text} » at height ${feet}`);
    // a place without a name is one that others cover whole
    for (const place of places) {
      if (names.some((n) => n.text === place[0])) continue;
      const [text, x0, y0, x1, y1] = place;
      for (let x = x0 + 20; x < x1; x += 40) for (let y = y0 + 20; y < y1; y += 40) assert.notEqual(placeAt(PLACES, x, y, feet), text, `« ${text} » could be written at ${x} ${y}`);
    }
    for (const [w, h] of PHONES) for (const name of ['Grand hall', 'Résidence I']) for (const zoom of [1, 1.7, 3]) {
      const view = new PlanView();
      view.zoom = zoom; view.frame(areaOf(PLACES, centre(name)), w, h);
      for (const n of written(view, places, feet)) assert.equal(placeAt(PLACES, ...view.under(n.x, n.y), feet), n.text, `« ${n.text} » in ${w}x${h}, ${zoom} times larger`);
    }
  }
});

test('in a match, the places that players call by their names have them', () => {
  const sites = [[167, 2166], [-1603, -1557]], me = { x: 0, y: -2300, feet: 230 }; // the campus, seen by a terrorist who comes in
  const xs = [me.x, ...sites.map((s) => s[0])], ys = [me.y, ...sites.map((s) => s[1])], area = [Math.min(...xs) - 900, Math.min(...ys) - 1200, Math.max(...xs) + 900, Math.max(...ys) + 1200];
  for (const [w, h] of PHONES.slice(0, 2)) {
    const view = new PlanView().frame(area, w, h, false), letters = sites.map(([x, y]) => { const [a, b] = view.at(x, y); return [a, b - 16 * DOT, 11 * DOT, 11 * DOT]; });
    const shown = written(view, at(me.feet).filter((p) => p[3] >= -2600), me.feet, [[w - 15 * DOT, 19 * DOT, 9 * DOT, 17 * DOT], [...view.at(me.x, me.y), 12 * DOT, 12 * DOT], ...letters]).map((n) => n.text);
    for (const name of ['Gymnase', 'Entrée sud', 'Couloir des assos', 'Aile ouest']) assert.ok(shown.includes(name), `« ${name} » in ${w}x${h}, among ${shown.join(', ')}`);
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
  assert.ok(atHome({ x: -5400, y: 4200 }) && !atHome({ x: -2900, y: 5800 }), 'the car park is the one of the school');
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
  assert.deepEqual(goalsLeft({ ...none, cs: true }, near).map((g) => g.text), ['Cratère', 'La coopé', 'amphis hors Janet']);
  for (const room of ['Amphi Mesny', 'Amphi Ferrié', 'Amphi Blondel', 'Amphi Boucherot']) {
    const here = centre(room);
    assert.deepEqual(goalsLeft(none, here).at(-1), { text: 'amphis hors Janet', ...here });
  }
});

test('a quest that is out of the plan points towards its place, and each has its name or is counted', () => {
  const [w, h] = WIDE, edge = 15 * DOT, self = [w / 2, h / 2], shown = (goals) => pinned(goals.map(([text, x, y]) => ({ text, x, y })), [self], w, h, DOT, half, [[...self, 12 * DOT, 12 * DOT]]);
  const all = (goals) => {
    const { pins, names } = shown(goals);
    assert.equal(pins.reduce((n, p) => n + p.count, 0), goals.length, 'none is lost');
    for (const p of pins) {
      assert.ok(p.x >= edge - 1e-6 && p.y >= edge - 1e-6 && p.x <= w - edge + 1e-6 && p.y <= h - edge + 1e-6);
      if (p.to !== null) assert.ok(names.some((n) => n.pin === p), `${p.text} has no name`);
    }
    return { pins, names };
  };
  // one there, one farther to the right, above
  const { pins: [here, far] } = all([['Cratère', 300, 200], ['Gymnase', w + 400, 100]]);
  assert.equal(here.to, null);
  assert.ok(Math.abs(far.to) < 0.2, `${far.to}`);
  assert.ok(Math.abs(shown([['Cratère', 700, -500]]).pins[0].to + Math.PI / 2) < 0.01, 'straight up');
  // in the same corner, there is room for three names, one below the other
  assert.deepEqual(all([['Cratère', -50, -40], ['Gymnase', -300, -200], ['amphis hors Janet', -90, -600]]).names.map((n) => n.text), ['Cratère', 'Gymnase', 'amphis hors Janet']);
  // along the lower side there is not: one mark, with their number
  const five = all([0, 1, 2, 3, 4].map((i) => [`Restaurant universitaire ${i}`, 700 + i * 4, h + 300]));
  assert.ok(five.pins.some((p) => p.count > 1) && five.names.some((n) => /^\d quêtes$/.test(n.text)), five.names.map((n) => n.text).join(', '));
  // wherever the fingers go, with the quests of the game
  const me = centre('BDE'), goals = goalsLeft(cleanProgress(null), me), view = new PlanView();
  for (let i = 0; i < 400; i++) {
    view.zoom = 1 + (i % 11) / 2; view.dx = Math.sin(i) * 3; view.dy = Math.cos(i * 1.7) * 3;
    view.frame(areaOf(PLACES, me), w, h);
    all(goals.map((g) => [g.text, ...view.at(g.x, g.y)]));
  }
});

test('at Rennes every room has its name on the plan, from the gate and from the storey below', () => {
  for (const { feet, ...me } of [{ x: -31160, y: -100, feet: 181 }, { x: -29500, y: -1500, feet: 17 }]) {
    const here = RENNES.filter(([, , , , , lo = -1e9, hi = 1e9]) => feet >= lo && feet < hi), all = namesOf(here, (places, x, y) => placeAt(places, x, y, feet));
    for (const [w, h] of [WIDE, TALL]) {
      const view = new PlanView().frame(areaOf(RENNES, me), w, h), dot = 2;
      const written = placeNames(choices(view, all, (text) => (text.length * 6.2 * dot) / 2 + 3 * dot, 13 * dot), w, h, 13 * dot).map((n) => n.text);
      assert.deepEqual(new Set(written), new Set(here.map((p) => p[0])), `at ${feet} in ${w}x${h}`);
    }
  }
});

test('once the phone is turned, the bubbles leave free the place where the small map is now', () => {
  let box = { left: 400, width: 100 };
  const radar = new Radar(null, { parentElement: { getBoundingClientRect: () => box } }, null, 4);
  Object.assign(globalThis, { innerWidth: 568, innerHeight: 320 });
  try {
    assert.equal(radar.corner.left, 400);
    box = { left: 740, width: 100 };
    assert.equal(radar.corner.left, 400, 'measured once a second while the screen stays the same');
    globalThis.innerWidth = 932;
    assert.equal(radar.corner.left, 740);
  } finally { delete globalThis.innerWidth; delete globalThis.innerHeight; }
});
