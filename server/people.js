// The people of the campus: students, teachers and cooks who walk from one place to another, stop, chat in small groups,
// make way for the players and answer them. They follow the ways of maps/campus.paths.json, so that they need no collision
// test, and they are not obstacles. Positions are on the floor, in game units; everything is decided here, by the server.
import fs from 'node:fs';
import { ACTS, TALK_REACH } from '../shared/campus.js';
import { LINES } from './lines.js';

const PATHS = JSON.parse(fs.readFileSync(new URL('../maps/campus.paths.json', import.meta.url), 'utf8'));
const ACT = Object.fromEntries(ACTS.map((a, i) => [a, i]));
const EVERY = 4, DT = EVERY / 64; // moved 16 times a second
const SEEN = 2600, MOST = 32;     // sent to a player: how far, how many
const DEG = 180 / Math.PI;

const STUDENTS = ['etudiant1', 'eleve1', 'eleve4', 'etudiant2', 'eleve2', 'eleve5', 'etudiante', 'eleve3', 'eleve6', 'eleve7'];
const TEACHERS = ['prof1', 'prof4', 'prof5', 'prof2', 'prof3'];
const YEARS = ['Élève de 1A', 'Élève de 2A', 'Élève de 3A', 'Élève de 1A', 'Élève de 2A', 'Doctorant'];
const COURSES = ['Prof d’automatique', 'Prof de signal', 'Prof d’électronique', 'Prof de physique', 'Prof de maths'];

// Where they like to be. The other places: a little.
const HABITS = {
  student: { 'Cafétéria': 9, 'Restaurant U': 8, 'Hall bleu': 7, 'Grand hall': 6, 'Entrée sud': 6, 'Parvis': 6, 'Cour intérieure': 5, 'Couloir des assos': 5, 'BDE': 4, 'Bibliothèque': 4, 'Résidence A': 3, 'Résidence B': 3, 'Résidence C': 3, 'Résidence I': 2, 'Gymnase': 3, 'Terrain de basket': 3, 'Court de tennis': 2 },
  teacher: { 'Amphi Janet': 4, 'Amphi Mesny': 4, 'Amphi Boucherot': 4, 'Amphi Ferrié': 3, 'Amphi Blondel': 3, 'Cafétéria': 5, 'Grand hall': 5, 'Entrée sud': 4, 'Hall bleu': 4, 'Bibliothèque': 3, 'Parvis': 2 },
  cook: { 'Self du RU': 1 },
};
// Seats of the map taken by somebody who stays there: box, how many, who.
const SEATED = [
  [[1180, -2118, 1991, -1080], 7, 'student'], // Boucherot lecture theatre
  [[-1521, 1344, -576, 3650], 4, 'student'],  // library
  [[-976, -1375, 992, -245], 4, 'student'],   // cafeteria
  [[-2010, 4100, -236, 5262], 4, 'student'],  // Janet lecture theatre
];

// The manager of the halls of residence never leaves his office, and lectures whoever comes in.
const MANAGER = { place: 'CESAL', reach: 260 };

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);
const turn = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

// The way between two places, from the middle of one to the middle of the other.
function route(a, b) {
  if (a === b) return [];
  return a < b ? PATHS.routes[`${a}-${b}`] : PATHS.routes[`${b}-${a}`].toReversed();
}

