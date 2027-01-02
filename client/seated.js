// How people sit. The server only says who sits where; what they do there is decided here, from what lies on the table in front
// of them: one writes, the next one types, sleeps, or talks to a neighbour. Side by side, two only do the same when they work or
// eat. It changes nothing for anybody else, so two players may see somebody in two different poses.
// The clips: tools/characters/build.mjs, those of the library, and tools/characters/seated.mjs, those it lacks.
import { mulberry32 as rng } from '/shared/sim.js';
import { CATALOG, seedOf, whatIsOn } from './objects/index.js';

const DEG = Math.PI / 180;
const DESK = 9.8;          // units from the hips to the edge of the table, in the clips
const FORWARD = 5, BACK = 2; // units one can slide on a chair to be at that distance
const FAR = 18;            // units from the hips to a table one does not reach
const NEIGHBOUR = 62;      // units

// What to do, and how often. At a table, by what lies there; those of `any` are for all tables.
const AT = {
  laptop: { type: 9 }, paper: { write: 9, read: 2 }, book: { read: 9 }, tray: { eat: 10 },
  any: { lean: 2, think: 2, cheek: 1.6, muse: 1.6, rest: 1.6, wait2: 1.2, back: 1.3, under: 1.3 },
  study: { doze: 0.35 }, // only where one works
};
const AWAY = { sit: 1, lap: 2, loose: 2, knees: 1.6, back: 2, under: 2 }; // no table, or out of reach
const TALK = 3; // to a neighbour, when there is one beside
export const SHARED = new Set(['write', 'type', 'read', 'eat']); // several do it at once, each at their own pace

export const ONCE = new Set(['yawn', 'scratch', 'hair', 'around', 'stretch']); // done once, then back to what one was doing
export const SEATED = [...new Set([...Object.values(AT).flatMap(Object.keys), ...Object.keys(AWAY), 'aside'])];

// On the ground, in the grass. Where several sit in a ring, only one at a time stretches the legs or lies down: there is no room for more.
const GRASS = { ground: 4, round: 3, hands: 2.4, lies: 1 };
const STRETCHED = new Set(['hands', 'lies']); // one gets there from sitting, and sits up again before one stands
const RING = 100; // units
const SQUAT = ['squat', 0.5], SIT_UP = 0.6; // seconds
export const GROUND = [...Object.keys(GRASS), 'tells', SQUAT[0]];

// The tables of a map.
export class Tables {
  constructor(entities) {
    this.all = entities.flatMap((e, i) => {
      const card = e.classname === 'env_prop' && CATALOG[e.kind];
      if (!card?.top) return [];
      const look = e.look || card.looks[0], [x, y, z] = e.origin.split(/\s+/).map(Number), a = (Number((e.angles ?? '').split(/\s+/)[1]) || 0) * DEG, [w, d] = card.top(look);
      return [{ kind: e.kind, look, seed: seedOf(e.kind, i), x, y, z: z + Number(e.height ?? 0), c: Math.cos(a), s: Math.sin(a), w: w / 2, d: d / 2 }];
    });
  }

  // For somebody whose hips are at x, y and who faces yaw. shift: units to slide forward, turn: degrees to turn to their left,
  // on: what lies in front of them, if anything. reach: they have a table under the hands.
  seat([x, y, z], yaw) {
    const fx = Math.cos(yaw * DEG), fy = Math.sin(yaw * DEG);
    let table = null, edge = 30;
    for (const t of this.all) {
      if (Math.abs(t.z - z) > 10 || Math.hypot(t.x - x, t.y - y) > 110) continue;
      const dx = x - t.x, dy = y - t.y, p = [dx * t.c + dy * t.s, dy * t.c - dx * t.s], v = [fx * t.c + fy * t.s, fy * t.c - fx * t.s], half = [t.w, t.d];
      let from = 0, to = edge;
      for (const k of [0, 1]) {
        if (Math.abs(v[k]) < 1e-6) { if (Math.abs(p[k]) > half[k]) to = -1; continue; }
        const [a, b] = [(-half[k] - p[k]) / v[k], (half[k] - p[k]) / v[k]].sort((m, n) => m - n);
        from = Math.max(from, a); to = Math.min(to, b);
      }
      if (from < to) { edge = from; table = t; }
    }
    if (!table) return { shift: 0, turn: 0, on: null, reach: false, study: false };
    let on = null, turn = 0, least = 12, chair = 0;
    for (const [what, u, v] of (table.notes ??= whatIsOn(table.kind, table.look, table.seed))) {
      const dx = table.x + u * table.c - v * table.s - x, dy = table.y + u * table.s + v * table.c - y, ahead = dx * fx + dy * fy, left = dy * fx - dx * fy;
      if (what === 'chair') { if (Math.abs(left) < 6 && ahead > -10 && ahead < 5) chair = ahead; } // it is where its table left it
      else if (ahead > edge && ahead < edge + 17 && Math.abs(left) < least) { least = Math.abs(left); on = what; turn = Math.atan2(left, ahead + 14) / DEG; }
    }
    const reach = edge - chair < FAR;
    return { shift: chair + (reach ? Math.max(-BACK, Math.min(FORWARD, edge - chair - DESK)) : 0), turn: reach ? turn : 0, on: reach ? on : null, reach, study: table.kind === 'lecture' || table.kind === 'reading' };
  }
}

