// The people of the open campus as this player sees them: their bodies, what they are doing, what they say above their heads.
// The server decides everything (crates/server/src/people.rs) and sends those around 8 times a second; here they move smoothly from one
// position to the next. Only the nearest ones that can be seen are drawn, and those far away move at a lower rate.
import * as THREE from '/vendor/three.module.js';
import { ACTS, TALK_REACH } from '/shared/campus.js';
import { Person, peopleReady, personReady, dressed } from './render/players.js';
import { groundOf, JOINTS, layShadow, liftShadow, poseShadow } from './render/evening.js';
import { accessory, costume, costumeReady } from './objects/accessories.js';
import { Lounger, Sitter, Tables } from './seated.js';

const LATE = 160;      // ms behind the players: two positions are needed to move between them
const GONE = 700;      // ms without news of them, when there are some of the others: they are out of range
const DEG = Math.PI / 180;
// Units from the eye, 5, 10 and 18 metres, from which a lighter body is enough. On a computer, where they are seen larger: 10, 20 and 50.
const LIGHTER = { phone: [197, 394, 700], computer: [394, 788, 1968] };
// The level of somebody at d units, who has the level was now (-1: none yet).
export const levelAt = (d, was, phone) => LIGHTER[phone ? 'phone' : 'computer'].filter((least, i) => d > least * (was > i ? BACK : 1)).length;
// In a crowd, a phone only gives the whole body to so many of the nearest, and the whole head to so many. One more keeps it.
const WHOLE = [2, 10];
const SPARE = 6;       // more than the room there is, for those already in sight when nearer ones arrive
const SHADE = 420;     // units from the eye, 11 metres, within which a shadow follows the stairs and the slopes
const TREAD = 900;     // the same, 23 metres, for the feet on the steps
const BACK = 0.9;      // one takes the fuller body again a little nearer, not to go back and forth at the limit
// Seconds during which somebody one should see is awaited in their own body, rather than seen in that of another. The second one is
// for whoever comes to speak to the player.
const PATIENT = 8, EXPECTED = 20;
// Seconds after which an arrival is over, should something of the campus never come. It takes 1 to 6 on a good network.
const ARRIVAL = 20;

// The server keeps a body above all that its box touches: on a staircase, a step or two higher than what is under its middle, and the
// feet were in the air. How much lower to draw it, which follows the steps without a jerk. was: at the last picture, none at the first.
// pace: how fast it follows
export function footing(was, ground, [x, y, z], dt, pace = 12) {
  const floor = ground(x, y, z + 6, z - 30);
  return floor === null ? was ?? 0 : was === undefined ? floor - z : was + (floor - z - was) * (1 - Math.exp(-dt * pace));
}

// The same for a visitor, whom the keys move: their box goes up and down by whole steps, where that of the people slides along a line.
// The feet follow the ground instead, fast enough not to be left behind in a sprint; in the air, the box. body: keeps how much
// lower than the box they are. view: z is already that of the camera, which glides over the steps: one's own body goes with it, and
// only comes down to the steps little by little. Step by step, it would hop in the middle of the picture
const SUNK = 11; // at most, up the stairs in a sprint, where the camera is late
export function stepped(body, world, [x, y, z], onGround, dt, view = false) {
  const late = Math.exp(-dt * 30), was = body.feet ?? z;
  if (!onGround) body.drop = (body.drop ?? 0) * late;
  else if (view) {
    const ground = groundOf(world), floor = ground(x, y, z + 20, z - 30) ?? -Infinity;
    body.drop = Math.max(footing(body.drop, ground, [x, y, z], dt, 8), floor - SUNK - z);
  } else {
    const floor = groundOf(world)(x, y, z + 6, z - 30) ?? z + (body.drop ?? 0);
    body.drop = Math.min(Math.max(floor + (was - floor) * late, z - 30), z + 6) - z;
  }
  return [x, y, body.feet = z + body.drop];
}

// How many people are drawn: as many as the pictures leave time for. A phone starts from few, and they come one by one.
export class Room {
  constructor(least, most) { Object.assign(this, { least, most, now: least, dt: 1 / 60, wait: 0 }); }