export class People {
  // say(person, text): somebody speaks
  constructor(entities, say, count = 46) {
    this.say = say;
    this.all = [];
    this.groups = new Map(); // "place spot" -> who is there
    this.time = 0;
    for (const [[x0, y0, x1, y1], n, job] of SEATED) {
      const seats = entities.filter((e) => e.kind === 'seat').map((e) => ({ o: e.origin.split(/\s+/).map(Number), yaw: Number(e.angles?.split(/\s+/)[1] ?? 0) - 90 }))
        .filter(({ o }) => o[0] > x0 && o[0] < x1 && o[1] > y0 && o[1] < y1);
      const k = seats.length / n; // spread over the rows, always the same seats
      const place = PATHS.places.findIndex((p) => p.spots.some((w) => { const q = w.at(-1); return q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1; }));
      for (let i = 0; i < n && seats.length; i++) {
        const { o, yaw } = seats[Math.floor(i * k + ((i * 7) % 3) * k * 0.3)];
        this.add(job, { act: 'sit', seated: true, place, x: o[0], y: o[1], z: o[2], yaw: (yaw + 360) % 360 });
      }
    }
    const office = PATHS.places.findIndex((p) => p.name === MANAGER.place);
    if (office >= 0) { // on the spot furthest from the way in, which the others leave to him
      const { spots } = PATHS.places[office], far = (w) => Math.hypot(w.at(-1)[0] - w[0][0], w.at(-1)[1] - w[0][1]);
      const spot = spots.indexOf(spots.reduce((a, b) => (far(b) > far(a) ? b : a))), [x, y, z] = spots[spot].at(-1), [hx, hy] = spots[spot][0];
      const p = this.add('manager', { place: office, posted: true, x, y, z, yaw: (Math.atan2(hy - y, hx - x) * DEG + 360) % 360 });
      p.rest = p.yaw;
      this.groups.set(`${office} ${spot}`, [p, p, p]);
    }
    for (let i = this.all.length; i < count; i++) {
      const job = i >= count - 2 ? 'cook' : i % 5 === 4 ? 'teacher' : 'student';
      const p = this.add(job, { place: this.choose(job, -1) });
      this.settle(p, this.freeSpot(p.place));
      const [x, y, z] = this.slot(p);
      Object.assign(p, { x, y, z });
      if (i % 2) { this.leave(p); p.s = Math.random() * p.length; this.follow(p, 1); } // half of them on their way
    }
  }

  add(job, more) {
    const id = this.all.length + 1, list = job === 'teacher' ? TEACHERS : STUDENTS, k = this.all.filter((p) => p.job === job).length;
    const p = {
      id, job, model: job === 'cook' ? 'cuisine' : job === 'manager' ? 'cesal' : list[k % list.length], name: job === 'cook' ? 'Cantinière' : job === 'manager' ? 'Monsieur le directeur' : job === 'teacher' ? COURSES[k % COURSES.length] : YEARS[k % YEARS.length],
      act: 'idle', x: 0, y: 0, z: 0, yaw: 0, until: 0, way: null, s: 0, length: 0, pace: between(54, 74), side: between(8, 16),
      push: [0, 0], fear: 0, bumped: -1e9, spoke: -1e9, answer: 0, face: 0, said: [], ...more,
    };
    this.all.push(p);
    return p;
  }

  roster() { return this.all.map((p) => [p.id, p.model, p.name]); }

  // ---- where to go

  choose(job, not) {
    const taste = HABITS[job], w = PATHS.places.map((p, i) => (i === not && job !== 'cook' ? 0 : taste[p.name] ?? (job === 'student' ? 0.7 : 0)));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    return w.findIndex((x) => (r -= x) < 0);
  }

  // A spot of the place, rather one where somebody is alone. Three at most stand together.
  freeSpot(place) {
    const n = PATHS.places[place].spots.length, there = Array.from({ length: n }, (_, i) => this.groups.get(place + ' ' + i)?.length ?? 0);
    const open = there.flatMap((k, i) => (k < 3 ? [i] : [])), alone = open.filter((i) => there[i] === 1 || there[i] === 2);
    return alone.length && Math.random() < 0.6 ? pick(alone) : open.length ? pick(open) : Math.floor(Math.random() * n);
  }

  settle(p, spot) {
    p.key = p.place + ' ' + spot;
    p.spot = spot;
    if (!this.groups.has(p.key)) this.groups.set(p.key, []);
    const here = this.groups.get(p.key), taken = here.map((q) => q.seat);
    p.seat = [0, 1, 2].find((k) => !taken.includes(k)) ?? 0;
    here.push(p);
  }

  unsettle(p) {
    const here = this.groups.get(p.key);
    if (here) here.splice(here.indexOf(p), 1);
    p.key = null;
  }

  // Around the spot, facing its middle.
  slot(p) {
    const [x, y, z] = PATHS.places[p.place].spots[p.spot].at(-1), a = (p.spot * 77 + p.seat * 150) / DEG;
    return [x + Math.cos(a) * 19, y + Math.sin(a) * 19, z, (a * DEG + 180) % 360];
  }

