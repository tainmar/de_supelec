// What a visitor does on a phone, played by a robot with real touches. Each scenario has its own page and its own server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { Phone, ROOT, sleep, startServer } from './browser.mjs';
import { wire } from './wire.mjs';
import { ACTS, GATES } from '../../shared/campus.js';

const BUDGETS = JSON.parse(fs.readFileSync(new URL('./budgets.json', import.meta.url), 'utf8'));
const PATHS = JSON.parse(fs.readFileSync(new URL('../../maps/campus.paths.json', import.meta.url), 'utf8'));
const text = (phone, selector) => phone.page.locator(selector).first().innerText();
const angle = (from, to) => (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;

// Buttons that leave the screen, are too small for a thumb, or cover one another.
const misplaced = (phone, root) => phone.page.evaluate((root) => {
  const shown = [...document.querySelectorAll(`${root} button, ${root} a[href], ${root} select, ${root} input:not([type=radio]):not([type=checkbox])`)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  const boxes = shown.map((e) => ({ name: e.id || e.dataset.t || e.className || e.textContent.trim(), r: e.getBoundingClientRect() })).filter(({ r }) => r.width && r.height), out = [];
  for (const [i, { name, r }] of boxes.entries()) {
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${name} leaves the screen`);
    if (Math.min(r.width, r.height) < 28) out.push(`${name} is only ${Math.round(r.width)}x${Math.round(r.height)}`);
    for (const { name: other, r: q } of boxes.slice(i + 1)) {
      const w = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
      if (w > 0 && h > 0 && w * h > 0.2 * Math.min(r.width * r.height, q.width * q.height)) out.push(`${name} covers ${other}`);
    }
  }
  return out;
}, root);

// Where the pictures of Rennes are taken: feet, and which way one looks.
const RENNES_VIEWS = [
  ['Rennes, the car park', [-33000, 800, 201], -25], ['Rennes, under the roof of the forecourt', [-31120, 200, 186], 10], ['Rennes, the car park behind the pillars', [-30850, 100, 184], 187], ['Rennes, the hall', [-30640, 600, 187], 0],
  ['Rennes, the lecture theatre', [-29320, 600, 187], 0], ['Rennes, the garden', [-29800, -800, 21], 60], ['Rennes, the cafeteria', [-29440, -1200, 187], -40], ['Rennes, the gym', [-31360, -1760, 18], -35],
  ['Rennes, the entrance of the site from the street', [-24740, -6460, 18], 127],
];

// The same at Metz; the heaviest is seen from the road.
const METZ_VIEWS = [
  ['Metz, the forecourt', [-62920, 100, 183], 181], ['Metz, the hall', [-64784, 0, 187], 180], ['Metz, the library', [-64872, 416, 187], 128], ['Metz, the top of the lecture theatre', [-65680, 1208, 187], 163],
  ['Metz, the cafeteria', [-66036, -1064, 187], -62], ['Metz, the restaurant', [-65304, -1624, 19], 190], ['Metz, the gym', [-65760, -780, 19], 112], ['Metz, the lawn', [-67080, 520, 15], 62], ['Metz, the car park', [-63000, 2440, 217], 245], ['Metz, the road', [-61320, 8, 214], 180],
];

// Where the dark glass of the fronts is seen from close: where one stands, where one looks, and the middle of some panes.
const PANES = [
  ['beside the south doors', [200, -1880, 239], 60, [[289, -1782, 308], [322, -1782, 323], [354, -1782, 308]]],
  ['the north front', [700, 5400, 113], -73, [[1557, 4093, 325], [1663, 4093, 471]]],
  ['the residence', [-7528, -700, 64], -90, [[-7784, -1194, 363], [-7528, -1194, 242]]],
];

// Small and large phones, both ways up, and a tablet.
const SIZES = [[667, 375], [844, 390], [932, 430], [375, 667], [430, 932], [1024, 768]];
// Where a phone draws the most, x, y, feet, yaw: by the library, from the cafeteria, from the lawn beside the library, in the main hall, towards the halls of residence
const HEAVIEST = [[-1056, 1584, 239, 146], [-1056, 1931, 239, 146], [-563, -343, 238, 236], [-1056, 2217, 239, 191], [-900, 2750, 239, 230], [-2000, 3100, 61, 270], [80, -464, 238, 191], [-151, -2060, 238, 146], [-4936, -704, 61, 56]];
// The campuses whose first people were the heaviest, of 24 (31 December 2026).
const DAYS = [2, 4, 5, 15];

// Through the gate before the school to another campus, around it, and back. Then straight there, by its address.
async function throughGate(phone, { shot, note }, to, name, views) {
  const arrive = async (map) => {
    await phone.until((map) => window.__S?.mapId === map && window.__S.mapReady && window.__S.pred, { seconds: 120, ms: 4, arg: map });
    await phone.settle();
  };
  const seen = async (what) => { const { black } = await phone.look(); assert.ok(black < 0.5, `${what}: ${black} is black`); await phone.frames(1, 0.001, { drawn: true }); await shot(what); };
  const gateOf = (map, to) => GATES[map].find((g) => g.to === to);
  const near = async (map, to) => { const [x, y] = await phone.at(), [gx, gy] = gateOf(map, to).at; return Math.hypot(x - gx, y - gy); };
  await phone.enter();
  const front = (map, to, far) => { const { at: [x, y, z], yaw } = gateOf(map, to), a = yaw * Math.PI / 180; return [x + Math.cos(a) * far, y + Math.sin(a) * far, z]; };
  await phone.stand(front('campus', to, 200), gateOf('campus', to).yaw + 180);
  assert.ok(!await phone.visible('.t-action'), 'too far from the gate');
  await phone.walk([front('campus', to, 50)]);
  assert.equal(await text(phone, '.t-action'), `Partir au campus de ${name}`);
  await seen(`the gate of Gif to ${name}`);
  await phone.seconds(0.5); // one reads it: pressed any sooner, it was perhaps for « Parler »
  await phone.tap('.t-action');
  await arrive(to);
  assert.ok(await near(to, 'campus') < 200, 'one comes out of the gate');
  assert.match(phone.page.url(), new RegExp(`/\\?${to}$`), 'a reload would stay there');
  await seen(`${name}, on arrival`);
  // the hall, the lecture theatre, the garden: nothing black, nothing missing, and within what a phone can draw
  const most = [], heavy = [];
  for (const [view, at, yaw] of views) {
    await phone.stand(at, yaw);
    const asks = await phone.hide(), seen = await phone.look();
    await shot(view);
    assert.ok(seen.black < 0.5 && seen.same < 0.7, `${view}: ${JSON.stringify(seen)}`);
    most.push(`${view} ${asks.draws} / ${Math.round(asks.triangles / 1000)} k`);
    for (const what of ['draws', 'triangles']) if (asks[what] > BUDGETS[what].limit) heavy.push(`${view}: ${asks[what]} ${what}, the limit is ${BUDGETS[what].limit}`);
  }
  note(`draws / triangles: ${most.join(', ')}`);
  assert.deepEqual(heavy, []);
  // a football match is played at Gif: whoever joins it from here goes there first (see joinNotice)
  await phone.stand(front(to, 'campus', 50), gateOf(to, 'campus').yaw + 180);
  await phone.seconds(0.5); // one reads the button first: whoever passes by may have been under it a moment ago, see client/press.js
  assert.equal(await text(phone, '.t-action'), 'Rentrer au campus de Gif');
  await phone.seconds(0.5); // one reads the button first: a press of what has just appeared does nothing (see READ in press.js)
  await phone.tap('.t-action');
  await arrive('campus');
  assert.ok(await near('campus', to) < 200);
  const straight = await Phone.open(phone.context.browser(), phone.server, { query: to });
  await straight.enter();
  assert.equal(await straight.page.evaluate(() => window.__S.mapId), to);
  phone.problems.push(...straight.problems);
  await straight.close();
}

// What a phone draws in each of these views, just after turning there.
async function heavyViews(phone, tell) {
  const seen = [];
  for (const at of HEAVIEST) {
    const [x, y, z, yaw] = at;
    await phone.stand([x, y, z], yaw);
    const { draws, triangles } = await phone.turn(yaw);
    tell('draws', draws); tell('triangles', triangles);
    seen.push({ at, draws, triangles });
  }
  return seen;
}

// The « Trophée Ricard », as whoever drinks sees it: how many ticks until a sip is due in the ring, how long the finger stays down
// on that one (`hold`, 0 for a sip), and the glasses whose long gulp the track shows now with what it asks. Null while it opens, or when a neighbour drinks.
const glass = () => {
  const { visit: v } = window.__S.games.get('relais'), r = v?.race;
  if (!r?.ready || !v.stage?.seats.every(Boolean) || v.screen.veil.classList.contains('on')) return null;
  if (r.state.over) return { over: true };
  const { mine, rules } = r, every = rules.paces[mine.pace], tick = r.lesson ? v.tick : r.tick(performance.now()), since = tick - mine.beat;
  const slams = (v.screen.shown ?? []).filter((n) => n.slam && n.label).map((n) => n.glass);
  const hold = (mine.pace >= rules.glotte && mine.left === rules.glass ? rules.block : mine.left <= rules.sips[0] ? 1 : 0) * every;
  return r.myTurn ? { left: since < 0 ? -since : (every - since % every) % every, late: since < 0 ? Infinity : since % every, glass: mine.glass, hold, way: hold ? 1 : 0, down: !!mine.told?.held, lesson: !!r.lesson, tick, every, slams } : null;
};
// What is wrong with the track: it is whole on the screen, between the thumbs, clear of everything else that is written there,
// and what is owed next is on it.
const trackOff = () => {
  const { screen, race: { mine, rules } } = window.__S.games.get('relais').visit, r = screen.lane.getBoundingClientRect(), out = [], where = `${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} of ${innerWidth}x${innerHeight}`;
  if (!screen.lane.checkVisibility() || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`the track is cut: ${where}`);
  if (innerWidth > innerHeight && Math.min(r.left, innerWidth - r.right) < 80) out.push(`the track is under a thumb: ${where}`);
  for (const other of ['.board', '.leave', '.lesson', '.turn', '.hint']) {
    const e = screen.box.querySelector(other), q = e.getBoundingClientRect();
    if (e.checkVisibility() && q.width && Math.min(r.right, q.right) > Math.max(r.left, q.left) && Math.min(r.bottom, q.bottom) > Math.max(r.top, q.top)) out.push(`the track is under ${other}: ${where}`);
  }
  const owed = screen.shown.filter((n) => (n.x > 0 || n.end > 0) && n.x < r.width); // a long gulp is there until its end
  if (!owed.length) out.push('nothing of what is owed is on the track');
  const ends = mine.glass === rules.drinkers.length - 1 && (mine.left <= rules.sips[0] || mine.pace >= rules.glotte); // the last gulp: nothing comes after it
  if (owed.length && !ends && !owed.some((n) => n.x > 60 || (n.slam && n.end > 60))) out.push('only what is due now is on the track: nothing is seen coming');
  return out;
};
// The faces that what is written hides: of the six who drink and of those who watch, under the glasses of both teams or
// under whose turn it is. Each is "who under what".
const hiddenFaces = () => {
  const { stage, screen } = window.__S.games.get('relais').visit, { camera } = window.__S, out = [];
  const bodies = [...stage.seats.map((b, i) => [b, 'drinker ' + i]), ...stage.crowd.all.map((one) => [one.body, 'spectator ' + one.spec.id])].filter(([b]) => b?.root.visible);
  for (const [b, who] of bodies) {
    const at = b.root.localToWorld(b.head.mouth.clone().setY(b.head.mouth.y + 2.5)), top = b.root.localToWorld(b.head.top.clone());
    const far = at.distanceTo(top), p = at.clone().project(camera), q = top.clone().project(camera);
    if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1) continue;
    const x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight, r = Math.max(6, Math.hypot((q.x - p.x) * innerWidth, (q.y - p.y) * innerHeight) / 2 * (5 / Math.max(far, 1)));
    for (const sel of ['.board', '.turn']) {
      const e = screen.box.querySelector(sel), box = e.getBoundingClientRect();
      if (e.checkVisibility() && box.width && e.textContent !== '' && x > box.left - r && x < box.right + r && y > box.top - r && y < box.bottom + r) out.push(`${who} under ${sel} at ${innerWidth}x${innerHeight}`);
    }
  }
  return out;
};
// A thumb comes down, stays for `hold` ticks, which `wait(ticks)` lets go by, and leaves. mid(): called halfway.
async function sip(phone, hold = 0, wait = null, mid = null) {
  const x = phone.width * 0.85, y = phone.height * 0.6; // where a thumb is
  await phone.down(3, x, y);
  if (hold) { await wait(Math.floor(hold / 2)); await mid?.(); await wait(hold - Math.floor(hold / 2)); }
  await phone.up(3);
}
// The table as this page has it.
// Each of the six at the table with their hand on a glass (ready), with it at the lips (half full), and as the last drop falls
// (empty): what their skin does, in the space of their glass. touch: how far the hand is from it, less than 0 in it, for the
// palm and for the worst finger; lips: from the edge of the glass to the nearest skin of the face; face: how deep the face is
// in the glass, under its edge; table: how many points of the body are in the top of the table; feet: how far they slid.
const drinking = () => {
  const { stage, table: { glasses }, race: { rules } } = window.__S.games.get('relais').visit, T = 1e5, out = [], { inner } = stage.seats[0], v = inner.position.clone(), { high, wide, narrow } = glasses.shape;
  for (const [seat, b] of stage.seats.entries()) {
    const side = Math.floor(seat / 3), n = seat % 3, glass = glasses.all[(side === stage.side ? 0 : 6) + n], feet = {};
    for (const state of ['ready', 'half', 'empty']) {
      const other = { glass: 0, left: rules.glass, pace: 0, choked: false, beat: T - 138, perfect: 0, kept: 0, drinker: 0, told: null }, team = { ...other, glass: n, left: { ready: 1, half: 0.5, empty: 0.06 }[state] * rules.glass };
      stage.over = null;
      stage.start([0, 1].map((s) => (s === side ? { ...team, left: rules.glass } : other)));
      const line = stage.lines[side], g = line.glasses[n];
      g.from = state === 'ready' ? T + 50 : T - 200;
      if (state === 'half') { team.told = line.told = { tick: T - 3, verdict: 0, passed: null, held: false }; g.sips.push({ tick: T - 60, was: rules.glass, left: 0.6 * rules.glass }, { tick: T - 3, was: 0.6 * rules.glass, left: 0.5 * rules.glass }); }
      if (state === 'empty') { team.told = line.told = { tick: T - 30, verdict: 0, passed: null, held: true }; g.sips.push({ tick: T - 30, was: team.left, left: 0, over: 30, until: Infinity }); }
      for (let i = 0; i < 60; i++) stage.draw([0, 1].map((s) => (s === side ? team : other)), T, 1 / 60, () => {});
      b.root.updateMatrixWorld(true);
      const { position, skinIndex, skinWeight } = b.mesh.geometry.attributes, names = b.mesh.skeleton.bones.map((x) => x.name.replace('Bip01_', '')), inv = glass.turn.clone().invert(), here = { palm: 9, finger: 9, lips: state === 'ready' ? 0 : 9, face: 0, table: 0 }, edge = v.clone().set(0, high - 0.12, wide - 0.05);
      for (let i = 0; i < position.count; i++) {
        let m = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, m)) m = k;
        const name = names[skinIndex.getComponent(i, m)];
        glasses.root.worldToLocal(b.mesh.localToWorld(b.mesh.applyBoneTransform(i, v.fromBufferAttribute(position, i))));
        if (Math.abs(v.x) < 51 && Math.abs(v.z) < 17.5 && v.y > 27.5 && v.y < 29) here.table++;
        v.sub(glass.at).applyQuaternion(inv);
        const r = Math.hypot(v.x, v.z), off = r - narrow - (wide - narrow) * v.y / high, along = v.y > 0 && v.y < high;
        if (along && name === 'R_Hand') here.palm = Math.min(here.palm, off);
        if (along && name.startsWith('R_Finger')) here.finger = Math.min(here.finger, off);
        if (name === 'Head' && state !== 'ready') { here.lips = Math.min(here.lips, v.distanceTo(edge)); if (along && off < 0) here.face = Math.max(here.face, high - v.y); }
      }
      for (const k of ['L_Foot', 'R_Foot']) { b.placeOf(b.bones[k], v); feet[k] ??= v.clone(); here.feet = Math.max(here.feet ?? 0, feet[k].distanceTo(v)); }
      out.push({ look: b.look, state, ...Object.fromEntries(Object.entries(here).map(([k, x]) => [k, +x.toFixed(2)])) });
    }
  }
  return out;
};

// In the page: a glass from the table to the lips and back, tick by tick, and the last one of a race. end: it is 'won', 'lost' in the
// middle of our glass, or 'close': we empty ours as they win. For each of
// the six and of those who watch: the worst jolt of a hand (how much its way changes from one tick to the next, in units), when, and how
// deep the glass goes in their head while it is not on it. The hand that slams a glass stops dead, as it should: it is left out then.
// early: the finger left the last gulp too early, and a drop stays; left: what is then in the glass on the head.
const moving = ({ n, end, early }) => {
  const { stage, table: { glasses }, race: { rules } } = window.__S.games.get('relais').visit, T = 2e5, FIRST = 20, PACE = rules.paces[5], GULPS = 6, END = FIRST + (GULPS - 1) * PACE, v = stage.root.position.clone(), { high, wide, narrow } = glasses.shape;
  const side = stage.side, base = { glass: n, left: rules.glass, pace: 5, choked: false, beat: T + FIRST, perfect: 0, kept: 0, drinker: 0, told: null }, theirs = { ...base, glass: end ? 5 : 0, beat: end ? T + FIRST : T + 9999 };
  stage.start([0, 1].map((s) => ({ ...(s === side ? base : theirs) })));
  const line = stage.lines[side], beaten = end && end !== 'won', crowd = stage.crowd.all.filter((c) => !c.late), all = [...stage.seats.map((b, seat) => ({ look: b.look, seat, b })), ...crowd.map((c) => ({ look: c.body.look, seat: c.spec.role, b: c.body }))].map((o) => ({ ...o, jolt: 0, head: 0, L: [], R: [] })), one = rules.drinkers[n] + side * 3;
  for (let t = -60; t < END + 130; t++) {
    const gulps = Math.max(0, Math.min(end === 'lost' ? 3 : GULPS, Math.floor((t - FIRST) / PACE) + 1)), team = { ...base }, other = { ...theirs }, k = T + FIRST + (gulps - 1) * PACE;
    line.glasses[n].from = T;
    if (end) stage.lines[1 - side].glasses[5].from = T;
    if (end && t >= FIRST) { // they drink as we do; beaten, they stop in the middle
      const of = Math.min(beaten ? GULPS : 3, Math.floor((t - FIRST) / PACE) + 1), at = T + FIRST + (of - 1) * PACE;
      Object.assign(other, { glass: of === GULPS ? 6 : 5, left: of === GULPS ? rules.glass : Math.round(rules.glass * (1 - of / GULPS)), told: { tick: at, verdict: 0, passed: of === GULPS ? true : null, held: false }, beat: at + PACE });
    }
    if (gulps) { team.left = Math.round(rules.glass * (1 - gulps / GULPS)); team.told = { tick: k, verdict: 0, passed: gulps === GULPS ? true : null, held: false }; team.beat = k + PACE; if (gulps === GULPS) { team.glass = n + 1; team.left = rules.glass; } }
    if (end && t === END + 2) stage.end(end === 'won' ? side : 1 - side, T + t);
    if (early && t === END + 1) line.glasses[n].sips = [{ tick: T + END - 24, was: rules.glass, left: 0, over: 26, until: T + END }];
    stage.draw([0, 1].map((s) => (s === side ? team : other)), T + t, 1 / 64, () => {});
    for (const o of all) for (const h of ['L', 'R']) {
      const p = o.b.placeOf(o.b.bones[`${h}_Hand`], v.clone()), w = o[h];
      w.push(p);
      if (t < -20 || (h === 'R' && o.seat === one && !end && t > END && t < END + 15)) continue;
      const [x, y] = w.slice(-3), jolt = Math.hypot(p.x - 2 * y.x + x.x, p.y - 2 * y.y + x.y, p.z - 2 * y.z + x.z);
      if (jolt > o.jolt) { o.jolt = jolt; o.when = `${h} ${t - END}`; }
    }
    if (end && t > FIRST && t < END + 24) { // then it is on the hair
      const o = all[one], { b } = o, g = glasses.all[(side === stage.side ? 0 : 6) + n], inv = g.turn.clone().invert(), { position, skinIndex, skinWeight } = b.mesh.geometry.attributes;
      b.root.updateMatrixWorld(true);
      o.skin ??= Array.from({ length: position.count }, (_, i) => i).filter((i) => { let m = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, m)) m = k; return b.mesh.skeleton.bones[skinIndex.getComponent(i, m)].name.endsWith('Head'); });
      for (const i of o.skin) {
        glasses.root.worldToLocal(b.mesh.localToWorld(b.mesh.applyBoneTransform(i, v.fromBufferAttribute(position, i)))).sub(g.at).applyQuaternion(inv);
        if (v.y < 0 || v.y > high) continue;
        const deep = Math.min(high - v.y, narrow + (wide - narrow) * v.y / high - Math.hypot(v.x, v.z));
        if (deep > o.head) { o.head = deep; o.at = t - END; }
      }
    }
  }
  const { left } = glasses.all[(side === stage.side ? 0 : 6) + n];
  return all.map(({ look, seat, jolt, when, head, at }) => ({ look, seat, one: seat === one, left: seat === one && end && end !== 'lost' ? left : 0, jolt: +jolt.toFixed(1), when, head: +head.toFixed(2), at }));
};

const table = (phone) => phone.page.evaluate(() => { const { race } = window.__S.games.get('relais').visit; return { side: race.side, code: race.code, teams: race.teams.map(({ glass, left, perfect, kept }) => [glass, left, perfect, kept]) }; });

// A server whose time passes as the clock does, or faster: a minute goes by while the phone waits a few seconds.
// seed: another crowd.
async function fastServer(seed = 1) {
  const server = await startServer({ seed }), hand = new WebSocket(server.url.replace('http', 'ws') + '/ws'), { stop } = server;
  await new Promise((ok) => { hand.on('open', ok); });
  let last = performance.now(), due = 0;
  const clock = setInterval(() => {
    const now = performance.now();
    due += (now - last) * 0.064 * server.speed;
    last = now;
    if (due >= 1) hand.send(JSON.stringify({ t: 'test', ticks: Math.floor(due), brief: true }));
    due %= 1;
  }, 8);
  return Object.assign(server, { seed: null, speed: 1, stop() { clearInterval(clock); hand.terminate(); stop(); } });
}

// Another phone, in real time, on a network that can fail. play(phone, network, server)
async function onABadNetwork(first, query, play, start = () => startServer({ seed: null }), options = {}) {
  const server = await start(), network = await wire(server.url);
  try {
    const phone = await Phone.open(first.context.browser(), { ...server, url: network.url }, { query, ...options });
    await play(phone, network, server);
    // what Chrome says of a network that fails is not a mistake of the page
    first.problems.push(...phone.problems.filter((p) => !/WebSocket connection to|ERR_(CONNECTION|EMPTY|INTERNET|NETWORK|SOCKET)/.test(p)), ...server.said);
    await phone.close();
  } finally { network.close(); server.stop(); }
}
const cutShown = (phone) => phone.visible('#cut');
async function cutAndBack(phone, network, { hush = false, seconds = 4, shot } = {}) {
  assert.ok(!await cutShown(phone));
  if (hush) network.hush(true); else network.cut(); // the page calls again after six seconds: nobody answers before one has looked
  await phone.until(() => document.getElementById('cut').checkVisibility(), { seconds: 8 });
  assert.equal(await text(phone, '#cut'), 'Reconnexion…');
  await shot?.();
  assert.ok(await cutShown(phone), 'the network came back while one was looking');
  if (hush) network.open(); else { await sleep(seconds * 1000); network.mend(); }
  await phone.until(() => !document.getElementById('cut').checkVisibility(), { seconds: 20 });
}

async function cutOff(phone, network) {
  network.cut();
  await phone.until(() => document.getElementById('cut').checkVisibility(), { seconds: 8 });
}
async function backAgain(phone, network) {
  network.mend();
  await phone.until(() => !document.getElementById('cut').checkVisibility(), { seconds: 20 });
}

// Without news everybody stands still, and no step is heard. How they stand: the stride of each player, and how many of the
// inhabitants walk. at: where they are.
const stance = (phone) => phone.page.evaluate(() => {
  const { foot, self, pred, bodies, people } = window.__S;
  const strides = foot.playing ? foot.stage.bodies.map((b) => b.model.gait.phase) : [self, ...[...bodies.values()].map((b) => b.model)].map((m) => m.gait.phase);
  const at = foot.playing ? foot.stage.bodies.flatMap(({ root: { position: p } }) => [p.x, p.z]) : [...pred.origin, ...[...bodies.values(), ...people.all.values()].flatMap((b) => b.pos ?? [])];
  return { heard: window.__heard, strides, at, speed: foot.playing ? 0 : Math.hypot(...pred.velocity), walkers: foot.playing ? 0 : [...people.all.values()].filter((p) => p.pos && (p.act === 1 || p.act === 2)).length };
});
// Lets the page draw that many seconds. A computer that is busy elsewhere may draw nothing for a while: that does not count,
// the game itself does not count more than a quarter of a second for a picture.
const drawn = (phone, seconds) => phone.page.evaluate((ms) => new Promise((ok) => {
  let last = performance.now(), sum = 0;
  const next = (now) => { sum += Math.min(250, Math.max(0, now - last)); last = now; if (sum < ms) requestAnimationFrame(next); else ok(); };
  requestAnimationFrame(next);
}), seconds * 1000);
async function assertStill(phone) {
  await drawn(phone, 0.7); // the last step ends
  const before = await stance(phone);
  await drawn(phone, 0.7);
  const after = await stance(phone), seen = JSON.stringify([before, after]);
  assert.equal(after.heard, before.heard, 'no sound');
  assert.ok(before.strides.length && before.strides.every((s, i) => Math.abs(s - after.strides[i]) < 0.01), seen);
  assert.ok(before.at.length === after.at.length && before.at.every((v, i) => Math.abs(v - after.at[i]) < 0.5), 'nobody slides: ' + seen);
  assert.deepEqual([before.speed, before.walkers, after.speed, after.walkers], [0, 0, 0, 0], seen);
}
const listen = (phone) => phone.page.evaluate(() => {
  window.__heard = 0;
  const { prototype } = AudioBufferSourceNode, { start } = prototype;
  prototype.start = function (...a) { window.__heard++; return start.apply(this, a); };
});

// The game as it is, but for the title of its page: what a deployment puts in place of a server.
async function updatedServer() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'supelec-')), link = (what) => fs.symlinkSync(path.join(ROOT, what), path.join(root, what));
  for (const folder of ['maps', 'models', 'places', 'shared', 'vendor']) link(folder);
  fs.mkdirSync(path.join(root, 'client'));
  for (const name of fs.readdirSync(path.join(ROOT, 'client'))) if (name !== 'index.html') link(`client/${name}`);
  fs.writeFileSync(path.join(root, 'client/index.html'), fs.readFileSync(path.join(ROOT, 'client/index.html'), 'utf8').replace(/<title>.*?<\/title>/, '<title>La suite</title>'));
  const server = await startServer({ seed: null, root }), { stop } = server;
  return Object.assign(server, { stop() { stop(); fs.rmSync(root, { recursive: true }); } });
}

// Somebody else on the campus, who walks in circles.
function walker(url, name) {
  const ws = new WebSocket(url.replace('http', 'ws') + '/ws');
  let seq = 0, timer;
  ws.on('open', () => {
    ws.send(JSON.stringify({ t: 'campus', name }));
    timer = setInterval(() => ws.send(JSON.stringify({ t: 'c', c: [[++seq, 0, seq * 2 % 360, 128, 0, 0]] })), 1000 / 64);
  });
  return () => { clearInterval(timer); ws.close(); };
}

// What a newcomer sees of the student who shows them around, and how they walk behind: see `newcomer` and `company`.
function shownAround(phone) {
  const g = {
    stage: () => phone.page.evaluate(() => window.__S.guide.lesson?.stage ?? 'over'),
    guide: () => phone.page.evaluate(() => { const { guide, people } = window.__S; return people.all.get(guide.who)?.pos ?? null; }),
    shown: (words, seconds = 12) => phone.until((w) => document.querySelector('#guideHint:not(.hidden):not(.made)') && document.getElementById('guideText').textContent.includes(w), { seconds, arg: words, ms: 60 }),
    // the check turns them, not their thumb: it does not count as having looked round, wherever one arrives on the forecourt
    async face([x, y]) { const at = await phone.at(); await phone.page.evaluate((yaw) => { const { lesson } = window.__S.guide; window.__S.yaw = yaw; if (lesson?.last) lesson.last.yaw = yaw; }, (angle(at, [x, y]) + 360) % 360); },
    // behind them, as anybody would: towards them, not closer than a few steps, and up to them when they stand and wait
    // (as in crates/server/tests/guide.rs). each(at): at every step
    async follow(until, seconds, { short = () => false, each } = {}) {
      let was = null, stood = 0;
      for (let t = 0; !until.includes(await g.stage()) && !short(await phone.at()); t++) {
        assert.ok(t * 8 < seconds * 64, `still ${await g.stage()} after ${seconds} s, at ${(await phone.at()).map(Math.round)}, the guide at ${(await g.guide())?.map(Math.round)}`);
        const to = await g.guide(), at = await phone.at();
        if (to) await g.face(to);
        stood = to && was && Math.hypot(to[0] - was[0], to[1] - was[1]) < 0.5 ? stood + 1 : 0;
        was = to;
        if (to && Math.hypot(to[0] - at[0], to[1] - at[1]) > (stood > 8 ? 45 : 95)) await phone.stick(0, 1); else await phone.stick();
        await phone.frames(8);
        await each?.(at);
      }
      await phone.stick();
    },
    // the door the guide waits at
    door: () => phone.page.evaluate(() => { const g = window.__S.people.all.get(window.__S.guide.who).pos, all = [...window.__S.doors.all.values()].map(({ min, max }) => [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2]); return all.sort((a, b) => Math.hypot(a[0] - g[0], a[1] - g[1]) - Math.hypot(b[0] - g[0], b[1] - g[1]))[0]; }),
    // up to that door, until the button opens it
    async reach(door) {
      for (let i = 0; await text(phone, '.t-action').catch(() => '') !== 'Ouvrir la porte'; i++) { assert.ok(i < 60, 'the door is out of reach'); await g.face(door); await phone.stick(0, 1); await phone.frames(6); }
      await phone.stick();
    },
  };
  return g;
}

// Another newcomer on the same campus, who goes where they are put and has a hand to open a door.
async function bob(phone, { newcomer = true } = {}) {
  const ws = new WebSocket(phone.server.url.replace('http', 'ws') + '/ws'), say = (m) => ws.send(JSON.stringify(m)), b = { stage: null, guide: null };
  let seq = 0, in_ = null;
  const there = new Promise((ok) => { in_ = ok; });
  ws.on('open', () => say({ t: 'campus', name: 'Bob' }));
  ws.on('message', (d) => {
    if (String(d)[0] !== '{') return;
    const m = JSON.parse(d);
    if (m.t === 'welcome') { if (newcomer) say({ t: 'guide' }); in_(); }
    for (const e of m.pev ?? []) if (e.e === 'guide') { b.stage = e.s; b.guide = e.n ?? b.guide; }
  });
  await there;
  return Object.assign(b, {
    at: (to) => say({ t: 'test', to, brief: true }),
    answer: () => say({ t: 'talk', n: b.guide }),
    talk: (n) => say({ t: 'talk', n }),
    use: (yaw) => say({ t: 'c', c: [[++seq, 0, yaw, 16, 0, 0], [++seq, 0, yaw, 0, 0, 0]] }),
    leave: () => ws.close(),
  });
}

// What a banner hides among these, at that size of the screen.
const hiddenBy = (phone, banner, ...what) => phone.page.evaluate(([banner, what]) => {
  const box = document.getElementById(banner).getBoundingClientRect(), all = what.flatMap((s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ visibilityProperty: true })));
  if (!box.width || !all.length) return ['nothing to see'];
  return all.filter((e) => { const r = e.getBoundingClientRect(); return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top; }).map((e) => `${e.id || e.className} at ${innerWidth}x${innerHeight}`);
}, [banner, what]);
const hiddenByCut = (phone, ...what) => hiddenBy(phone, 'cut', ...what); // that of a lost connection

// The line that shows a gesture to a newcomer, beside the button of the moment, whatever the two say and at three sizes of the
// screen: apart from each other, and "Passer", which ends the visit, 12 points away at least.
async function besideTheButton(phone) {
  const { page } = phone, size = page.viewportSize(), bad = [];
  const said = await page.evaluate(() => document.querySelector('.t-action').textContent);
  for (const [width, height] of [[667, 375], [844, 390], [915, 412]]) {
    await page.setViewportSize({ width, height });
    for (const label of [said, 'Ouvrir la porte', 'S’asseoir devant le vieux PC', 'Écrire à ' + 'Capitaine de vaisseau']) {
      await page.evaluate((label) => { document.querySelector('.t-action').textContent = label; }, label);
      // laid out again: the page draws when it can, on a busy machine
      const beside = () => page.evaluate(() => document.getElementById('guideHint').style.getPropertyValue('--action') === `${document.querySelector('.t-action').offsetWidth}px`);
      for (let i = 0; i < 40 && (i < 2 || !await beside()); i++) await sleep(50);
      bad.push(...await page.evaluate(async (label) => {
        const { WORDS } = await import('/client/guide.js'), { guide } = window.__S, $ = (s) => document.querySelector(s), wrong = [];
        const gap = (a, b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
        for (const gesture of Object.keys(WORDS)) {
          for (const made of [false, true]) {
            guide.show(gesture, made);
            const button = $('.t-action').getBoundingClientRect(), line = $('#guideHint').getBoundingClientRect(), skip = $('#guideSkip').getBoundingClientRect();
            const near = [Math.round(gap(line, button)), Math.round(gap(skip, button))];
            if (near[0] < 1 || near[1] < 12 || line.left < 0 || line.right > innerWidth || line.bottom > innerHeight) wrong.push(`"${$('#guideText').textContent}" beside "${label}" at ${innerWidth}x${innerHeight}: ${near} points`);
          }
        }
        return wrong;
      }, label));
    }
  }
  await page.setViewportSize(size);
  await sleep(100); await phone.frames(3);
  return bad;
}

export const SCENARIOS = {
  // Twenty-four people in the cafeteria, all in sight: what a phone draws then, and whether they are all there.
  async crowd(phone, { shot, note, tell }) {
    await phone.enter();
    await phone.settle();
    await phone.page.evaluate(() => { window.__S.firstPerson = true; });
    await phone.stand([780, -420, 237], 195, 0);
    // places in sight, far enough from one another, the nearest first: whoever is around goes there
    const stand = (from, to, most) => phone.page.evaluate(([from, to, most]) => {
      const S = window.__S, eye = [S.camera.position.x, -S.camera.position.z, S.camera.position.y], spots = [], clear = (a, b) => S.world.traceLine(a, b).fraction > 0.995;
      for (let d = from; d < to && spots.length < most; d += 36) for (let a = -34; a <= 34 && spots.length < most; a += Math.max(3, 2900 / d)) {
        const w = (S.yaw + a) * Math.PI / 180, x = eye[0] + Math.cos(w) * d, y = eye[1] + Math.sin(w) * d;
        if (clear(eye, [x, y, 299]) && clear(eye, [x, y, 255]) && !clear([x, y, 250], [x, y, 230]) && spots.every((p) => Math.hypot(p[0] - x, p[1] - y) > 44)) spots.push([x, y, Math.round(d)]);
      }
      const { people } = S, ids = [...people.all.keys()].slice(0, spots.length);
      people.told ??= people.news;
      people.news = (time) => people.told.call(people, time, ids.map((id, i) => [id, spots[i][0], spots[i][1], 237, (S.yaw + 180 + i * 47) % 360, i % 3 ? 0 : 1, i % 3 ? 0 : 60]));
      return spots.map((p) => p[2]);
    }, [from, to, most]);
    const drawn = () => phone.page.evaluate(() => [...window.__S.people.all.values()].filter((p) => p.shown).map((p) => p.level));
    const many = await stand(110, 1500, 24);
    assert.equal(many.length, 24, 'the cafeteria has room for them');
    await phone.unhurried(16); // as they come: one more every half second, as long as the phone follows
    const levels = await drawn();
    assert.equal(levels.length, 24, 'all of them');
    // each in their own body, not in that of somebody else who was already there
    const who = await phone.page.evaluate(() => [...window.__S.people.all.values()].filter((p) => p.shown).map((p) => [p.model, p.body.standIn ? 'stand-in' : p.body.wears]));
    assert.deepEqual(who.filter(([model, wears]) => model !== wears), [], 'their own bodies have come');
    assert.ok(new Set(who.map(([model]) => model)).size >= 16, 'not the same faces again and again');
    await phone.frames(1, 16, { drawn: true });
    await shot('crowd');
    const most = await phone.hide();
    for (const [k, v] of Object.entries(most)) tell(k, v);
    note(`${[0, 1, 2].map((l) => levels.filter((x) => x === l).length).join(' + ')} people, whole and lighter: ${most.draws} draws, ${most.triangles} triangles`);
    // a phone that no longer follows: nobody in sight goes away, and once one has looked elsewhere, fewer are drawn
    await phone.page.evaluate(() => { const { room } = window.__S.people; room.picture = () => { room.now = room.least; }; });
    await phone.seconds(1);
    assert.ok((await drawn()).length >= 15, 'nobody vanishes, but for the furthest');
    await phone.page.evaluate(() => { window.__S.yaw = (window.__S.yaw + 180) % 360; }); await phone.seconds(1);
    await phone.page.evaluate(() => { window.__S.yaw = (window.__S.yaw + 180) % 360; }); await phone.seconds(3);
    assert.equal((await drawn()).length, 9);
  },

  // The first minute: in, up the steps, through the hall, a word with somebody, the menus.
  async arrival(phone, { shot }) {
    // all that is written at the bottom of the picture, where a match tells those who watch what they can do
    await phone.page.evaluate(() => { const line = document.getElementById('spectate'); window.__told = [line.textContent]; new MutationObserver(() => window.__told.push(line.textContent)).observe(line, { childList: true, characterData: true, subtree: true }); });
    await phone.enter('Camille');
    await phone.settle();
    assert.deepEqual((await phone.page.evaluate(() => window.__told)).filter(Boolean), [], 'a sentence of the match');
    await phone.frames(1, 16, { drawn: true });
    await shot('arrival');
    await phone.walk([[49, -2300], [49, -1640], [130, -1492], [130, -1420]]);
    const [, y] = (await phone.ask()).me.at;
    assert.ok(y > -1500, `in the south entrance, and the server agrees: ${y}`);
    // the thumb on the right turns the view
    const before = await phone.page.evaluate(() => window.__S.yaw);
    await phone.down(2, 600, 200); await phone.move(2, 560, 200); await phone.frames(2); await phone.move(2, 500, 200); await phone.frames(2); await phone.up(2);
    const turned = ((await phone.page.evaluate(() => window.__S.yaw)) - before + 540) % 360 - 180;
    assert.ok(turned > 5 && turned < 120, `the view turned by ${turned}`);
    // jump
    await phone.down(3, ...await phone.middle('.t-jump')); await phone.frames(12);
    assert.ok((await phone.at())[2] > 280, 'one jumps');
    await phone.up(3); await phone.seconds(1);

    // the button keeps its last words when it is hidden: seen as well as read
    const speaks = async () => await phone.visible('.t-action') && (await text(phone, '.t-action')).startsWith('Parler');
    // whoever gets up as one arrives is let go, for somebody else
    for (let i = 0, found = false; i < 5 && !found; i++) {
      const [px, py, pz] = (await phone.ask()).people.filter((p) => p.name.startsWith('Prof') || p.act === 'sit')[i].at;
      for (const [dx, dy] of [[50, 0], [-50, 0], [0, 50], [0, -50]]) {
        await phone.stand([px + dx, py + dy, pz + 1], angle([dx, dy], [0, 0]));
        await phone.frames(8); // the news of those who are here now
        if (found = await speaks()) break;
      }
    }
    assert.ok(await speaks(), 'nobody to talk to');
    assert.match(await text(phone, '.t-action'), /^Parler/);
    await phone.tap('.t-action');
    await phone.until(() => [...document.querySelectorAll('#labels *')].some((e) => e.className.includes('speech') && e.textContent.length > 8), { seconds: 10 });
    await phone.frames(1, 16, { drawn: true });
    await shot('a word with somebody');

    // A tap beside the field closes it and keeps the text, which the button sends
    const field = phone.page.locator('#chatInput');
    await phone.tap('.t-chat');
    await field.fill('Bonjour tout le monde');
    await shot('a message');
    for (const beside of ['#chatInput', '#chatSend']) { const { y, height } = await phone.page.locator(beside).boundingBox(); assert.ok(y + height < phone.height * 0.4, `the keyboard would cover ${beside}`); }
    await phone.page.touchscreen.tap(phone.width * 0.6, phone.height * 0.6);
    assert.ok(!await phone.visible('#chatInput'));
    await phone.tap('.t-chat');
    assert.equal(await field.inputValue(), 'Bonjour tout le monde', 'the text is still there');
    await phone.tap('#chatSend');
    assert.ok(!await phone.visible('#chatInput'));
    await phone.frames(20);
    assert.match(await text(phone, '#chatLog'), /Bonjour tout le monde/);
    await phone.tap('.t-chat');
    assert.equal(await field.inputValue(), '', 'what is sent is not left there');
    await phone.page.touchscreen.tap(phone.width * 0.6, phone.height * 0.6);
    for (const [button, menu, close] of [['.t-menu', '#pauseMenu', '#resumeBtn'], ['.t-quests', '#questMenu', '#questClose']]) {
      await phone.tap(button);
      assert.ok(await phone.visible(menu), `${button} opens ${menu}`);
      await phone.tap(close);
      assert.ok(!await phone.visible(menu), `${close} closes it`);
    }
  },

  // Somebody else is there before the bodies have been downloaded: the picture goes on without them, then they appear.
  async 'late-bodies'(phone) {
    let come;
    const held = new Promise((r) => { come = r; });
    await phone.page.route(/models\/players\/.*\.glb/, async (route) => { await held; await route.continue(); });
    const gone = walker(phone.server.url, 'Dominique');
    await phone.enter('Camille');
    await phone.until(() => window.__S.roster.size === 2 && window.__S.snaps.length > 2, { seconds: 10 });
    const from = await phone.at();
    await phone.stick(0, 1); await phone.seconds(1.5); await phone.stick();
    assert.ok(Math.hypot(...(await phone.at()).map((v, i) => v - from[i])) > 60, 'one walks meanwhile');
    assert.equal(await phone.page.evaluate(() => window.__S.bodies.size), 0, 'nobody in the armour of a soldier');
    come();
    await phone.until(() => [...window.__S.bodies.values()].some((b) => b.soldier && b.visible), { seconds: 30 });
    gone();
  },

  // A newcomer on a slow 4G: whoever comes to meet them is themselves from the first to the last picture, and so is everybody.
  async 'slow-arrival'(first, { gpu, shot, note }) {
    await onABadNetwork(first, '', async (phone) => {
      await phone.cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 5e6 / 8, uploadThroughput: 2e6 / 8 });
      await phone.enter('Camille');
      await phone.page.evaluate(async () => {
        const { outfit } = await import('/client/render/looks.js'), S = window.__S, { people } = S, update = people.update, seen = window.__seen = { wrong: [], met: new Set(), guide: 0 };
        people.update = function (...a) {
          const before = [...this.all.values()].filter((p) => p.shown).map((p) => [p, p.body]);
          update.apply(this, a);
          for (const [p, body] of before) {
            if (p.shown && p.body !== body && p.d < 984) seen.wrong.push(`${p.id} became ${p.body.wears} at ${Math.round(p.d)}`);
            this.sphere.center.set(p.pos?.[0] ?? 0, (p.pos?.[2] ?? 0) + 36, -(p.pos?.[1] ?? 0));
            if (!p.shown && p.pos && p.seen && this.frustum.intersectsSphere(this.sphere)) seen.wrong.push(`${p.id} vanished at ${Math.round(p.d)}`);
          }
          for (const p of this.all.values()) if (p.shown && !seen.met.has(p.id)) {
            seen.met.add(p.id);
            const was = [0.1, 0.1, 0.1], theirs = outfit(p.id, p.body.wears, was).some(Boolean), coloured = /^other colours/.test(p.body.mesh.material.customProgramCacheKey());
            if (theirs && !coloured && !/^(cesal|cuisine)$/.test(p.body.wears)) seen.wrong.push(`${p.id} has no colours`);
          }
          const guide = this.all.get(S.guide.who), hint = document.getElementById('guideHint');
          this.sphere.center.set(guide?.pos?.[0] ?? 0, (guide?.pos?.[2] ?? 0) + 36, -(guide?.pos?.[1] ?? 0));
          const missing = guide?.pos && guide.seen && !guide.shown && this.frustum.intersectsSphere(this.sphere);
          seen.missing = missing && !hint.classList.contains('hidden') && /Réponds|Va voir/.test(hint.textContent) ? (seen.missing ?? 0) + 1 : 0;
          if (seen.missing > 10) seen.wrong.push('one is told of a guide who is not there');
          if (guide?.shown) { seen.guide++; if (guide.body.standIn) seen.wrong.push('the guide is not themselves'); }
        };
      });
      // the processor draws one picture a second: the page then lives without drawing, but for the pictures one looks at
      if (!gpu) {
        const shoot = phone.shot.bind(phone), draw = (on) => phone.page.evaluate((on) => { const { composer: c } = window.__S; c.real ??= c.render; c.render = on ? c.real : () => {}; }, on);
        phone.shot = async (file) => { await draw(true); await sleep(1500); await shoot(file); await draw(false); };
        await draw(false);
      }
      await phone.until(() => window.__S.guide.lesson?.stage === 'meet', { seconds: 30 });
      await sleep(1000);
      await shot('slow-arrival', phone);
      // The forecourt may be almost empty at that moment: they go in, as newcomers do, to where there are always people.
      const yaw = (degrees) => phone.page.evaluate((degrees) => { window.__S.yaw = degrees; }, degrees);
      for (const to of [[67, -2060], [50, -1800], [120, -1500], [144, -1340]]) { // through the doors, past the pillar, wherever they had arrived
        for (let i = 0; i < 40; i++) {
          const at = await phone.at();
          if (Math.hypot(to[0] - at[0], to[1] - at[1]) < 40) break;
          await yaw(angle(at, to));
          await phone.stick(0, 1);
          await sleep(200);
        }
      }
      await phone.stick();
      for (const degrees of [130, 180, 60, 10, 90]) { await yaw(degrees); await sleep(1500); }
      await shot('inside', phone);
      const { wrong, met, guide } = await phone.page.evaluate(() => ({ ...window.__seen, met: window.__seen.met.size }));
      assert.deepEqual([...new Set(wrong)], []);
      assert.ok(guide > 60 && met > 3, `the guide in ${guide} pictures, ${met} people in all, from ${(await phone.at()).map(Math.round)}`);
      note(`${met} people met`);
    }, () => fastServer(2), { newcomer: true });
  },

  // A door is opened with the yellow button, and walked through.
  async door(phone) {
    await phone.enter();
    const doors = await phone.page.evaluate(() => [...window.__S.doors.all.values()].map(({ name, min, max }) => ({ name, min, max })));
    assert.ok(doors.length > 5);
    let opened = 0;
    for (const { min, max } of doors.slice(0, 12)) {
      const across = max[0] - min[0] < max[1] - min[1] ? 0 : 1, middle = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2];
      const side = (s) => middle.map((v, k) => v + (k === across ? s * 62 : 0));
      await phone.stand([...side(-1), min[2] + 1], angle(side(-1), side(1)));
      if (await text(phone, '.t-action').catch(() => '') !== 'Ouvrir la porte') continue; // furniture stands there
      await phone.tap('.t-action');
      await phone.seconds(1);
      const at = await phone.at();
      await phone.walk([side(1)]).catch(() => {});
      const now = await phone.at();
      if ((now[across] - middle[across]) * (at[across] - middle[across]) < 0) opened++;
      if (opened === 3) return;
    }
    assert.fail(`only ${opened} doors could be walked through`);
  },

  // The gates before the school, and what is behind each.
  gates: (phone, tools) => throughGate(phone, tools, 'rennes', 'Rennes', RENNES_VIEWS),
  metz: (phone, tools) => throughGate(phone, tools, 'metz', 'Metz', METZ_VIEWS),

  // Somebody who has never been here: a student comes for them, and each gesture is shown when it is of use. Thumbs only.
  async newcomer(phone, { shot, note }) {
    const { stage, guide, shown, face, follow, door, reach } = shownAround(phone);
    const begun = () => phone.page.evaluate(() => window.__check.ticks / 64);
    await phone.enter();
    await phone.settle();
    const start = await begun(), times = {};
    const mark = async (name) => { times[name] = Math.round(await begun() - start); };
    // whatever it says and wherever it stands, one can press « Passer »
    const skip = () => phone.page.evaluate(() => { const b = document.getElementById('guideSkip'), r = b.getBoundingClientRect(), on = r.width && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !on || b.contains(on) || `« Passer » is under ${on.className || on.id}`; });
    const see = async (name) => { await phone.frames(24); await phone.frames(1, 16, { drawn: true }); await shot('newcomer-' + name); assert.equal(await skip(), true); };

    await shown('pour marcher');
    await see('1-walk');
    await phone.stick(0, 1); await phone.seconds(0.6); await phone.stick();
    for (let i = 0; await stage() === 'come'; i++) { assert.ok(i < 60, 'nobody comes'); await phone.frames(16); }
    await face(await guide());
    // the test turned the view, not a thumb: wherever the guide comes from, how to look around is still to be learnt
    await phone.page.evaluate(() => { const { guide: { lesson }, yaw } = window.__S; if (lesson.last) lesson.last.yaw = yaw; });
    await shown('Réponds');
    await see('2-talk');
    assert.deepEqual(await besideTheButton(phone), [], 'the gesture lies on the button of the moment');
    await shown('Réponds');
    await phone.tap('.t-action');
    await mark('talked');
    await shown('pour regarder');
    await see('3-look');
    await phone.down(2, 600, 180);
    for (let x = 580; x >= 400; x -= 20) { await phone.move(2, x, 180); await phone.frames(2); }
    await phone.up(2);

    await follow(['lead'], 5);
    await shown('Suis le ballon', 12); // they stop on the way: the guide waits, and it is said what to do
    await see('4-wait');
    await follow(['door', 'run'], 40);
    assert.equal(await stage(), 'door', 'somebody else holds the door open: wait a little more above');
    await see('5-door');
    await reach(await door());
    await shown('porte', 3);
    await phone.tap('.t-action');
    await mark('opened');
    for (let i = 0; await stage() === 'door'; i++) { assert.ok(i < 30, 'the guide does not see the open door'); await phone.frames(16); }
    await shown('courir');
    await see('6-run');
    // after them, once they are past the door: well done
    for (let i = 0, runs = false; !await phone.page.evaluate(() => !!document.querySelector('#guideHint.made:not(.hidden)')); i++) {
      assert.ok(i < 60, 'nobody notices that they run');
      const to = await guide(), at = await phone.at();
      if (Math.hypot(to[0] - at[0], to[1] - at[1]) > 95) {
        await face(to);
        await phone.stick(0, 1);
        if (!runs) { await phone.tap('.t-sprint'); runs = true; }
      }
      await phone.frames(6);
    }
    // on the stairs that turn they stay behind the railing, as whoever walks straight towards the guide does: the way round it
    // shows on the floor, and leads to them
    await follow(['there'], 40, { short: ([, y, z]) => y > 3200 && z < 225 });
    assert.equal(await stage(), 'run');
    const stopped = (await phone.at())[2];
    await phone.stick();
    const line = () => phone.page.evaluate(() => { const { trail } = window.__S.guide; return trail?.wanted ? trail.points : null; });
    for (let i = 0; !await line(); i++) { assert.ok(i < 80, `no line on the floor, at ${(await phone.at()).map(Math.round)}, the guide at ${(await guide())?.map(Math.round)}`); await phone.frames(16); }
    await shown('lumière', 3);
    const first = (await line())[6];
    await face(first);
    await see('7-line');
    // « Reconnexion… » comes above the words, and the large plan over them
    assert.ok(await phone.page.evaluate(() => { const cut = document.getElementById('cut'), low = () => cut.getBoundingClientRect().bottom; cut.classList.remove('hidden'); const free = document.getElementById('guideHint').getBoundingClientRect().top >= low(); cut.classList.add('hidden'); return free; }), '« Reconnexion… » lies on the words');
    await phone.tap('.t-map');
    assert.equal(await phone.page.evaluate(() => getComputedStyle(document.getElementById('guideHint')).visibility), 'hidden', 'the words lie on the large plan');
    await phone.tap('.t-map');
    for (let i = 0, p; (p = await line()); i++) {
      assert.ok(i < 150, 'the line leads nowhere');
      const at = await phone.at(), near = p.reduce((best, q, k) => (Math.hypot(q[0] - at[0], q[1] - at[1], q[2] + 36 - at[2]) < Math.hypot(p[best][0] - at[0], p[best][1] - at[1], p[best][2] + 36 - at[2]) ? k : best), 0);
      await face(p[Math.min(p.length - 1, near + 4)]);
      await phone.stick(0, 1);
      await phone.frames(6);
    }
    assert.ok((await phone.at())[2] < stopped - 40, 'further down');
    await follow(['there'], 60);
    await mark('there');
    await see('8-there');
    for (let i = 0; await text(phone, '.t-action').catch(() => '') !== 'Jouer au foot'; i++) { assert.ok(i < 80, 'no football'); await face([36, 2174]); await phone.stick(0, 1); await phone.frames(8); }
    await phone.stick();
    // even right in front of the student: they have come to play, not to talk
    const beside = await guide();
    await phone.stand([beside[0] + 34, beside[1], beside[2] + 1], 180);
    await phone.frames(8);
    assert.equal(await stage(), 'there');
    assert.equal(await text(phone, '.t-action'), 'Jouer au foot');
    await shown('jouer', 3);
    await see('9-play');
    await phone.tap('.t-action');
    await phone.until(() => window.__S.foot.playing, { seconds: 60 });
    await mark('playing');
    assert.equal(await stage(), 'over');
    assert.equal(await phone.page.evaluate(() => localStorage.getItem('desupelec.guide')), 'over');
    assert.ok(times.opened < 60, `a door opened after ${times.opened} s`);
    note(Object.entries(times).map(([k, t]) => `${k} ${t} s`).join(', '));
  },

  // Two who arrive together, each with their own student. The other one opens the door just as the thumb goes for it: the
  // button, which then says something else, neither shuts the door nor opens the chat.
  async company(phone, { shot, note }) {
    const { stage, guide, shown, face, follow, door, reach } = shownAround(phone);
    await phone.enter();
    await phone.settle();
    const b = await bob(phone);
    try {
      const beside = async (at, left = 40, ahead = 0) => { const yaw = await phone.page.evaluate(() => window.__S.yaw) * Math.PI / 180, [x, y] = [Math.cos(yaw), Math.sin(yaw)]; b.at([at[0] + ahead * x - left * y, at[1] + ahead * y + left * x, at[2] - 36]); };
      for (let i = 0; await stage() !== 'meet' || b.stage !== 'meet'; i++) { assert.ok(i < 80, `nobody comes: ${await stage()}, ${b.stage}`); await beside(await phone.at()); await phone.frames(16); }
      assert.notEqual(await phone.page.evaluate(() => window.__S.guide.who), b.guide, 'a student each');
      await face(await guide());
      await shown('Réponds');
      await phone.tap('.t-action');
      b.answer();
      await follow(['door', 'run'], 60, { each: beside });
      for (let i = 0; b.stage !== 'door'; i++) { assert.ok(i < 40, `Bob: ${b.stage}`); await phone.frames(16); }
      await phone.seconds(2);
      assert.deepEqual([await stage(), b.stage], ['door', 'door'], 'nobody opens it for them');
      const [mine, his] = await phone.page.evaluate((id) => { const { guide, people } = window.__S; return [guide.who, id].map((n) => people.all.get(n).pos); }, b.guide), apart = Math.hypot(mine[0] - his[0], mine[1] - his[1]);
      assert.ok(apart > 32, `the two guides are ${apart.toFixed(1)} apart`);
      await phone.frames(1, 16, { drawn: true }); await shot('two newcomers');
      await reach(await door()); // and Bob is quicker: the label shows for a quarter of a second or so
      await phone.frames(6);
      const at = await phone.at(), label = () => text(phone, '.t-action').catch(() => '');
      await beside(at, 8, 24); // between them and the door
      await phone.frames(8);
      assert.equal(await label(), 'Ouvrir la porte');
      b.use(await phone.page.evaluate(() => window.__S.yaw));
      for (let i = 0; await label() === 'Ouvrir la porte'; i++) { assert.ok(i < 60, 'Bob does not open the door'); await phone.frames(1); }
      const seen = [], writing = () => phone.visible('#chatInput');
      for (let t = 0; t < 1; t += 0.15) { // wherever the thumb lands in that second
        const before = await phone.visible('.t-action') && await label(); // hidden, it keeps its last words
        if (before && await phone.page.evaluate(() => !window.__S.offer.pressed(performance.now()))) { await phone.tap('.t-action'); seen.push(before); assert.ok(!await writing(), `the chat opens under « ${before} »`); }
        await phone.frames(2);
      }
      assert.ok(seen.length, 'the button never changed under the thumb');
      await phone.until(() => window.__S.guide.lesson?.stage === 'run', { seconds: 4 });
      // « Passer », the other thumb on the stick: a phone makes no click then
      await shown('courir');
      await phone.stick(0, 1); await phone.frames(4);
      await phone.tap('#guideSkip');
      await phone.stick();
      assert.equal(await stage(), 'over');
      note(`guides ${Math.round(apart)} apart, pressed on ${[...new Set(seen)].map((w) => `« ${w} »`).join(', ')}`);
    } finally { b.leave(); }
  },

  // Somebody asks a question: one answers with the thumb, is answered, walks away from another one, and is spoken to about what
  // one has done.
  async questions(phone, { shot, note }) {
    const { questions, deeds } = JSON.parse(fs.readFileSync(new URL('../../places/gif/questions.json', import.meta.url), 'utf8'));
    await phone.enter('Camille');
    await phone.settle();
    const asked = () => phone.page.evaluate(() => { const { asked, shown } = window.__S.answers; return shown ? asked : null; });
    // the last words of this person, over their head
    const words = (n) => phone.page.evaluate((n) => window.__S.people.labels.all.get('p' + n)?.text ?? '', n);
    const speaks = async () => await phone.visible('.t-action') && /^(Parler|Suite)/.test(await text(phone, '.t-action'));
    // a word with a student who sits somewhere, the next one each time, then the first one again: returns their number
    let next = 0;
    const spoken = new Set();
    const talk = async () => {
      for (;;) {
        assert.ok(next < 80, 'nobody to talk to');
        const seated = (await phone.ask()).people.map((p, i) => ({ ...p, n: i + 1 })).filter((p) => p.act === 'sit' && !p.name.startsWith('Prof')), p = seated[next++ % seated.length];
        for (const [dx, dy] of [[50, 0], [-50, 0], [0, 50], [0, -50]]) {
          await phone.stand([p.at[0] + dx, p.at[1] + dy, p.at[2] + 1], angle([dx, dy], [0, 0]));
          await phone.frames(8);
          const who = await phone.page.evaluate(() => window.__S.person?.id);
          if (!await speaks() || who !== p.n) continue;
          await phone.tap('.t-action');
          await phone.seconds(0.6);
          return p.n;
        }
      }
    };
    const question = async () => { for (;;) { const n = await talk(); spoken.add(n); if (await asked()) return n; } };

    const n = await question(), { s, a } = await asked(), { answers } = questions.find((q) => q.ask === s);
    assert.deepEqual(a, answers.map((one) => one.say));
    assert.equal(await words(n), s);
    assert.ok(!await speaks(), 'one answers first');
    await phone.frames(1, 16, { drawn: true });
    await shot('a question');

    // at every size: easy to hit, clear of the other buttons and of the question, whatever they say
    const bad = [], longest = questions.flatMap((q) => q.answers.map((one) => one.say)).sort((a, b) => b.length - a.length).slice(0, 3);
    for (const [width, height] of [[568, 320], [667, 375], [844, 390], [932, 430]]) {
      await phone.page.setViewportSize({ width, height });
      await phone.page.evaluate((longest) => document.querySelectorAll('#answers button').forEach((b, i) => { b.lastChild.textContent = longest[i]; }), longest);
      await sleep(300); await phone.frames(20);
      bad.push(...await phone.page.evaluate((n) => {
        const box = (e) => e.getBoundingClientRect(), over = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, at = `at ${innerWidth}x${innerHeight}`, wrong = [];
        const all = [...document.querySelectorAll('#answers button')].map(box), others = [...document.querySelectorAll('#touchPad .tb, #tStick, #radar'), window.__S.people.labels.all.get('p' + n).el].filter((e) => e.checkVisibility());
        for (const b of all) {
          if (b.height < 44 || b.width < 44) wrong.push(`${b.width}x${b.height} ${at}`);
          if (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight) wrong.push(`outside ${at}`);
          for (const e of others) if (over(b, box(e))) wrong.push(`over ${e.id || e.className} ${at}`);
        }
        return all.length < 2 ? [`${all.length} answers ${at}`] : wrong;
      }, n));
    }
    await phone.page.setViewportSize({ width: phone.width, height: phone.height });
    await sleep(100); await phone.frames(3);
    assert.deepEqual(bad, []);

    // the other thumb holds the stick: an iPhone makes no click then
    await phone.down(1, phone.width * 0.2, phone.height * 0.65);
    await phone.tap('#answers button:nth-child(2)');
    await phone.up(1);
    assert.ok(!await phone.visible('#answers'));
    await phone.until(([n, then]) => window.__S.people.labels.all.get('p' + n)?.text === then, { seconds: 4, arg: [n, answers[1].then[0]] });
    await phone.frames(1, 16, { drawn: true });
    await shot('the reply');
    // they say it to the end, and one is not offered to start again at once
    await phone.until(([n, then]) => window.__S.people.labels.all.get('p' + n)?.text === then, { seconds: 20, arg: [n, answers[1].then.join('\n')] });
    await phone.frames(20);
    assert.notEqual(await phone.page.evaluate(() => window.__S.person?.id), n);

    // one walks away from another question
    const other = await question(), heard = await words(other);
    assert.notEqual(heard, s, 'the same question twice');
    const from = await phone.at();
    await phone.stand([from[0], from[1] + 400, from[2] - 36]);
    await phone.until(() => !document.querySelector('#answers').checkVisibility(), { seconds: 2 });

    // somebody else speaks to the same student: no answer is expected any more
    const third = await question(), me = await phone.at(), b = await bob(phone, { newcomer: false });
    try {
      b.at([me[0], me[1] + 10, me[2] - 36]);
      await phone.seconds(0.5);
      assert.ok(await asked(), 'he has not said a word yet');
      b.talk(third);
      await phone.until(() => !document.querySelector('#answers').checkVisibility(), { seconds: 2 });
    } finally { b.leave(); }

    // the old computer within reach: one can sit down without answering first
    await question();
    await phone.page.evaluate(() => { const { __S: s } = window; s.far = s.pc; s.pc = { ...s.pc, at: [...s.pred.origin], yaw: s.yaw }; });
    await phone.until(() => document.querySelector('.t-action').checkVisibility() && !document.querySelector('#answers').checkVisibility(), { seconds: 2 });
    assert.match(await text(phone, '.t-action'), /^S’asseoir/);
    await phone.page.evaluate(() => { const { __S: s } = window; s.pc = s.far; });
    await phone.until(() => document.querySelector('#answers').checkVisibility(), { seconds: 2 });

    // there: the next one they talk to has heard of it; only a student who had begun a story may end it first
    const pc = await phone.page.evaluate(() => window.__S.pc);
    await phone.stand([pc.stand[0], pc.stand[1], pc.stand[2] - 36], pc.yaw);
    await phone.until(() => document.querySelector('.t-action').checkVisibility(), { seconds: 4 });
    await phone.tap('.t-action');
    assert.ok(await phone.visible('#pcMenu'));
    await phone.page.keyboard.press('Escape');
    await phone.frames(20);
    let news;
    for (const known = (line) => deeds.pc.some(([first]) => first === line); !known(news);) {
      const teller = await talk();
      news = await words(teller);
      news = news.split('\n')[0];
      assert.ok(known(news) || spoken.has(teller), `« ${news} »`);
    }
    await phone.frames(1, 16, { drawn: true });
    await shot('they know');
    note(`« ${s} », « ${heard} », and « ${news} »`);
  },

  // Nobody writes on the screen of somebody who walks past. One goes to a character: the picture comes close, one answers with the
  // thumb, leaves, and can run and jump as before. What they asked is in the missions, and is still there on the next visit.
  async face(phone, { shot, note }) {
    const { people: scenes, stories } = JSON.parse(fs.readFileSync(new URL('../../places/gif/scenes.json', import.meta.url), 'utf8'));
    await phone.enter('Camille');
    await phone.settle();
    const bubbles = () => phone.page.evaluate(() => [...window.__S.people.labels.all.values()].filter((l) => l.kind.startsWith('speech')).map((l) => l.text));
    const heard = [], route = [[30, -1700, 238, 90], [30, 900, 238, 90], [-1056, 1931, 239, 146], [80, -464, 238, 191], [-5700, 3250, 65, 240]];
    for (const [x, y, z, yaw] of route) {
      await phone.stand([x, y, z], yaw);
      await phone.stick(0, 1);
      for (let i = 0; i < 6; i++) { await phone.seconds(0.5); heard.push(...await bubbles()); }
      await phone.stick();
    }
    assert.deepEqual(heard.filter((l) => !/^(Aïe|Hé|Eh|Oh|Pardon|Attention|Doucement)/.test(l)), [], 'nobody speaks unless one goes to them');

    // beside them, looking at them, from where the button offers it
    const go = async (name, before = null, press = () => phone.tap('.t-action')) => {
      const p = (await phone.ask()).people.find((p) => p.name === name);
      for (let a = 0; a < 360; a += 45) {
        const [x, y] = [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];
        await phone.stand([p.at[0] + x * 62, p.at[1] + y * 62, p.at[2] + 1], a + 180).catch(() => {});
        await phone.frames(20);
        if (await phone.visible('.t-action') && (await text(phone, '.t-action')).includes(name)) { await before?.(); await press(); await phone.until(() => document.getElementById('talk').checkVisibility(), { seconds: 3 }); return; }
      }
      throw new Error(`${name} is not offered`);
    };
    // reads on, with a tap anywhere, until they ask something or have finished
    const read = async () => { for (let i = 0; i < 60; i++) { const s = await phone.page.evaluate(() => { const c = document.getElementById('talk').classList; return c.contains('hidden') ? 'over' : c.contains('asks') ? 'asks' : c.contains('read') ? 'read' : ''; }); if (s === 'over' || s === 'asks') return s; if (s === 'read') { await phone.down(5, 300, 200); await phone.frames(3); await phone.up(5); } await phone.frames(12); } throw new Error('they never finish'); };
    const answer = async (begins) => { const all = await phone.page.locator('#talk .replies button').allTextContents(), k = all.findIndex((a) => a.slice(1).startsWith(begins)); assert.ok(k >= 0, `« ${begins} » is not in ${all}`); await phone.seconds(0.5); await phone.tap(`#talk .replies button:nth-child(${k + 1})`); };

    const name = 'Le rouleur';
    await go(name);
    assert.equal(await read(), 'asks');
    await phone.seconds(0.7);
    const close = await phone.page.evaluate(() => { const { camera, facing } = window.__S, p = facing.who.pos; return Math.hypot(camera.position.x - p[0], camera.position.z + p[1]); });
    assert.ok(close < 75, `the picture stays ${close.toFixed(0)} units away`);
    assert.ok(!await phone.visible('.t-jump') && !await phone.visible('#radar'), 'nothing else on the screen');
    await phone.frames(1, 16, { drawn: true });
    await shot('face to face');

    // whatever they say, on every phone: three answers under the thumb, and the words beside them
    const steps = Object.values(scenes).flatMap((s) => Object.values(s.steps)), longest = (all, n) => all.sort((a, b) => b.length - a.length).slice(0, n), bad = [];
    const words = longest(steps.filter((s) => s.answers).map((s) => s.say.at(-1)), 1)[0], all = longest(steps.flatMap((s) => (s.answers ?? []).map((a) => a.say)), 3);
    for (const [width, height] of [[568, 320], [667, 375], [844, 390], [932, 430]]) {
      await phone.page.setViewportSize({ width, height });
      await phone.page.evaluate(([words, all]) => {
        const el = document.getElementById('talk'), list = el.querySelector('.replies');
        el.querySelector('p').textContent = words;
        while (list.children.length < all.length) list.append(list.lastChild.cloneNode(true));
        all.forEach((a, i) => { list.children[i].lastChild.textContent = a; });
      }, [words, all]);
      await sleep(300); await phone.frames(20);
      bad.push(...(await misplaced(phone, '#talk')).map((m) => `${m} at ${width}x${height}`), ...await phone.page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), says = box(document.querySelector('#talk .says p')), at = `at ${innerWidth}x${innerHeight}`, wrong = [];
        if (says.bottom > innerHeight || says.left < 0) wrong.push(`the words leave the screen ${at}`);
        for (const b of document.querySelectorAll('#talk .replies button')) { const r = box(b); if (r.height < 40) wrong.push(`${r.height} high ${at}`); if (says.right > r.left && says.left < r.right && says.bottom > r.top && says.top < r.bottom) wrong.push(`an answer over the words ${at}`); }
        return wrong;
      }));
    }
    await phone.page.setViewportSize({ width: phone.width, height: phone.height });
    await sleep(100); await phone.frames(3);
    assert.deepEqual(bad, []);

    // they leave, and come back: it is the same question; the other thumb may be on the stick, an iPhone makes no click then
    const question = await phone.page.evaluate(() => window.__S.facing.line);
    await phone.tap('#talk .bye');
    await phone.seconds(0.6);
    assert.ok(!await phone.visible('#talk') && await phone.visible('.t-jump'));
    await go(name);
    assert.equal(await read(), 'asks');
    assert.equal(await phone.page.evaluate(() => window.__S.facing.line), question);
    await phone.down(1, phone.width * 0.2, phone.height * 0.5);
    await answer('T’en fumes');
    await phone.up(1);
    await phone.seconds(1.5);
    assert.equal(await read(), 'asks');
    await answer('T’as regardé');
    await phone.seconds(1.5);
    assert.equal(await read(), 'over');

    // free again: one runs, and one jumps. First with a thumb that never left the stick, then with keys pressed at once
    const fast = () => phone.page.evaluate(() => Math.hypot(...window.__S.pred.velocity.slice(0, 2))), open = [30, -1700, 238], twice = async (selector) => { const at = await phone.middle(selector); for (let i = 0; i < 2; i++) { await phone.down(9, ...at); await phone.frames(3); await phone.up(9); await phone.frames(4); } };
    await go('Celle qui court', () => phone.down(1, phone.width * 0.2, phone.height * 0.65));
    await phone.stick(0, 1);
    await phone.seconds(0.5);
    await twice('#talk .bye');
    assert.ok(!await phone.visible('#talk') && !await phone.visible('#plan'), '« Partir » answers, and a second tap does not open the plan under it');
    await phone.stand(open, 90);
    await phone.seconds(0.5);
    const walk = await fast();
    await phone.tap('.t-sprint');
    await phone.seconds(1);
    const speed = await fast();
    assert.ok(walk > 150 && walk < 250 && speed > 300, `${walk.toFixed(0)} units per second, ${speed.toFixed(0)} in a sprint`);
    await phone.stick();
    // the thumb of the stick may leave first, and one may have opened the plan while the first word was on its way
    await go('Celle qui court', () => phone.down(1, phone.width * 0.2, phone.height * 0.65));
    await phone.seconds(0.5);
    await phone.down(9, ...await phone.middle('#talk .bye')); await phone.frames(3);
    await phone.up(1); await phone.frames(3); await phone.up(9); await phone.frames(3);
    assert.ok(!await phone.visible('#talk'), '« Partir » does not answer when the other thumb leaves first');
    assert.ok(!await phone.visible('.t-action'), 'a button that does not answer yet is not shown');
    await phone.seconds(0.9); await sleep(1000); await phone.frames(3); // not them again at once: one may still be tapping to read on
    assert.ok((await text(phone, '.t-action')).includes('Celle qui court'));
    await go('Celle qui court', () => phone.page.keyboard.press('KeyN'), () => phone.page.keyboard.press('KeyE'));
    await phone.seconds(0.5);
    await phone.page.keyboard.press('Escape');
    assert.ok(!await phone.visible('#plan'), 'the plan is back over the walk');
    await phone.stand(open, 90);
    for (const k of ['ShiftLeft', 'KeyW']) { await phone.page.keyboard.down(k); await phone.frames(2); }
    await phone.seconds(1);
    const keyed = await fast();
    for (const k of ['ShiftLeft', 'KeyW']) await phone.page.keyboard.up(k);
    assert.ok(keyed > 300, `${keyed.toFixed(0)} units per second with the keys`);
    await phone.seconds(0.5);
    const floor = (await phone.at())[2];
    const [x, y] = await phone.middle('.t-jump');
    await phone.down(3, x, y); await phone.frames(12);
    const high = (await phone.at())[2] - floor;
    await phone.up(3);
    assert.ok(high > 15, `${high.toFixed(0)} units off the floor in a jump`);

    // what is left to do
    const story = stories.find((s) => s.title === 'Le briquet'), missions = async () => { await phone.tap('.t-quests'); await phone.frames(4); const all = await phone.page.locator('#questList li').allInnerTexts(); return all.map((t) => t.replace(/\s+/g, ' ')); };
    assert.ok((await missions())[0].startsWith(`${story.title} ${story.steps[0].say}`), 'it comes first');
    await phone.frames(1, 16, { drawn: true });
    await shot('the missions');
    await phone.page.goto(`${phone.server.url}/?debug=1`); // one leaves, and comes back another day
    await phone.enter('Camille');
    await phone.settle();
    assert.ok((await missions())[0].startsWith(`${story.title} ${story.steps[0].say}`), 'on the next visit too');
    assert.deepEqual(await misplaced(phone, '#questMenu'), []);
    await phone.tap('#questClose');
    await go('Celui de la dernière');
    assert.equal(await read(), 'asks');
    await answer('T’as pas le briquet');
    note(`${heard.length} words on the way, the picture ${close.toFixed(0)} units from the face`);
  },

  // One goes on walking and talking while a mini-game is being downloaded: it takes the screen and the hands, and gives them back.
  async 'talk-then-play'(phone, { shot }) {
    let come;
    const held = new Promise((r) => { come = r; });
    await phone.enter('Camille');
    await phone.settle();
    await phone.page.route(/\/games\/relais\/(?!index)[\w-]+\.js$/, async (route) => { await held; await route.continue(); });
    await phone.page.evaluate(() => { window.__S.games.play('relais'); });
    const talk = async (name) => {
      const p = (await phone.ask()).people.find((p) => p.name === name);
      for (let a = 0; a < 360 && !(await text(phone, '.t-action')).includes(name); a += 45) {
        await phone.stand([p.at[0] + Math.cos(a * Math.PI / 180) * 62, p.at[1] + Math.sin(a * Math.PI / 180) * 62, p.at[2] + 1], a + 180).catch(() => {});
        await phone.frames(20);
      }
      await phone.tap('.t-action');
      await phone.until(() => document.getElementById('talk').checkVisibility(), { seconds: 3 });
    };
    await talk('Le rouleur');
    assert.ok(!await phone.page.evaluate(() => window.__S.games.taken), 'the game is not there yet');
    come();
    await phone.until(() => window.__S.games.taken, { seconds: 20 });
    await phone.frames(5);
    assert.ok(!await phone.visible('#talk') && !await phone.page.evaluate(() => window.__S.facing.on || window.__S.facing.blend), 'the conversation is over');
    await phone.page.evaluate(() => window.__S.games.leave());
    await phone.seconds(1);
    const from = await phone.at();
    await phone.stick(0, 1); await phone.seconds(1); await phone.stick();
    assert.ok(Math.hypot(...(await phone.at()).map((v, i) => v - from[i])) > 30, 'one walks again');

    // somebody proposes a game while one is talking: one reads it, off the face, and may say yes
    const bob = new WebSocket(phone.server.url.replace('http', 'ws') + '/ws');
    try {
      await new Promise((ok) => { bob.on('open', ok); });
      bob.send(JSON.stringify({ t: 'campus', name: 'Bob', look: 'etudiant1' }));
      await phone.until(() => document.getElementById('presentBadge').textContent === '1', { seconds: 10 });
      await talk('Celle qui court');
      await phone.seconds(0.7);
      bob.send(JSON.stringify({ t: 'offer', p: await phone.page.evaluate(() => window.__S.myId), g: 'relais' }));
      await phone.until(() => document.getElementById('gameNotice').checkVisibility(), { seconds: 5 });
      for (const [width, height] of [[568, 320], [844, 390]]) {
        await phone.page.setViewportSize({ width, height }); await sleep(200); await phone.frames(3);
        const [notice, bye] = await phone.page.evaluate(() => ['#gameNotice', '#talk .bye'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom }; }));
        assert.ok(notice.left >= 0 && notice.right < bye.left && notice.bottom < height * 0.3, `over « Partir » or the face at ${width}x${height}: ${JSON.stringify([notice, bye])}`);
      }
      await phone.frames(2, 16, { drawn: true }); await shot('an offer while talking');
      await phone.tap('#noticeJoin');
      await phone.until(() => !document.getElementById('talk').checkVisibility() && window.__S.games.get('relais').visit?.race?.code, { seconds: 60 });
    } finally { bob.close(); }
  },

  // Somebody starts a match at the very moment when the student who came for the newcomer speaks: one can read both.
  async invitation(phone, { shot }) {
    await phone.enter();
    await phone.settle();
    const speaks = () => phone.page.evaluate(() => { const { guide, people } = window.__S, l = people.labels.all.get('p' + guide.who); return !!l?.on && l.kind === 'speech'; });
    await phone.stick(0, 1); await phone.seconds(0.6); await phone.stick();
    for (let i = 0; !await speaks(); i++) {
      assert.ok(i < 80, 'nobody speaks to them');
      await phone.page.evaluate(() => { const { guide, people, pred, yaw } = window.__S, to = people.all.get(guide.who)?.pos; window.__S.yaw = to ? (Math.atan2(to[1] - pred.origin[1], to[0] - pred.origin[0]) * 180 / Math.PI + 360) % 360 : yaw; });
      await phone.frames(12);
    }
    await phone.page.evaluate(() => { window.__S.pitch = 14; }); // a phone held low: their bubble goes up to the top of the picture
    await phone.frames(4);
    const other = new WebSocket(phone.server.url.replace('http', 'ws') + '/ws');
    try {
      await new Promise((ok) => other.on('open', ok));
      other.send(JSON.stringify({ t: 'create', name: 'Quelqu’un', map: 'de_supelec' }));
      for (let i = 0; !await phone.visible('#gameNotice'); i++) { assert.ok(i < 60, 'no invitation'); await phone.frames(4); }
      const bad = [];
      for (const [width, height] of [[667, 375], [844, 390], [915, 412]]) {
        await phone.page.setViewportSize({ width, height });
        await sleep(300); await phone.frames(4); // Chrome says where the banner is now in its own time
        bad.push(...await hiddenBy(phone, 'gameNotice', '.label.speech', '#guideHint:not(.hidden)'));
        await phone.frames(2, 16, { drawn: true }); await shot(`invitation ${width}x${height}`);
      }
      assert.deepEqual(bad, [], 'behind the invitation');
      // one goes on walking, and sends it away with the other thumb
      await phone.page.setViewportSize({ width: phone.width, height: phone.height });
      await sleep(100); await phone.frames(3);
      assert.ok(await phone.visible('#gameNotice'));
      await phone.stick(0, 1); await phone.frames(4);
      const [x, y] = await phone.middle('#noticeClose');
      await phone.down(9, x, y); await phone.move(9, x, y + 90); await phone.up(9); await phone.frames(2);
      assert.ok(await phone.visible('#gameNotice'), 'the finger slid off the cross');
      await phone.tap('#noticeClose');
      assert.ok(!await phone.visible('#gameNotice'), 'the cross does nothing while one walks');
      await phone.stick();
    } finally { other.close(); }
  },

  // Who else is there, and a game proposed to them, then by them: both arrive in the same one.
  async propose(phone, { shot }) {
    await phone.enter('Alice');
    await phone.settle();
    const url = phone.server.url.replace('http', 'ws'), word = () => text(phone, '#toast');
    const bob = new WebSocket(url + '/ws'), crowd = [], heard = [], say = (m) => bob.send(JSON.stringify(m));
    bob.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'welcome') bob.id = m.id; heard.push(...m.pev ?? []); });
    const learns = async (e) => { for (let i = 0; i < 200; i++) { const at = heard.findIndex((x) => x.e === e); if (at >= 0) return heard.splice(at, 1)[0]; await phone.frames(2); } throw new Error(`Bob waits for ${e}`); };
    const list = (what) => phone.until((w) => document.getElementById('presentList').textContent.includes(w), { seconds: 10, arg: what });
    const open = new Promise((ok) => { bob.on('open', ok); });
    try {
      assert.ok(!await phone.visible('#presentBadge'), 'nobody else yet');
      await phone.tap('.t-present');
      await list('c’est toi');
      assert.match(await text(phone, '#presentAbout'), /^Personne d’autre/);
      await phone.tap('#presentClose');
      await open;
      say({ t: 'campus', name: 'Bob', look: 'etudiant1' });
      await phone.until(() => document.getElementById('presentBadge').textContent === '1', { seconds: 10 });
      await phone.frames(2, 16, { drawn: true }); await shot('somebody is there');
      await phone.tap('.t-present');
      await list('Bob');
      await phone.tap('#presentList .who button');
      for (const [width, height] of [[667, 375], [844, 390]]) {
        await phone.page.setViewportSize({ width, height }); await sleep(200); await phone.frames(3);
        assert.deepEqual(await misplaced(phone, '#presentMenu'), [], `at ${width}x${height}`);
        await shot(`who is there ${width}x${height}`);
      }
      const alice = await phone.page.evaluate(() => window.__S.myId);
      await phone.tap('#presentList .games button:first-child'); // a Counter, which Bob does not want
      assert.equal((await learns('offer')).g, 'cs');
      await list('on attend la réponse');
      say({ t: 'answer', p: alice });
      await phone.until(() => /Bob ne peut pas/.test(document.getElementById('toast').textContent), { seconds: 5 });
      await phone.tap('#presentClose');

      say({ t: 'offer', p: alice, g: 'relais' });
      await phone.until(() => document.getElementById('gameNotice').checkVisibility(), { seconds: 5 });
      assert.equal(await text(phone, '#gameNotice'), 'Bob te propose un Trophée Ricard\nAccepter\n✕');
      await phone.frames(2, 16, { drawn: true }); await shot('an offer');
      await phone.tap('#noticeJoin');
      const { code, n } = await learns('match');
      assert.equal(n, 'Alice');
      assert.match(await word(), /^C’est parti avec Bob/);
      await phone.until((code) => window.__S.games.get('relais').visit?.race?.code === code, { seconds: 60, arg: code });
      await phone.until(() => window.__S.games.playing, { seconds: 30 });
      say({ t: 'offer', p: alice, g: 'cs' });
      for (let k; k !== 'busy';) ({ k } = await learns('offered')); // whoever plays is left alone
      await phone.page.evaluate(() => { window.__S.games.leave(); });
      await phone.seconds(11); // those who have just agreed are left alone for a moment

      // a list longer than the screen: what unfolds at the bottom of it is in sight
      for (let i = 0; i < 14; i++) { const ws = new WebSocket(url + '/ws'); crowd.push(ws); ws.on('open', () => ws.send(JSON.stringify({ t: 'campus', name: 'Visiteur ' + String(i).padStart(2, '0') }))); }
      await phone.until(() => document.getElementById('presentBadge').textContent === '15', { seconds: 20 });
      await phone.page.setViewportSize({ width: 667, height: 375 }); await sleep(200);
      await phone.tap('.t-present');
      await list('Visiteur 13');
      const last = await phone.page.evaluate(() => { // the lowest button in sight, as a thumb would find it
        const edge = document.getElementById('presentList').getBoundingClientRect().bottom, all = [...document.querySelectorAll('#presentList .who button')].filter((b) => b.getBoundingClientRect().bottom <= edge), r = all.at(-1).getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      });
      await phone.down(9, ...last); await phone.frames(3); await phone.up(9); await phone.frames(3);
      const unfolded = await phone.page.evaluate(() => { const r = document.querySelector('#presentList .games').getBoundingClientRect(), l = document.getElementById('presentList').getBoundingClientRect(); return { above: r.top >= l.top - 1, below: r.bottom <= l.bottom + 1 }; });
      assert.deepEqual(unfolded, { above: true, below: true });
      await shot('a long list');
      // they leave at the very moment when one asks: one is told, and may ask somebody else
      const name = await phone.page.evaluate(() => document.querySelector('#presentList .games').parentElement.querySelector('b').textContent);
      crowd[Number(name.slice(-2))].close(); await sleep(300);
      await phone.page.evaluate(() => { document.querySelector('#presentList .games button').click(); });
      await phone.until(() => /n’est plus sur le campus/.test(document.getElementById('toast').textContent), { seconds: 5 });
      assert.ok(await phone.page.evaluate(() => [...document.querySelectorAll('#presentList .who button')].every((b) => !b.disabled)), 'the others may be asked');
      // one starts something else before they have answered: they are not left to say yes to nobody
      const ann = crowd.find((ws) => ws.readyState === 1), ann_hears = [];
      ann.on('message', (d) => ann_hears.push(...JSON.parse(d).pev ?? []));
      const row = `#presentList li:has-text("Visiteur ${String(crowd.indexOf(ann)).padStart(2, '0')}")`;
      await phone.tap(`${row} .who button`); await phone.tap(`${row} .games button`);
      const first = () => ann_hears.map((e) => e.e);
      for (let i = 0; !first().includes('offer'); i++) { assert.ok(i < 100, 'the first of the list hears nothing'); await phone.frames(2); }
      await phone.page.evaluate(() => { window.__S.games.play('relais'); });
      for (let i = 0; !first().includes('unoffer'); i++) { assert.ok(i < 100, 'the offer still holds'); await phone.frames(2); }
      await phone.until(() => window.__S.games.playing, { seconds: 30 });
      await phone.page.evaluate(() => { window.__S.games.leave(); });
      await phone.page.setViewportSize({ width: phone.width, height: phone.height });
      await phone.frames(20); await sleep(100);

      // nobody disturbs an exam, and whoever left it for something else may be asked again
      heard.length = 0;
      await phone.page.evaluate(() => { window.__S.quests.onExam({ n: 1, s: 'maths', q: [{ q: '1 + 1 ?', c: ['2', '3'] }] }); document.getElementById('examMenu').classList.remove('hidden'); });
      await phone.frames(20); await sleep(100);
      say({ t: 'offer', p: alice, g: 'cs' });
      assert.equal((await learns('offered')).k, 'busy');
      await phone.page.evaluate(() => { window.__S.games.play('relais'); });
      await phone.until(() => window.__S.games.playing, { seconds: 30 });
      await phone.page.evaluate(() => { window.__S.games.leave(); });
      await phone.frames(20); await sleep(100);
      // both propose at once, not the same game: what one is told does not hide what one has to answer
      ann.send(JSON.stringify({ t: 'offer', p: alice, g: 'football' }));
      await phone.until(() => document.getElementById('gameNotice').checkVisibility(), { seconds: 5 });
      await phone.tap('.t-present');
      await list('Visiteur');
      await phone.page.locator(`${row} .who button`).scrollIntoViewIfNeeded();
      await phone.tap(`${row} .who button`); await phone.tap(`${row} .games button`);
      await phone.until(() => /à toi de répondre/.test(document.getElementById('toast').textContent), { seconds: 5 });
      assert.deepEqual(await hiddenBy(phone, 'toast', '#noticeJoin', '#noticeClose', '#presentClose'), []);
      await shot('both at once');
      await phone.tap('#noticeClose');
      await phone.tap('#presentClose');
      say({ t: 'offer', p: alice, g: 'cs' });
      await phone.until(() => document.getElementById('gameNotice').checkVisibility(), { seconds: 5 });
      await phone.tap('#noticeJoin');
      const match = await learns('match');
      await phone.until((code) => window.__S.code === code && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 120, arg: match.code });
      await shot('in the same match');
    } finally { for (const ws of [bob, ...crowd]) ws.close(); }
  },

  // Two quick taps on the button of the moment open what it says: the second one does not press what has just come under the thumb.
  async twice(phone, { shot }) {
    await phone.enter('Camille');
    await phone.settle();
    const twice = async (pause) => {
      const [x, y] = await phone.middle('.t-action');
      for (let i = 0; i < 2; i++) { await phone.down(9, x, y); await phone.frames(3); await phone.up(9); await phone.seconds(pause); }
      await phone.seconds(0.6);
    };
    const pc = await phone.page.evaluate(() => ({ at: [...window.__S.pc.at], yaw: window.__S.pc.yaw }));
    for (const pause of [0.06, 0.16, 0.32]) {
      await phone.stand([-768, -1568, 266], -90); await phone.seconds(0.5);
      assert.equal(await text(phone, '.t-action'), 'Passer un examen');
      await twice(pause);
      assert.equal(await text(phone, '#examTitle'), 'Examens', `two taps ${pause} s apart begin an exam`);
      for (const [width, height] of [[667, 375], [844, 390]]) {
        await phone.page.setViewportSize({ width, height }); await sleep(100); await phone.frames(3);
        const { y, height: h } = await phone.page.locator('#examButtons button').boundingBox();
        assert.ok(y >= 0 && y + h <= height, `the way out is at ${Math.round(y)} on a screen of ${height}`);
      }
      await phone.frames(1, 16, { drawn: true }); await shot('exams');
      await phone.page.setViewportSize({ width: phone.width, height: phone.height }); await sleep(100); await phone.frames(3);
      await phone.tap('#examButtons button');
      assert.ok(!await phone.visible('#examMenu'));

      await phone.stand(pc.at, pc.yaw); await phone.seconds(0.5);
      for (const thumb of [false, true]) { // or with the other thumb on the stick
        if (thumb) await phone.down(1, phone.width * 0.2, phone.height * 0.65);
        await twice(pause);
        assert.ok(await phone.visible('#pcMenu') && await phone.page.evaluate(() => window.__S.stroll && window.__S.connected && !document.getElementById('createBtn').disabled), `two taps ${pause} s apart start a match${thumb ? ', with a thumb on the stick' : ''}`);
        await phone.tap('#pcClose');
        await phone.frames(5);
        assert.ok(!await phone.visible('#pcMenu'), 'the way out does not answer');
        if (thumb) await phone.up(1);
      }
    }
  },

  // The leaderboards, then on the campus Janet offers the safety slide and Ferrié the full exam.
  async exam(phone, { shot }) {
    await phone.until(() => !document.getElementById('campusBtn').disabled);
    // only a server with accounts has leaderboards, and shows the button that opens them
    await phone.page.route('**/leaderboards', (r) => r.fulfill({ json: { cs: [{ name: 'Robot', won: 2, played: 3, points: 41 }], foot: [], exams: [] } }));
    await phone.page.evaluate(() => document.querySelector('#lobby .ranksBtn').click());
    await phone.until(() => /Robot.*2 victoires/.test(document.getElementById('ranksBody').textContent), { seconds: 10 });
    await phone.tap('#ranksClose');
    await phone.enter();
    await phone.stand([-1120, 5008, 78], -90);
    assert.equal(await text(phone, '.t-action'), 'Agrandir la projection');
    await phone.tap('.t-action');
    assert.ok(await phone.visible('#projection'));
    assert.ok(!await phone.visible('#examMenu'));
    await phone.until(() => {
      const c = document.getElementById('projection'), { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      return data.some((v, i) => i % 4 === 3 && v);
    }, { seconds: 10 });
    await shot('Janet');
    await phone.page.locator('#projectionClose').tap();
    await phone.frames(4);
    assert.ok(!await phone.visible('#projection'));

    await phone.stand([-768, -1568, 266], -90);
    assert.equal(await text(phone, '.t-action'), 'Passer un examen');
    // somebody sits at one's side: they are spoken to without turning away from the board, and the exam is back once one has moved
    await phone.page.evaluate((sit) => {
      const { people } = window.__S, told = people.news, [id] = people.all.keys();
      people.news = (time, list) => told.call(people, time, [...list.filter(([n]) => n !== id), [id, -768 + 70, -1568, 237, 270, sit, 0]]);
      people.told = told;
    }, ACTS.indexOf('sit'));
    await phone.until(() => document.querySelector('.t-action').textContent.startsWith('Parler · '), { seconds: 20 });
    await phone.stand([-868, -1568, 266], -90);
    assert.equal(await text(phone, '.t-action'), 'Passer un examen');
    await phone.page.evaluate(() => { const { people } = window.__S; people.news = people.told; });
    await phone.stand([-768, -1568, 266], -90);
    await phone.until(() => document.querySelector('.t-action').textContent === 'Passer un examen', { seconds: 10 });
    await phone.seconds(0.5); // one reads it
    await phone.tap('.t-action');
    // nothing says that the list goes on: every subject is there at once, above the way out
    for (const [width, height] of [[568, 320], [667, 375], [phone.width, phone.height]]) {
      await phone.page.setViewportSize({ width, height });
      await sleep(300); await phone.frames(4);
      await shot('subjects at ' + width);
      assert.ok(await phone.visible('.subjects button'));
      const under = await phone.page.evaluate(() => { const bar = document.getElementById('examButtons').getBoundingClientRect().top; return [...document.querySelectorAll('.subjects button')].filter((b) => b.getBoundingClientRect().bottom > bar || b.scrollWidth > b.clientWidth).map((b) => b.firstChild.textContent); });
      assert.deepEqual(under, [], `under the way out at ${width}x${height}`);
    }
    await phone.page.locator('#examBody button').first().tap();
    await phone.frames(10);
    await shot('exam');
    const questions = phone.page.locator('#examBody fieldset');
    assert.equal(await questions.count(), 10);
    for (const q of await questions.all()) await q.locator('label').first().tap();
    assert.equal(await text(phone, '#examButtons .primary'), 'Rendre la copie');
    await phone.page.locator('#examButtons .primary').tap();
    await phone.until(() => /\d+\/20/.test(document.getElementById('examTitle').textContent), { seconds: 10 });
    assert.equal(await phone.page.locator('#examBody .question').count(), 10, 'each answer is explained');
    await shot('grade');
  },

  // A whole football match against the computer, from the link to the final whistle, then back to the campus.
  async football(phone, { shot, note, tell }) {
    await phone.enter('Zinedine');
    await phone.until(() => window.__S.foot.playing && window.__S.foot.last, { seconds: 30 });
    const step = 1000 / 30, server = () => phone.page.evaluate(() => window.__check.match);
    // Alone, one chooses the opponents and plays at once. Whoever never chose begins with the easy ones.
    const level = () => phone.page.evaluate(() => [window.__S.foot.last.level, [...document.querySelectorAll('#footReady .flevels .on')].map((b) => b.textContent).join()]);
    await phone.until(() => window.__S.foot.last.level === 1, { seconds: 5 });
    for (const [i, name] of [[3, 'Difficile'], [2, 'Moyen']]) {
      await phone.tap(`#footReady .flevels button:nth-child(${i})`);
      await phone.until((i) => window.__S.foot.last.level === i, { seconds: 5, arg: i });
      await phone.frames(2);
      assert.deepEqual(await level(), [i, name]);
    }
    assert.deepEqual(await misplaced(phone, '#foot'), []);
    for (const [width, height] of [[568, 320], [667, 375], [932, 430], [phone.width, phone.height]]) {
      await phone.page.setViewportSize({ width, height });
      await phone.frames(2);
      const covered = await phone.page.evaluate(() => { // the word of the warm-up is read between the stick and the buttons
        const h = document.getElementById('footHint').getBoundingClientRect();
        return [...document.querySelectorAll('#foot .fpad button, #foot .fstick')].filter((b) => { const r = b.getBoundingClientRect(); return Math.hypot(Math.max(h.left - (r.left + r.right) / 2, 0, (r.left + r.right) / 2 - h.right), Math.max(h.top - (r.top + r.bottom) / 2, 0, (r.top + r.bottom) / 2 - h.bottom)) < r.width / 2; }).map((b) => b.className);
      });
      assert.deepEqual([width, ...covered], [width]);
    }
    await phone.frames(1, step, { drawn: true });
    await shot('warm-up');
    // from a tap to the ball in play: seconds of the match, not of this machine
    const starts = async (button) => {
      const { tick } = await server();
      await phone.tap(button);
      for (let i = 0; (await server()).phase !== 'Play'; i++) { assert.ok(i < 100, JSON.stringify(await server())); await phone.frames(3, step); }
      const waited = ((await server()).tick - tick) / 60;
      assert.ok(waited < 5, `${waited} s between the tap and the kick-off`);
    };
    await starts('#footGo');
    assert.deepEqual(await misplaced(phone, '#foot'), []);
    let last = null, goals = 0, shooting = false, half = false, moves = 0;
    for (let i = 0; i < 2400; i++) {
      await phone.frames(9, step);
      const now = await phone.page.evaluate(() => { const { last: s } = window.__S.foot, m = window.__check.match; return s && m && { server: m, me: s.players[s.me], team: s.me < 5 ? 0 : 1, mine: s.owner === s.me, ball: s.ball, style: s.style, rest: s.rest, near: Math.min(...s.players.filter((p, i) => i % 5 && (i < 5) !== (s.me < 5)).map((p) => Math.hypot(p.x - s.players[s.me].x, p.y - s.players[s.me].y))) }; });
      if (!now) break;
      last = now;
      const { me, ball, team, mine, server } = now, goal = [team ? -20 : 20, 0];
      if (server.phase === 'End') break;
      if (server.score[0] + server.score[1] > goals) { goals = server.score[0] + server.score[1]; if (goals === 1) { await phone.frames(1, step, { drawn: true }); await shot('goal'); } }
      if (server.half && !half) { half = true; await phone.frames(1, step, { drawn: true }); await shot('second half');
        const most = await phone.hide(); // the camera is behind a wall: only the gym must be drawn, not the whole campus
        for (const [k, v] of Object.entries(most)) tell(k, v);
        note(`${most.draws} draws, ${most.triangles} triangles`);
      }
      const to = mine ? goal : [ball.x, ball.y], d = Math.hypot(to[0] - me.x, to[1] - me.y) || 1;
      await phone.stick((to[0] - me.x) / d, (to[1] - me.y) / d);
      // Chrome takes the other finger away with the one that leaves: the stick is let go of, and pushed again at the next turn
      if (shooting) { await phone.up(4); await phone.stick(); shooting = false; } else if (mine && d < 11) { await phone.down(4, ...await phone.middle('#foot .b-shoot')); shooting = true; }
      else if (mine && now.near < 1.8 && !now.rest) {
        await phone.tap('#foot .b-trick');
        await phone.stick();
        const beaten = await phone.page.evaluate(() => { const { classList: c } = document.getElementById('footFlair'), on = c.contains('on'); c.remove('on'); return on; });
        if (beaten && moves++ === 0) { await phone.frames(1, step, { drawn: true }); await shot('move'); }
      }
    }
    await phone.stick();
    assert.equal(last?.server.phase, 'End', 'the match goes to its end');
    assert.ok(goals > 0, 'somebody scores');
    assert.ok(moves > 0 && last.style[0] + last.style[1] > 0, 'the moves work, and give style');
    const unlit = await phone.page.evaluate(() => window.__S.foot.stage.bodies.filter((b) => { let lit = false; b?.root.traverse((o) => { lit ||= o.isSkinnedMesh && /strip evening/.test(o.material.customProgramCacheKey()); }); return !lit; }).length);
    assert.equal(unlit, 0, 'players in their strip have the light of the evening');
    await phone.frames(50, step); await phone.frames(1, step, { drawn: true });
    await shot('final whistle');
    const [ours, theirs] = last.team ? [...last.server.score].reverse() : last.server.score;
    assert.equal(await text(phone, '#footEndTitle'), ours > theirs ? 'Victoire !' : ours < theirs ? 'Défaite' : 'Match nul');
    assert.equal(await text(phone, '#footResult'), last.server.score.join(' – '));
    // each goal has its scorer, under the team it counts for
    const listed = await phone.page.evaluate(() => [0, 1].map((i) => document.querySelector(`#footSide${i} p`).textContent.split(', ').reduce((n, t) => n + (t && Number(t.match(/×(\d+)$/)?.[1] ?? 1)), 0)));
    assert.deepEqual(listed.map(Number), last.server.score);
    assert.match(await text(phone, '#footBest'), /^Action du match .+ : .+/);
    for (const [width, height] of [[568, 320], [667, 375], [932, 430], [1024, 768], [phone.width, phone.height]]) {
      await phone.page.setViewportSize({ width, height });
      await phone.frames(2);
      assert.deepEqual([width, ...await misplaced(phone, '#footEnd')], [width]);
    }
    note(`${last.server.score.join(' - ')} after ${Math.round(last.server.tick / 60)} s of play, ${moves} moves`);
    assert.equal(await text(phone, '#footGoals'), last.server.score.join(' – '));
    // the same opponents again, in one tap; whoever read for a while has not left the match to the computer
    while ((await server()).left > 6) await phone.frames(10, step);
    await phone.tap('#footAgain');
    await phone.frames(20, step);
    assert.match(await text(phone, '#footHint'), /^Tu joues avec les /);
    for (let i = 0; (await server()).phase !== 'Play'; i++) { assert.ok(i < 60, 'at once'); await phone.frames(3, step); }
    assert.deepEqual([(await server()).score, (await level())[0], await phone.page.locator('.screen:not(.hidden)').count()], [[0, 0], 2, 0]);
    await phone.tap('#footMenu'); await phone.tap('#footLeave');
    await phone.frames(20);
    assert.ok(!await phone.visible('.screen'), 'no menu stays open');
    assert.equal(await phone.page.locator('.screen:not(.hidden)').count(), 0, 'not even one that cannot be seen: the banner of a cut would make room for it');
    const from = await phone.at();
    await phone.stick(0, 1); await phone.seconds(1); await phone.stick();
    assert.ok(Math.hypot(...(await phone.at()).map((v, i) => v - from[i])) > 50, 'one walks again on the campus');
  },

  // Football is played with the phone on its side. Upright, on the way in or in the middle of a match, the page asks to turn
  // it, as it does on the campus and in a match, and nothing else can be touched; once turned, one plays at once.
  async upright(phone, { shot }) {
    const turn = async (upright) => {
      const sides = [phone.width, phone.height].sort((a, b) => a - b), [width, height] = upright ? sides : sides.reverse();
      Object.assign(phone, { width, height });
      await phone.page.setViewportSize({ width, height });
      await phone.frames(3);
    };
    const asked = () => phone.visible('#rotate'), me = () => phone.page.evaluate(() => { const { last: s } = window.__S.foot, p = s.players[s.me]; return [p.x, p.y]; });
    const plays = async (when) => { // the stick moves the player, within the second
      await phone.until(() => !document.getElementById('foot').classList.contains('still'), { seconds: 30 });
      const from = await me();
      await phone.stick(from[0] > 0 ? -1 : 1, 0); await phone.seconds(1); await phone.stick();
      assert.ok(Math.hypot(...(await me()).map((v, i) => v - from[i])) > 1.5, `${when}, the player runs`);
    };
    await turn(true);
    await phone.enter();
    await phone.until(() => window.__S.foot.playing && window.__S.foot.last, { seconds: 30 });
    await phone.frames(1, 16, { drawn: true });
    await shot('upright');
    assert.ok(await asked(), 'on the way in, the page asks to turn the phone');
    const under = await phone.page.evaluate(() => [...document.querySelectorAll('#foot button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }).map((e) => e.className || e.id));
    assert.deepEqual(under, [], 'buttons that can be touched through it');
    await turn(false);
    assert.ok(!await asked(), 'turned, the match is there');
    await plays('once turned');
    await turn(true);
    assert.ok(await asked(), 'the phone was turned in the middle of a match');
    await turn(false);
    assert.ok(!await asked());
    await plays('turned back');
  },

  // The back button of a phone closes what is open, wherever one is, and asks before it leaves.
  async back(phone, { shot }) {
    const back = async () => { await phone.page.evaluate(() => { history.back(); }); await sleep(150); await phone.frames(5); };
    const shown = (id) => phone.visible('#' + id), steps = () => phone.page.evaluate(() => history.length);
    const asks = async (where) => { // nothing is open: the pause menu, then on with the game
      await back();
      assert.ok(await shown('pauseMenu'), `${where}, with nothing open, it asks`);
      await phone.page.locator('#resumeBtn').scrollIntoViewIfNeeded();
      await phone.tap('#resumeBtn'); await sleep(150);
      assert.ok(!await shown('pauseMenu') && await phone.page.evaluate(() => window.__S.connected), `${where}, one plays on`);
    };
    const closes = async (where, id, open) => {
      await open(); await phone.frames(3);
      assert.ok(await shown(id), `${where}, #${id} is open`);
      await back();
      assert.ok(!await shown(id) && await phone.page.evaluate(() => window.__S.connected), `${where}, it closes #${id}`);
      assert.ok(!await shown('pauseMenu'), `${where}, and only that`);
    };
    const game = phone.page.url();
    await phone.page.route('**/favicon.ico', (r) => r.fulfill({ status: 204 })); // that page says nothing of its icon
    await phone.page.goto(phone.server.url + '/health'); // where one comes from
    await phone.page.goto(game);
    await phone.enter();
    await phone.settle();
    const before = await steps();
    await asks('on the campus');
    await closes('on the campus', 'questMenu', () => phone.tap('.t-quests'));
    await closes('on the campus', 'plan', () => phone.tap('.t-map'));
    await closes('on the campus', 'chatLine', () => phone.tap('.t-chat'));
    await closes('on the campus', 'pauseMenu', () => phone.tap('.t-menu'));
    for (let i = 0; i < 3; i++) { await phone.tap('.t-quests'); await phone.tap('#questClose'); }
    assert.equal(await steps(), before, 'closing with the button on screen leaves nothing in the history');

    await phone.page.evaluate(() => { window.__S.foot.play(); });
    await phone.until(() => window.__S.foot.playing && window.__S.foot.last, { seconds: 30 });
    await back();
    assert.ok(await shown('footPause'), 'in football, it opens the pause');
    await back();
    assert.ok(!await shown('footPause') && await phone.page.evaluate(() => window.__S.foot.playing), 'and closes it');
    await phone.tap('#footMenu'); await phone.tap('#footLeave'); await phone.frames(5);
    await asks('back from football');

    const { at, yaw } = await phone.page.evaluate(() => ({ at: [...window.__S.pc.at], yaw: window.__S.pc.yaw }));
    await phone.stand(at, yaw); await phone.frames(20);
    await closes('at the old computer', 'pcMenu', () => phone.tap('.t-action'));
    await phone.tap('.t-action'); await phone.frames(5);
    await phone.page.check('#privateInput');
    await phone.page.locator('#createBtn').scrollIntoViewIfNeeded();
    await phone.tap('#createBtn');
    await phone.until(() => window.__S.connected && window.__S.mapReady && !window.__S.stroll && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 120 });
    await phone.tap('[data-team="CT"]');
    await phone.until(() => window.__S.alive && window.__S.pred, { seconds: 20 });
    await phone.seconds(2);
    await closes('in a match', 'buyMenu', () => phone.tap('.t-buy'));
    await closes('in a match', 'scoreboard', () => phone.tap('.t-score'));
    await asks('in a match');
    assert.equal(await steps(), before, 'one step in the history for the whole visit');
    await shot('in a match', phone);

    await back(); // twice: the first asks, the second leaves, and takes with it the page that would answer
    await phone.page.evaluate(() => { history.back(); }).catch(() => {});
    await phone.page.waitForURL('**/health', { timeout: 5000 });
  },

  // One walks forward for as long as one likes: the thumb climbs, lands again where it was, and never opens the plan.
  async thumb(phone, { shot }) {
    const open = () => phone.visible('#plan'), menus = () => phone.page.evaluate(() => [...document.querySelectorAll('.screen, #chatLine')].filter((e) => e.checkVisibility()).map((e) => e.id));
    const state = () => phone.page.evaluate(() => ({ at: [...window.__S.pred.origin], yaw: window.__S.yaw }));
    // a thumb that lands there, waits a little, and pushes: how far it walks
    const push = async (x, y) => {
      const { at } = await state();
      await phone.down(1, x, y); await phone.frames(3);
      for (let up = 8; up <= 40; up += 8) { await phone.move(1, x, y - up); await phone.frames(3); }
      await phone.frames(8);
      const now = (await state()).at;
      await phone.up(1); await phone.frames(2);
      return Math.hypot(now[0] - at[0], now[1] - at[1]);
    };
    // from the corner of the stick up to the row of buttons, twenty times, then all over where the map was
    const landings = (left) => [...Array.from({ length: 20 }, (_, i) => [left + 82, 312 - i * 12.5]), ...[24, 60, 96].flatMap((x) => [70, 100, 140].map((y) => [left + x - 12, y]))];
    const climbs = async (where, back) => {
      const bad = [];
      for (const [i, [x, y]] of landings(12).entries()) {
        if (i % 4 === 0) await back();
        const far = await push(x, y);
        if (far < 8) bad.push(`at ${Math.round(x)},${Math.round(y)} the thumb walks ${far.toFixed(1)}`);
        const over = [...await open() ? ['the plan'] : [], ...await menus()];
        if (over.length) { bad.push(`at ${Math.round(x)},${Math.round(y)} it opens ${over}`); break; }
      }
      assert.deepEqual(bad, [], where);
    };
    await phone.enter();
    await phone.settle();
    const { at, yaw } = await state();
    await climbs('on the campus', () => phone.stand(at, yaw));
    await phone.frames(1, 16, { drawn: true });
    await shot('the map on the other side', phone);

    // the map opens for a tap, takes the fingers that move it, and closes for another
    await phone.stand(at, yaw); await phone.seconds(1);
    await phone.tap('.t-map');
    assert.ok(await open(), 'a tap opens the plan');
    const before = await state();
    const [x, y] = [phone.width / 2, phone.height / 2];
    await phone.down(3, x, y); for (let i = 1; i <= 6; i++) { await phone.move(3, x - i * 15, y); await phone.frames(2); } await phone.up(3); await phone.frames(2);
    assert.ok(await open(), 'a finger that moves the plan does not close it');
    assert.deepEqual(await state(), before, 'nor walks, nor looks around');
    await phone.tap('.t-map');
    assert.ok(!await open(), 'a tap closes it');
    // from the map, a finger that slides looks around, as beside it
    const [mx, my] = await phone.middle('.t-map');
    await phone.down(3, mx, my); for (let i = 1; i <= 6; i++) { await phone.move(3, mx - i * 12, my); await phone.frames(2); } await phone.up(3); await phone.frames(2);
    const after = await state();
    assert.ok(!await open() && Math.abs(after.yaw - before.yaw) > 2, `the view turns from ${before.yaw} to ${after.yaw}`);

    // the same in a match
    await phone.page.goto(`${phone.server.url}/?debug=1&cs`);
    await phone.until(() => !document.getElementById('createBtn').disabled);
    await phone.page.check('#privateInput');
    await phone.tap('#createBtn');
    await phone.until(() => window.__S.connected && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 120 });
    await phone.tap('[data-team="T"]');
    await phone.until(() => window.__S.alive && window.__S.pred, { seconds: 20 });
    await phone.seconds(8); // nobody moves before the round starts
    const spawn = await state();
    await climbs('in a match', () => phone.stand(spawn.at, spawn.yaw));
    // the map is away from the stick, and the deaths, written beside it, hide nothing and are not hidden, whatever the names
    await phone.page.evaluate(() => {
      for (const [by, whom] of [['Alice', 'Bob'], ['Un pseudo de vingt c', 'Un autre aussi long.'], ['Camille', 'Maximilien']]) {
        const row = document.createElement('div'); row.className = 'kf';
        row.innerHTML = `<span class="t1">${by}</span><em> Desert Eagle ✦ </em><span class="t2">${whom}</span>`;
        document.getElementById('killfeed').append(row);
      }
    });
    const mess = [];
    for (const [width, height] of [...SIZES, [568, 320]]) {
      if (width < height) continue; // the phone asks to be turned
      await phone.page.setViewportSize({ width, height });
      await phone.frames(3);
      const left = await phone.page.evaluate(() => document.getElementById('radar').getBoundingClientRect().left);
      if (left < width / 2) mess.push(`the map is over the stick at ${width}x${height}`);
      for (const [over, ...under] of [['radar', '.kf', '#touchPad .tb', '#topbar', '#moneyBox', '#roomBadge', '#netinfo', '#chatLog .chatline'], ['topbar', '.kf'], ['killfeed', '#touchPad .tb', '#moneyBox', '#roomBadge', '#netinfo']]) {
        const covered = await hiddenBy(phone, over, ...under);
        if (covered.length) mess.push(`#${over} is over ${covered.join(', ')}`);
      }
      await phone.frames(1, 16, { drawn: true }); await shot(`match ${width}x${height}`, phone);
    }
    // with what is said in the middle, an invitation, and the network cut; and once somebody has written four long messages
    const show = (id, on) => phone.page.evaluate(([id, on]) => { const e = document.getElementById(id); if (id === 'centerWrap') e.classList.toggle('show', on); else e.classList.toggle('hidden', !on); }, [id, on]);
    await phone.page.evaluate(() => {
      document.getElementById('center').textContent = 'Les Anti-Terroristes gagnent !';
      document.getElementById('noticeName').textContent = 'Un pseudo de vingt c'; document.getElementById('noticeWhat').textContent = 'lance un match de foot dans le Cratère : viens, il reste des places'; document.getElementById('noticeJoin').textContent = 'Rejoindre';
    });
    for (const [width, height] of [[568, 320], [667, 375], [844, 390]]) {
      await phone.page.setViewportSize({ width, height });
      for (let i = 0; i < 4; i++) {
        await phone.tap('.t-chat');
        await phone.page.fill('#chatInput', 'Je suis devant la cafétéria avec la bombe, venez vite avant la fin de la manche les amis !');
        await phone.page.press('#chatInput', 'Enter');
        await phone.seconds(0.7); await phone.frames(3);
      }
      // a message that is too long alone, on the smallest phone, still shows
      for (const [over, which] of [['vitals', ''], ['tStick', width < 600 ? ':not(:last-child)' : '']]) for (const e of await hiddenBy(phone, over, '#chatLog', '#chatLog .chatline' + which)) if (!/^chatLog/.test(e)) mess.push(`#${over} is under ${e}`);
      for (const cut of [false, true]) {
        await show('cut', cut);
        for (const id of ['centerWrap', 'gameNotice']) {
          await show(id, true); await phone.frames(2);
          const banner = id === 'centerWrap' ? 'center' : id;
          for (const e of await hiddenBy(phone, banner, '.kf', '#topbar', ...(id === 'gameNotice' ? ['#radar', '#touchPad .tb'] : []), ...(cut ? ['#cut'] : []))) mess.push(`#${banner} is over ${e}${cut ? ', in a cut' : ''}`);
          if (cut) for (const e of await hiddenByCut(phone, '.kf')) mess.push(`#cut is over ${e}`);
          await phone.frames(1, 16, { drawn: true }); await shot(`match, ${banner}${cut ? ', cut' : ''} ${width}x${height}`, phone);
          await show(id, false);
        }
      }
      await show('cut', false);
    }
    // the phone turned, or a bar of the browser that comes: they are fitted again, as soon as the page is told of it
    await phone.page.setViewportSize({ width: 667, height: 320 });
    const under = async () => (await Promise.all(['vitals', 'tStick'].map((over) => hiddenBy(phone, over, '#chatLog', '#chatLog .chatline:not(:last-child)')))).flat().filter((e) => !/^chatLog/.test(e));
    for (let i = 0; i < 40 && (await under()).length; i++) await sleep(50);
    mess.push(...(await under()).map((e) => `once turned, ${e} is over the health or the stick`));
    assert.deepEqual(mess, []);
    await phone.page.setViewportSize({ width: phone.width, height: phone.height });
    await phone.page.evaluate(() => { document.getElementById('killfeed').replaceChildren(); });
    await phone.frames(3);
    await phone.tap('.t-map');
    assert.ok(await open(), 'and a tap opens the plan');
  },

  // The « Trophée Ricard »: from the table of the coopé, the lesson, then a whole race against the first-year students, each
  // sip a touch when it is in the ring, each glass ended by a thumb kept down and let go on the beat; another race; and back to the campus.
  async relais(phone, { shot, note, tell }) {
    await phone.enter('Soif'); await phone.settle();
    await phone.stand([-5842, 3360, 64], 270, 5);
    await phone.until(() => window.__S.mini === 'relais', { seconds: 5 });
    assert.equal(await text(phone, '.t-action'), 'Faire un relais');
    await phone.tap('.t-action');
    const step = 1000 / 60, seen = { lesson: 0, race: 0, glasses: new Set() }, coming = new Map(); // since when the slam of each glass is on the track
    let last = null, most = null;
    const look = (now) => { for (const g of now?.slams ?? []) if (!coming.has(`${now.lesson}${g}`)) coming.set(`${now.lesson}${g}`, now.tick); };
    // while the thumb is down too, one sees what comes next
    const wait = async (ticks) => { for (let left = ticks; left > 0; left -= 8) { await phone.frames(Math.min(8, left), step); look(await phone.page.evaluate(glass)); } };
    for (let i = 0; i < 900; i++) {
      const now = await phone.page.evaluate(glass);
      if (now?.over) break;
      if (!now) { await phone.frames(2, step); continue; }
      if (now.lesson && !seen.lesson) { await phone.frames(1, 0.001, { drawn: true }); await shot('lesson'); assert.equal(await text(phone, '.relais .lesson p'), 'Tape quand une gorgée arrive dans le rond.'); }
      const key = `${now.lesson}${now.glass}`;
      look(now);
      if (now.down) { await phone.frames(1, step); continue; }
      if (now.left > 1 && now.late > 1) { await phone.frames(Math.max(1, Math.floor(now.left)), step); continue; }
      if (!now.lesson && now.way && now.glass === 0) { await phone.frames(1, 0.001, { drawn: true }); await shot('last sip'); assert.deepEqual(await misplaced(phone, '.relais'), []); }
      if (!now.lesson && now.way && now.glass === 2) {
        for (const [width, height] of [[568, 320], [915, 412], ...SIZES]) {
          await phone.page.setViewportSize({ width, height }); await phone.frames(1, 0.001);
          assert.deepEqual(await phone.page.evaluate(trackOff), [], `at ${width}x${height}`);
        }
        await phone.page.setViewportSize({ width: phone.width, height: phone.height }); await phone.frames(1, 0.001);
      }
      if (!now.lesson && now.glass === 1 && !now.way) assert.ok(await phone.page.evaluate(() => window.__S.games.get('relais').visit.sounds.band?.playing.length > 0), 'the band plays during the race');
      if (!now.lesson && now.way && now.glass === 1) { most = await phone.hide(); for (const [k, v] of Object.entries(most)) tell(k, v); } // everybody is there
      assert.deepEqual(await phone.page.evaluate(trackOff), []);
      // nobody has to guess what a glass ends with: the slam has been on the track, with what it asks, for a beat and a half at least
      if (now.way) assert.ok(now.tick - coming.get(key) >= Math.max(80, 1.5 * now.every), `the long gulp of glass ${now.glass} was only seen coming for ${Math.round(now.tick - (coming.get(key) ?? now.tick))} ticks`);
      await sip(phone, now.hold, wait, !now.lesson && now.glass === 0 ? async () => { await phone.frames(1, 0.001, { drawn: true }); await shot('held'); assert.deepEqual(await phone.page.evaluate(trackOff), []); } : null);
      seen[now.lesson ? 'lesson' : 'race']++;
      if (!now.lesson) seen.glasses.add(now.glass);
      await phone.frames(4, step);
      if (!now.lesson && now.way && now.glass === 0) { await phone.frames(4, step); await phone.frames(1, 0.001, { drawn: true }); await shot('handover'); }
    }
    last = await table(phone);
    assert.ok(seen.lesson >= 4, `${seen.lesson} touches in the lesson`);
    assert.deepEqual([...seen.glasses], [0, 1, 2, 3, 4, 5], 'alone, one drinks the six glasses');
    assert.equal(last.teams[0][0], 6);
    assert.ok(last.teams[0][2] >= 30 && last.teams[0][3] === 6, `touches on the beat are perfect and hand over: ${last.teams[0]}`);
    // The glass stays at the lips: lifted once, down once to be slammed, and between the first gulp and the slam its rim does
    // not leave the mouth. For the computers too.
    const gestures = await phone.page.evaluate(() => { const { stage } = window.__S.games.get('relais').visit; return stage.lines.map((line) => line.glasses.slice(0, line.team.glass).map((g) => [g.lifts, g.drops, Math.round(g.apart * 100) / 100])); });
    gestures.forEach((glasses, side) => glasses.forEach(([lifts, drops, apart], i) => {
      assert.ok(apart < 1.2, `team ${side}, glass ${i}: its rim was ${apart} units from the lips while they drank`);
      if (i < 5) assert.deepEqual([lifts, drops], [1, 1], `team ${side}, glass ${i}: lifted ${lifts} times, down ${drops} times`);
    }));
    assert.equal(gestures[0].length, 6);
    note(`rim to lips, at most: ${Math.max(...gestures.flat().map((g) => g[2]))} units (a glass is 5.4 high)`);
    assert.ok(last.teams[1][0] < 6, 'and win against the first-year students');
    for (let i = 0; i < 15; i++) { // the winner jumps for joy, the last glass on the head and not in it
      await phone.seconds(0.16);
      const sunk = i < 4 ? 0 : await phone.page.evaluate(() => { const { stage, table, race: { rules, side } } = window.__S.games.get('relais').visit, b = stage.seats[side * 3 + rules.drinkers[5]]; return b.root.position.y + b.head.top.y + 4.9 - table.glasses.all[5].at.y; });
      assert.ok(Math.abs(sunk) < 0.2, `the glass is ${sunk} into the head`);
      if (i === 9) { await phone.frames(1, 0.001, { drawn: true }); await shot('crown'); }
    }
    await phone.seconds(0.4);
    await phone.frames(1, 0.001, { drawn: true }); await shot('end');
    assert.match(await text(phone, '.relais .end h2'), /^Victoire/);
    for (const [width, height] of SIZES) {
      await phone.page.setViewportSize({ width, height }); await phone.frames(2);
      assert.deepEqual(await misplaced(phone, '.relais'), [], `at ${width}x${height}`);
    }
    await phone.page.setViewportSize({ width: phone.width, height: phone.height }); await phone.frames(2);
    await phone.tap('.relais .levels button:nth-of-type(2)');
    await phone.tap('.relais .again');
    await phone.until(() => { const { race, ending } = window.__S.games.get('relais').visit; return !race.state.over && race.state.level === 1 && !ending; }, { seconds: 5 });
    assert.ok(!await phone.visible('.relais .end'));
    // the second race without a touch: the computer drinks for whoever sleeps, slowly, and the end says what to do
    await phone.until(() => window.__S.games.get('relais').visit.ending?.shown, { seconds: 180 });
    assert.deepEqual([await text(phone, '.relais .end small'), await text(phone, '.relais .end p:nth-of-type(3)')], ['Touche l’écran quand une gorgée arrive dans le rond.', 'L’ordinateur a bu à ta place.']);
    await phone.tap('.relais .leave');
    await phone.frames(20);
    assert.ok(!await phone.page.evaluate(() => window.__S.games.busy || document.documentElement.classList.contains('minigame') || document.querySelector('.relais') || location.search));
    assert.equal(await phone.page.evaluate(() => JSON.parse(localStorage.getItem('desupelec.quests')).relais), true, 'the quest is achieved');
    const from = await phone.at();
    await phone.stick(0, -1); await phone.seconds(1); await phone.stick();
    assert.ok(Math.hypot(...(await phone.at()).map((v, i) => v - from[i])) > 50, 'one walks again on the campus');
    note(`alone: ${seen.race} sips, ${last.teams[0][2]} perfect; the first-year students at their ${last.teams[1][0] + 1}th glass; ${most.draws} draw calls and ${most.triangles} triangles`);
  },

  // Two phones at the same table, one against the other. The clock goes by itself, and nobody waits for a page that is slow to
  // draw: how good the sips are does not matter.
  async duel(phone, { note }) {
    const server = await startServer({ seed: null }), two = [];
    try {
      await Promise.all(['Alix', 'Camille'].map(async (name, i) => {
        const one = two[i] = await Phone.open(phone.context.browser(), server, { quality: 'low' });
        await one.page.evaluate(() => localStorage.setItem('relais.learnt', '1'));
        await one.enter(name);
      }));
      let code;
      for (const one of two) {
        await one.page.evaluate((code) => { window.__S.games.play('relais', code); }, code);
        await one.until(() => window.__S.games.get('relais').visit?.race?.ready, { seconds: 60 });
        ({ code } = await table(one));
      }
      const race = async (one) => {
        for (const end = Date.now() + 90000; Date.now() < end;) {
          const now = await one.page.evaluate(glass);
          if (now?.over || now?.glass) return;
          if (!now || (now.left > 8 && now.late > 4)) { await sleep(8); continue; }
          if (now.down) { await sleep(8); continue; }
          await sip(one, now.hold, (ticks) => sleep(ticks * 1000 / 60));
          await sleep(300);
        }
      };
      await Promise.all(two.map(race));
      await sleep(1500);
      const [a, b] = await Promise.all(two.map(table));
      assert.deepEqual([a.side, b.side, a.code], [0, 1, b.code], 'the same table, face to face');
      assert.ok(a.teams[0][0] >= 1 && a.teams[1][0] >= 1, `both have drunk a glass: ${JSON.stringify(a.teams)}`);
      const scores = () => Promise.all(two.map((one) => one.page.evaluate(() => { const g = window.__S.games.current; return JSON.stringify([g.score().points, g.visit.race.state.teams.map((t) => t.perfect)]); })));
      for (let i = 0, same; !same; i++) { const [x, y] = await scores(); same = x === y; if (!same) { assert.ok(i < 20, `${x} here, ${y} there`); await sleep(50); } }
      await two[1].page.evaluate(() => document.querySelector('.relais .leave').click());
      await two[1].until(() => !window.__S.games.busy && !document.documentElement.classList.contains('minigame'), { seconds: 10 });
      await two[0].until(() => /^Adversaires/.test(document.querySelector('.relais .theirs .name').textContent), { seconds: 10 });
      note(`${JSON.stringify(a.teams.map(([g]) => g))} glasses on both screens`);
      phone.problems.push(...two.flatMap((one) => one.problems), ...server.said);
    } finally { for (const one of two) await one?.close(); server.stop(); }
  },

  // In and out of every mini-game twenty times, by the way back to the campus and by leaving it: no listener, no element,
  // no timer that repeats and no connection is left behind, and of the meshes and pictures it drew, no more are still held
  // after twenty times than after ten: those it keeps for the next time, not one per game played. The campus itself
  // complains of a game that leaves something in the scene (client/games/index.js).
  // The room of the « Trophée Ricard »: while one drinks, the campus rests and those who watch are people. Its rules and
  // its screen are played in `relais`.
  async room(phone, { shot, note, tell }) {
    await phone.enter('Soif');
    const step = 1000 / 60;
    // who watches and who drinks, in the space of the table
    const room = () => phone.page.evaluate(() => {
      const S = window.__S, { stage, race } = S.games.get('relais').visit, all = [...S.people.all.values()];
      const one = (b) => [b.root.position.x, b.root.position.z].map((v) => +v.toFixed(1));
      return {
        inhabitants: { bodies: all.filter((p) => p.body).length, shown: all.filter((p) => p.shown).length },
        seats: stage.seats.map(one), looks: stage.seats.map((b) => b.look),
        crowd: (stage.crowd?.all ?? []).map((c) => ({ role: c.spec.role, side: c.spec.side, look: c.body.look, at: one(c.body), tall: +c.body.headHigh.toFixed(2), turn: +c.body.root.rotation.y.toFixed(2),
          walks: !!c.late, up: c.does?.up > 0 || c.does?.hop > 0, down: c.does?.droop > 0.1 || c.does?.clip === 'laugh', claps: c.does?.clap != null, heat: c.mood?.heat ?? 0, cup: !!c.cup?.shown })),
        phone: !!stage.crowd?.phone?.visible,
      };
    });
    let at = null, kept = null, missed = null;
    for (let i = 0; i < 2500; i++) {
      const now = await phone.page.evaluate(glass);
      if (now?.over) break;
      if (!now) { await phone.frames(2, step); continue; }
      if (now.left > 1 && now.late > 1) { await phone.frames(Math.max(1, Math.min(3, Math.floor(now.left))), step); continue; }
      const last = !now.lesson && now.way, spoilt = last && now.glass === 2;
      if (last && now.glass === 3 && !at) { // everybody has come in
        at = await room();
        // the glasses of both teams are counted where nobody's face is, on every phone lying
        for (const [width, height] of [[568, 320], [915, 412], ...SIZES].filter(([w, h]) => w > h)) {
          await phone.page.setViewportSize({ width, height }); await phone.frames(2, 0.001);
          assert.deepEqual(await phone.page.evaluate(hiddenFaces), []);
        }
        await phone.page.setViewportSize({ width: phone.width, height: phone.height }); await phone.frames(1, 0.001);
        const most = await phone.hide(); for (const [k, v] of Object.entries(most)) tell(k, v);
        note(`the room of the relay: ${at.crowd.length} watch, ${most.draws} draw calls and ${most.triangles} triangles`);
        await phone.frames(1, 0.001, { drawn: true }); await shot('room');
      }
      if (now.down) { await phone.frames(1, step); continue; }
      await sip(phone, spoilt ? Math.floor(now.hold / 3) : now.hold, (ticks) => phone.frames(ticks, step)); // spoilt: the thumb leaves too early
      await phone.frames(3, step);
      if (now.glass !== 3 && i % 5 === 0) assert.deepEqual(await phone.page.evaluate(hiddenFaces), [], `at glass ${now.glass}`); // whoever drinks
      if (last && now.glass === 1) assert.deepEqual([await text(phone, '.relais .word b'), await text(phone, '.relais .word span'), await text(phone, '.relais .mine .pace')], ['Relais !', 'Élan ×3 : ça accélère', 'Élan ×3'], 'a handover on the beat says what it brings');
      if (spoilt) assert.deepEqual([await text(phone, '.relais .word b'), await text(phone, '.relais .word span'), await text(phone, '.relais .mine .pace')], ['Relais raté', 'Lâché trop tôt : le verre n’était pas vide · élan perdu', 'Élan ×1'], 'a spoilt handover says why, and what it costs');
      if (last && !spoilt && now.glass === 1) { await phone.frames(22, step); kept = await room(); await phone.frames(1, 0.001, { drawn: true }); await shot('kept'); }
      if (spoilt) { await phone.frames(30, step); missed = await room(); await phone.frames(1, 0.001, { drawn: true }); await shot('missed'); }
    }
    assert.ok(at && kept && missed, 'the race was played to its fourth glass');
    assert.deepEqual(at.inhabitants, { bodies: 0, shown: 0 }, 'nobody of the campus is drawn or kept in memory while one drinks');
    const { crowd } = at, ours = (r) => r.crowd.filter((c) => c.side === 0), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    assert.ok(crowd.length >= 8, `${crowd.length} watch the race`);
    assert.ok(!crowd.some((c) => c.walks), 'by the fourth glass, everybody has found their place');
    for (const role of ['bar', 'film', 'glass', 'late']) assert.ok(crowd.some((c) => c.role === role), `nobody is the one of « ${role} »`);
    assert.ok(at.phone, 'the one who films holds a phone');
    assert.ok(crowd.filter((c) => c.cup).length >= 2, 'some watch with a glass in the hand');
    for (const what of ['tall', 'turn']) assert.equal(new Set(crowd.map((c) => c[what])).size, crowd.length, `two of them have the same ${what}: ${crowd.map((c) => c[what])}`);
    // no face twice as long as there is another one: the ten students are all there, then nobody three times, and two who have
    // the same face are not side by side
    const faces = [...crowd.map((c) => ({ look: c.look, at: c.at })), ...at.looks.map((look, i) => ({ look, at: at.seats[i] }))], all = new Set(faces.map((f) => f.look));
    assert.equal(all.size, 10, `only ${[...all]} around the table`);
    for (const look of all) {
      const twins = faces.filter((f) => f.look === look);
      assert.ok(twins.length <= 2, `${look} is there ${twins.length} times`);
      if (twins[1]) assert.ok(Math.hypot(twins[0].at[0] - twins[1].at[0], twins[0].at[1] - twins[1].at[1]) >= 70, `${look} stands twice in the same corner, at ${twins[0].at} and ${twins[1].at}`);
    }
    assert.ok(crowd.some((c) => c.side === 1) && ours(at).length > crowd.length / 2, 'each team has its own');
    // nobody in the table, in a drinker or in each other
    const bodies = [...crowd.map((c) => c.at), ...at.seats];
    for (const [i, a] of bodies.entries()) {
      for (const b of bodies.slice(i + 1)) assert.ok(far(a, b) > 15, `two stand ${far(a, b).toFixed(0)} from each other, at ${a} and ${b}`);
      if (i < crowd.length) assert.ok(Math.abs(a[0]) > 58 || Math.abs(a[1]) > 26, `somebody stands in the table, at ${a}`);
    }
    // the room follows the race: it lets go when a glass is handed over on the beat, and not when it is spoilt
    assert.ok(ours(kept).filter((c) => c.up).length >= 2, 'a handover on the beat lifts nobody');
    assert.ok(ours(missed).every((c) => !c.up) && ours(missed).filter((c) => c.down).length >= 2, 'a spoilt handover is cheered');
    const heat = (r) => ours(r).reduce((sum, c) => sum + c.heat, 0) / ours(r).length;
    assert.ok(heat(kept) > heat(missed) + 0.3, `the room is as loud for a spoilt handover (${heat(missed).toFixed(2)}) as for one on the beat (${heat(kept).toFixed(2)})`);
    assert.ok(new Set(ours(kept).map((c) => `${c.claps}${c.up}${c.role}`)).size > 4, 'they all do the same thing');
    await phone.page.evaluate(() => window.__S.games.leave());
    await phone.settle(); await phone.frames(30, step);
    const back = await phone.page.evaluate(() => { const S = window.__S; return { people: [...S.people.all.values()].filter((p) => p.body).length, stage: !!S.games.get('relais').visit?.stage }; });
    assert.ok(back.people > 0, 'the people of the campus come back when one leaves the table');
  },

  // How one drinks: every body of the campus takes a glass from the table and empties it. The glass is between the lips and not in
  // the face, the hand is around it and not in it.
  async drink(phone, { note, tell }) {
    await phone.page.evaluate(() => localStorage.setItem('relais.learnt', '1'));
    await phone.enter('Soif');
    await phone.until(() => { const v = window.__S.games.get('relais').visit; return v?.race?.ready && v.stage?.seats.every(Boolean); }, { seconds: 60 });
    const looks = await phone.page.evaluate(async () => (await import('/shared/campus.js')).LOOKS.map(([l]) => l)), all = [];
    for (let i = 0; i < looks.length; i += 6) {
      const six = Array.from({ length: 6 }, (_, k) => looks[(i + k) % looks.length]);
      await phone.page.evaluate((six) => window.__S.games.get('relais').visit.stage.dress(six, []), six);
      await phone.until(() => { const { stage } = window.__S.games.get('relais').visit; stage.gather(); return stage.seats.every((b, k) => b?.look === stage.looks[k]); }, { seconds: 60 });
      all.push(...await phone.page.evaluate(drinking));
    }
    const worst = (k, pick) => all.reduce((a, b) => (pick(a[k], b[k]) === a[k] ? a : b)), say = (o) => JSON.stringify(o);
    note(`${new Set(all.map((o) => o.look)).size} bodies drink: fingers ${worst('finger', Math.min).finger} in the glass at worst, lips ${worst('lips', Math.max).lips} from its edge, the face ${worst('face', Math.max).face} over it`);
    for (const o of all) {
      assert.ok(o.palm > -0.18 && o.finger > -0.18, `the hand is in the glass: ${say(o)}`);
      assert.ok(o.palm < 0.3 && o.finger < 0.15, `the hand does not hold the glass: ${say(o)}`);
      if (o.state !== 'ready') assert.ok(o.lips < 0.45 && o.face < 1.9, `the glass is not at the lips: ${say(o)}`);
      assert.ok(o.table === 0, `part of them is in the table: ${say(o)}`);
      assert.ok(o.feet < 1.6, `their feet slide: ${say(o)}`); // the clip they stand in moves them by an inch
    }
    // the last glass, in two halves: nobody passes before the face of a half, and the two together cost no more than any other picture
    await phone.page.evaluate(() => { window.__relaisView = '3'; });
    await phone.frames(30, 1000 / 60);
    const before = await phone.page.evaluate(() => {
      const { stage } = window.__S.games.get('relais').visit, { halves, side } = stage, last = stage.rules.drinkers.at(-1), v = stage.root.position.clone(), out = [], people = () => [...stage.seats, ...stage.crowd.all.map((s) => s.body)];
      if (!halves) return null;
      const shown = people().filter((b) => b.root.visible).length;
      for (const [n, half] of halves.entries()) {
        const one = stage.seats[(n ? 1 - side : side) * 3 + last], far = (b) => -b.placeOf(b.bones.Spine2, v).applyMatrix4(b.root.matrixWorld).applyMatrix4(half.matrixWorldInverse).z;
        stage.show(half);
        out.push({ there: one.root.visible, nearer: people().filter((b) => b !== one && b.root.visible && far(b) < far(one) - 8).map((b) => b.look), seen: people().filter((b) => b.root.visible).length });
      }
      stage.show(null);
      return { out, shown, back: people().filter((b) => b.root.visible).length };
    });
    assert.ok(before?.out.every((h) => h.there && !h.nearer.length), `somebody is before the face of a half: ${say(before)}`);
    assert.equal(before.back, before.shown, 'everybody is there again after the two halves');
    const most = await phone.hide(); for (const [k, v] of Object.entries(most)) tell(k, v);
    note(`the last glass in two halves: ${before.out.map((h) => h.seen).join(' and ')} people of ${before.shown}, ${most.draws} draw calls, ${most.triangles} triangles, ${most.passes} passes`);
  },

  // Between two poses: nobody's hand jumps, and the empty glass goes around the face of who has won, not through it.
  async gestures(phone, { note }) {
    await phone.page.evaluate(() => localStorage.setItem('relais.learnt', '1'));
    await phone.enter('Soif');
    await phone.until(() => { const v = window.__S.games.get('relais').visit; return v?.race?.ready && v.stage?.seats.every(Boolean); }, { seconds: 60 });
    // those who watch too, and nobody still on their way in
    await phone.until(() => { const { stage } = window.__S.games.get('relais').visit, { crowd } = stage; stage.gather(); for (const c of crowd.all) c.late = false; return crowd.all.some((c) => c.spec.role === 'film') && crowd.all.length > 5; }, { seconds: 60 });
    const looks = await phone.page.evaluate(async () => (await import('/shared/campus.js')).LOOKS.map(([l]) => l)), all = [];
    for (let i = 0; i < looks.length; i += 3) { // the one who empties the last glass is the first of their team
      const six = Array.from({ length: 6 }, (_, k) => looks[(i + k) % looks.length]);
      await phone.page.evaluate((six) => window.__S.games.get('relais').visit.stage.dress(six, []), six);
      await phone.until(() => { const { stage } = window.__S.games.get('relais').visit; stage.gather(); return stage.seats.every((b, k) => b?.look === stage.looks[k]); }, { seconds: 60 });
      for (const way of [{ n: 0 }, { n: 1 }, { n: 5, end: 'won' }, { n: 2 }, { n: 5, end: 'won', early: true }, { n: 5, end: 'lost' }, { n: 5, end: 'close' }]) all.push(...(await phone.page.evaluate(moving, way)).map((o) => ({ ...way, ...o })));
    }
    const worst = (k) => all.reduce((a, b) => (b[k] > a[k] ? b : a)), say = (o) => JSON.stringify(o), watch = new Set(all.map((o) => o.seat).filter((o) => typeof o === 'string'));
    note(`from one pose to the next, the six and ${[...watch].join(', ')}: a hand is jolted by ${worst('jolt').jolt} at worst, the glass is ${worst('head').head} in a head`);
    assert.ok(watch.has('film'), `nobody films: ${[...watch]}`);
    // At the fastest pace, who drinks two in a row has six ticks to have the second one at the lips: that hand is quick, as it has to be.
    const jumps = all.filter((o) => o.jolt >= (o.n === 2 && o.one ? 6 : 5));
    assert.ok(!jumps.length, `a hand jumps: ${say(jumps[0])}`);
    assert.equal(worst('left').left, 0, `the empty glass on a head is not empty: ${say(worst('left'))}`);
    assert.ok(worst('head').head < 1, `the glass goes through their head: ${say(worst('head'))}`);
  },

  async games(phone, { note }) {
    // the address is /?game=football: an invitation
    await phone.until(() => /le match de foot t’attend/.test(document.getElementById('lobbyMsg').textContent), { seconds: 20 });
    await phone.enter('Revenante');
    await phone.until(() => { const { games } = window.__S; return games.current === games.get('football') && games.current.score(); }, { seconds: 30 });
    assert.match(await phone.page.evaluate(() => location.search), /^\?foot=[A-Z0-9]{5}$/, 'the address to send to a friend');
    await phone.page.evaluate(() => window.__S.games.leave());
    await phone.settle();
    const names = await phone.page.evaluate(() => [...window.__S.games.all.keys()]);
    // without any game set up: the next frame of the campus sets them up again
    const held = () => phone.page.evaluate(() => {
      const { games } = window.__S, check = window.__check;
      games.dispose();
      return { listeners: check.listeners(), elements: document.head.children.length + document.body.children.length + games.host.root.children.length, timers: check.timers(), sockets: check.sockets.filter((s) => s.readyState < 2).length, taken: document.documentElement.classList.contains('minigame') };
    });
    // Geometries and pictures in what the game draws, and whether each was given back since.
    const drawn = (name) => phone.page.evaluate((name) => {
      const made = window.__made ??= new Map(), see = (x) => { if (!x || made.has(x)) return; made.set(x, false); x.addEventListener('dispose', () => made.set(x, true)); };
      window.__S.games.lent.get(name).scene.traverse((o) => {
        see(o.geometry); see(o.skeleton?.boneTexture);
        for (const m of [o.material ?? []].flat()) for (const v of Object.values(m)) if (v?.isTexture) see(v);
      });
      return made.size;
    }, name);
    const kept = () => phone.page.evaluate(() => [...window.__made.values()].filter((back) => !back).length);
    for (const name of names) {
      // somebody writes while the game is coming: it puts the line away, or the hidden field would take the keys of the game
      await phone.frames(2);
      await phone.page.keyboard.press('KeyY');
      assert.ok(await phone.visible('#chatLine'), 'the line of the chat');
      await phone.page.evaluate((name) => { document.getElementById('chatInput').value = 'À demain'; window.__S.games.play(name); }, name);
      await phone.until((name) => { const { games } = window.__S; return games.current === games.get(name) && games.current.score(); }, { seconds: 30, arg: name });
      assert.deepEqual(await phone.page.evaluate(() => [window.__S.chatOpen, document.getElementById('chatLine').classList.contains('hidden'), document.activeElement.id, document.getElementById('chatInput').value]), [false, true, '', 'À demain'], `the chat under ${name}`);
      await phone.page.evaluate(() => { document.getElementById('chatInput').value = ''; window.__S.games.leave(); });
      const bare = await held();
      let half = 0, most = 0;
      for (let turn = 1; turn <= 20; turn++) {
        await phone.frames(2);
        await phone.page.evaluate((name) => { window.__S.games.play(name); }, name);
        await phone.until((name) => { const { games } = window.__S; return games.current === games.get(name) && games.current.score(); }, { seconds: 30, arg: name });
        await phone.frames(6, 33);
        await phone.frames(1, 33, { drawn: true, small: true });
        most = await drawn(name);
        if (name === 'football') { // somebody else takes the place of a player in the middle of a match: their body too is given back
          await phone.page.evaluate(() => { const { stage } = window.__S.foot, i = stage.bodies.findIndex(Boolean); stage.bodies[i].look = null; });
          await phone.frames(2, 33);
          await drawn(name);
        }
        // one time as if one left the campus, the other back to it
        assert.equal(await phone.page.evaluate((turn) => { const { games } = window.__S; if (turn % 2) games.dispose(); else games.leave(); return games.playing || games.busy; }, turn), false);
        await phone.frames(4, 33);
        if (turn === 10) { await held(); half = await kept(); }
      }
      assert.deepEqual(await held(), bare, `${name} leaves something behind`);
      assert.equal(await kept(), half, `${name} holds more meshes or pictures after twenty times than after ten`);
      assert.ok(most > 0 || !await phone.page.evaluate((name) => !!window.__S.games.get(name).film, name), `${name} draws nothing`);
      note(`${name}: ${bare.listeners} listeners as before, ${half} of the ${most} meshes and pictures it drew are kept`);
    }
    await phone.frames(4);
    const from = await phone.at();
    await phone.stick(0, 1); await phone.seconds(1); await phone.stick();
    assert.ok(Math.hypot(...(await phone.at()).map((v, i) => v - from[i])) > 50, 'one walks again on the campus');
  },

  // The serves on the tennis court, from the button one gets by walking there: one thumb aims while the other holds the gauge,
  // a whole game, the end that fits every screen, another game, the pause, and the campus again where one was.
  async tennis(phone, { shot, note }) {
    const picture = async (name) => { await phone.frames(1, 16, { drawn: true }); await shot(name); };
    const ask = (f, arg) => phone.page.evaluate(f, arg), court = [-4732, -4300, 62];
    const match = (test, arg) => phone.until(test, { seconds: 40, arg });
    await phone.enter();
    await phone.settle();
    await phone.stand(court, 90);
    await phone.until(() => window.__S.games.get('tennis').court?.stage.star, { seconds: 40 }); // there before anybody plays
    await phone.frames(20);
    await picture('the star waits');
    assert.equal(await text(phone, '.t-action'), 'Défier la star du tennis');
    await phone.tap('.t-action');
    await match(() => window.__S.games.get('tennis').court?.ready);
    await phone.frames(20);
    await picture('the star');
    await match(() => window.__S.games.get('tennis').court.show === 'close'); await phone.frames(50);
    await picture('the star, close');
    await phone.tap('.tennis'); // passes the introduction
    await match(() => !window.__S.games.get('tennis').court.intro);
    await phone.frames(20);
    const { draws, triangles } = await phone.hide(); // the budgets only look at the campus
    assert.ok(draws <= 320 && triangles <= 150000, `${draws} draws, ${triangles} triangles where one serves`); // the star is at the other end: its light head
    note(`where one serves: ${draws} draws, ${triangles} triangles`);
    await picture('to serve');
    const target = () => ask(() => [...window.__S.games.get('tennis').court.match.target]);
    const [x, y] = await phone.middle('.tennis .serve'), before = await target();
    await phone.down(1, 300, 200); await phone.move(1, 340, 200); await phone.frames(2);
    assert.deepEqual(await target(), before, 'nobody aims before the ball is up');
    await phone.down(2, x, y);
    await phone.move(2, x - 30, y); await phone.frames(2);
    const slid = await target();
    assert.ok(slid[0] < before[0] - 0.8, `the thumb that serves aims in the same gesture: ${before}, ${slid}`);
    await phone.move(1, 370, 200); await phone.frames(2);
    assert.ok((await target())[0] > slid[0] + 0.8, 'the other thumb aims too');
    await phone.up(1);
    await match(() => window.__S.games.get('tennis').court.match.phase === 'ready'); // held too long: the ball comes down, no fault
    await phone.up(2);
    assert.deepEqual(await ask(() => { const { match: m } = window.__S.games.get('tennis').court; return [m.points.length, m.second]; }), [0, false]);
    await phone.tap('[data-effect=slice]');
    assert.equal(await ask(() => window.__S.games.get('tennis').court.match.effect), 'slice');
    await phone.tap('.tennis .menu');
    assert.ok(await phone.visible('.tennis .end:not(.hidden)'), 'the pause');
    await phone.page.keyboard.press('Escape'); await phone.frames(2);
    const [mx, my] = await phone.middle('.tennis .menu');
    await phone.down(2, x, y); await phone.frames(10);
    await phone.down(1, mx, my); await phone.frames(2); await phone.up(1); await phone.frames(2); // while the other thumb holds the gauge
    assert.equal(await ask(() => document.querySelectorAll('.tennis .end:not(.hidden)').length), 1, 'the pause, with a second finger');
    assert.equal(await ask(() => window.__S.games.get('tennis').court.match.phase), 'ready');
    const [gx, gy] = await phone.middle('.tennis .end:not(.hidden) .primary');
    await phone.down(1, gx, gy); await phone.frames(2); await phone.up(1); await phone.frames(2); // that thumb has still not moved
    assert.equal(await ask(() => document.querySelectorAll('.tennis .end:not(.hidden)').length), 0, 'and on again, with the same finger');
    await phone.up(2);
    for (let i = 0; i < 25 && !await ask(() => window.__S.games.get('tennis').court.match.over); i++) {
      await match(() => window.__S.games.get('tennis').court.match.phase === 'ready');
      await ask((i) => { const { match: m } = window.__S.games.get('tennis').court; m.choose(['flat', 'slice', 'kick'][i % 3]); }, i);
      // where one sees the star is where the rules have them, from the first moment one may serve
      assert.ok(await ask(() => { const { stage, match: m } = window.__S.games.get('tennis').court; return Math.abs(stage.x - m.star) < 0.05; }), 'the star is in place');
      await phone.down(2, x, y);
      await match(() => window.__S.games.get('tennis').court.match.phase === 'toss');
      await ask(() => { const { match: m } = window.__S.games.get('tennis').court; m.aim(-m.side * (Math.abs(m.star) > 3.05 ? 0.2 : 3.9), 6); });
      await match(() => { const { gauge } = window.__S.games.get('tennis').court.match; return gauge > 0.845; });
      await phone.up(2);
      await match(() => ['after', 'over'].includes(window.__S.games.get('tennis').court.match.phase));
      if (!i) {
        await phone.frames(4); await picture('a point');
        await match(() => window.__S.games.get('tennis').court.show === 'behind'); await phone.frames(16);
        const behind = await phone.hide();
        assert.ok(behind.draws <= 320 && behind.triangles <= 300000, `${behind.draws} draws, ${behind.triangles} triangles behind the star`);
        note(`behind the star: ${behind.draws} draws, ${behind.triangles} triangles`);
        await picture('what the star does before each ball');
      }
    }
    await match(() => window.__S.games.get('tennis').score()?.over && document.querySelector('.tennis .end:not(.hidden)'));
    const points = await ask(() => window.__S.games.get('tennis').court.match.points);
    assert.equal(points.length, 10);
    note(`tennis: ${points.join(', ')}`);
    await picture('the end');
    for (const [width, height] of SIZES) {
      await phone.page.setViewportSize({ width, height }); await phone.frames(2);
      assert.deepEqual(await misplaced(phone, '.tennis .end:not(.hidden)'), [], `the end on ${width} x ${height}`);
    }
    await phone.page.setViewportSize({ width: phone.width, height: phone.height }); await phone.frames(2);
    assert.equal(await ask(() => document.querySelectorAll('.tennis .end:not(.hidden)').length), 1);
    await phone.tap('.tennis .end:not(.hidden) .primary');
    await phone.frames(4);
    assert.equal(await ask(() => window.__S.games.get('tennis').court.match.points.length), 0, 'another game at once');
    await phone.tap('.tennis .menu');
    await phone.tap('.tennis .end:not(.hidden) button:not(.primary)');
    await phone.frames(4);
    assert.equal(await ask(() => window.__S.games.busy), false);
    await ask(() => { window.__S.games.play('tennis'); });
    await match(() => window.__S.games.get('tennis').court?.ready);
    await phone.tap('.tennis');
    await match(() => !window.__S.games.get('tennis').court.intro);
    await ask(() => { window.__S.games.get('tennis').court.match.points = Array(9).fill('back'); }); // the last point
    await match(() => window.__S.games.get('tennis').court.match.phase === 'ready');
    for (let i = 0; i < 2 && !await ask(() => window.__S.games.get('tennis').court.match.over); i++) {
      await match(() => window.__S.games.get('tennis').court.match.phase === 'ready');
      await phone.down(2, x, y);
      await match(() => window.__S.games.get('tennis').court.match.gauge > 0.845);
      await phone.up(2);
      await match(() => window.__S.games.get('tennis').court.match.phase === 'after');
    }
    await match(() => window.__S.games.get('tennis').court.match.phase === 'over');
    await phone.page.keyboard.press('Escape'); await phone.frames(4); // the back button of a phone: out, no pause over the end
    assert.equal(await ask(() => window.__S.games.busy), false);
    assert.ok(Math.hypot(...(await phone.at()).map((v, i) => v - court[i])) < 60, 'on the campus, where one was');
  },

  // The same with a mouse and keys, by the address: the pointer that the campus asks for must not stay with it.
  async serves(phone) {
    const ask = (f, arg) => phone.page.evaluate(f, arg), match = (test) => phone.until(test, { seconds: 40 });
    await phone.until(() => !document.getElementById('campusBtn').disabled);
    await phone.page.fill('#nameInput', 'Souris');
    await phone.page.click('#campusBtn');
    await match(() => { const t = window.__S?.games.get?.('tennis')?.court; return t?.ready && !t.intro; });
    await phone.frames(20);
    assert.equal(await ask(() => !!document.pointerLockElement), false, 'the pointer is free');
    const state = () => ask(() => { const { match: m } = window.__S.games.get('tennis').court; return { phase: m.phase, effect: m.effect, target: [...m.target] }; });
    const { width, height } = phone, mouse = async (x) => { await phone.page.mouse.move(width * x, height * 0.38); await phone.frames(2); return (await state()).target; };
    const still = await mouse(0.36);
    assert.deepEqual(await mouse(0.45), still, 'nobody aims before the ball is up');
    await phone.page.keyboard.press('3');
    assert.equal((await state()).effect, 'kick');
    for (const [down, up] of [[() => phone.page.mouse.down(), () => phone.page.mouse.up()], [() => phone.page.keyboard.down('Space'), () => phone.page.keyboard.up('Space')]]) {
      await match(() => window.__S.games.get('tennis').court.match.phase === 'ready');
      await down();
      const left = await mouse(0.4), right = await mouse(0.48);
      assert.ok(right[0] > left[0] + 0.5, `the target follows the mouse while the gauge goes up: ${left}, ${right}`);
      await match(() => window.__S.games.get('tennis').court.match.gauge > 0.8);
      await up();
      await match(() => window.__S.games.get('tennis').court.match.phase === 'after');
    }
    await phone.page.keyboard.press('Escape'); await phone.frames(2);
    await phone.page.click('.tennis .end:not(.hidden) button:not(.primary)'); await phone.frames(2);
    assert.equal(await ask(() => window.__S.games.busy), false);
  },

  // Alone in a match of Counter-Strike: a team, a weapon, shots, the magazine changed.
  async match(phone, { shot }) {
    await phone.until(() => !document.getElementById('createBtn').disabled);
    await phone.page.check('#privateInput');
    // the weapons and what they reflect only come now: without network, the page says so, and one tries again
    const late = ['**/RoomEnvironment.js', '**/render/weapons.js'];
    for (const file of late) await phone.page.route(file, (r) => r.abort());
    for (const file of late) { // none of them, then all but the weapons
      await phone.tap('#createBtn');
      await phone.until(() => !document.getElementById('createBtn').disabled && /^Pas de réseau pour le moment/.test(document.getElementById('lobbyMsg').textContent), { seconds: 120 });
      await phone.page.unroute(file);
      phone.problems.splice(0, Infinity, ...phone.problems.filter((p) => !/ERR_FAILED|imported module: \S+weapons\.js/.test(p)));
    }
    await phone.tap('#createBtn');
    await phone.until(() => window.__S.connected && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 120 });
    await phone.tap('[data-team="T"]');
    await phone.until(() => window.__S.alive && window.__S.pred, { seconds: 20 });
    const pink = await phone.page.evaluate(async () => {
      const { PHOTO } = await import('/client/render/materials.js'), campus = Object.values(PHOTO).flatMap((p) => p.lit?.tint ? [String(p.lit.tint)] : []), found = new Set();
      window.__S.worldRenderer.group.traverse((o) => { for (const m of [o.material].flat()) { const t = m?.uniforms?.tint?.value; if (t && campus.includes(String(t.toArray()))) found.add(String(t.toArray())); } });
      return [...found];
    });
    assert.deepEqual(pink, [], 'the colours made for the light of the campus are not for a match');
    await phone.seconds(2);
    await phone.tap('.t-buy');
    await phone.page.locator('#buyList button:not([disabled])', { hasText: 'AK-47' }).first().tap();
    await phone.tap('#buyClose');
    await phone.seconds(2);
    const ammo = () => phone.page.evaluate(() => ({ weapon: window.__S.pred.weapon, clip: window.__S.pred.slots[1]?.clip }));
    assert.deepEqual(await ammo(), { weapon: 'ak47', clip: 30 });
    await phone.frames(2, 16, { drawn: true });
    await shot('match');
    await phone.down(5, ...await phone.middle('.t-fire')); await phone.seconds(1); await phone.up(5);
    const { clip } = await ammo();
    assert.ok(clip < 26, `a second of fire leaves ${clip} bullets of 30`);
    await phone.tap('.t-reload'); await phone.seconds(4);
    assert.equal((await ammo()).clip, 30);
  },

  // Nobody else is there: the computer fills the two teams, comes, shoots, and can be shot.
  async alone(phone, { shot, note }) {
    await phone.until(() => !document.getElementById('createBtn').disabled);
    assert.equal(await phone.page.inputValue('#botsInput'), 'hard', 'the last choice is kept');
    await phone.page.selectOption('#roundsInput', '5');
    await phone.page.check('#privateInput');
    await phone.tap('#createBtn');
    await phone.until(() => window.__S.connected && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 120 });
    await phone.tap('[data-team="CT"]');
    await phone.until(() => window.__S.game.ph === 'freeze', { seconds: 30 });
    await phone.seconds(0.5);
    assert.doesNotMatch(await phone.page.textContent('body'), /−\$/, 'nothing was spent');
    await phone.tap('.t-score'); await phone.seconds(0.5);
    await phone.frames(1, 16, { drawn: true });
    await shot('the two teams');
    assert.equal((await phone.page.textContent('#scoreboard')).match(/Ordi/g)?.length, 9, 'five a side, the player included');
    assert.match(await phone.page.textContent('#scoreboardTitle'), /match en 5 manches gagnantes$/);
    await phone.tap('.t-score');
    await phone.until(() => window.__S.game.ph === 'live', { seconds: 30 });
    await phone.stand([1072, 900, 237], 90, 0); // the corridor they come by
    // the nearest enemy in sight, if any: one looks at them
    const aim = () => phone.page.evaluate(() => {
      const S = window.__S;
      if (!S.alive) return { dead: true };
      const [x, y, z] = S.pred.origin, eye = [x, y, z + S.pred.viewOfs];
      const seen = [...S.bodies].filter(([id, b]) => b.visible && S.roster.get(id)?.team === 1 && S.world.traceLine(eye, b.pos).fraction === 1).map(([id, { pos: p }]) => ({ id, d: Math.hypot(p[0] - eye[0], p[1] - eye[1]), p })).sort((a, b) => a.d - b.d)[0];
      if (!seen) return {};
      S.yaw = (Math.atan2(seen.p[1] - eye[1], seen.p[0] - eye[0]) * 180 / Math.PI + 360) % 360;
      S.pitch = -Math.atan2(seen.p[2] + 8 - eye[2], seen.d) * 180 / Math.PI;
      return { d: Math.round(seen.d) };
    });
    let now, met = 0, shown = false;
    const end = () => phone.page.evaluate(() => ({ hp: window.__S.priv.hp, alive: window.__S.alive }));
    for (let i = 0; i < 300; i++) {
      now = await aim();
      if (now.dead) break;
      if (now.d) {
        met++;
        if (!shown && now.d < 2600) { shown = true; await phone.frames(1, 16, { drawn: true }); await shot('one of them'); }
        await phone.down(5, ...await phone.middle('.t-fire')); await phone.frames(4); await phone.up(5); await phone.frames(8);
      } else await phone.seconds(0.25);
      if (shown && (await end()).hp < 100) break;
    }
    const { hp, alive } = await end();
    assert.ok(met > 0, 'nobody came');
    assert.ok(hp < 100 || !alive, 'nobody shot');
    // from afar, a body has fewer triangles
    const bodies = await phone.page.evaluate(() => [...window.__S.bodies.values()].filter((b) => b.visible && b.soldier).map(({ model: m }) => ({ level: m.level, triangles: m.mesh.geometry.index.count / 3 })));
    for (const b of bodies) assert.ok(b.triangles <= [10000, 5200, 2500, 600][b.level], JSON.stringify(b));
    assert.ok(bodies.some((b) => b.level > 0), 'the whole body for everybody');
    note(`met ${met} times, health ${hp}`);
  },

  // A smoke grenade thrown in a match: seen in flight, then its smoke from outside, from inside, and gone.
  async grenades(phone, { shot }) {
    await phone.until(() => !document.getElementById('createBtn').disabled);
    await phone.page.check('#privateInput');
    await phone.tap('#createBtn');
    await phone.until(() => window.__S.connected && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 120 });
    await phone.tap('[data-team="T"]');
    await phone.until(() => window.__S.alive && window.__S.pred, { seconds: 20 });
    await phone.seconds(2);
    await phone.tap('.t-buy');
    await phone.page.locator('#buyList button:not([disabled])', { hasText: 'Fumigène' }).first().tap();
    await phone.page.locator('#buyClose').scrollIntoViewIfNeeded();
    await phone.tap('#buyClose');
    await phone.until(() => window.__S.pred.slots[4]?.id === 'smokegrenade', { seconds: 10 });
    await phone.page.evaluate(async () => {
      const { scene, utility } = await import('/client/stage.js');
      window.__grenades = () => [...utility.active.values()].map((g) => ({ at: g.model.position.toArray(), drawn: g.model.parent === scene, rest: !!g.rest, density: g.density ?? 0, veil: utility.veil.visible ? utility.veil.material.opacity : 0 }));
    });
    await phone.page.evaluate(() => { window.__S.slotReq = 4; });
    await phone.until(() => window.__S.pred.weapon === 'smokegrenade', { seconds: 10 });
    await phone.seconds(1.5);
    await phone.page.evaluate(() => { // towards the longest way, a little down: it lands in sight
      const S = window.__S, [x, y, z] = S.pred.origin, far = (yaw) => { const a = yaw * Math.PI / 180; return S.world.traceLine([x, y, z + 20], [x + Math.cos(a) * 3000, y + Math.sin(a) * 3000, z + 20]).fraction; };
      S.yaw = Array.from({ length: 72 }, (_, i) => i * 5).sort((a, b) => far(b) - far(a))[0];
      S.pitch = 12;
    });
    await phone.down(5, ...await phone.middle('.t-fire')); await phone.seconds(0.5); await phone.up(5);
    await phone.until(() => window.__grenades().some((g) => g.drawn && !g.rest), { seconds: 5 });
    await phone.frames(1, 16, { drawn: true });
    await shot('grenade-in-flight');
    await phone.until(() => window.__grenades().some((g) => g.density > 0.99), { seconds: 20 });
    await phone.frames(2, 16, { drawn: true });
    await shot('smoke');
    const away = () => phone.page.evaluate(() => { const S = window.__S, [x, , z] = window.__grenades()[0].at; S.yaw = Math.atan2(-z - S.pred.origin[1], x - S.pred.origin[0]) * 180 / Math.PI; return Math.hypot(x - S.pred.origin[0], -z - S.pred.origin[1]); });
    for (const [name, near] of [['smoke, near', 330], ['smoke, inside', 30]]) {
      await phone.stick(0, 1);
      for (let i = 0; i < 300 && await away() > near; i++) await phone.seconds(0.05);
      await phone.stick();
      await phone.frames(2, 16, { drawn: true });
      await shot(name);
    }
    assert.ok(await phone.page.evaluate(() => window.__grenades()[0].veil > 0.9), 'one sees nothing from inside');
    await phone.until(() => !window.__grenades().length, { seconds: 40 });
    await phone.frames(2, 16, { drawn: true });
    await shot('smoke-gone');
  },

  // What serves neither to walk nor to look is not asked for on arrival: the weapons wait for a match, football for whoever gets
  // near the Cratère. And without network at that moment, one is told so, and may try again.
  async 'when-needed'(phone, { note }) {
    const late = /\/render\/(weapons|models|arsenal|rifles|sidearms|hands|equipment|studio|character|utility|rim|view-\w+)\.js$|\/football\/(match|stage|controls|flow|effects)\.js$|\/football\/match\.wasm$|weapons\.bin$/;
    const asked = async () => (await phone.page.evaluate(() => performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname))).filter((f) => late.test(f));
    const goals = () => phone.page.evaluate(() => { const g = window.__S.foot.ground; return !!g?.parent && g.children.length > 0; });
    await phone.enter();
    await phone.settle();
    await phone.unhurried(12);
    assert.deepEqual(await asked(), [], 'on arrival');
    const files = '**/football/stage.js';
    await phone.page.route(files, (r) => r.abort());
    await phone.stand([36, 1500, 18], 90);
    await phone.unhurried(1);
    assert.ok(!await goals(), 'cut off on the way');
    assert.match(await phone.page.evaluate(() => { window.__S.foot.play(); return document.getElementById('toast').textContent; }), /^Le match arrive/, 'a word at once, however slow the network');
    await phone.until(() => /fermé pour le moment/.test(document.getElementById('toast').textContent) && !window.__S.foot.opening, { seconds: 20 });
    await phone.page.unroute(files);
    phone.problems.splice(0, Infinity, ...phone.problems.filter((p) => !/ERR_FAILED|dynamically imported module/.test(p)));
    await phone.unhurried(12); // it asks again by itself
    assert.ok(await goals(), 'the goals stand in the Cratère once one is there');
    note(`${(await asked()).length} files once in the Cratère`);
    assert.ok((await asked()).every((f) => f.includes('/football/')), 'and still no weapon');
    await phone.page.evaluate(() => { window.__S.foot.play(); });
    await phone.until(() => window.__S.foot.playing && window.__S.foot.last, { seconds: 30 });
  },

  // The quality chosen before entering, then in the menu; and what is left of it after a visit that the phone closed.
  async quality(phone, { shot }) {
    const drawn = () => phone.page.evaluate(() => { const { quality: q, renderer } = window.__S; return { level: q.level, loaded: q.start, sharp: renderer.getPixelRatio() }; });
    const choose = (menu, level) => phone.page.selectOption(`${menu} .qualityInput`, level);
    const arrive = async () => { await phone.enter(); await phone.settle(); };
    await phone.until(() => !document.getElementById('campusBtn').disabled);
    assert.match(await text(phone, '#lobby .qualityInput option'), /^Automatique \(moyenne\)$/);
    await choose('#lobby', 'low');
    await arrive();
    assert.deepEqual(await drawn(), { level: 'low', loaded: 'low', sharp: 1 });
    await phone.tap('.t-menu');
    for (const [level, sharp] of [['high', 2], ['medium', 1.5]]) {
      await choose('#pauseMenu', level);
      await phone.settle();
      assert.deepEqual(await drawn(), { level, loaded: 'low', sharp });
      await phone.tap('#resumeBtn');
      // in high quality, each frame adds the reflections of one more place: the eight nearest are enough here
      await phone.frames(6, 16, { drawn: true, small: true }); await phone.frames(2, 16, { drawn: true });
      await shot(level);
      await phone.tap('.t-menu');
    }
    // Closed while it loads: a mark is left, which a page that ends well takes away. The next visit is a light one, and says so
    const mark = () => phone.page.evaluate(() => Object.keys(localStorage).find((key) => key.startsWith('desupelec.arriving')) ?? null);
    const again = async () => { await phone.page.goto(`${phone.server.url}/?debug=1`); await phone.until(() => !document.getElementById('campusBtn').disabled); };
    await again();
    await phone.tap('#campusBtn');
    assert.ok(await mark());
    // A second window, opened meanwhile: the first one is not closed, there is nothing to say
    const beside = await phone.page.context().newPage();
    await beside.goto(`${phone.server.url}/?debug=1`);
    await beside.waitForFunction(() => !document.getElementById('campusBtn').disabled);
    assert.match(await beside.locator('#lobby .qualityInput option').first().textContent(), /moyenne/);
    assert.ok(await mark(), 'the first one still arrives');
    await beside.close();
    await again();
    assert.equal(await mark(), null);
    await phone.page.evaluate(() => localStorage.setItem('desupelec.arriving', 1));
    await again();
    assert.equal(await phone.page.locator('#lobby .qualityInput').inputValue(), 'auto');
    assert.match(await text(phone, '#lobby .qualityInput option'), /basse/);
    await arrive();
    assert.equal((await drawn()).level, 'low');
    // Put out of the campus for doing nothing: a phone that closes the page in the entrance screen does not stop an arrival
    assert.ok(await mark());
    await phone.page.evaluate(() => window.__S.link.end(4001));
    await phone.until(() => !document.getElementById('lobby').classList.contains('hidden'));
    assert.equal(await mark(), null);
    // Refused by the server, as by a game that fills up or ends while its map loads: the same
    await phone.page.route('**/room?code=*', (r) => r.fulfill({ json: { map: 'campus' } }));
    await phone.page.evaluate(() => { document.getElementById('codeInput').value = 'NOPE'; document.getElementById('joinBtn').click(); });
    await phone.until(() => /introuvable/.test(document.getElementById('lobbyMsg').textContent), { seconds: 60 });
    assert.equal(await mark(), null);
  },

  // A phone that cannot keep up draws a smaller picture and stretches it. It is less sharp, and nothing else: the dark corners
  // are where they were, without stripes on the slanted walls, and no edge shows.
  async sharpness(phone, { shot, note }) {
    await phone.enter();
    await phone.settle();
    const see = (part, dark = true) => phone.page.evaluate(([part, dark]) => {
      const S = window.__S, check = window.__check, gl = S.renderer.getContext(), last = S.composer.passes.at(-1).material;
      S.sharpness.shown = () => {};
      if (dark) delete last.defines.PLAIN; else last.defines.PLAIN = 1; // see cornersOff() in client/render/evening.js
      last.needsUpdate = true;
      S.sharpness.part = part;
      check.seen = () => { // the brightness of each pixel
        const { drawingBufferWidth: w, drawingBufferHeight: h } = gl, px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        window.__light = Float32Array.from({ length: w * h }, (_, i) => (px[4 * i] + px[4 * i + 1] + px[4 * i + 2]) / 3);
      };
    }, [part, dark]).then(() => phone.frames(2, 0.01, { drawn: true })).then(() => phone.page.evaluate(() => { window.__check.seen = null; return window.__light; }));
    const mean = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length, found = [];
    for (const [name, at, yaw] of [['cafeteria', [480, -1232, 237], 150], ['hall', [1086, 2303, 237], 93]]) {
      await phone.stand(at, yaw, 0);
      await phone.settle();
      await phone.hide();
      const corners = async (part) => mean(await see(part), await see(part, false));
      const whole = await corners(1), small = await corners(0.6);
      found.push(`${name} ${whole.toFixed(2)} then ${small.toFixed(2)}`);
      note(found.at(-1));
      await see(0.6);
      await shot(name);
      assert.ok(whole > 0.3, `there are dark corners: ${found.at(-1)}`);
      assert.ok(small < whole * 1.25, `darker once smaller: ${found.at(-1)}`);
    }
  },

  // On a computer, a mini-game leaves the mouse free, even for somebody who was writing in the chat when it came: the campus had
  // just asked for the mouse, and the browser gives it a moment later.
  async mouse(phone) {
    await phone.enter();
    await phone.settle();
    await phone.page.keyboard.press('KeyY');
    await phone.until(() => document.activeElement.id === 'chatInput', { seconds: 5 });
    await phone.page.keyboard.type('j’arrive');
    await phone.page.evaluate(() => { window.__S.games.play('football'); });
    await phone.until(() => { const { games } = window.__S; return games.playing && games.current.score(); }, { seconds: 30 });
    await sleep(500);
    assert.equal(await phone.page.evaluate(() => !!document.pointerLockElement), false, 'the campus still holds the mouse');
    assert.equal(await phone.page.inputValue('#chatInput'), 'j’arrive', 'what was written waits for the way back');
    await phone.page.keyboard.press('Escape');
    await phone.until(() => document.getElementById('footLeave').checkVisibility(), { seconds: 10 });
    const box = await phone.page.locator('#footLeave').boundingBox();
    await phone.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await phone.until(() => !window.__S.games.playing, { seconds: 10 });
    await phone.until(() => !!document.pointerLockElement, { seconds: 10 }); // and the campus takes it back
  },

  // On a slow network, the button of the home page shows before the game has come: it hears already, and the name one types stays.
  async early(phone, { shot }) {
    const held = [];
    let way = 'hold';
    await phone.context.route('**/client/main.js', async (route) => {
      if (way === 'hold') await new Promise((come) => held.push(come));
      await (way === 'cut' ? route.abort() : route.continue()).catch(() => {});
    });
    const again = async (address = phone.page.url()) => {
      held.length = 0;
      await phone.page.goto(address, { waitUntil: 'commit' });
      await phone.page.waitForSelector('#campusBtn');
      await phone.until(() => !!document.getElementById('campusBtn').onclick, { seconds: 10 });
      for (let t = 0; t < 500 && !held.length; t++) await sleep(10);
      assert.equal(held.length, 1, 'the game waits');
    };
    await again();
    await phone.page.fill('#nameInput', 'Pressé');
    await phone.page.tap('#campusBtn');
    assert.match(await phone.page.textContent('#campusBtn'), /instant/, 'the button says that it has heard');
    await shot('heard');
    way = 'come';
    held[0]();
    await phone.until(() => window.__S?.stroll && window.__S.mapReady && window.__S.pred, { seconds: 120, ms: 4 });
    assert.equal(await phone.page.evaluate(() => window.__S.roster.get(window.__S.myId)?.name), 'Pressé');
    // the network goes: the button loads the page again
    way = 'hold';
    await again();
    await phone.page.fill('#nameInput', 'Tenace');
    await phone.page.tap('#campusBtn');
    way = 'cut';
    held[0]();
    await phone.until(() => /réseau/.test(document.getElementById('lobbyMsg').textContent), { seconds: 10 });
    await shot('cut');
    assert.equal(await phone.page.textContent('#campusBtn'), 'Entrer sur le campus');
    way = 'come';
    await phone.context.setOffline(true); // still in the tunnel: the page stays, and says so
    await phone.page.tap('#campusBtn');
    await phone.until(() => /Toujours/.test(document.getElementById('lobbyMsg').textContent), { seconds: 10 });
    await phone.context.setOffline(false);
    await Promise.all([phone.page.waitForEvent('load'), phone.page.tap('#campusBtn')]);
    await phone.until(() => document.getElementById('looks').children.length > 1, { seconds: 30 }); // the game is there
    assert.equal(await phone.page.inputValue('#nameInput'), 'Tenace');
    // invited to a match: a tap that came first does not lead to the campus
    way = 'hold';
    await again(`${phone.server.url}/?debug=1&r=ABCDE`);
    await phone.page.tap('#campusBtn');
    way = 'come';
    held[0]();
    await phone.until(() => !!window.__S, { seconds: 60 });
    await phone.seconds(1);
    await shot('invited');
    assert.deepEqual(await phone.page.evaluate(() => [document.getElementById('codeInput').value, !document.getElementById('pcMenu').classList.contains('hidden'), document.getElementById('joinBtn').disabled, window.__S.connected]), ['ABCDE', true, false, false]);
    phone.problems = phone.problems.filter((p) => !/ERR_FAILED|ERR_INTERNET_DISCONNECTED/.test(p)); // the file that was cut, the tunnel
    // a browser that cannot draw: the button does not promise for ever
    await phone.page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await phone.page.goto(`${phone.server.url}/?debug=1`, { waitUntil: 'commit' });
    await phone.until(() => /démarrer/.test(document.getElementById('lobbyMsg')?.textContent), { seconds: 60 });
    assert.equal(await phone.page.textContent('#campusBtn'), 'Entrer sur le campus');
    phone.problems = phone.problems.filter((p) => !/WebGL/.test(p));
  },

  // White is white, whatever the light that the floor sends up: the ceiling of the cafeteria was khaki. Low quality has its own.
  async white(phone, { shot, note }) {
    const low = await Phone.open(phone.context.browser(), phone.server, { quality: 'low' });
    try {
      for (const [quality, one] of Object.entries({ medium: phone, low })) {
        await one.enter();
        await one.settle();
        await one.stand([780, -420, 237], 195, -50); // looking up
        await one.hide();
        await one.page.evaluate(() => {
          const { __S: { renderer }, __check: check } = window, gl = renderer.getContext();
          check.seen = () => { // the middle of the picture
            const { drawingBufferWidth: w, drawingBufferHeight: h } = gl, [a, b] = [w >> 2, h >> 2], px = new Uint8Array(4 * a * b);
            gl.readPixels((w - a) >> 1, (h - b) >> 1, a, b, gl.RGBA, gl.UNSIGNED_BYTE, px);
            check.mean = [0, 1, 2].map((k) => { let sum = 0; for (let i = k; i < px.length; i += 4) sum += px[i]; return sum / (a * b); });
          };
        });
        await one.frames(2, 0.01, { drawn: true });
        const [r, g, b] = await one.page.evaluate(() => { window.__check.seen = null; return window.__check.mean; }), found = `the ceiling of the cafeteria in ${quality} quality: ${[r, g, b].map(Math.round)}`;
        note(found);
        if (one === phone) await shot('ceiling');
        assert.ok(r > 130 && r - b < 36, found);
      }
    } finally { await low.close(); }
  },

  // The photos of the surfaces come last. Until then the campus already has its colours, its sky and its sun: the ground was grey,
  // and in the shade, for the first seconds of every visit.
  async 'first-picture'(phone, { shot, note }) {
    const held = [];
    let open = false;
    await phone.context.route(/\/assets\/(tex|env)\/|campus-worker\.js/, async (route) => { if (!open) await new Promise((come) => held.push(come)); await route.continue().catch(() => {}); });
    await phone.enter();
    // the average colour of 8 x 4 parts of the picture, from the bottom left
    const see = async () => {
      await phone.stand([60, -3150, 71], 90, 0); // the south entrance from the red path
      await phone.frames(64);
      await phone.page.evaluate(() => {
        const { __S: { renderer }, __check: check } = window, gl = renderer.getContext();
        check.seen = () => {
          const { drawingBufferWidth: w, drawingBufferHeight: h } = gl, [a, b] = [w >> 3, h >> 2], px = new Uint8Array(4 * a * b);
          check.parts = Array.from({ length: 32 }, (_, i) => {
            gl.readPixels(i % 8 * a, (i >> 3) * b, a, b, gl.RGBA, gl.UNSIGNED_BYTE, px);
            return [0, 1, 2].map((k) => { let sum = 0; for (let j = k; j < px.length; j += 4) sum += px[j]; return sum / (a * b); });
          });
        };
      });
      await phone.frames(2, 0.01, { drawn: true });
      return phone.page.evaluate(() => { window.__check.seen = null; return window.__check.parts; });
    };
    const first = await see();
    await shot('first');
    assert.ok(held.length > 10, `${held.length} pictures held back`);
    open = true;
    for (const come of held) come();
    await phone.settle();
    const then = await see(), apart = first.map((a, i) => Math.round(Math.hypot(...a.map((v, k) => v - then[i][k]))));
    await shot('then');
    note(`from the first picture to the last, the colours change by ${apart.join(' ')}`);
    assert.ok(Math.max(...apart.slice(0, 16)) < 12, 'the ground and the walls change colour');
    assert.ok(Math.max(...apart) < 80, 'the sky changes by more than its clouds');
  },

  // The dark windows of the fronts show the sky and the trees, never the lamps of a room behind a wall: what they look like does not
  // depend on the pictures the other reflections come from.
  async panes(phone, { shot, note }) {
    await phone.enter();
    await phone.settle();
    const look = (white, glass) => phone.page.evaluate(([white, glass]) => {
      const { worldRenderer: { probes }, renderer, camera } = window.__S, check = window.__check, gl = renderer.getContext(), { probeAtlas } = probes.uniforms, was = probeAtlas.value;
      if (white) {
        const sheet = Object.assign(document.createElement('canvas'), { width: 4, height: 4 }), all = sheet.getContext('2d', { willReadFrequently: true });
        all.fillStyle = '#fff';
        all.fillRect(0, 0, 4, 4);
        probeAtlas.value = Object.assign(was.clone(), { source: new was.source.constructor(sheet), needsUpdate: true });
      }
      check.seen = () => {
        const { drawingBufferWidth: w, drawingBufferHeight: h } = gl, px = new Uint8Array(3 * 3 * 4);
        window.__glass = glass.map(([x, y, z]) => {
          const p = camera.position.clone().set(x, z, -y).project(camera);
          gl.readPixels(Math.round((p.x + 1) / 2 * w) - 1, Math.round((p.y + 1) / 2 * h) - 1, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return [0, 1, 2].map((c) => px.reduce((sum, v, i) => sum + (i % 4 === c ? v : 0), 0) / 9);
        });
        probeAtlas.value = was;
      };
    }, [white, glass]).then(() => phone.frames(1, 0.001, { drawn: true })).then(() => phone.page.evaluate(() => { window.__check.seen = null; return window.__glass; }));
    await phone.page.evaluate(() => { window.__S.firstPerson = true; });
    for (const [name, at, yaw, glass] of PANES) {
      await phone.stand(at, yaw, 0);
      await phone.settle();
      await phone.hide();
      const now = await look(false, glass), other = await look(true, glass);
      await shot(name);
      now.forEach((c, i) => {
        const apart = Math.max(...c.map((v, k) => Math.abs(v - other[i][k]))), said = `${name}, the glass at ${glass[i]}: ${c.map(Math.round)}, ${other[i].map(Math.round)} if the rooms were white`;
        note(said);
        assert.ok(apart < 3, `it mirrors another place: ${said}`);
      });
    }
  },

  // The mirror of the weight room shows the room, whoever stands in it, and leaves the room as it was.
  async mirror(phone, { shot }) {
    await phone.enter();
    await phone.settle();
    // the camera comes to rest behind the player: what is at the very edge of the picture depends on it
    const see = async (at, yaw) => { await phone.stand(at, yaw, 3); await phone.settle(); await phone.frames(64); await phone.hide(); await phone.frames(1, 16, { drawn: true }); };
    const colours = () => phone.page.evaluate(() => {
      const { worldRenderer: { mirror }, renderer } = window.__S, target = mirror.getRenderTarget(), { width, height } = target, px = new Uint16Array(width * height * 4);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, px);
      const seen = new Set();
      for (let i = 0; i < px.length; i += 4 * 7) seen.add((px[i] >> 6) * 1e6 + (px[i + 1] >> 6) * 1e3 + (px[i + 2] >> 6));
      return seen.size;
    });
    const hidden = () => phone.page.evaluate(() => { const w = window.__S.worldRenderer; return [...w.shown, ...w.details].filter(({ mesh }) => !mesh.visible).length; });
    await see([-740, 2845, 17], 0); // the back to the mirror
    const away = await hidden();
    assert.ok(away > 0, 'what stands behind is not drawn');
    await see([-740, 2845, 17], 180);
    await shot('mirror');
    assert.ok(await phone.page.evaluate(() => window.__S.worldRenderer.mirror.visible));
    assert.ok(await colours() > 150, `only ${await colours()} colours in the mirror`);
    assert.ok(await hidden() > 0, 'what the mirror alone shows is hidden again');
    await see([-740, 2845, 17], 0);
    assert.equal(await hidden(), away, 'the room is as before');
  },

  // The measure of a phone, to its last screen: /?bench
  async bench(phone, { shot }) {
    await phone.until(() => window.__S?.stroll && window.__S.mapReady && window.__S.pred, { seconds: 120 });
    await phone.until(() => /encore/.test(document.getElementById('benchNote').textContent), { seconds: 120 });
    await phone.frames(1, 16, { drawn: true });
    await shot('measuring');
    await phone.until(() => document.getElementById('bench').dataset.result, { seconds: 120, ms: 50 });
    await shot('measured');
    const r = JSON.parse(await phone.page.evaluate(() => document.getElementById('bench').dataset.result));
    assert.ok(Math.abs(r.average - 20) < 1, `one picture every 50 ms, measured as ${r.average} per second`);
    assert.match(await text(phone, '#benchText'), /images\/s en moyenne/);
    phone.problems = phone.problems.filter((p) => !p.includes('AudioContext')); // nobody has touched the page
  },

  // The catalogue draws each object.
  async objects(phone, { shot, note }) {
    await phone.page.goto(phone.server.url + '/client/objets.html');
    await phone.page.waitForLoadState('networkidle');
    await phone.frames(4);
    const buttons = await phone.page.locator('nav button').count(), empty = [];
    assert.ok(buttons > 50, `${buttons} objects`);
    for (let i = 0; i < buttons; i++) {
      const name = await phone.page.evaluate((i) => { const b = document.querySelectorAll('nav button')[i]; b.click(); return b.textContent; }, i);
      await phone.page.evaluate(() => window.__check.count());
      await phone.frames(1);
      const { triangles } = await phone.page.evaluate(() => window.__check.count());
      if (triangles < 10) empty.push(name);
    }
    await shot('the last one');
    note(`${buttons} objects`);
    assert.deepEqual(empty, []);
  },

  // The phone loses its network on the campus: it comes back in the same place.
  async reconnection(first, { note }) {
    await onABadNetwork(first, '', async (phone, network, server) => {
      const me = () => phone.page.evaluate(() => { const S = window.__S; return { id: S.myId, at: [...S.pred.origin], lobby: !document.getElementById('lobby').classList.contains('hidden') }; });
      const walk = async (yaw) => { await phone.page.evaluate((yaw) => { window.__S.yaw = yaw; }, yaw); await phone.stick(0, 1); await sleep(1500); await phone.stick(); await sleep(700); };
      const far = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
      const people = async () => (await (await fetch(server.url + '/health')).json()).players;
      await phone.enter('Camille');
      await listen(phone);
      const door = await me();
      await walk(90);
      assert.ok(await phone.page.evaluate(() => window.__heard) > 1, 'one hears oneself walk');
      const gone = walker(server.url, 'Dominique');
      await phone.until(() => window.__S.bodies.size === 1, { seconds: 10 });
      await drawn(phone, 0.5);
      const seen = [await stance(phone), await drawn(phone, 0.5), await stance(phone)];
      assert.ok(seen[2].walkers && seen[0].strides[1] !== seen[2].strides[1] && seen[2].heard > seen[0].heard, 'the others walk: ' + JSON.stringify(seen));
      for (const hush of [false, true]) {
        const before = await me();
        if (!hush) assert.ok(far(before, door) > 60, 'they have walked away from where one arrives');
        const start = Date.now();
        await phone.stick(0, 1); // the thumb stays on the stick: without news, one does not walk on alone
        // somebody whose body has not come yet: it is asked for in vain during the cut, and again after it
        const ask = () => phone.page.evaluate(async () => {
          const { hasBody, personReady } = await import('/client/render/players.js');
          const name = window.__late ??= Array.from({ length: 19 }, (_, i) => `eleve${19 - i}`).find((n) => !hasBody(n));
          personReady(name);
          return !!name && hasBody(name);
        });
        await cutAndBack(phone, network, { hush, shot: async () => { await assertStill(phone); await phone.stick(); if (!hush) assert.equal(await ask(), false); } });
        if (!hush) for (const start = Date.now(); !await ask(); await sleep(500)) assert.ok(Date.now() - start < 25000, 'the body that the cut stopped never came');
        await sleep(500);
        const after = await me();
        note(`${hush ? 'silent' : 'cut'}: back after ${((Date.now() - start) / 1000).toFixed(1)} s`);
        assert.equal(after.id, before.id);
        assert.ok(!after.lobby);
        assert.ok(far(after, before) < (hush ? 900 : 250), `${Math.round(far(after, before))} units further`);
        await walk(270);
        assert.ok(far(await me(), after) > 40, 'and they walk again');
        assert.equal(await people(), 2, 'nobody is left behind');
      }
      gone();
    });
  },

  // The server is updated while three pages are open, on the campus, in a match and before going in: they go on with the new version.
  // So does a fourth one, that the browser opens again as it had kept it.
  async deployment(first, { shot }) {
    let next;
    try {
      await onABadNetwork(first, '', async (walks, network, server) => {
        const open = (query) => Phone.open(first.context.browser(), { ...server, url: network.url }, { query });
        const plays = await open('cs'), waits = await open(''), left = await open(''), opened = Date.now(), timeout = 180000; // without a graphics card, that long
        const isNew = (phone, message = 'lobbyMsg') => phone.page.waitForFunction((id) => {
          const words = document.getElementById(id), { top, bottom } = words.getBoundingClientRect();
          return document.title === 'La suite' && words.checkVisibility() && /mis à jour/.test(words.textContent) && top >= 0 && bottom <= innerHeight;
        }, message, { timeout });
        const enters = async (phone) => {
          await phone.page.waitForFunction(() => !document.getElementById('campusBtn').disabled);
          await phone.tap('#campusBtn');
          await phone.page.waitForFunction(() => document.documentElement.classList.contains('campus'), null, { timeout });
          await still(phone);
        };
        const still = (phone) => phone.page.evaluate(() => { if (window.__S) window.__S.composer.render = () => {}; else window.requestAnimationFrame = () => 0; }); // nobody looks at them: the others load faster
        await left.page.goto(network.url + '/health');
        await walks.enter('Camille');
        await still(walks);
        await plays.page.selectOption('#mapInput', 'residences');
        await plays.page.check('#privateInput');
        await plays.tap('#createBtn');
        await plays.page.waitForFunction(() => document.getElementById('teamMenu').checkVisibility(), null, { timeout });
        await still(plays);
        await sleep(opened + 21000 - Date.now()); // a page that has just been opened does not ask
        assert.notEqual(await walks.page.title(), 'La suite');
        network.cut();
        next = await updatedServer();
        network.lead(next.url);
        network.mend();
        await Promise.all([isNew(walks), isNew(plays, 'pcMsg')]);
        assert.equal(await walks.page.inputValue('#nameInput'), 'Camille');
        await shot('put back on the title screen', walks);
        await shot('put back on the screen of the match', plays);
        assert.deepEqual(await plays.page.evaluate(() => [document.getElementById('mapInput').value, document.getElementById('privateInput').checked]), ['residences', true]);
        await enters(walks);
        await waits.page.fill('#nameInput', 'Dominique');
        assert.notEqual(await waits.page.title(), 'La suite');
        await waits.tap('#campusBtn');
        await isNew(waits);
        assert.equal(await waits.page.inputValue('#nameInput'), 'Dominique');
        await enters(waits);
        await left.page.goBack();
        assert.notEqual(await left.page.title(), 'La suite', 'the browser asked for the page again: this proves nothing');
        await left.page.waitForFunction(() => !document.getElementById('campusBtn').disabled);
        await left.tap('#campusBtn');
        await isNew(left);
        await left.close();
        assert.equal((await (await fetch(next.url + '/health')).json()).players, 2);
        // the match is gone with the old server, and the page asks for it once more
        first.problems.push(...waits.problems, ...plays.problems.filter((p) => !/WebSocket connection to|ERR_(CONNECTION|EMPTY)|404/.test(p)), ...next.said);
        await waits.close();
        await plays.close();
      });
    } finally { next?.stop(); }
  },

  // The same during a football match: the same place in the same match, which went on.
  async stoppage(first, { note }) {
    await onABadNetwork(first, 'foot', async (phone, network) => {
      await phone.enter('Zinedine');
      await phone.until(() => window.__S.foot.playing && window.__S.foot.last, { seconds: 30 });
      await sleep(1500);
      await listen(phone);
      // towards the corner where the thumb is; for half a second at most, a shot or a shove may hold them back
      const runs = () => phone.until(() => { const { last } = window.__S.foot, { vx, vy } = last.players[last.me]; return vx > 1 && vy < -1; }, { seconds: 3 });
      const match = () => phone.page.evaluate(() => { const { foot, myId } = window.__S; return { playing: foot.playing, code: foot.match?.code, slot: foot.match?.slot, tick: foot.match?.tick, id: myId, people: foot.humans.length }; });
      // told apart in the report: a thumb that no longer counts, and a player whom the match holds back
      const how = async (when) => note(`${when}: ${await phone.page.evaluate(() => { const { controls: { push }, last } = window.__S.foot, { x, y, vx, vy } = last.players[last.me]; return `thumb ${push.x.toFixed(1)} ${push.y.toFixed(1)}, phase ${last.phase}, ${Math.hypot(vx, vy).toFixed(1)} m/s at ${x.toFixed(1)} ${y.toFixed(1)}`; })}`);
      for (const hush of [false, true]) {
        const before = await match(), what = hush ? 'silent' : 'cut';
        await phone.stick(0.7, -0.7);
        await sleep(500);
        await how(`${what}, before`);
        await cutAndBack(phone, network, { hush, shot: async () => { await assertStill(phone); await how('during'); } });
        await sleep(1000);
        await how('after');
        await runs(); // the thumb that never left the stick still counts
        await phone.stick();
        const { tick, ...after } = await match(), { tick: then, ...same } = before;
        assert.deepEqual(after, same);
        assert.ok(tick > then + 120, 'the match went on meanwhile');
      }
    });
  },

  // A football match that ends during the cut: whoever comes back is told how, once.
  async 'last-whistle'(first, { shot }) {
    await onABadNetwork(first, 'foot', async (phone, network, server) => {
      const end = () => text(phone, '#footEnd:not(.hidden)');
      await phone.enter('Zinedine');
      let code, state = {}, speed = 1;
      while (!code) { code = (await (await fetch(server.url + '/foot/matches')).json())[0]?.code; await sleep(100); }
      const hand = new WebSocket(server.url.replace('http', 'ws') + '/foot');
      hand.on('open', () => hand.send(JSON.stringify({ t: 'watch', code })));
      hand.on('message', (d, binary) => { const m = !binary && JSON.parse(d); if (m.t === 'test') state = m.state; });
      const clock = setInterval(() => { if (hand.readyState === 1) hand.send(JSON.stringify({ t: 'test', ticks: speed })); }, 1000 / 60);
      try {
        await phone.until(() => window.__S.foot.playing && window.__S.foot.last, { seconds: 30 });
        speed = 30;
        for (let i = 0; !(state.half === 1 && state.clock < 10); i++) { assert.ok(i < 400, JSON.stringify(state)); await phone.stick(i % 2 ? 0.8 : -0.8, 0); await sleep(100); }
        speed = 1;
        await phone.stick();
        await cutOff(phone, network);
        speed = 10;
        while (state.phase !== 'End') await sleep(20);
        speed = 1;
        await sleep(300);
        await backAgain(phone, network);
        await phone.until(() => /Match nul|Victoire|Défaite/.test(document.querySelector('#footEnd:not(.hidden)')?.textContent), { seconds: 5 });
        await shot('told afterwards', phone);
        // somebody comes, this one goes home and straight back: they read how it ended, and nobody waits for them
        const other = new WebSocket(server.url.replace('http', 'ws') + '/foot'), say = (m) => other.send(JSON.stringify(m));
        await new Promise((ok) => other.on('open', ok));
        say({ t: 'play', name: 'Bob', look: 'etudiant1', code });
        await sleep(500); // a tap that comes sooner was meant for the match
        await phone.tap('#footHome');
        await phone.until(() => !window.__S.foot.playing, { seconds: 5 });
        await phone.page.evaluate(() => { window.__S.games.play('football'); });
        await phone.until(() => /Match terminé/.test(document.querySelector('#footEnd:not(.hidden)')?.textContent), { seconds: 8 });
        await sleep(500);
        assert.match(await text(phone, '#footAgain'), /^Jouer \(/);
        assert.equal(await phone.page.evaluate(() => window.__S.foot.humans.length), 2);
        await shot('the end of a match one did not play', phone);
        say({ t: 'ready' });
        await phone.tap('#footAgain');
        await phone.until(() => document.getElementById('footEnd').classList.contains('hidden'), { seconds: 5 });
        await cutOff(phone, network);
        await backAgain(phone, network);
        await sleep(500);
        assert.doesNotMatch(await end().catch(() => '') + await text(phone, '#footSay.on').catch(() => ''), /Match nul|Victoire|Défaite/, 'once');
        // the friend goes home before the next end. A level then « Revanche » tapped during a cut are sent again when it is over
        other.close();
        speed = 30;
        while (state.phase !== 'End') await sleep(20);
        speed = 1;
        await phone.until(() => !document.getElementById('footEnd').classList.contains('hidden'), { seconds: 8 });
        await sleep(500);
        assert.equal(await phone.page.evaluate(() => window.__S.foot.last.level), 1);
        speed = 0; // the next match does not start by itself
        await cutOff(phone, network);
        await phone.tap('#footEnd .flevels button:last-child');
        await phone.tap('#footAgain');
        await backAgain(phone, network);
        speed = 1;
        await phone.until(() => document.getElementById('footEnd').classList.contains('hidden') && window.__S.foot.last.level === 3, { seconds: 4 });
        assert.notEqual(state.phase, 'End');
      } finally { clearInterval(clock); hand.terminate(); }
    }, fastServer);
  },

  // Two in a match, one drops for a few seconds: the round goes on, with their team, their money and the score.
  async dropped(first, { note }) {
    await onABadNetwork(first, 'cs', async (phone, network, server) => {
      await phone.until(() => !document.getElementById('createBtn').disabled);
      await phone.page.check('#privateInput');
      await phone.tap('#createBtn');
      await phone.until(() => window.__S.connected && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 60 });
      await phone.tap('[data-team="T"]');
      const code = await phone.page.evaluate(() => window.__S.code), friend = new WebSocket(server.url.replace('http', 'ws') + '/ws');
      friend.on('open', () => { friend.send(JSON.stringify({ t: 'join', code, name: 'Bob' })); friend.send(JSON.stringify({ t: 'team', team: 'CT' })); });
      await phone.until(() => window.__S.game?.ph === 'live' && window.__S.alive, { seconds: 30 });
      const mine = () => phone.page.evaluate(() => { const S = window.__S; return { id: S.myId, team: S.team, money: S.priv.mn, round: S.game.rn, score: S.game.sc, phase: S.game.ph, alive: S.alive, menu: S.teamOpen }; });
      const before = await mine();
      assert.ok(before.round >= 1);
      await cutAndBack(phone, network, { seconds: 10 });
      await sleep(500);
      assert.deepEqual(await mine(), before);
      note(`round ${before.round} goes on`);
      friend.close();
    });
  },

  // A cut longer than the minute during which the place is kept: the lobby, a new visit, and no banner left on the screen.
  async overdue(first) {
    await onABadNetwork(first, '', async (phone, network, server) => {
      const inside = () => phone.until(() => window.__S.stroll && window.__S.pred, { seconds: 60 });
      const lobby = () => phone.until(() => document.getElementById('lobby').checkVisibility(), { seconds: 20 });
      await phone.enter('Camille');
      const id = await phone.page.evaluate(() => { window.__same = true; return window.__S.myId; });
      await cutOff(phone, network);
      server.speed = 20; await sleep(3600); server.speed = 1;
      network.mend();
      await lobby();
      assert.match(await text(phone, '#lobbyMsg'), /Déconnecté/);
      await sleep(500);
      assert.ok(!await cutShown(phone), 'no banner in the lobby');
      await phone.tap('#campusBtn');
      await inside();
      await sleep(1000);
      assert.ok(!await cutShown(phone), 'nor after coming in again');
      assert.notEqual(await phone.page.evaluate(() => window.__S.myId), id);
      await cutAndBack(phone, network, { seconds: 1 });
      // leaving by the menu without a network: the lobby, and not a page of the browser
      await cutOff(phone, network);
      await phone.tap('.t-menu');
      await phone.page.locator('#leaveBtn').scrollIntoViewIfNeeded();
      await phone.tap('#leaveBtn');
      await sleep(1000);
      assert.ok(await phone.page.evaluate(() => window.__same), 'still the same page');
      assert.ok(await phone.visible('#lobby') && !await cutShown(phone));
      network.mend();
      await phone.tap('#campusBtn');
      await inside();
      await sleep(500);
      assert.equal((await (await fetch(server.url + '/health')).json()).players, 1, 'and nobody is left behind');
    }, fastServer);
  },

  // What one writes while the network is away arrives afterwards: two exams, a word.
  async meanwhile(first, { shot }) {
    await onABadNetwork(first, '', async (phone, network) => {
      const toast = () => text(phone, '#toast.show');
      const sit = async (n) => {
        await phone.page.locator('#examBody button').nth(n).tap();
        await phone.page.waitForSelector('#examBody fieldset');
        for (const q of await phone.page.locator('#examBody fieldset').all()) await q.locator('label').first().tap();
        await cutOff(phone, network);
        await phone.page.locator('#examButtons .primary').tap();
        assert.match(await toast(), /dès le retour du réseau/);
        await sleep(500);
      };
      await phone.enter('Camille');
      await phone.ask({ to: [-768, -1568, 266] });
      await phone.page.evaluate(() => { window.__S.yaw = 270; });
      const offered = () => phone.until(() => { const b = document.querySelector('.t-action'); return b.checkVisibility() && b.textContent === 'Passer un examen'; }, { seconds: 20 });
      await offered();
      await phone.tap('.t-action');
      await sit(0);
      await backAgain(phone, network);
      await phone.until(() => /\d+\/20/.test(document.getElementById('examTitle').textContent), { seconds: 5 });
      assert.equal(await phone.page.locator('#examBody .question').count(), 10, 'each answer is explained');
      // one may also leave without waiting: the paper counts all the same
      await phone.page.locator('#examButtons .primary').tap();
      await sit(1);
      assert.ok(await phone.page.locator('#examButtons button', { hasText: 'Abandonner' }).isEnabled());
      await phone.page.keyboard.press('Escape');
      assert.ok(!await phone.visible('#examMenu'));
      await backAgain(phone, network);
      await phone.until(() => Object.keys(JSON.parse(localStorage.getItem('desupelec.quests')).exams).length === 2, { seconds: 5 });
      // the same subject again within the minute: its own grade, and not that of the paper before
      await offered();
      await phone.tap('.t-action');
      await phone.page.evaluate(() => { const { onGrade } = window.__S.quests; window.__grades = []; window.__S.quests.onGrade = function (m) { window.__grades.push([m.n, this.sheet?.number]); return onGrade.call(this, m); }; });
      await sit(1);
      await backAgain(phone, network);
      await phone.until(() => /\d+\/20/.test(document.getElementById('examTitle').textContent), { seconds: 5 });
      assert.deepEqual(await phone.page.evaluate(() => window.__grades), [[3, 3]]);
      await phone.page.keyboard.press('Escape');

      const said = () => phone.page.locator('#chatLog .chatline', { hasText: 'Vous me recevez' }).count();
      await cutOff(phone, network);
      await phone.tap('.t-chat');
      await phone.page.fill('#chatInput', 'Vous me recevez ?');
      await shot('writing without a network', phone);
      await phone.page.press('#chatInput', 'Enter');
      assert.match(await toast(), /dès le retour du réseau/);
      assert.equal(await said(), 0);
      await backAgain(phone, network);
      await sleep(1500);
      assert.equal(await said(), 1, 'once');
    }, fastServer);
  },

  // What one writes is heard once by the others, and none of it is lost: whether the network breaks, goes silent, or holds
  // everything back and lets it go at once.
  async words(first, { note }) {
    await onABadNetwork(first, '', async (phone, network, server) => {
      const bob = new WebSocket(server.url.replace('http', 'ws') + '/ws'), heard = [];
      bob.on('open', () => bob.send(JSON.stringify({ t: 'campus', name: 'Bob' })));
      bob.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'chat') heard.push(m.m); });
      const say = async (word) => {
        if (!await phone.visible('#chatInput')) await phone.tap('.t-chat');
        await phone.page.fill('#chatInput', word);
        await phone.page.press('#chatInput', 'Enter');
      };
      // everybody hears the same: Bob, and the one who wrote
      const check = async (what, ...words) => {
        await phone.until(() => !document.getElementById('cut').checkVisibility(), { seconds: 20 });
        for (let i = 0; heard.length < words.length && i < 120; i++) await sleep(100);
        await sleep(1500);
        assert.deepEqual(heard, words, what);
        const own = (await phone.page.locator('#chatLog .chatline').allInnerTexts()).filter((line) => words.some((w) => line.endsWith(w)));
        assert.equal(own.length, Math.min(8, words.length), `${what}, for the author, whose screen has eight lines: ${own}`);
        await phone.page.evaluate(() => document.getElementById('chatLog').replaceChildren());
        heard.length = 0;
        server.speed = 20; await sleep(500); server.speed = 1; // and one may speak at will again
      };
      await phone.enter('Camille');
      await sleep(500);
      for (const [seconds, at] of [[10, 5], [7, 4]]) {
        const word = `held ${seconds} ${at}`;
        network.hold();
        await sleep(at * 1000);
        await say(word);
        await sleep((seconds - at) * 1000);
        network.release();
        await check(word, word);
      }
      const three = ['before 1', 'before 2', 'before 3'], five = [1, 2, 3, 4, 5].map((n) => `after ${n}`);
      network.hush();
      // The banner stays three seconds or so, less than a finger takes to write three words when the processor draws. The
      // page itself writes them, with its keys, at the moments that matter.
      const during = await phone.page.evaluate(([three, five]) => new Promise((ok) => {
        const cut = document.getElementById('cut'), input = document.getElementById('chatInput');
        const press = (on, code) => on.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
        const write = (words) => {
          const shown = cut.checkVisibility();
          for (const word of words) { press(document, 'KeyY'); input.value = word; press(input, 'Enter'); }
          return shown;
        };
        const before = write(three), end = (after) => { watch.disconnect(); clearTimeout(late); ok([before, after]); };
        const watch = new MutationObserver(() => { if (cut.checkVisibility()) end(write(five)); });
        watch.observe(cut, { attributes: true });
        const late = setTimeout(() => end('never'), 20000);
      }), [three, five]);
      assert.deepEqual(during, [false, true], 'three words before the banner, five under it');
      await check('silent', ...three, ...five);
      for (const cut of ['a', 'b']) {
        await cutOff(phone, network);
        for (const n of [1, 2, 3, 4]) await say(cut + n);
        await backAgain(phone, network);
      }
      await check('two cuts', 'a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'b3', 'b4');
      note('18 words, each heard once');
      bob.close();
    }, fastServer);
  },

  // A match that ends during the cut: whoever comes back reads who won, once, whether the next one has begun or not.
  async 'who-won'(first, { shot }) {
    await onABadNetwork(first, 'cs', async (phone, network, server) => {
      const friend = (code, name, team) => {
        const ws = new WebSocket(server.url.replace('http', 'ws') + '/ws'), f = { game: null, team: (t) => ws.send(JSON.stringify({ t: 'team', team: t })), leave: () => ws.close() };
        ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 's') f.game = m.g; });
        return new Promise((ok) => { ws.on('open', () => { ws.send(JSON.stringify({ t: 'join', code, name })); f.team(team); ok(f); }); });
      };
      await phone.until(() => !document.getElementById('createBtn').disabled);
      await phone.page.check('#privateInput');
      await phone.tap('#createBtn');
      await phone.until(() => window.__S.connected && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 60 });
      await phone.tap('[data-team="T"]');
      const code = await phone.page.evaluate(() => window.__S.code);
      let against = await friend(code, 'Bob', 'CT'), beside = await friend(code, 'Carl', 'T');
      // one goes over to the other side in the middle of a round and the other leaves it: nobody is left alive against us
      const game = () => against.game, until = async (right) => { for (let i = 0; !right(game() ?? {}); i++) { assert.ok(i < 1500, JSON.stringify(game())); await sleep(20); } };
      const win = async () => {
        await until((g) => g.ph === 'live');
        const { sc } = game();
        beside.team('CT'); await sleep(100); against.team('T'); // never a side without anybody: that would end the match
        [against, beside] = [beside, against];
        await until((g) => g.sc[0] !== sc[0] || g.ph === 'matchover');
      };
      const read = () => phone.page.evaluate(() => { const c = document.getElementById('center'); return { title: c.textContent, sub: c.parentElement.textContent.replace(c.textContent, '').trim(), shown: c.parentElement.classList.contains('show'), chat: [...document.querySelectorAll('.chatline.sys')].filter((l) => /remporté le match/.test(l.textContent)).length }; });
      await until((g) => g.ph === 'live');
      assert.deepEqual(await phone.page.evaluate(() => [window.__S.team, window.__S.alive]), [1, true], 'they play');
      for (const late of [false, true]) {
        server.speed = 20;
        while (!(game()?.sc[0] === 15)) await win();
        await until((g) => g.ph === 'live');
        server.speed = 1;
        await cutOff(phone, network);
        await win();
        assert.equal(game().ph, 'matchover');
        if (late) { server.speed = 8; await until((g) => g.sc[0] === 0 && g.ph !== 'matchover'); server.speed = 1; }
        else await sleep(1200); // back within a second, one is told as if one had been there, in other words
        await backAgain(phone, network);
        await phone.until(() => /remporté le match/.test(document.getElementById('center').textContent), { seconds: 5 });
        const { title, sub, shown, chat } = await read();
        assert.ok(shown && chat === 1, JSON.stringify({ shown, chat }));
        assert.equal(title, 'Les Terroristes ont remporté le match !');
        assert.match(sub, late ? /^La partie suivante a commencé/ : /^Nouvelle partie dans \d+ secondes?/);
        await shot(late ? 'the next match has begun' : 'who won', phone);
        // one that changes nothing: what was told is not told again
        await cutAndBack(phone, network, { seconds: 1 });
        await sleep(500);
        assert.ok((await read()).chat <= 1, 'once');
        await phone.page.evaluate(() => document.querySelectorAll('.chatline').forEach((l) => l.remove()));
      }
      against.leave(); beside.leave();
    }, fastServer);
  },

  // Somebody who comes in the middle of a round watches it: a touch anywhere, under the left thumb too, follows the next player.
  async watching(first, { shot }) {
    await onABadNetwork(first, 'cs', async (phone, network, server) => {
      const friend = (team, message) => {
        const ws = new WebSocket(server.url.replace('http', 'ws') + '/ws'), f = { code: null, game: null, say: (m) => ws.send(JSON.stringify(m)), leave: () => ws.close() };
        ws.on('message', (d, binary) => { if (binary) return; const m = JSON.parse(d); if (m.t === 'welcome') f.code = m.code; if (m.t === 's') f.game = m.g; });
        return new Promise((ok) => { ws.on('open', async () => { f.say(message); for (let i = 0; i < 100 && !f.code; i++) await sleep(50); f.say({ t: 'team', team }); ok(f); }); });
      };
      const ann = await friend('CT', { t: 'create', name: 'Ann', private: true }), ben = await friend('CT', { t: 'join', code: ann.code, name: 'Ben' }), foe = await friend('T', { t: 'join', code: ann.code, name: 'Foe' });
      for (let i = 0; i < 600 && ann.game?.ph !== 'live'; i++) await sleep(50);
      assert.equal(ann.game.ph, 'live');
      await phone.until(() => !document.getElementById('joinBtn').disabled);
      await phone.page.fill('#codeInput', ann.code);
      await phone.tap('#joinBtn');
      await phone.until(() => window.__S.connected && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 60 });
      await phone.tap('[data-team="CT"]');
      await phone.until(() => !window.__S.alive && window.__S.spectateId && document.getElementById('spectate').textContent.includes('touchez'), { seconds: 20 });
      const whom = () => phone.page.evaluate(() => window.__S.roster.get(window.__S.spectateId)?.name);
      const touchAt = async (across, ms) => { await phone.down(3, phone.width * across, phone.height * 0.6); await sleep(ms); await phone.up(3); await sleep(300); return whom(); };
      const start = await whom(), other = start === 'Ann' ? 'Ben' : 'Ann';
      await shot('watching', phone);
      assert.equal(await touchAt(0.75, 60), other, 'on the right');
      assert.equal(await touchAt(0.2, 60), start, 'on the left, where the stick is when one walks');
      assert.equal(await touchAt(0.2, 600), other, 'an unhurried thumb');
      assert.ok(!await phone.visible('#tStick'), 'no stick: there is nobody to move');
      await phone.down(4, phone.width * 0.2, phone.height * 0.6);
      assert.equal(await touchAt(0.75, 60), start, 'one finger beside another that rests');
      await phone.up(4); await sleep(300);
      assert.equal(await whom(), start, 'two fingers are one touch');
      assert.equal(await touchAt(0.75, 60), other);
      (other === 'Ann' ? ben : ann).leave();
      await phone.until(() => !document.getElementById('spectate').textContent.includes('touchez'), { seconds: 10 });
      assert.match(await text(phone, '#spectate'), new RegExp(other), 'nobody else to follow: nothing is promised');

      // a thumb already on the left when the next round starts walks as soon as it pushes
      const left = [phone.width * 0.2, phone.height * 0.65];
      await phone.down(6, ...left);
      (other === 'Ann' ? ann : ben).say({ t: 'team', team: 'SPEC' }); // nobody is left alive against Foe
      await phone.until(() => window.__S.alive && window.__S.game.ph === 'live', { seconds: 40 });
      const at = () => phone.page.evaluate(() => [...window.__S.pred.origin]), [x, y] = await at();
      for (let i = 1; i <= 5; i++) { await phone.move(6, left[0], left[1] - i * 10); await sleep(40); }
      await sleep(700);
      const [X, Y] = await at();
      await phone.up(6);
      assert.ok(Math.hypot(X - x, Y - y) > 40, `walked ${Math.round(Math.hypot(X - x, Y - y))} units`);
      ann.leave(); ben.leave(); foe.leave();
    });
  },

  // A match on a bad network: the team chosen meanwhile is the one that one gets, nothing is shot nor bought late, and the next
  // round starts clean.
  async rounds(first, { shot }) {
    await onABadNetwork(first, 'cs', async (phone, network, server) => {
      const friend = (code, name) => {
        const ws = new WebSocket(server.url.replace('http', 'ws') + '/ws'), f = { game: null, team: (team) => ws.send(JSON.stringify({ t: 'team', team })), leave: () => ws.close() };
        ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 's') f.game = m.g; });
        return new Promise((ok) => { ws.on('open', () => { ws.send(JSON.stringify({ t: 'join', code, name })); f.team('CT'); ok(f); }); });
      };
      const mine = () => phone.page.evaluate(() => { const S = window.__S; return { team: S.team, money: S.priv.mn, slots: S.pred?.slots, round: S.game.rn, corpses: S.corpses.length, marks: S.effects.marked }; });
      await phone.until(() => !document.getElementById('createBtn').disabled);
      await phone.page.check('#privateInput');
      await phone.tap('#createBtn');
      await phone.until(() => window.__S.connected && window.__S.mapReady && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 60 });
      const code = await phone.page.evaluate(() => window.__S.code), bob = await friend(code, 'Bob'), carl = await friend(code, 'Carl');
      await cutOff(phone, network);
      await phone.tap('[data-team="T"]');
      assert.match(await text(phone, '#toast.show'), /dès le retour du réseau/);
      await sleep(500);
      await backAgain(phone, network);
      await phone.until(() => window.__S.team === 1, { seconds: 5 });
      assert.ok(!await phone.visible('#teamMenu'));

      await phone.until(() => window.__S.game.ph === 'live' && window.__S.alive, { seconds: 30 });
      await sleep(300);
      const before = await mine();
      await cutOff(phone, network);
      const covered = [];
      for (const [width, height] of [...SIZES, [568, 320]]) {
        await phone.page.setViewportSize({ width, height });
        await sleep(100);
        covered.push(...await hiddenByCut(phone, '#topbar'));
        if (width < height) continue; // the phone asks to be turned
        await phone.tap('.t-buy');
        await phone.until(() => document.getElementById('buyMenu').checkVisibility(), { seconds: 5 });
        covered.push(...await hiddenByCut(phone, '#buyMenu .panel'));
        await phone.page.locator('#buyClose').scrollIntoViewIfNeeded();
        await phone.tap('#buyClose');
        await phone.until(() => !document.getElementById('buyMenu').checkVisibility(), { seconds: 5 });
      }
      await phone.page.setViewportSize({ width: phone.width, height: phone.height });
      await sleep(100);
      await shot('cut', phone);
      assert.deepEqual(covered, []);
      await phone.tap('.t-fire');
      await phone.tap('.t-buy');
      await phone.page.locator('#buyList button:not([disabled])', { hasText: 'Desert Eagle' }).first().tap();
      assert.match(await text(phone, '#toast.show'), /achat impossible/);
      await phone.tap('#buyClose');
      await backAgain(phone, network);
      await sleep(1000);
      assert.deepEqual(await mine(), before, 'nothing was shot nor bought');

      await phone.down(5, ...await phone.middle('.t-fire')); await sleep(700); await phone.up(5);
      carl.team('T'); // which kills him
      await sleep(700);
      const { corpses, marks } = await mine();
      assert.ok(corpses > 0 && marks > 0, `${corpses} corpses, ${marks} marks on the walls`);
      await cutOff(phone, network);
      carl.team('CT'); await sleep(300); bob.team('T'); // nobody is left alive against us: the round is won
      server.speed = 8;
      for (let i = 0; i < 200 && !(bob.game.rn === before.round + 1 && bob.game.ph === 'live'); i++) await sleep(20);
      server.speed = 1;
      await backAgain(phone, network);
      await sleep(500);
      const { round, ...after } = await mine();
      assert.deepEqual([round, after.corpses, after.marks], [before.round + 1, 0, 0]);
      const at = () => phone.page.evaluate(() => [...window.__S.pred.origin]), [x, y] = await at();
      await phone.stick(0, 1); await sleep(700); await phone.stick();
      const [X, Y] = await at();
      assert.ok(Math.hypot(X - x, Y - y) > 40, 'and one plays on');
      // whoever is put out sees their body fall from outside: from inside, it was large dark triangles across the screen
      await phone.page.evaluate(() => window.__S.link.send({ t: 'team', team: 'CT' }));
      await phone.until(() => !window.__S.alive && window.__S.corpses.length, { seconds: 5 });
      const away = [];
      for (let i = 0; i < 6; i++) {
        await sleep(200);
        if (i === 2) await shot('put out', phone);
        away.push(await phone.page.evaluate(() => { const { camera: { position: p }, deathPos: d } = window.__S; return Math.round(Math.hypot(p.x - d[0], -p.z - d[1], p.y - d[2])); }));
      }
      assert.ok(Math.min(...away) > 40, `the camera is ${away.join(', ')} units from the body that falls`);
      bob.leave(); carl.leave();
      // without a network one can still leave the match, and is told in French why the campus does not come
      await cutOff(phone, network);
      await phone.page.context().setOffline(true);
      await phone.tap('.t-menu');
      await phone.page.locator('#leaveBtn').scrollIntoViewIfNeeded();
      await phone.tap('#leaveBtn');
      await phone.until(() => document.getElementById('campusBtn').checkVisibility(), { seconds: 5 });
      await phone.tap('#campusBtn');
      await phone.until(() => /Pas de réseau/.test(document.getElementById('lobbyMsg').textContent), { seconds: 10 });
    }, fastServer);
  },

  // The surprise: a match opened from the old computer of the BDE, in its own colours, then the campus again in those of the evening.
  // The menu speaks of shooting in the match only, and remembers what one chose there.
  async surprise(phone, { shot }) {
    await phone.enter();
    await phone.settle();
    // Whose shader turns light into colours, and whether it was told how to: without its tone mapping, everything is too bright.
    const colours = () => phone.page.evaluate(() => { const { fragmentShader, defines } = window.__S.composer.passes.at(-1).material; return [/uniform vec2 planes/.test(fragmentShader) ? 'evening' : 'usual', ...Object.keys(defines ?? {}).filter((k) => /TONE_MAPPING/.test(k))].join(' '); });
    const { at, yaw } = await phone.page.evaluate(() => ({ at: [...window.__S.pc.at], yaw: window.__S.pc.yaw }));
    await phone.stand(at, yaw);
    await phone.frames(20, 16, { drawn: true });
    assert.match(await colours(), /^evening/);
    const shooting = () => Promise.all(['.shooting h3', '#autoFireInput', '#aimAssistInput'].map((s) => phone.visible(s)));
    const nothingOnTheCampus = async () => {
      await phone.tap('.t-menu');
      assert.ok(await phone.visible('#touchSensInput'));
      assert.deepEqual(await shooting(), [false, false, false], 'the menu of the campus does not speak of shooting');
      await phone.tap('#resumeBtn');
    };
    await nothingOnTheCampus();
    const say = async (what) => { await phone.tap('.t-chat'); await phone.page.fill('#chatInput', what); await phone.page.press('#chatInput', 'Enter'); await phone.until((what) => document.getElementById('chatLog').textContent.includes(what), { seconds: 10, arg: what }); };
    const said = () => phone.page.evaluate(() => ['chatLog', 'killfeed'].map((id) => document.getElementById(id).textContent).join(''));
    await say('À tout à l’heure sur le campus');
    await phone.tap('.t-action');
    await phone.frames(5);
    await phone.page.check('#privateInput');
    await phone.page.locator('#createBtn').scrollIntoViewIfNeeded();
    await phone.tap('#createBtn');
    await phone.until(() => window.__S.connected && window.__S.mapReady && !window.__S.stroll && !document.getElementById('teamMenu').classList.contains('hidden'), { seconds: 120 });
    await phone.tap('[data-team="CT"]');
    await phone.until(() => window.__S.alive && window.__S.pred, { seconds: 20 });
    await phone.seconds(2);
    await phone.frames(2, 16, { drawn: true });
    await shot('match');
    assert.match(await colours(), /^usual \w+/);
    assert.doesNotMatch(await said(), /À tout à l’heure/, 'what was said on the campus stays there');
    await say('Bien joué');
    const chosen = () => phone.page.evaluate(() => ({ autoFire: document.getElementById('autoFireInput').checked, button: document.querySelector('.t-auto').classList.contains('active'), aimAssist: document.getElementById('aimAssistInput').checked }));
    const press = async (button) => { await phone.page.locator(button).scrollIntoViewIfNeeded(); await phone.tap(button); };
    await phone.tap('.t-menu');
    assert.deepEqual(await shooting(), [true, true, true], 'the menu of the match has the settings of shooting');
    assert.deepEqual(await chosen(), { autoFire: true, button: true, aimAssist: true });
    await press('#autoFireInput');
    await phone.frames(1, 16, { drawn: true });
    await shot('menu of the match');
    assert.deepEqual(await chosen(), { autoFire: false, button: false, aimAssist: true });
    await press('#resumeBtn');
    await phone.tap('.t-auto');
    assert.deepEqual(await chosen(), { autoFire: true, button: true, aimAssist: true }, 'the button and the box say the same');
    await phone.tap('.t-menu');
    await press('#autoFireInput');
    await press('#leaveBtn');
    await phone.until(() => window.__S.stroll && window.__S.mapReady && window.__S.pred, { seconds: 120 });
    await phone.settle();
    await phone.frames(4, 16, { drawn: true });
    await shot('campus again');
    assert.match(await colours(), /^evening/);
    assert.doesNotMatch(await said(), /Bien joué/, 'and what was said in the match, there');
    await nothingOnTheCampus();
    await say('Je ne touche plus à rien');
    await phone.tap('.t-chat');
    await phone.page.fill('#chatInput', 'Attendez-m');
    await phone.page.evaluate(() => window.__S.link.end(4001)); // as when the server puts out whoever does nothing
    assert.equal(await said(), '', 'whoever is put out takes nothing along either');
    assert.deepEqual(await phone.page.evaluate(() => [window.__S.chatOpen, document.activeElement.id === 'chatInput', document.getElementById('chatInput').value]), [false, false, 'Attendez-m'], 'and the field in which one was writing is closed');
    await phone.enter(); // back on the campus, one walks at once
    await phone.frames(20);
    const from = await phone.at();
    await phone.stick(0, 1); await phone.seconds(1); await phone.stick();
    assert.ok(Math.hypot(...(await phone.at()).map((v, i) => v - from[i])) > 50, 'one walks again');
    assert.equal(await phone.page.evaluate(() => document.getElementById('chatInput').value), 'Attendez-m', 'and finishes the sentence later');
    await phone.page.goto(`${phone.server.url}/?debug=1`);
    await phone.until(() => !document.getElementById('campusBtn').disabled);
    assert.deepEqual(await chosen(), { autoFire: false, button: false, aimAssist: true }, 'the choice is kept for the next visit');
  },

  // The map cuts walls into narrow faces: side by side, they get light of the same tint and strength, or the wall has stripes.
  async stripes(phone, { note }) {
    await phone.enter();
    const { walls, tint, strength, alone, cuts, step } = await phone.page.evaluate(async () => {
      const { map } = window.__S, { fineLayout, WIDTH } = await import('/client/render/fine-layout.js'), { lightOf } = await import('/client/render/fine.js'), { FACE_INTS, FACE_FLOATS } = await import('/shared/mapdata.js');
      const image = await createImageBitmap(await (await fetch('/client/assets/light/walls.webp')).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const x = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
      x.drawImage(image, 0, 0);
      const { data } = x.getImageData(0, 0, image.width, image.height), walls = new Map(), log = Float32Array.from({ length: image.width * image.height }, (_, i) => Math.log(lightOf(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]).reduce((a, b) => a + b, 0)));
      for (const f of fineLayout(map).faces.values()) {
        if (Math.min(f.w, f.h) > 10) continue;
        const sum = [0, 0, 0], n = map.faceFloats.subarray(f.fi * FACE_FLOATS, f.fi * FACE_FLOATS + 3), from = map.faceInts[f.fi * FACE_INTS], at = [0, 1, 2].map((c) => map.verts[from * 3 + c]);
        for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) { const p = ((f.y + j) * WIDTH + f.x + i) * 4; lightOf(data[p], data[p + 1], data[p + 2]).forEach((v, c) => { sum[c] += v / f.w / f.h; }); }
        const key = [...n, at[0] * n[0] + at[1] * n[1] + at[2] * n[2], ...at.map((v) => v / 96)].map(Math.round).join();
        if (!walls.has(key)) walls.set(key, []);
        walls.get(key).push(sum);
      }
      const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length, middle = (list) => list.sort((a, b) => a - b)[list.length >> 1], tint = [], strength = [];
      for (const parts of walls.values()) if (parts.length > 2) {
        const all = parts.map(mean), red = parts.map((p, i) => p[0] / all[i]), blue = parts.map((p, i) => p[2] / all[i]), off = (list) => mean(list.map((v) => Math.abs(v / mean(list) - 1)));
        tint.push(Math.max(off(red), off(blue)));
        strength.push(off(all));
      }
      // samples in the dark, or in the light, alone in the middle of a face: under the foot of a table, for example
      let alone = 0;
      for (const f of fineLayout(map).faces.values()) for (let j = 1; j < f.h - 1; j++) for (let i = 1; i < f.w - 1; i++) {
        const own = log[(f.y + j) * WIDTH + f.x + i];
        if ([-1, 0, 1].every((b) => [-1, 0, 1].every((a) => (!a && !b) || Math.abs(log[(f.y + j + b) * WIDTH + f.x + i + a] - own) > 0.4))) alone++;
      }
      // what is shown on both sides of each cut, where two faces of the same wall touch: every 10 units, at the very same place
      const planes = new Map(), steps = [], SIDE = 64, cell = (key, u, v) => `${key}/${Math.floor(u / SIDE)}/${Math.floor(v / SIDE)}`;
      const all = [...fineLayout(map).faces.values()].map((f) => {
        const o = f.fi * FACE_FLOATS, F = map.faceFloats, [from, count] = map.faceInts.subarray(f.fi * FACE_INTS), n = F.subarray(o, o + 3), first = map.verts.subarray(from * 3, from * 3 + 3);
        const ua = [0, 1, 2].find((a) => F[o + 11 + a]), va = [0, 1, 2].find((a) => F[o + 15 + a]), ring = Array.from({ length: count }, (_, k) => [map.verts[(from + k) * 3 + ua], map.verts[(from + k) * 3 + va]]);
        const turn = Math.sign(ring.reduce((t, [u, v], k) => { const [s, w] = ring[(k + 1) % count]; return t + u * w - s * v; }, 0)), key = [...n, n[0] * first[0] + n[1] * first[1] + n[2] * first[2]].map((c) => Math.round(c * 8)).join();
        const us = ring.map((p) => p[0]), vs = ring.map((p) => p[1]), face = {
          fi: f.fi, key, ring,
          holds: (u, v) => ring.every(([a, b], k) => { const [c, d] = ring[(k + 1) % count], long = Math.hypot(c - a, d - b); return long < 0.01 || turn * ((c - a) * (v - b) - (d - b) * (u - a)) / long > -0.1; }),
          light: (u, v) => { // as the graphics card reads it, between four samples
            const i = f.x + f.k * (F[o + 11 + ua] * u + F[o + 14]), j = f.y + f.k * (F[o + 15 + va] * v + F[o + 18]), i0 = Math.floor(i), j0 = Math.floor(j), s = i - i0, t = j - j0;
            const at = (c) => [[0, 0, (1 - s) * (1 - t)], [1, 0, s * (1 - t)], [0, 1, (1 - s) * t], [1, 1, s * t]].reduce((sum, [di, dj, share]) => sum + share * data[((j0 + dj) * WIDTH + i0 + di) * 4 + c], 0);
            return lightOf(at(0), at(1), at(2)).reduce((a, b) => a + b, 0);
          },
        };
        for (let u = Math.floor((Math.min(...us) - 1) / SIDE); u <= Math.floor((Math.max(...us) + 1) / SIDE); u++) for (let v = Math.floor((Math.min(...vs) - 1) / SIDE); v <= Math.floor((Math.max(...vs) + 1) / SIDE); v++) {
          const at = `${key}/${u}/${v}`;
          if (!planes.has(at)) planes.set(at, []);
          planes.get(at).push(face);
        }
        return face;
      });
      for (const face of all) face.ring.forEach(([a, b], k) => {
        const [c, d] = face.ring[(k + 1) % face.ring.length], parts = Math.ceil(Math.hypot(c - a, d - b) / 10);
        for (let i = 0; i < parts; i++) {
          const u = a + (c - a) * (i + 0.5) / parts, v = b + (d - b) * (i + 0.5) / parts, other = planes.get(cell(face.key, u, v))?.find((o) => o !== face && o.holds(u, v));
          if (other) steps.push(Math.abs(other.light(u, v) / face.light(u, v) - 1));
        }
      });
      steps.sort((a, b) => a - b);
      return { walls: tint.length, tint: middle(tint), strength: middle(strength), alone, cuts: steps.length, step: [0.5, 0.75, 0.9].map((part) => steps[Math.floor(steps.length * part)]) };
    });
    note(`${walls} walls cut into narrow faces: from one to the next, their tint changes by ${(tint * 100).toFixed(1)} % and their light by ${(strength * 100).toFixed(1)} %; at ${cuts} places of the cuts, the light has a step of ${step.map((v) => (v * 100).toFixed(1)).join(', ')} % (half, three quarters, nine tenths of them); ${alone} samples have nothing in common with those around`);
    assert.ok(walls > 100, `${walls} walls`);
    assert.ok(tint < 0.027, `the tint changes by ${(tint * 100).toFixed(1)} %`);
    assert.ok(cuts > 50000 && step[0] < 0.03 && step[1] < 0.065, `the light has a step at the ${cuts} places of the cuts: ${step.map((v) => (v * 100).toFixed(1)).join(', ')} %`); // 3.1 and 7.0 % before tools/scene/walls.mjs
    assert.ok(alone < 1000, `${alone} samples of light have nothing in common with those around`); // 1533 before "specks"
  },

  // Outdoors the baked sun only says where the sun map is not to be trusted: from one face of the ground to the next it must say
  // the same, or the shadows of the trees stop along a straight line.
  async shadows(phone, { note }) {
    await phone.enter();
    const { places, cut } = await phone.page.evaluate(async () => {
      const { map, world } = window.__S, { fineLayout, WIDTH } = await import('/client/render/fine-layout.js'), { FACE_INTS, FACE_FLOATS } = await import('/shared/mapdata.js');
      const image = await createImageBitmap(await (await fetch('/client/assets/light/sun.webp')).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const x = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
      x.drawImage(image, 0, 0);
      const { data } = x.getImageData(0, 0, image.width, image.height), F = map.faceFloats, I = map.faceInts, cells = new Map();
      for (const f of fineLayout(map).faces.values()) {
        const o = f.fi * FACE_FLOATS, q = f.fi * FACE_INTS;
        if (f.sharp || F[o + 2] < 0.9 || !F[o + 11] || !F[o + 16]) continue;
        const pts = Array.from({ length: I[q + 1] }, (_, i) => map.verts.subarray((I[q] + i) * 3, (I[q] + i) * 3 + 3));
        const inside = ([a, b]) => new Set(pts.map((p, i) => { const e = pts[(i + 1) % pts.length]; return Math.sign((e[0] - p[0]) * (b - p[1]) - (e[1] - p[1]) * (a - p[0])); })).size === 1;
        for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
          const at = [(i / f.k - F[o + 14]) / F[o + 11], (j / f.k - F[o + 18]) / F[o + 16]];
          const z = pts[0][2] - (F[o] * (at[0] - pts[0][0]) + F[o + 1] * (at[1] - pts[0][1])) / F[o + 2];
          if (!inside(at) || !world.traceLine([...at, z + 1], [...at, z + 8000]).sky) continue; // in a room, or under a wall
          const t = Math.min(Math.max((data[((f.y + j) * WIDTH + f.x + i) * 4] / 255 - 0.02) / 0.1, 0), 1), key = `${at.map((v) => Math.floor(v / 40))} ${Math.round(z / 40)}`; // as in surface.js
          if (!cells.has(key)) cells.set(key, new Map());
          const by = cells.get(key), seen = by.get(f.fi) ?? [0, 0];
          by.set(f.fi, [seen[0] + t * t * (3 - 2 * t), seen[1] + 1]);
        }
      }
      let places = 0, cut = 0;
      for (const by of cells.values()) if (by.size > 1) { const all = [...by.values()].map(([sum, n]) => sum / n); places++; if (Math.max(...all) - Math.min(...all) > 0.5) cut++; }
      return { places, cut };
    });
    note(`${places} places where two faces of the ground meet; the shadows stop between them in ${(cut / places * 100).toFixed(1)} %`);
    assert.ok(places > 300, `${places} places`);
    assert.ok(cut < places * 0.005, `the shadows are cut in ${(cut / places * 100).toFixed(1)} % of the places`);
  },

  // From both barriers of the main road, on the pavement along the hedge, leaves close the end of it: drawn in red then in blue, the
  // sky changes, and nothing of it comes down between the trees, as a line of it did. The unit test of it only reads the map.
  async road(phone, { shot, note }) {
    await phone.enter();
    await phone.settle();
    const low = [];
    for (const level of ['low', 'medium']) {
      await phone.page.evaluate((level) => { window.__S.firstPerson = true; const input = document.querySelector('#pauseMenu .qualityInput'); input.value = level; input.dispatchEvent(new Event('change')); }, level);
      await phone.settle();
      for (const [end, at, yaw] of [['west', [-4130, 7060, 62], 186], ['east', [1956, 7084, 62], 4]]) {
        await phone.stand(at, yaw);
        await phone.frames(4, 16, { drawn: true });
        const sky = await phone.page.evaluate(async () => {
          const { __check: c, __S: S } = window, { MeshBasicMaterial } = await import('/vendor/three.module.js'), w = 844, h = 390, canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), to = canvas.getContext('2d', { willReadFrequently: true }), all = [];
          S.worldRenderer.group.traverse((o) => { if (o.material?.uniforms?.skyMap) all.push(o); });
          const was = all.map((o) => o.material), pictures = [];
          for (const color of [0xff0000, 0x0000ff]) {
            for (const o of all) o.material = new MeshBasicMaterial({ color, toneMapped: false });
            c.seen = () => to.drawImage(S.renderer.domElement, 0, 0, w, h); c.drawn = true;
            await c.frame(0.001); await c.frame(0.001);
            c.seen = null; c.drawn = false;
            pictures.push(to.getImageData(0, 0, w, h).data);
          }
          all.forEach((o, i) => { o.material = was[i]; });
          const [red, blue] = pictures, half = Math.tan(S.camera.fov * Math.PI / 360), seen = [];
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (red[i] - blue[i] > 60 && blue[i + 2] - red[i + 2] > 60) seen.push([Math.atan((x + 0.5 - w / 2) / (w / 2) * half * S.camera.aspect), Math.atan((h / 2 - y - 0.5) / (h / 2) * half)].map((v) => v * 180 / Math.PI)); }
          return { meshes: all.length, seen };
        });
        await phone.frames(1, 0.001, { drawn: true }); await shot(`${end}, ${level}`);
        assert.ok(sky.meshes && sky.seen.length > 2000, `the sky over the trees: ${sky.seen.length}`);
        const under = sky.seen.filter(([x, y]) => y < 5);
        low.push(...under.slice(0, 3).map(([x, y]) => `${end}, ${level}: sky ${x.toFixed(1)} degrees aside, ${y.toFixed(1)} above the eyes, ${under.length} in all`));
        note(`${end}, ${level}: ${Math.min(...sky.seen.map(([, y]) => y)).toFixed(1)}`);
      }
    }
    assert.deepEqual(low, []);
  },

  // Every place of the campus, in four directions, as one sees it when one plays: nothing black, nothing empty.
  async places(phone, { shot, note, tell }) {
    await phone.enter();
    await phone.settle();
    await phone.page.evaluate(() => { window.__check.size(0.25, 0); });
    const bad = [];
    for (const { name, spots } of PATHS.places) for (const way of spots.slice(0, 2)) {
      const [x, y, z] = way.at(-1);
      for (const yaw of [0, 90, 180, 270]) {
        await phone.stand([x, y, z + 1], yaw, 5);
        await phone.frames(16);
        const { black, same } = await phone.look();
        if (black > 0.45 || same > 0.85) { bad.push(`${name} at ${[x, y, z].map(Math.round)}, looking to ${yaw}: ${Math.round(black * 100)} % black, ${Math.round(same * 100)} % of one colour`); await shot(`${name} ${yaw}`); }
      }
    }
    const { textures, buffers, programs } = await phone.page.evaluate(() => window.__check.count());
    for (const [k, v] of Object.entries({ textures, buffers, programs })) tell(k, v);
    note(`after the tour: ${Math.round(textures / 1e6)} MB of textures, ${Math.round(buffers / 1e6)} MB of geometry`);
    assert.deepEqual(bad, []);
  },

  // Other people stand at the entrance each time a campus opens, and elsewhere: what a phone downloads to walk there, and what it draws in
  // the heaviest views, have to hold on every one of them.
  async days(first, { note, tell }) {
    const seen = [], open = [];
    try {
      for (const seed of DAYS) { // one after the other: a phone that arrives has the network for itself
        const server = await startServer({ seed });
        open.push({ server });
        const phone = open.at(-1).phone = await Phone.open(first.context.browser(), server);
        await phone.enter();
        await phone.settle();
        const { bytes, requests } = phone, people = await phone.page.evaluate(() => [...window.__S.people.all.values()].filter((p) => p.shown).length);
        tell('download', bytes); tell('requests', requests);
        seen.push(`day ${seed}: ${(bytes / 1e6).toFixed(2)} MB, ${requests} files, ${people} people in sight`);
        assert.ok(people >= 7, `the first people are there: ${seen.at(-1)}`);
        const files = await phone.page.evaluate(() => performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname).filter((f) => f.startsWith('/client/assets/')));
        assert.deepEqual(files.filter((f, i) => files.indexOf(f) < i), [], 'nothing is asked for twice');
      }
      const views = await Promise.all(open.map(async ({ phone }) => {
        const all = [];
        for (let k = 0; k < 3; k++) { await phone.unhurried(15); all.push(...await heavyViews(phone, tell)); } // in the meantime, people have moved
        return all;
      }));
      const { at: [x, y, , yaw], triangles } = views.flat().reduce((a, b) => (b.triangles > a.triangles ? b : a));
      seen.push(`${triangles} triangles at most, at ${x},${y} looking to ${yaw}`);
      for (const { phone, server } of open) { first.problems.push(...phone.problems, ...server.said); await phone.close(); }
    } finally { for (const { server } of open) server.stop(); }
    note(seen.join('; '));
  },

  // Down the stairs of the RU and back up, at a walk then in a sprint: the feet are on every step, and the view goes down as
  // gently as it goes up.
  async stairs(phone, { shot, note }) {
    const TOP = [610, -1130, 238], FOOT = [610, -620, 18];
    await phone.enter();
    await phone.settle();
    const go = async (from, to, sprint) => {
      const yaw = (angle(from, to) + 360) % 360;
      await phone.stand(from, yaw, 5);
      await phone.frames(64);
      await phone.stick(0, 1);
      if (sprint) await phone.tap('[data-t="sprint"]');
      const seen = await phone.page.evaluate(async ([y, down]) => {
        const S = window.__S, all = [];
        while (all.length < 700 && (down ? S.pred.origin[1] < y : S.pred.origin[1] > y)) {
          await window.__check.frame(1000 / 64);
          all.push([S.pred.onground !== -1, S.camera.position.y, S.pred.origin[2], Math.hypot(...S.pred.velocity.slice(0, 2))]);
        }
        return all;
      }, [to[1], to[1] > from[1]]);
      await phone.stick();
      const moves = seen.slice(1).map((s, i) => s[1] - seen[i][1]), shakes = moves.slice(1).map((m, i) => Math.abs(m - moves[i]));
      return { ticks: seen.length, flying: seen.filter(([ground]) => !ground).length, move: Math.max(...moves.map(Math.abs)), shake: shakes.reduce((a, b) => a + b, 0) / shakes.length, speed: Math.max(...seen.map((s) => s[3])), fell: seen[0][2] - seen.at(-1)[2] };
    };
    for (const sprint of [false, true]) {
      const down = await go(TOP, FOOT, sprint);
      await phone.frames(1, 16, { drawn: true });
      if (!sprint) await shot('at the foot of the stairs');
      const up = await go(FOOT, TOP, sprint), say = ({ ticks, flying, move, shake, speed }) => `${flying} of ${ticks} ticks in the air at ${Math.round(speed)}, the view moves by ${move.toFixed(1)} at most and shakes by ${shake.toFixed(2)}`;
      assert.ok(Math.abs(down.fell - 220) < 5 && Math.abs(up.fell + 220) < 5, `down by ${down.fell}, up by ${-up.fell}`);
      assert.equal(down.flying, 0, 'on every step on the way down');
      assert.ok(down.move < up.move * 1.2, `the view goes down by ${down.move} in a tick, up by ${up.move}`);
      note(`${sprint ? 'in a sprint' : 'at a walk'}: down ${say(down)}; up ${say(up)}`);
    }
  },

  // Where a phone draws the most, among the ten thousand views of `everywhere` in heavy.mjs: seen from behind, as one plays. The people
  // are not at the same place each time: `days` looks there too.
  async heaviest(phone, { shot, note, tell }) {
    await phone.enter();
    await phone.settle();
    const seen = await heavyViews(phone, tell);
    await phone.stand(HEAVIEST[0].slice(0, 3), HEAVIEST[0][3]);
    await phone.frames(1, 16, { drawn: true });
    await shot('the library');
    note(seen.map(({ at: [x, y, , yaw], draws, triangles }) => `${x},${y} looking to ${yaw}: ${draws} draws, ${triangles} triangles`).join('; '));
  },

  // Every post, and every tree with needles, throws its shadow: thinner than what the picture of the sun can hold, a post had one
  // or not depending on where it stood (sun.js). Just behind each of them, away from the sun, one is in the shade.
  async shade(phone, { shot, note }) {
    await phone.enter();
    await phone.settle();
    const { posts, trees, bare } = await phone.page.evaluate(async () => {
      const THREE = await import('/vendor/three.module.js'), w = window.__S.worldRenderer, { sun, renderer } = w, { uniforms: u } = sun, out = sun.camera.getWorldDirection(new THREE.Vector3());
      const at = (e) => e.origin.split(' ').map(Number), points = [], all = { posts: 0, trees: 0 };
      const put = (e, kind, [x, y, z], away) => points.push({ e, kind, q: new THREE.Vector3(x, z, -y).addScaledVector(out, away).applyMatrix4(u.sunMatrix.value) });
      for (const e of w.map.entities) {
        const [x, y, z] = e.origin ? at(e) : [];
        if (e.classname === 'env_prop' && ['streetLamp', 'flagpole', 'rugbyPosts'].includes(e.kind)) {
          const a = Number(e.angles?.split(' ')[1] ?? 0) * Math.PI / 180;
          for (const side of e.kind === 'rugbyPosts' ? [-110, 110] : [0]) { all.posts++; for (const up of [70, 95, 120]) put(e, 'post', [x + Math.cos(a) * side, y + Math.sin(a) * side, z + up], 60); }
        } else if (e.classname === 'env_tree' && ['pine', 'bush', 'thuja'].includes(e.kind)) {
          all.trees++;
          const h = Number(e.height);
          for (const up of [0.5, 0.65]) for (const aside of [-0.1, 0, 0.1]) put(e, 'tree', [x - out.z * aside * h, y - out.x * aside * h, z + up * h], 0.3 * h + 40);
        }
      }
      // the sun map only answers a shader: a point for each pixel, and the most shade within half a texel
      const n = points.length, data = new Float32Array(n * 4), target = new THREE.WebGLRenderTarget(n, 1), px = new Uint8Array(n * 4), was = renderer.getRenderTarget();
      points.forEach(({ q }, i) => data.set([q.x, q.y, q.z, 1], i * 4));
      const given = Object.assign(new THREE.DataTexture(data, n, 1, THREE.RGBAFormat, THREE.FloatType), { needsUpdate: true });
      const look = new THREE.ShaderMaterial({ depthTest: false, uniforms: { sunMap: u.sunMap, given: { value: given } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `
        uniform highp sampler2DShadow sunMap; uniform highp sampler2D given;
        void main() {
          vec3 q = texelFetch(given, ivec2(gl_FragCoord.xy), 0).xyz; vec2 px = 1.0 / vec2(textureSize(sunMap, 0)); float lit = 1.0;
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) lit = min(lit, texture(sunMap, vec3(q.xy + vec2(i, j) * 0.5 * px, q.z)));
          gl_FragColor = vec4(vec3(lit), 1.0);
        }` });
      const page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), look), scene = new THREE.Scene().add(page);
      page.frustumCulled = false;
      renderer.setRenderTarget(target); renderer.render(scene, new THREE.Camera()); renderer.readRenderTargetPixels(target, 0, 0, n, 1, px); renderer.setRenderTarget(was);
      for (const one of [target, given, look, page.geometry]) one.dispose();
      const lit = new Map();
      points.forEach((p, i) => { if (px[i * 4] > 64) lit.set(p.e, [...(lit.get(p.e) ?? []), p.kind]); });
      return { ...all, bare: [...lit].filter(([, kinds]) => kinds[0] === 'post' || kinds.length > 2).map(([e, kinds]) => `${e.kind} at ${e.origin}: ${kinds.length}`) };
    });
    await phone.stand([-500, 6400, 62], 275, 10);
    await phone.frames(1, 16, { drawn: true });
    await shot('the long forecourt');
    note(`${posts} posts and ${trees} trees`);
    assert.deepEqual(bare, []);
  },

  // La poly: out of its door, where the halls of residence fill the picture, seen from behind as one plays; then in, to the bar.
  async poly(phone, { shot, note, tell }) {
    await phone.enter();
    await phone.settle();
    const most = { draws: 0, triangles: 0 };
    for (const [x, y, yaw] of [[-5530, 2710, 280], [-5480, 2660, 290], [-5380, 2710, 290]]) {
      await phone.stand([x, y, 63], yaw);
      await phone.frames(6);
      const m = await phone.hide();
      for (const k of ['draws', 'triangles']) { most[k] = Math.max(most[k], m[k]); tell(k, m[k]); }
    }
    await phone.frames(1, 16, { drawn: true });
    await shot('on the doorstep');
    const place = (name) => phone.until((name) => document.getElementById('placeName').textContent === name, { seconds: 5, arg: name });
    await phone.stand([-5456, 2560, 63], 90);
    await phone.walk([[-5482, 2810], [-5604, 3174]]);
    await place('La poly');
    const door = [-5659, 3174];
    await phone.page.evaluate((yaw) => { window.__S.yaw = yaw; }, angle(await phone.at(), door));
    await phone.frames(8);
    assert.equal(await text(phone, '.t-action'), 'Ouvrir la porte');
    await phone.tap('.t-action');
    await phone.seconds(1);
    await phone.walk([door, [-5770, 3190]]);
    await place('La coopé');
    await phone.frames(1, 16, { drawn: true });
    await shot('the bar of the coopé');
    note(`on the doorstep: ${most.draws} draws, ${most.triangles} triangles`);
  },

  // The buttons on the screens of small and large phones, both ways up, and on a tablet.
  async screens(phone, { shot }) {
    const bad = [];
    const see = async (what, root) => {
      for (const [width, height] of SIZES) {
        await phone.page.setViewportSize({ width, height });
        await phone.frames(3);
        const wrong = await misplaced(phone, root);
        if (wrong.length) { bad.push(`${what}, ${width}x${height}: ${wrong.join('; ')}`); await phone.frames(1, 16, { drawn: true }); await shot(`${what} ${width}x${height}`); }
      }
      await phone.page.setViewportSize({ width: phone.width, height: phone.height });
      await phone.frames(3);
    };
    await phone.until(() => !document.getElementById('campusBtn').disabled);
    await see('lobby', '#lobby');
    // the line below the box takes no room from what is in it, with the accounts too: faces, the whole button, and the address
    for (const accounts of [false, true]) {
      if (accounts) await phone.page.evaluate(() => { for (const e of document.querySelectorAll('#account, .with-accounts')) e.classList.remove('hidden'); for (const id of ['accountMine', 'accountForm', 'accountWhy']) document.getElementById(id).classList.add('hidden'); });
      for (const [width, height] of [[568, 320], [667, 331], [667, 375], [844, 390], [932, 430], [375, 629], [390, 664], [390, 710], [440, 710], [390, 844], [1280, 720], [1366, 768]]) {
        await phone.page.setViewportSize({ width, height });
        await phone.frames(2);
        const wrong = await phone.page.evaluate((accounts) => {
          const box = (s) => document.querySelector(s).getBoundingClientRect(), whole = (r) => r.top >= 0 && r.bottom <= innerHeight, out = [];
          const face = box('#looks i'), looks = box('#looks'), button = box('#campusBtn'), link = document.querySelector('.contact a');
          if (face.height < 44 || looks.bottom < face.bottom - 1) out.push(`faces ${Math.round(face.height)} high in ${Math.round(looks.height)}`);
          if (!whole(button) || button.top < looks.bottom - 1) out.push('the button is not whole');
          const said = [...document.querySelectorAll('.contact b, .contact span, .contact a')].map((e) => e.getBoundingClientRect());
          if (said.some((r) => !r.height)) out.push('what we do for a lost place is hidden');
          else if (!accounts && !said.every(whole)) out.push('what we do for a lost place is not in sight on arrival');
          link.scrollIntoView();
          if (!whole(link.getBoundingClientRect())) out.push('the address is out of reach');
          document.getElementById('lobby').scrollTop = 0;
          return out;
        }, accounts);
        if (accounts && (height === 331 || height === 629)) { // with a finger that strokes the box itself, to the end
          const left = () => phone.page.evaluate(() => { const l = document.getElementById('lobby'); return Math.round(l.scrollHeight - l.clientHeight - l.scrollTop); });
          for (let i = 0; i < 4 && await left() > 2; i++) {
            await phone.down(1, width / 2, height - 60);
            for (let up = 40; up <= height - 100; up += 40) await phone.move(1, width / 2, height - 60 - up);
            await phone.up(1);
            await sleep(200);
          }
          if (await left() > 2) wrong.push(`a finger leaves ${await left()} points out of sight`);
          await phone.page.evaluate(() => { document.getElementById('lobby').scrollTop = 0; });
        }
        if (wrong.length) bad.push(`lobby${accounts ? ' with accounts' : ''}, ${width}x${height}: ${wrong.join('; ')}`);
      }
    }
    await phone.page.evaluate(() => { for (const e of document.querySelectorAll('#account, .with-accounts')) e.classList.add('hidden'); });
    await phone.page.setViewportSize({ width: phone.width, height: phone.height });
    await phone.frames(3);
    await phone.enter();
    await phone.frames(20);
    await see('campus', '#touchPad');
    // the map on the right: an invitation, a bubble right in front of it, what one said and the buttons stay beside it
    await phone.page.evaluate(() => {
      document.getElementById('noticeName').textContent = 'Un pseudo bien long'.slice(0, 16);
      document.getElementById('noticeWhat').textContent = 'lance un match de foot dans le Cratère : viens, il reste des places';
      document.getElementById('noticeJoin').textContent = 'Rejoindre';
      document.getElementById('gameNotice').classList.remove('hidden');
      const { people, camera } = window.__S;
      people.labels.set('test', 'speech', 'Élève', 'On se retrouve devant la cafeteria à midi ?', (v) => v.set(0.8, 0.6, 0.98).unproject(camera).sub(camera.position).setLength(200).add(camera.position));
    });
    for (const [width, height] of SIZES) {
      if (width < height) continue; // the phone asks to be turned
      await phone.page.setViewportSize({ width, height });
      await sleep(100); await phone.frames(3);
      const covered = await hiddenBy(phone, 'radar', '#gameNotice', '#chatLog .chatline', '#netinfo', '#touchPad .tb', '.label.speech');
      if (covered.length) bad.push(`the map hides ${covered.join(', ')}`);
      const under = await hiddenBy(phone, 'gameNotice', '#chatLog .chatline', '#netinfo', '#touchPad .tb');
      if (under.length) bad.push(`the invitation hides ${under.join(', ')}`);
      await phone.frames(2, 16, { drawn: true }); await shot(`map ${width}x${height}`);
      // the network cut meanwhile, on a phone with a notch too
      for (const side of [0, 47]) {
        await phone.cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: side, right: side, top: 0, bottom: side && 21 } });
        await phone.page.evaluate(() => document.getElementById('cut').classList.remove('hidden'));
        await phone.frames(3);
        const both = [...await hiddenByCut(phone, '#gameNotice'), ...await hiddenBy(phone, 'gameNotice', '#touchPad .tb'), ...await hiddenBy(phone, 'radar', '#gameNotice')];
        if (both.length) { bad.push(`in a cut${side ? ', with a notch' : ''}: ${both.join(', ')}`); await phone.frames(2, 16, { drawn: true }); await shot(`invitation, cut ${width}x${height} ${side}`); }
        await phone.page.evaluate(() => document.getElementById('cut').classList.add('hidden'));
      }
      await phone.cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
    }
    await phone.page.evaluate(() => { document.getElementById('gameNotice').classList.add('hidden'); });
    await phone.page.setViewportSize({ width: phone.width, height: phone.height });
    // on a laptop, a mouse after a finger puts the map on the other side, without a resize nor another place: the bubbles know it within a second
    for (const touch of [false, true]) {
      await phone.page.evaluate((touch) => document.documentElement.classList.toggle('touch', touch), touch);
      await phone.seconds(1.3); await sleep(1100); await phone.frames(2);
      await phone.page.evaluate((x) => { const { people, camera } = window.__S; people.labels.set('test', 'speech', 'Élève', 'On se retrouve devant la cafeteria à midi ?', (v) => v.set(x, 0.6, 0.98).unproject(camera).sub(camera.position).setLength(200).add(camera.position)); }, touch ? 0.8 : -0.8);
      await phone.frames(3);
      const covered = await hiddenBy(phone, 'radar', '.label.speech');
      if (covered.length) bad.push(`the map, ${touch ? 'back on the right' : 'on the left'}, hides ${covered.join(', ')}`);
    }
    await phone.page.evaluate(() => { window.__S.people.labels.remove('test'); });
    await phone.page.setViewportSize({ width: phone.width, height: phone.height });
    await phone.frames(3);
    // the banner of a lost connection hides neither what one writes, nor the score
    const banner = (on) => phone.page.evaluate((on) => document.getElementById('cut').classList.toggle('hidden', !on), on);
    const seeBanner = async (what, ...under) => {
      await banner(true);
      for (const [width, height] of [...SIZES, [568, 320]]) {
        await phone.page.setViewportSize({ width, height });
        await phone.frames(3);
        const covered = await hiddenByCut(phone, ...under);
        if (covered.length) { bad.push(`the banner hides ${covered.join(', ')}`); await phone.frames(1, 16, { drawn: true }); await shot(`${what}, cut ${width}x${height}`); }
      }
      await phone.page.setViewportSize({ width: phone.width, height: phone.height });
      await phone.frames(1, 16, { drawn: true });
      await shot(`${what}, cut`);
      await banner(false);
    };
    // nor anything of a menu
    await phone.tap('.t-menu');
    await seeBanner('pause', '#pauseMenu .panel');
    await phone.tap('#resumeBtn');
    await phone.tap('.t-quests');
    await seeBanner('quests', '#questMenu .panel');
    await phone.tap('#questClose');
    await phone.tap('.t-chat');
    await phone.page.fill('#chatInput', 'Une phrase assez longue pour aller jusqu’au bout de la ligne, ou presque');
    await phone.page.press('#chatInput', 'Enter');
    await phone.frames(20);
    await seeBanner('campus', '#chatLog .chatline');
    await phone.tap('.t-chat');
    await phone.page.fill('#chatInput', 'Une autre');
    await seeBanner('chat', '#chatInput', '#chatLog .chatline');
    await phone.page.press('#chatInput', 'Enter');
    await phone.frames(4);
    await phone.page.evaluate(() => { window.__S.foot.play(); });
    await phone.until(() => window.__S.foot.playing && window.__S.foot.last, { seconds: 30 });
    await see('football', '#foot');
    await seeBanner('football', '.fscore', '#footHint');
    // the first win: one opens the menu while the mission is announced
    await phone.page.evaluate(() => { window.__S.foot.game.quest('foot'); });
    assert.ok(await phone.visible('#questDone'), 'the mission is announced');
    await phone.tap('#footMenu');
    for (const [width, height] of [...SIZES, [568, 320]]) {
      await phone.page.setViewportSize({ width, height });
      await phone.frames(3);
      const covered = await hiddenBy(phone, 'questDone', '#footPause .panel');
      if (covered.length) bad.push(`the announced mission hides ${covered.join(', ')}`);
      const small = await phone.page.evaluate(() => [...document.querySelectorAll('#footPause button')].filter((e) => e.getBoundingClientRect().height < 44).map((e) => `${e.id} is ${e.getBoundingClientRect().height} high`));
      if (small.length) bad.push(`${small.join(', ')} at ${width}x${height}`);
    }
    await phone.page.setViewportSize({ width: phone.width, height: phone.height });
    await phone.frames(1, 16, { drawn: true });
    await shot('football, mission');
    assert.deepEqual(bad, []);
  },
};
export const OPTIONS = { mouse: { query: 'touch=0', touch: false, quality: 'low' }, football: { query: 'foot' }, upright: { query: 'foot' }, games: { query: 'game=football' }, room: { query: 'game=relais' }, drink: { query: 'game=relais' }, gestures: { query: 'game=relais' }, match: { query: 'cs' }, alone: { query: 'cs', bots: 'hard' }, grenades: { query: 'cs' }, bench: { query: 'bench', sharp: 2 }, quality: { quality: '', sharp: 3 }, serves: { query: 'game=tennis', touch: false }, objects: { touch: false }, newcomer: { newcomer: true }, company: { newcomer: true }, invitation: { newcomer: true } };