  // dt: seconds since the last picture
  picture(dt) {
    this.dt += (Math.min(dt, 0.1) - this.dt) * 0.03; // over half a second or so
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.dt > 1 / 52 && this.now > this.least) { this.now--; this.wait = 1; } else if (this.dt < 1 / 57 && this.now < this.most) { this.now++; this.wait = this.dt < 1 / 58 ? 0.5 : 2; }
  }
}

// As in a French book: a « ? » never starts a line alone.
export const typeset = (text) => String(text ?? '').replace(/ (?=[?!:;»])|(?<=«) /g, '\u00a0');

// ms that it takes to read a line: the server counts the same, to_read in crates/server/src/people.rs
export const reading = (line) => 900 + 45 * line.length;
const SAID = 45000;    // ms before one may speak again to somebody who has nothing more to say
const SIGN = 620;      // units: from where the sign of those who have something to say is seen

const V = new THREE.Vector3();
const GAP = 9;         // px between a bubble and what it leaves free

// Bubbles and names above heads, drawn by the page over the picture.
export class Labels {
  constructor(layer) { this.layer = layer; this.all = new Map(); this.v = new THREE.Vector3(); this.said = 0; }

  // at(out): three.js position above the head, or false when it cannot be seen. until: performance.now() of its end
  set(key, kind, title, text, at, until = Infinity, role = '') {
    let l = this.all.get(key);
    if (!l) {
      const el = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span');
      el.append(b, s);
      this.layer.append(el);
      this.all.set(key, l = { el, b, s, on: true, said: 0 });
    }
    if (l.kind !== kind || l.title !== title || l.text !== text || l.role !== role) l.w = 0; // to measure again
    if (l.kind !== kind) l.el.className = 'label ' + kind;
    if (l.title !== title || l.role !== role) {
      l.b.textContent = typeset(title);
      if (role) {
        const subtitle = document.createElement('small');
        subtitle.textContent = role;
        l.b.append(subtitle);
      }
    }
    if (l.text !== text) { l.s.textContent = typeset(text); l.said = ++this.said; }
    Object.assign(l, { kind, title, text, at, until, role });
  }

  remove(key) { this.all.get(key)?.el.remove(); this.all.delete(key); }
  clear() { for (const key of [...this.all.keys()]) this.remove(key); }