  leave(p) {
    const from = p.place, out = PATHS.places[from].spots[p.spot].toReversed();
    this.unsettle(p);
    p.place = this.choose(p.job, from);
    this.settle(p, this.freeSpot(p.place)); // its place there is kept
    p.way = [...out, ...route(from, p.place), ...PATHS.places[p.place].spots[p.spot]].filter((q, i, w) => !i || q[0] !== w[i - 1][0] || q[1] !== w[i - 1][1]);
    p.at = [0];
    for (let i = 1; i < p.way.length; i++) p.at.push(p.at[i - 1] + Math.hypot(p.way[i][0] - p.way[i - 1][0], p.way[i][1] - p.way[i - 1][1]));
    p.length = p.at.at(-1);
    p.s = 0; p.leg = 0;
    p.act = 'walk';
  }

  // Point of the way after a distance: x, y, floor, free space, and direction.
  on(p, s) {
    s = Math.max(0, Math.min(p.length, s));
    const { way, at } = p;
    let i = Math.min(p.leg, way.length - 2);
    while (i > 0 && at[i] > s) i--;
    while (i < way.length - 2 && at[i + 1] < s) i++;
    p.leg = i;
    const a = way[i], b = way[i + 1], l = at[i + 1] - at[i] || 1, f = (s - at[i]) / l;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f, (b[0] - a[0]) / l, (b[1] - a[1]) / l];
  }

  // Moves towards where the way says one should be: on its right side, and out of the way of a player.
  follow(p, share) {
    const [x, y, , free, dx, dy] = this.on(p, p.s), side = Math.max(0, Math.min(p.side, free - 6));
    const pushed = Math.min(1, Math.max(0, free - 2) / (Math.hypot(...p.push) || 1));
    const wx = x + dy * side + p.push[0] * pushed, wy = y - dx * side + p.push[1] * pushed;
    p.x += (wx - p.x) * share; p.y += (wy - p.y) * share;
    p.z = this.on(p, p.s - (share < 1 ? p.speed / 5 : 0))[2]; // it lags behind by that much
    p.yaw = (Math.atan2(dy, dx) * DEG + 360) % 360;
  }

  // ---- every tick of the room

  step(players, time) {
    this.time = time;
    this.ticks = (this.ticks ?? 0) + 1;
    if (this.ticks % EVERY) return;
    const near = [];
    for (const q of players.values()) if (q.alive) { const { origin: o, velocity: v } = q.sim; near.push({ x: o[0], y: o[1], z: o[2] - 36, vx: v[0], vy: v[1], speed: Math.hypot(v[0], v[1]) }); }
    for (const p of this.all) if (p.posted) this.lecture(p, near, time); else if (!p.seated) this.live(p, near, time);
  }

  // Stands there, turns to the nearest visitor and lets them know what he thinks of them.
  lecture(p, players, time) {
    let who = null, least = MANAGER.reach;
    for (const q of players) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < least && Math.abs(q.z - p.z) < 70) { least = d; who = q; } }
    if (who && time > (p.next ?? 0)) {
      this.speak(p, time - (p.left ?? -1e9) > 20000 ? LINES.welcome : LINES.manager);
      p.next = time + between(8, 12) * 1000;
    }
    if (who) p.left = time; // last time somebody was there
    const yaw = who ? Math.atan2(who.y - p.y, who.x - p.x) * DEG : p.rest;
    p.yaw = (p.yaw + turn(p.yaw, yaw) * 0.25 + 360) % 360;
    p.act = time - p.spoke < 5500 ? (p.said.length % 2 ? 'talk2' : 'talk3') : 'idle';
  }

  live(p, players, time) {
    let ahead = 1, wx = 0, wy = 0;
    for (const q of players) {
      const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
      if (d > 90 || Math.abs(p.z - q.z) > 70) continue;
      const coming = (q.vx * dx + q.vy * dy) / d;
      if (q.speed > 200 && coming > 120 && d < 60) this.bumped(p, time);
      // aside of the player's path when they come, or simply back when they are too close
      const reach = coming > 40 ? 78 : 40;
      if (d < reach) {
        const across = coming > 40 ? (q.vx * dy - q.vy * dx > 0 ? 1 : -1) : 0, k = (reach - d) * (across ? 0.85 : 1);
        wx += across ? (-q.vy / q.speed) * across * k : (dx / d) * k;
        wy += across ? (q.vx / q.speed) * across * k : (dy / d) * k;
      }
      if (p.act === 'walk' && d < 44 && (Math.cos(p.yaw / DEG) * -dx + Math.sin(p.yaw / DEG) * -dy) / d > 0.6) ahead = 0.35;
    }
    const l = Math.hypot(wx, wy), most = 34 / Math.max(34, l);
    p.push[0] += (wx * most - p.push[0]) * 0.3;
    p.push[1] += (wy * most - p.push[1]) * 0.3;

    const answering = time < p.answer;
    if (p.way) {
      const scared = time < p.fear;
      const want = answering ? 0 : scared ? 200 : p.pace * ahead;
      p.speed = (p.speed ?? want) + (want - (p.speed ?? want)) * 0.35;
      p.s += p.speed * DT;
      const { yaw } = p;
      this.follow(p, 1 - Math.exp(-DT * 5));
      p.act = answering ? 'talk' : scared ? 'run' : p.speed > 12 ? 'walk' : 'idle';
      if (answering) p.yaw = p.face; else if (p.speed <= 12) p.yaw = yaw;
      if (p.s >= p.length) { p.way = null; p.until = time + between(14, 48) * 1000; p.next = 0; p.solo = pick(['phone', 'text', 'wait', 'idle', 'text']); }
      return;
    }
    const [x, y, z, yaw] = this.slot(p);
    p.x += (x + p.push[0] * 0.5 - p.x) * 0.25; p.y += (y + p.push[1] * 0.5 - p.y) * 0.25; p.z = z;
    p.yaw = answering ? p.face : yaw;
    if (answering) { p.act = 'talk'; return; }
    const here = this.groups.get(p.key).filter((q) => !q.way);
    if (here.length < 2) p.act = p.solo ?? 'wait';
    else if (here[0] === p && time > (p.next ?? 0)) { // the first to arrive says whose turn it is
      p.next = time + between(4, 9) * 1000;
      const speaker = pick(here);
      for (const q of here) q.act = q === speaker ? pick(['talk', 'talk2', 'talk3']) : Math.random() < 0.2 ? 'laugh' : 'listen';
      if (time - speaker.spoke > 6000 && Math.random() < 0.3 && players.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 330 && Math.abs(q.z - p.z) < 90)) this.speak(speaker, LINES.chatter);
    }
    if (time > p.until) this.leave(p);
  }

  bumped(p, time) {
    if (time - p.bumped < 2500) return;
    const again = time - p.bumped < 15000;
    p.bumped = time;
    this.speak(p, again ? LINES.flee : LINES.bump);
    if (!again) return;
    if (!p.way) this.leave(p);
    p.fear = time + between(5, 8) * 1000;
    p.answer = 0;
  }

  // One of these lines, not one they said lately.
  speak(p, lines) {
    const fresh = lines.filter((x) => !p.said.includes(x)), text = pick(fresh.length ? fresh : lines);
    p.said = [...p.said, text].slice(-6);
    p.spoke = this.time;
    this.say(p, text);
  }

  // A player speaks to them.
  talk(id, player) {
    const p = this.all[id - 1], o = player.sim.origin;
    if (!p || this.time - p.spoke < 700 || this.time < p.fear) return;
    if (Math.hypot(p.x - o[0], p.y - o[1]) > TALK_REACH + 20 || Math.abs(p.z + 36 - o[2]) > 70) return;
    p.answer = this.time + 4200;
    p.face = (Math.atan2(o[1] - p.y, o[0] - p.x) * DEG + 360) % 360;
    if (p.posted) p.next = this.time + 9000;
    const here = p.way || p.posted ? null : LINES.places[PATHS.places[p.place]?.name];
    this.speak(p, here && p.job !== 'cook' && Math.random() < 0.55 ? here : LINES[p.job]);
  }

  // Those around a player, as sent to them: [id, x, y, z, yaw, act, speed].
  around([x, y]) {
    const list = [];
    for (const p of this.all) { const d = Math.hypot(p.x - x, p.y - y); if (d < SEEN) list.push([d, p]); }
    if (list.length > MOST) list.sort((a, b) => a[0] - b[0]).length = MOST;
    return list.map(([, p]) => [p.id, Math.round(p.x), Math.round(p.y), Math.round(p.z * 10) / 10, Math.round(p.yaw), ACT[p.act], p.way ? Math.round(p.speed ?? 0) : 0]);
  }
}
export { PATHS, turn };