// Chooses among { name: weight }.
function draw(list, r) {
  const all = Object.entries(list);
  let k = r() * all.reduce((sum, [, w]) => sum + w, 0);
  return (all.find(([, w]) => (k -= w) < 0) ?? all[0])[0];
}

// One person on a chair. others: the same, for whoever sits around. now: seconds.
export class Sitter {
  constructor(id, pos, yaw, tables) {
    Object.assign(this, { id, pos: [...pos], yaw, r: rng(id * 7919 + 3), was: null, once: null, sleepy: false });
    this.seat = tables.seat(pos, yaw);
    this.until = -Infinity;
  }

  // Where another one is: 1 to the left, -1 to the right, 0 when not beside.
  beside(o) {
    const dx = o.pos[0] - this.pos[0], dy = o.pos[1] - this.pos[1], d = Math.hypot(dx, dy);
    if (o === this || d > NEIGHBOUR || Math.abs(o.pos[2] - this.pos[2]) > 12) return 0;
    const left = (dy * Math.cos(this.yaw * DEG) - dx * Math.sin(this.yaw * DEG)) / (d || 1);
    return Math.abs(left) < 0.75 ? 0 : Math.sign(left);
  }

  // The clip to play now.
  pose(now, others, lasts) {
    if (now >= this.until) this.change(now, others);
    if (this.once && now >= this.once.at + lasts(this.once.name) - 0.6) this.once = null;
    return this.once && now >= this.once.at ? this.once.name : this.doing;
  }

  change(now, others) {
    const { seat, r } = this, first = this.until === -Infinity;
    const near = others.filter((o) => o !== this && o.doing && Math.hypot(o.pos[0] - this.pos[0], o.pos[1] - this.pos[1]) < NEIGHBOUR * 1.7);
    const list = seat.reach ? { ...AT.any, ...(seat.study && AT.study), ...AT[seat.on] } : { ...AWAY };
    const asked = near.find((o) => o.doing.startsWith('aside') && o.beside(this) === (o.doing.endsWith('~') ? -1 : 1) && this.beside(o)); // somebody speaks to them
    const partner = asked ?? near.filter((o) => this.beside(o) && !o.sleepy)[0];
    if (seat.reach && partner) list.aside = asked ? 40 : TALK;
    if (this.doing) delete list[this.doing.replace('~', '')];
    for (const o of near) { const plain = o.doing.replace('~', ''); if (plain in list && !SHARED.has(plain) && !(asked && plain === 'aside') && Object.keys(list).length > 1) delete list[plain]; }
    const name = draw(list, r);
    const side = name === 'aside' ? this.beside(partner) < 0 : r() < (name === 'write' || name === 'eat' ? 0.12 : 0.5); // one in eight is left-handed
    const wasAsleep = this.sleepy;
    this.sleepy = name === 'doze';
    this.doing = name + (side ? '~' : '');
    const long = (name === 'aside' ? 14 : name === 'doze' ? 45 : 22) + r() * 34;
    this.until = now + (first ? long * r() : long); // not all at once
    const small = wasAsleep ? 'stretch' : !this.sleepy && seat.reach && name !== 'aside' && r() < 0.45 ? draw({ yawn: 1, scratch: 1, hair: 1, around: 1.5, stretch: 0.6 }, r) : null;
    this.once = small && !first ? { name: small, at: wasAsleep ? now : now + 4 + r() * 12 } : null;
  }
}

// One person on the ground, as above. tells: they are speaking. comes: one has just seen them stand there.
export class Lounger {
  seat = { shift: 0, turn: 0 };

  constructor(id, pos, comes = false) {
    Object.assign(this, { id, pos: [...pos], comes, r: rng(id * 6761 + 5), doing: null, until: -Infinity });
    this.left = this.r() < 0.4 ? '~' : '';
  }

  pose(now, others, tells) {
    if (now >= this.until) this.change(now, others);
    if (this.comes && now < (this.since ??= now) + SQUAT[1]) return SQUAT[0];
    if (!tells) return this.doing;
    if (STRETCHED.has(this.doing.replace('~', ''))) this.doing = 'ground' + this.left; // they have sat up to say it, and stay so
    return 'tells' + this.left;
  }

  change(now, others) {
    const list = { ...GRASS }, first = !this.doing, ring = others.filter((o) => o !== this && o.doing && Math.hypot(o.pos[0] - this.pos[0], o.pos[1] - this.pos[1]) < RING).map((o) => o.doing.replace('~', ''));
    if (!first) delete list[this.doing.replace('~', '')];
    if (ring.some((name) => STRETCHED.has(name))) for (const name of STRETCHED) delete list[name];
    if (first && this.comes) for (const name of STRETCHED) delete list[name];
    for (const name of ring) if (name in list) list[name] *= 0.35;
    this.doing = draw(list, this.r) + this.left;
    this.until = now + (25 + this.r() * 50) * (first && !this.comes ? this.r() : 1);
  }

  // How they get up, each [clip, seconds]: whoever lies or leans back sits up first.
  rises() { return [...(STRETCHED.has(this.doing?.replace('~', '')) ? [['ground' + this.left, SIT_UP]] : []), SQUAT]; }
}