  // taken: places that bubbles leave free, { left, right, top, bottom }: what one may press, the buttons of a phone, a banner, the small map
  update(camera, now, taken = []) {
    const w = this.layer.clientWidth, h = this.layer.clientHeight, shown = [];
    for (const [key, l] of this.all) {
      if (now > l.until) { this.remove(key); continue; }
      const { v } = this, seen = l.at(v), d = v.distanceTo(camera.position);
      v.project(camera);
      if (seen && l.kind.startsWith('speech') && d < 45 && v.z > 1) {
        // Looking down at the speaker: project their chest to keep the bubble above it.
        l.at(v); v.y -= 32; v.project(camera); v.y = 1;
      }
      // In first person the anchor above a nearby speaker can be above the screen.
      const close = l.kind.startsWith('speech') && d < TALK_REACH && v.y > 0;
      const on = seen && v.z < 1 && Math.abs(v.x) < 1.1 && (Math.abs(v.y) < 1.2 || close);
      if (l.on !== on) l.el.style.display = (l.on = on) ? '' : 'none';
      if (on) shown.push(Object.assign(l, { d, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, k: Math.max(0.62, Math.min(1, 330 / d)) }));
    }
    for (const l of shown) {
      if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      if (l.kind.startsWith('speech')) {
        const margin = 6 + l.w * l.k / 2;
        l.x = Math.max(margin, Math.min(w - margin, l.x));
        l.y = Math.max(6 + l.h * l.k, Math.min(h - 10, l.y));
      }
    }
    // Each goes to the nearest place that nothing takes, rather above the head: its point still shows who speaks. The last to speak is
    // the first placed: what they answer to is read above.
    shown.sort((a, b) => b.said - a.said);
    const places = [...taken];
    for (const l of shown) if (l.kind.startsWith('speech')) places.push(this.place(l, places, w, h));
    for (const l of shown) {
      l.el.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -100%) scale(${l.k.toFixed(3)})`;
      l.el.style.zIndex = Math.round(10000 - l.d);
    }
  }

  // Moves a bubble to where it covers none of these places, and says which one it takes. (x, y): the middle of its lower edge
  place(l, places, w, h) {
    const half = (l.w * l.k) / 2, high = l.h * l.k, { x, y } = l;
    const free = (x, y) => places.every((p) => x + half <= p.left || x - half >= p.right || y <= p.top || y - high >= p.bottom);
    if (!free(x, y)) {
      const xs = [x], ys = [y];
      for (const p of places) {
        xs.push(p.left - GAP - half, p.right + GAP + half);
        ys.push(p.top - GAP, p.bottom + GAP + high);
      }
      let least = Infinity;
      for (const a of xs) for (const b of ys) {
        if (a < half || a > w - half || b < high || b > h) continue;
        // it does not go back and forth between two places as near as each other
        let cost = Math.abs(a - x) * 3 + (b < y ? y - b : (b - y) * 2);
        if (l.moved) cost += (Math.abs(a - x - l.moved[0]) + Math.abs(b - y - l.moved[1])) * 0.5;
        if (cost < least && free(a, b)) { least = cost; l.x = a; l.y = b; }
      }
    }
    l.moved = [l.x - x, l.y - y];
    return { left: l.x - half, right: l.x + half, top: l.y - high, bottom: l.y };
  }
}

// Units above the floor: where the bubbles of somebody are, and what one sees of them over a table, standing, on a chair or on the ground.
const UPRIGHT = { over: 80, seen: [64, 46] }, LOW = { sit: { over: 58, seen: [46, 34] }, ground: { over: 50, seen: [30, 18] } };
LOW.tells = LOW.ground;
const RISE = 1.9; // seconds to stand up from the grass: the server lets them (GETS_UP in people.rs)
const UNDER = 1.5; // units from the lowest joint to the ground, at rest
const heights = (act) => LOW[ACTS[act]] ?? UPRIGHT;

// Whether nothing but a counter or a table stands between a player, whose middle is at origin, and somebody of the campus: one does
// not speak through a wall. p: { pos, act }
export function hears(world, [x, y, z], { pos: [px, py, pz], act }) {
  const d = Math.hypot(px - x, py - y) || 1, high = heights(act).seen;
  return high.some((h) => [0, 10, -10].some((s) => world.traceLine([x, y, z + 28], [px - (s * (py - y)) / d, py + (s * (px - x)) / d, pz + h]).fraction > 0.99));
}

// Clothes come from a number (render/looks.js). The regulars keep those they were first seen in, however many passers-by are
// counted before them.
const REGULARS = 47;

export class PeopleView {
  // room: how many bodies are drawn at once. far: units, nobody is drawn beyond. phone: a small screen. ball(): a football, for
  // those who have one under the arm
  constructor(scene, labels, { room, far, phone = false, ball }) {
    Object.assign(this, { scene, labels, room, far, ball, phone, expected: null, lighter: LIGHTER[phone ? 'phone' : 'computer'] });
    this.all = new Map();
    this.frustum = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.sphere = new THREE.Sphere(new THREE.Vector3(), 46); this.box = new THREE.Box3();
    this.frame = 0;
    this.behind = []; // bodies out of the camera's view that the mirror shows
    // While the campus itself is coming (building), the network only brings the bodies of the nearest people in sight: first, as many as
    // the room has at least. Whoever has one of these comes too, the others wait. arrival: seconds left at most
    this.building = false; this.arrival = ARRIVAL; this.first = new Set();
  }

  // The tables they sit at. entities: those of the map
  furnish(entities) { this.tables = new Tables(entities); }

  // list: [id, model, name, optional role, item and costume]
  setRoster(list) {
    this.clear();
    const same = new Map(); // how many have that body so far
    let regulars = REGULARS;
    for (const [id, model, name, role, item, costume] of list) {
      const known = role && id >= REGULARS, copy = known ? undefined : same.get(model) ?? 0, number = known ? regulars++ : id;
      same.set(model, (same.get(model) ?? 0) + 1);
      this.all.set(id, { id, model, copy, number, name, role, item, costume, news: [], body: null, pos: null, yaw: 0, seen: true, wait: 0, level: -1 });
    }
  }

  clear() {
    this.mine = null;
    for (const p of this.all.values()) if (p.body) this.scene.remove(p.body.root);
    this.all.clear();
  }

  // Positions received: [id, x, y, z, yaw, act, speed], and 1 with a ball under the arm
  news(time, list) {
    this.latest = time;
    for (const [id, x, y, z, yaw, act, speed, ball] of list) {
      const p = this.all.get(id);
      if (!p) continue;
      if (!!ball !== !!p.ball) this.give(p, !!ball);
      p.news.push({ time, x, y, z, yaw, act, speed });
      if (p.news.length > 5) p.news.shift();
    }
  }

  give(p, ball) {
    p.ball = ball;
    if (ball) p.body?.carry(this.ball());
    else if (p.body) { this.scene.remove(p.body.root); p.body = null; } // empty hands: another body, when they are next seen
  }

  // What somebody says. then: the rest of it, each line once the one before has been read; the bubble grows, nothing of it goes away
  // before the end. other: the friend who says every other line, in the same bubble: as a dialogue in a book. stays: ms, for a question that waits for its answer.
  // mine: it is said to this player. One has one conversation at a time: theirs ends what they were reading, and what is said to others around waits for the end of it
  say(id, text, { then = [], other = null, stays = null, mine = false } = {}) {
    const p = this.all.get(id);
    if (!p?.pos || !mine && this.talking(performance.now())) return;
    if (mine) this.silence();
    const now = performance.now(), lines = [text, ...then], two = other !== null && this.all.get(other)?.pos ? [id, other] : [id];
    let at = now;
    const story = { mine, lines: lines.map((line) => { const due = at; at += reading(line); return { line, due }; }), two, k: 0 };
    story.until = at + (stays ?? 5000);
    for (const q of two) { this.labels.remove('p' + q); const one = this.all.get(q); one.story = story; one.speaks = stays === null ? story.until : now + stays; }
    if (mine) { this.mine = story; if (stays === null) for (const q of two) this.all.get(q).said = now; } // one is not offered to speak to them again at once
    this.tell(story, now);
  }

  // Whether somebody is speaking to this player, or has just finished.
  talking(now) { return !!this.mine && now < this.all.get(this.mine.two[0])?.speaks; }
  // Where they are, when they sit: the player's own back would hide them.
  talkingLow(now) { const p = this.talking(now) && this.all.get(this.mine.two[0]); return p?.pos && heights(p.act) !== UPRIGHT ? p.pos : null; }

  // Nobody says anything any more.
  silence() { this.mine = null; for (const p of this.all.values()) if (p.story) this.hush(p.id); }

  // Shows what it is time to read.
  tell(story, now) {
    const k = story.k, all = story.two.map((id) => this.all.get(id)), [p, q] = all;
    while (story.lines[story.k]?.due <= now) story.k++;
    if (k === story.k) return;
    const text = story.lines.slice(0, story.k).map((l) => (q ? '– ' : '') + l.line).join('\n'), names = all.map((one) => one.name.split(',')[0]).join(' et ');
    const over = (v) => all.some((one) => one.shown && one.seen) && all.every((one) => one.pos) // above the one who speaks, or between the two
      && !!v.set(0, 0, 0).addScaledVector(V.set(p.pos[0], p.pos[2] + heights(p.act).over, -p.pos[1]), q ? 0.5 : 1).addScaledVector(q ? V.set(q.pos[0], q.pos[2] + heights(q.act).over, -q.pos[1]) : V.set(0, 0, 0), q ? 0.5 : 1);
    this.labels.set('p' + p.id, q ? 'speech two' : 'speech', q ? names : p.name, text, over, Math.max(story.until, p.speaks), q ? '' : p.role);
  }

  // They no longer wait for an answer: their question goes away.
  hush(id) { const p = this.all.get(id); if (!p) return; if (this.mine && p.story === this.mine) this.mine = null; this.labels.remove('p' + id); p.story = null; p.speaks = 0; }

  // Whether they have something left to say; and the next line of it at once, for those who read faster.
  tells(p) { return !!p.story && p.story.k < p.story.lines.length; }
  hurry(p, now = performance.now()) {
    const { lines, k } = p.story, early = lines[k].due - now;
    for (const l of lines.slice(k)) l.due -= early;
    lines[k].due = now; // as rounded, it may be just after
    p.story.until -= early;
    for (const q of p.story.two) this.all.get(q).speaks = p.story.until;
    this.tell(p.story, now);
  }

  // Who has something to say that this player does not know: a sign over their head, until one has spoken to them.
  haveNews(list) { for (const p of this.all.values()) p.fresh = list.includes(p.id); }

  // Who has this number, once there is something to draw them with.
  known(id) { const p = this.all.get(id); return p && (p.body || personReady(p.model, true)) ? p : null; }

  // Whom a player at origin, looking towards yaw, would speak to. beside: even somebody who sits at their side. only: nobody but the one of this number.
  nearest(origin, yaw, time, { beside = false, only = null } = {}) {
    let best = null, least = Infinity;
    const x = Math.cos(yaw * DEG), y = Math.sin(yaw * DEG);
    for (const p of this.all.values()) {
      if (!p.pos || !p.body || (only !== null && p.id !== only) || ACTS[p.act] === 'run' || Math.abs(p.pos[2] + 36 - origin[2]) > 60) continue;
      const dx = p.pos[0] - origin[0], dy = p.pos[1] - origin[1], d = Math.hypot(dx, dy);
      const ahead = (x * dx + y * dy) / (d || 1);
      if (d >= TALK_REACH || (ahead < (beside && ACTS[p.act] === 'sit' ? -0.35 : 0.35) && d > 45)) continue;
      if (performance.now() < p.rest) continue; // one has just left them: talk.js
      // Favour a speaker we're facing over someone brushing past us in a group, and who came for us over somebody else's guide.
      const tells = this.tells(p);
      if (!tells && p.id !== this.expected && performance.now() - p.said < SAID) continue; // but whoever shows one around
      if (tells && p.story === this.mine && (!this.world || hears(this.world, origin, p))) return p; // they have not finished: nobody else is offered
      const score = d + (1 - ahead) * 60 - (ahead <= 0.8 ? 0 : p.id === this.expected ? 60 : tells ? 35 : 0);
      if (score < least && (!this.world || hears(this.world, origin, p))) { least = score; best = p; }
    }
    return best;
  }

  // time: of the server, as the players are drawn. mirror: the WorldRenderer, when its mirror is on show.
  // me: where the player is; the camera is a few steps behind them
  update(time, dt, camera, world, mirror, me) {
    this.world = world;
    const t = time - LATE, eye = [camera.position.x, -camera.position.z, camera.position.y];
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const near = [], cut = t - this.latest > 250; // without news of anybody, nobody walks on the spot
    this.room.picture(dt);
    this.arrival = this.building ? Math.max(0, this.arrival - dt) : 0;
    for (const p of this.all.values()) {
      const { news } = p, last = news.at(-1);
      if (!last || this.latest - last.time > GONE) { p.pos = null; this.hide(p); continue; }
      if (p.story && p.id === p.story.two[0]) this.tell(p.story, performance.now());
      let i = news.length - 1;
      while (i > 0 && news[i - 1].time > t) i--;
      const b = news[i], a = news[Math.max(0, i - 1)], f = b.time > a.time ? Math.max(0, Math.min(1, (t - a.time) / (b.time - a.time))) : 1;
      p.pos = [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f];
      p.act = cut && /walk|run/.test(ACTS[b.act]) ? ACTS.indexOf('idle') : b.act; p.speed = a.speed + (b.speed - a.speed) * f; p.want = b.yaw;
      if (p.plays) { p.act = ACTS.indexOf(p.plays); if (me) p.want = Math.atan2(me[1] - p.pos[1], me[0] - p.pos[0]) / DEG; } // face to face
      p.d = Math.hypot(p.pos[0] - eye[0], p.pos[1] - eye[1], p.pos[2] - eye[2]);
      if (p.d < this.far && !this.skip?.(p.pos)) near.push(p); else this.hide(p);
    }
    near.sort((a, b) => a.d - b.d);
    const sitters = near.map((p) => this.sitter(p)).filter(Boolean);
    this.frame++;
    this.behind = [];
    let built = false, drawn = 0, laid = 0;
    const guest = this.all.get(this.expected), open = peopleReady(), floor = groundOf(world);
    if (guest && !guest.body) { personReady(guest.model, true); this.first.add(guest.model); } // the first one to ask for
    const worn = new Map(); // how many of those in sight have each body
    for (const p of near) if (p.shown && p.body) worn.set(p.body.wears, (worn.get(p.body.wears) ?? 0) + 1);
    for (const p of near) {
      this.sphere.center.set(p.pos[0], p.pos[2] + 36, -p.pos[1]);
      // behind a wall? looked at now and then
      p.wait -= dt;
      if (p.wait < 0) {
        p.wait = 0.2 + Math.random() * 0.15;
        const to = (h, s) => world.traceLine(eye, [p.pos[0] + s * (p.pos[1] - eye[1]) / p.d * 14, p.pos[1] - s * (p.pos[0] - eye[0]) / p.d * 14, p.pos[2] + h]).fraction > 0.995;
        p.seen = p.d < 160 || to(62, 0) || to(40, 1) || to(40, -1);
      }
      const behind = !!mirror?.inMirror(this.sphere.getBoundingBox(this.box)), inView = p.seen && this.frustum.intersectsSphere(this.sphere);
      if (this.arrival && !p.body && !this.first.has(p.model)) {
        if (!(inView || behind) || this.first.size >= this.room.least) { p.ready = false; this.hide(p); continue; }
        this.first.add(p.model);
      }
      // asks for their body and their clothes before they come into view. There is no hurry for those the phone cannot draw yet
      const soon = inView && drawn < this.room.now;
      if (open && (soon || behind)) p.waited = (p.waited ?? 0) + dt;
      const patient = !(p.waited >= (p === guest ? EXPECTED : PATIENT));
      const body = !p.body && (p.seen || behind) && personReady(p.model, patient, soon || behind, p.number, p === guest ? null : worn);
      p.ready = p.body ? p.body.wears : (!p.costume || costumeReady(p.costume)) && body;
      if (p.body?.standIn) personReady(p.model, false, soon);
      if (!inView && !behind) {
        this.hide(p);
        if (p.body?.standIn && dressed(p.model)) this.undress(p); // themselves, by the time one looks back
        continue;
      }
      // full: those one already sees stay, nobody vanishes under one's eyes, even when the pictures have become slow. The others wait
      if (drawn >= (p.shown ? this.room.most + SPARE : this.room.now)) { this.hide(p); continue; }
      const rank = drawn++;
      if (p.fresh && p.d < SIGN && !(p.speaks > performance.now())) this.labels.set('n' + p.id, 'sign', '', '…', (v) => p.fresh && p.shown && p.seen && p.d < SIGN && !p.plays && !!v.set(p.pos[0], p.pos[2] + 78, -p.pos[1]));
      if (p.body?.standIn && !built && dressed(p.model) && (!p.shown || p.plays || p.d > this.lighter.at(-1))) this.undress(p); // never under one's eyes
      if (!p.body) {
        if (built || !p.ready) continue; // one at a time: a new body takes a few ms
        built = true;
        this.embody(p);
      }
      p.shown = p.body.root.visible = inView;
      if (!inView) this.behind.push(p.body.root);
      let turn = ((p.want - p.yaw) % 360 + 540) % 360 - 180;
      p.yaw += turn * (1 - Math.exp(-dt * 7));
      const { sits, wasSitting: was } = p, ground = sits instanceof Lounger, ease = 1 - Math.exp(-dt * 5), now = performance.now() / 1000;
      // one does not get up from the ground as from a chair
      if (was instanceof Lounger && !ground) p.rising = { by: was.rises(), since: now };
      const rising = !sits && p.rising && now < p.rising.since + RISE ? p.rising : null;
      let step = null, left = rising ? now - rising.since : 0;
      if (rising) for (const [clip, lasts] of rising.by) { if (left < lasts) { step = [clip, lasts]; break; } left -= lasts; }
      // on a chair, a little further ahead or turned, to be at the table
      p.slide = (p.slide ?? 0) + ((sits?.seat.shift ?? 0) - (p.slide ?? 0)) * ease;
      p.turn = (p.turn ?? 0) + ((sits?.seat.turn ?? 0) - (p.turn ?? 0)) * ease;
      p.settled = (p.settled ?? 0) + ((sits || step ? 1 : 0) - (p.settled ?? 0)) * ease;
      p.body.settle(p.settled);
      const face = (p.yaw + p.turn) * DEG;
      // a chair is no step
      p.drop = p.d > TREAD || sits && !ground || ACTS[p.act] === 'sit' ? 0 : footing(p.drop, floor, p.pos, dt);
      const feet = [p.pos[0], p.pos[1], p.pos[2] + p.drop];
      p.body.root.position.set(feet[0] + Math.cos(face) * p.slide, feet[2] + (p.lift ?? 0), -(feet[1] + Math.sin(face) * p.slide));
      p.body.root.rotation.y = face - Math.PI / 2;
      if (p.d > SHADE) liftShadow(p.body.shade); else if (laid < 2 && layShadow(p.body.shade, world, feet, 3)) laid++;
      if (step) p.body.do(step[0], 0, step[1]);
      else if (sits) p.body.do(ground ? sits.pose(now, sitters, ACTS[p.act] === 'tells') : sits.pose(now, sitters, (name) => p.body.lasts(name)), 0, was || ground ? 0.9 : 0.3);
      else p.body.do(ACTS[p.act], p.speed, rising ? 0.7 : 0.3);
      p.wasSitting = sits;
      // from a chair, one only turns the head to whom one speaks to
      const [dx, dy] = me ? [me[0] - p.pos[0], me[1] - p.pos[1]] : [Infinity, 0];
      const spoken = sits && p.speaks > performance.now() && Math.hypot(dx, dy) < TALK_REACH * 1.5;
      if (spoken || p.body.gaze) p.body.look(spoken ? (((Math.atan2(dy, dx) - face) / DEG % 360 + 540) % 360 - 180) * DEG : null, dt);
      let level = levelAt(p.d, p.level ?? -1, this.phone);
      if (this.phone) WHOLE.forEach((most, i) => { if (rank >= most + (p.level >= 0 && p.level <= i ? 1 : 0)) level = Math.max(level, i + 1); });
      if (rank >= this.room.most) level = this.lighter.length;
      if (level !== p.level) p.body.detail(p.level = level);
      p.late = (p.late || 0) + dt;
      const every = rank >= this.room.now ? 4 : [1, 1, 2, 4][level];
      if (!p.body.posed || (this.frame + p.id) % every === 0) { // at once the first time, or one saw them with their arms out
        p.body.update(p.late); p.late = 0; p.body.posed = true;
        const low = ground || !!rising, joints = low ? p.body.joints(JOINTS) : null;
        if (low || p.low) poseShadow(p.body.shade, joints, world, feet);
        p.low = low;
        p.lift = low ? Math.max(0, UNDER - Math.min(...joints.map((j) => j[1]))) : 0; // between two poses, the feet would go through the ground
      }
    }
    // the nearest of those behind the player, one at a time too: on turning round, they are there at once
    const next = !built && near.slice(0, this.room.now).find((p) => !p.body && p.ready && p.seen);
    if (next) { this.embody(next); this.hide(next); }
  }

  embody(p) {
    p.body = new Person(p.model, p.number, p.copy, p.ready);
    p.level = -1; // not chosen yet
    if (p.costume) costume(p.body, p.costume);
    if (p.ball) p.body.carry(this.ball());
    else if (p.item) p.body.carry(accessory(p.item), p.item);
    p.yaw = p.want;
    this.scene.add(p.body.root);
  }

  // What they do on their chair or on the ground, if they sit: see seated.js.
  sitter(p) {
    const moved = p.sits ? Math.hypot(p.sits.pos[0] - p.pos[0], p.sits.pos[1] - p.pos[1]) : 0;
    if (heights(p.act) === LOW.ground) { if (!(p.sits instanceof Lounger) || moved > 20) p.sits = new Lounger(p.id, p.pos, !!p.body?.posed && !p.sits); }
    else if (ACTS[p.act] !== 'sit' || !this.tables) p.sits = null;
    else if (!(p.sits instanceof Sitter) || moved > 3) p.sits = new Sitter(p.id, p.pos, p.want, this.tables);
    return p.sits;
  }

  hide(p) { p.shown = false; if (p.body) p.body.root.visible = false; }
  undress(p) { this.scene.remove(p.body.root); p.body = null; p.ready = p.model; }
}
