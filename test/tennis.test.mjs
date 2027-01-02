// The serves of the tennis court (client/games/tennis/rules.js): the flight of the ball, and whole games against the star.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURT, DROPPED, EFFECTS, GAUGE, Game, OVER, POINTS, boxOf, dice, serve } from '../client/games/tennis/rules.js';

const middle = (effect) => (EFFECTS[effect].zone[0] + EFFECTS[effect].zone[1]) / 2;
const hit = (effect, target, { gauge = middle(effect), side = 1 } = {}) => serve({ target, effect, gauge, side, chance: () => 0.5 });

// Plays a whole game. pick(game, chance): { effect, x, y }; shaky: how far from the zone the thumb lets go
function play(seed, pick, shaky = 0) {
  const chance = dice(seed * 77), told = [], g = new Game({ seed, tell: (kind) => told.push(kind) });
  let gauge = 0, p;
  for (let i = 0; g.phase !== 'over'; i++) {
    assert.ok(i < 60 * 300, 'the game never ends');
    if (g.phase === 'ready') {
      p = pick(g, chance); // where one wants to serve; one only aims once the ball is up
      g.choose(p.effect);
      gauge = middle(g.effect) + (chance() + chance() + chance() - 1.5) * shaky;
      g.press();
    } else if (g.phase === 'toss') { g.aim(p.x, p.y); if (g.gauge >= gauge) g.release(); }
    g.update(1 / 60);
  }
  return { g, told };
}
const games = (pick, shaky, n = 60) => {
  const sum = { ace: 0, touched: 0, back: 0, double: 0 };
  for (let s = 1; s <= n; s++) for (const p of play(s, pick, shaky).g.points) sum[p] += 1 / n;
  return sum;
};

test('a serve let go in the green falls where one aims, whatever the effect and the side', () => {
  for (const effect of Object.keys(EFFECTS)) for (const side of [1, -1]) for (const x of [0.4, 2, 3.9]) {
    const s = hit(effect, [-side * x, 6], { side });
    assert.equal(s.fault, null, `${effect} ${x}`);
    assert.ok(Math.hypot(s.marks[0].x + side * x, s.marks[0].y - 6) < 0.15, `${effect} falls at ${s.marks[0].x}, ${s.marks[0].y}`);
  }
});

test('flat and short goes into the net, a kick passes over it; too late goes long, too early is slow', () => {
  assert.equal(hit('flat', [-2, 4]).fault, 'net');
  assert.equal(hit('kick', [-2, 4]).fault, null);
  assert.equal(hit('flat', [-2, 6], { gauge: 1.05 }).fault, 'long');
  assert.ok(hit('flat', [-2, 6], { gauge: 0.5 }).speed < hit('flat', [-2, 6]).speed - 20);
});

test('a slice leaves to the left, a kick jumps to the right and higher', () => {
  const far = (effect) => hit(effect, [-2, 6]).path.find((p) => p[1] > COURT.half);
  const [flat, slice, kick] = ['flat', 'slice', 'kick'].map(far);
  assert.ok(slice[0] < flat[0] - 0.4 && kick[0] > flat[0] + 0.4, `${slice[0]} ${flat[0]} ${kick[0]}`);
  assert.ok(kick[2] > flat[2] + 0.5);
});

test('one aims while the ball is up, not before; the target may go a little over the lines, and that is a fault', () => {
  const g = new Game(), [a, b] = boxOf(g.side), start = [...g.target];
  assert.ok(Math.abs(start[0] - (a + b) / 2) < 0.01 && start[1] < COURT.box, 'the middle of the box');
  g.aim(a, 3);
  assert.deepEqual(g.target, start);
  g.press();
  for (const [x, y] of [[-50, 50], [50, -50], [0, 0]]) {
    g.aim(x, y);
    assert.ok(g.target[0] >= a - OVER && g.target[0] <= b + OVER && g.target[1] > 0 && g.target[1] <= COURT.box + OVER);
  }
  assert.equal(hit('flat', [a - OVER, 6]).fault, 'wide');
  assert.equal(hit('flat', [b + OVER, 6]).fault, 'wide');
  // whatever ends a ball that was not hit, the next one starts from the middle again
  for (const end of [() => g.cancel(), () => g.release(), () => { while (g.phase === 'toss') g.update(1 / 60); }]) {
    if (g.phase === 'ready') g.press();
    g.aim(a, 6);
    end();
    assert.deepEqual([g.phase, g.target], ['ready', start]);
  }
  assert.deepEqual(g.points, []);
});

test('the same game for the same number, ten points, one side after the other', () => {
  const pick = (g, c) => ({ effect: 'flat', x: -g.side * 4 * c(), y: 6 });
  const a = play(5, pick, 0.2), b = play(5, pick, 0.2);
  assert.deepEqual(a.g.points, b.g.points);
  assert.equal(a.g.points.length, POINTS);
  assert.equal(a.told.filter((k) => k === 'over').length, 1);
});

test('two faults lose the point, and a ball that is not hit is not a fault', () => {
  const { g, told } = play(1, () => ({ effect: 'flat', x: 0, y: 2.2 }));
  assert.deepEqual(g.points, Array(POINTS).fill('double'));
  assert.equal(told.filter((k) => k === 'fault').length, POINTS);
  const idle = new Game();
  idle.press();
  for (let t = 0; t < GAUGE * DROPPED + 0.1; t += 1 / 60) idle.update(1 / 60);
  assert.equal(idle.phase, 'ready');
  idle.press(); idle.update(0.05); assert.equal(idle.release(), false); // a tap
  assert.deepEqual([idle.phase, idle.second, idle.points], ['ready', false, []]);
});

test('the star gets most balls back: one has to serve where they are not', () => {
  const centre = games((g) => ({ effect: 'flat', x: -g.side * 2, y: 6 }), 0.12);
  assert.ok(centre.ace < 0.5, `aces in the middle: ${centre.ace}`);
  const same = games((g) => ({ effect: 'flat', x: -g.side * 4, y: 6 }), 0.12);
  const away = games((g) => ({ effect: g.second ? 'slice' : 'flat', x: -g.side * (Math.abs(g.star) > 3.05 ? 0.2 : 3.9), y: 6 }), 0.12);
  assert.ok(away.ace > same.ace * 2, `looking at them: ${away.ace}; always the same: ${same.ace}`);
  assert.ok(away.ace > 1.8 && away.ace < 4.5, `aces of somebody who looks: ${away.ace}`);
});

test('each effect is worth choosing, and none of them wins without looking at the star', () => {
  const away = (first, second = first) => (g) => ({ effect: g.second ? second : first, x: -g.side * (Math.abs(g.star) > 3.05 ? 0.2 : 3.9), y: 5.9 });
  for (const effect of Object.keys(EFFECTS)) {
    const { ace } = games(away(effect), 0.12);
    assert.ok(ace > 1.5 && ace < 5, `${effect}: ${ace}`);
    for (const x of [0.2, 3.9]) { const blind = games((g) => ({ effect, x: -g.side * x, y: 5.9 }), 0.12).ace; assert.ok(blind < 2.5, `${effect}, always at ${x}: ${blind}`); }
  }
  // the kick is the safe one: with a thumb that shakes, it is the second ball to play
  const [flat, kick] = ['flat', 'kick'].map((second) => games(away('flat', second), 0.25, 150));
  assert.ok(kick.double < flat.double && kick.ace > flat.ace, `second ball, aces: ${kick.ace} against ${flat.ace}; double faults: ${kick.double} against ${flat.double}`);
});

test('a hand that aims while it watches the gauge makes few aces, and a better one makes more', () => {
  // inside: how far from the line it dares to aim, sx: how far from there it goes, m
  const hand = (inside, sx, shaky) => games((g, c) => ({ effect: 'slice', x: -g.side * (Math.abs(g.star) > 3.05 ? inside : COURT.single - inside) + (c() + c() + c() - 1.5) * 2 * sx, y: 5.6 }), shaky, 100);
  const usual = hand(0.5, 0.42, 0.14), good = hand(0.25, 0.15, 0.06);
  assert.ok(usual.ace > 1 && usual.ace < 2.6, `usual: ${usual.ace}`);
  assert.ok(good.ace > usual.ace + 0.7 && good.ace < 4.5, `good: ${good.ace}`);
});

test('the head of the star is made in short steps, and is light from the other end of the court', async () => {
  const { registerHooks } = await import('node:module');
  registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
  const kept = globalThis.document, pen = (page) => new Proxy({}, { get: (_, k) => (k === 'canvas' ? page : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) : () => {}), set: () => true });
  globalThis.Path2D ??= class {};
  const page = () => { const c = { getContext: () => pen(c) }; return c; };
  globalThis.document = { createElement: page, createElementNS: page };
  try {
    const { sculpt } = await import('../client/games/tennis/head.js');
    const steps = [[], [], []]; // the same work three times: what the computer does meanwhile does not last
    let top;
    for (const took of steps) for (const work = sculpt(); ;) { const from = performance.now(), { done, value } = work.next(); took.push(performance.now() - from); if (done) { top = value; break; } }
    const longest = steps[0].map((_, i) => Math.min(...steps.map((s) => s[i])));
    assert.ok(longest.length > 300, `${longest.length} steps`);
    assert.ok(Math.max(...longest) < 15, `step ${longest.indexOf(Math.max(...longest))} takes ${Math.max(...longest).toFixed(1)} ms`);
    const [fine, light] = top.children[0].children.map((g) => g.children.reduce((n, { geometry: { index, attributes } }) => n + (index ?? attributes.position).count / 3, 0));
    assert.ok(fine < 85000 && light < 18000, `${fine} triangles close, ${light} from afar`);
    // the light one stays in the memory of whoever walked by: corners are shared, not written again for each triangle
    const weight = top.children[0].children[1].children.reduce((n, { geometry: { index, attributes } }) => n + [index, ...Object.values(attributes)].reduce((m, a) => m + (a?.array.byteLength ?? 0), 0), 0);
    assert.ok(top.children[0].children[1].children.every((o) => !o.material.map), 'whoever only walks by has no picture of the face to hold, nor a program for it');
    assert.ok(weight < 450000, `${weight} bytes from afar`);
    for (const { geometry } of top.children[0].children.flatMap((g) => g.children)) assert.ok(geometry.attributes.position.array.every(Number.isFinite), 'every point is somewhere');
  } finally { globalThis.document = kept; }
});
