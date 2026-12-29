// Collision against the convex brushes of the map, with the tolerances of the Quake / GoldSrc engine,
// plus axis-aligned boxes for players.

import { CONTENTS } from './mapdata.js';
import { PLAYER_MINS, PLAYER_MAXS, RULES } from './constants.js';

export const DIST_EPSILON = 0.03125;

export function newTrace(end) {
  return {
    fraction: 1, allsolid: true, startsolid: false, inopen: false, inwater: false,
    endpos: [end[0], end[1], end[2]], normal: [0, 0, 0], dist: 0, ent: -1, contents: CONTENTS.EMPTY,
  };
}

const LEAF = 4; // brushes per leaf of the tree

// The convex brushes of one model, in a bounding volume tree. Moving a player box through a brush is moving
// a point through the brush grown by the box: each plane is pushed out by the box's extent along its normal.
class BrushSet {
  constructor(map, first, count) {
    this.planes = map.planes;
    this.brushes = map.brushes;
    this.bounds = map.brushBounds;
    this.items = Array.from({ length: count }, (_, i) => first + i);
    this.nodes = []; // { box: [mins, maxs], left, right } or { box, items }
    this.root = count ? this.build(this.items) : null;
  }

  build(items) {
    const B = this.bounds;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const i of items) for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], B[i * 6 + k]); box[k + 3] = Math.max(box[k + 3], B[i * 6 + k + 3]); }
    if (items.length <= LEAF) return { box, items, left: null, right: null };
    const size = [box[3] - box[0], box[4] - box[1], box[5] - box[2]];
    const ax = size.indexOf(Math.max(...size));
    const sorted = [...items].sort((p, q) => B[p * 6 + ax] + B[p * 6 + ax + 3] - B[q * 6 + ax] - B[q * 6 + ax + 3] || p - q);
    const h = sorted.length >> 1;
    return { box, items: null, left: this.build(sorted.slice(0, h)), right: this.build(sorted.slice(h)) };
  }

  // Sweeps a box of half-size ext (null: a point) and returns the first hit.
  trace(start, end, ext) {
    const tr = newTrace(end);
    tr.allsolid = false;
    if (this.root) this.visit(this.root, start, end, ext, tr);
    if (tr.startsolid) tr.fraction = 0;
    // For rays, compare the actual intersections before backing off. Applying
    // the tolerance per plane can select a hidden edge where two brushes meet.
    if (!ext && tr.fraction > 0 && tr.fraction < 1) {
      const n = tr.normal;
      const approach = n[0] * (start[0] - end[0]) + n[1] * (start[1] - end[1]) + n[2] * (start[2] - end[2]);
      tr.fraction = Math.max(0, tr.fraction - DIST_EPSILON / approach);
    }
    if (tr.fraction < 1) for (let k = 0; k < 3; k++) tr.endpos[k] = start[k] + tr.fraction * (end[k] - start[k]);
    return tr;
  }

  visit(node, start, end, ext, tr) {
    const b = node.box;
    let lo = 0, hi = tr.fraction;
    for (let k = 0; k < 3; k++) {
      const e = (ext ? ext[k] : 0) + 1, d = end[k] - start[k];
      const p = b[k] - e - start[k], q = b[k + 3] + e - start[k];
      if (Math.abs(d) < 1e-9) { if (p > 0 || q < 0) return; continue; }
      const f0 = p / d, f1 = q / d;
      lo = Math.max(lo, Math.min(f0, f1)); hi = Math.min(hi, Math.max(f0, f1));
      if (lo > hi) return;
    }
    if (node.items) { for (const i of node.items) this.clip(i, start, end, ext, tr); return; }
    this.visit(node.left, start, end, ext, tr);
    this.visit(node.right, start, end, ext, tr);
  }

  clip(i, start, end, ext, tr) {
    const B = this.brushes, P = this.planes;
    const first = B[i * 4], contents = B[i * 4 + 3];
    if (contents === CONTENTS.CLIP && !ext) return;
    const n = ext ? B[i * 4 + 1] : B[i * 4 + 2];
    const epsilon = ext ? DIST_EPSILON : 0;
    // Not -1: a slow move that starts within the tolerance of a side enters it far below 0, and must still be stopped.
    let enter = -Infinity, leave = 1, startOut = false, endOut = false, hit = -1;
    for (let j = 0; j < n; j++) {
      const o = (first + j) * 4, nx = P[o], ny = P[o + 1], nz = P[o + 2];
      const d = ext ? P[o + 3] + Math.abs(nx) * ext[0] + Math.abs(ny) * ext[1] + Math.abs(nz) * ext[2] : P[o + 3];
      const d1 = nx * start[0] + ny * start[1] + nz * start[2] - d;
      const d2 = nx * end[0] + ny * end[1] + nz * end[2] - d;
      if (d1 >= 0) startOut = true;
      if (d2 >= 0) endOut = true;
      if (d1 >= 0 && d2 >= 0) return; // stays outside this side
      if (d1 < 0 && d2 < 0) continue;
      if (d1 > d2) {
        const f = (d1 - epsilon) / (d1 - d2);
        if (f > enter) { enter = f; hit = o; }
      } else leave = Math.min(leave, (d1 + epsilon) / (d1 - d2));
    }
    if (!startOut) {
      tr.startsolid = true;
      if (!endOut) tr.allsolid = true;
      tr.contents = contents;
      return;
    }
    if (hit < 0 || enter >= leave) return;
    if (enter < 0) enter = 0;
    if (enter >= tr.fraction) return;
    tr.fraction = enter;
    tr.normal[0] = P[hit]; tr.normal[1] = P[hit + 1]; tr.normal[2] = P[hit + 2];
    tr.dist = P[hit + 3];
    tr.contents = contents;
  }

  // Contents at a point, or of the brush touched by a box centred there.
  contents(p, ext) {
    const at = (node) => {
      const b = node.box;
      for (let k = 0; k < 3; k++) { const e = ext ? ext[k] : 0; if (p[k] < b[k] - e || p[k] > b[k + 3] + e) return CONTENTS.EMPTY; }
      if (!node.items) { const c = at(node.left); return c !== CONTENTS.EMPTY ? c : at(node.right); }
      for (const i of node.items) {
        const first = this.brushes[i * 4], c = this.brushes[i * 4 + 3], n = this.brushes[i * 4 + (ext ? 1 : 2)], P = this.planes;
        if (c === CONTENTS.CLIP && !ext) continue;
        let inside = true;
        for (let j = 0; j < n && inside; j++) {
          const o = (first + j) * 4;
          const d = ext ? P[o + 3] + Math.abs(P[o]) * ext[0] + Math.abs(P[o + 1]) * ext[1] + Math.abs(P[o + 2]) * ext[2] : P[o + 3];
          inside = P[o] * p[0] + P[o + 1] * p[1] + P[o + 2] * p[2] < d;
        }
        if (inside) return c;
      }
      return CONTENTS.EMPTY;
    };
    return this.root ? at(this.root) : CONTENTS.EMPTY;
  }
}

// Swept point vs. axis-aligned box (box already expanded by the mover's extents).
// Mirrors hull semantics: DIST_EPSILON back-off, startsolid/allsolid flags.
export function traceAABB(start, end, bmin, bmax) {
  let enterFrac = -1, leaveFrac = 1;
  let startOut = false, endOut = false;
  let hitAxis = -1, hitSign = 0;
  for (let i = 0; i < 3; i++) {
    for (let s = 0; s < 2; s++) {
      // plane normal +e_i at bmax (s=0) or -e_i at bmin (s=1); d = signed distance outside the box
      const d1 = s === 0 ? start[i] - bmax[i] : bmin[i] - start[i];
      const d2 = s === 0 ? end[i] - bmax[i] : bmin[i] - end[i];
      if (d1 > 0) startOut = true;
      if (d2 > 0) endOut = true;
      if (d1 > 0 && d2 >= d1) return null; // completely outside, never enters
      if (d1 <= 0 && d2 <= 0) continue;
      if (d1 > d2) {
        const f = (d1 - DIST_EPSILON) / (d1 - d2);
        if (f > enterFrac) { enterFrac = f; hitAxis = i; hitSign = s === 0 ? 1 : -1; }
      } else {
        const f = (d1 + DIST_EPSILON) / (d1 - d2);
        if (f < leaveFrac) leaveFrac = f;
      }
    }
  }
  const tr = newTrace(end);
  tr.allsolid = false;
  if (!startOut) {
    tr.startsolid = true;
    if (!endOut) tr.allsolid = true;
    tr.fraction = 0;
    return tr;
  }
  if (enterFrac < leaveFrac && enterFrac > -1) {
    if (enterFrac < 0) enterFrac = 0;
    tr.fraction = enterFrac;
    tr.normal[hitAxis] = hitSign;
    for (let k = 0; k < 3; k++) tr.endpos[k] = start[k] + enterFrac * (end[k] - start[k]);
    return tr;
  }
  return null;
}

const SOLID_CLASSES = new Set(['func_wall', 'func_breakable', 'func_wall_toggle', 'func_door', 'func_door_rotating', 'func_pushable']);
const DEFAULT_OPAQUE = new Set(['func_wall', 'func_breakable', 'func_wall_toggle', 'func_door', 'func_door_rotating', 'func_pushable', 'func_illusionary']);

function vec3(str, def = [0, 0, 0]) {
  if (!str) return def;
  const p = str.trim().split(/\s+/).map(Number);
  return p.length === 3 && p.every(Number.isFinite) ? p : def;
}

export class World {
  constructor(map) {
    this.map = map;
    this.sets = map.models.map((m) => new BrushSet(map, m.firstbrush, m.numbrushes));
    this.worldspawn = map.entities.find((e) => e.classname === 'worldspawn') || {};
    this.spawns = { 1: [], 2: [] };
    this.brushEnts = [];
    this.bombTargets = [];
    this.ladders = [];
    this.buyZones = [];

    for (const e of map.entities) {
      if (e.classname === 'info_player_start') this.spawns[2].push({ origin: vec3(e.origin), yaw: vec3(e.angles)[1] });
      else if (e.classname === 'info_player_deathmatch') this.spawns[1].push({ origin: vec3(e.origin), yaw: vec3(e.angles)[1] });
      if (!e.model || e.model[0] !== '*') continue;
      const mi = parseInt(e.model.slice(1), 10);
      const m = map.models[mi];
      if (!m) continue;
      const origin = vec3(e.origin);
      const ent = {
        index: this.brushEnts.length,
        classname: e.classname,
        model: mi,
        origin,
        mins: [m.mins[0] + origin[0], m.mins[1] + origin[1], m.mins[2] + origin[2]],
        maxs: [m.maxs[0] + origin[0], m.maxs[1] + origin[1], m.maxs[2] + origin[2]],
        rendermode: parseInt(e.rendermode || '0', 10) || 0,
        renderamt: e.renderamt !== undefined ? parseInt(e.renderamt, 10) : 255,
        health: parseFloat(e.health || '0') || 0,
        solid: SOLID_CLASSES.has(e.classname),
        visible: DEFAULT_OPAQUE.has(e.classname),
        breakable: e.classname === 'func_breakable',
        broken: false,
        keys: e,
      };
      if (e.pivot) { // the leaf of a swing door, drawn shut in the map and left open here: see doors.js
        ent.pivot = e.pivot.trim().split(/\s+/).map(Number);
        ent.shut = { mins: ent.mins, maxs: ent.maxs };
        this.turn(ent, Number(e.distance));
      }
      // Breakables with health 0 are unbreakable in GoldSrc.
      if (ent.breakable && ent.health <= 0) ent.breakable = false;
      if (e.spawnflags && (parseInt(e.spawnflags, 10) & 1) && e.classname === 'func_breakable') ent.breakable = false; // "only trigger"
      this.brushEnts.push(ent);
      if (e.classname === 'func_bomb_target') this.bombTargets.push(ent);
      if (e.classname === 'func_ladder') this.ladders.push(ent);
      if (e.classname === 'func_buyzone') this.buyZones.push(ent);
    }
    this.solidEnts = this.brushEnts.filter((b) => b.solid);
  }

  pointContents(p) { return this.sets[0].contents(p, null); }

  // Does the player's box at p (usehull null: the point itself) touch this brush entity?
  touches(ent, p, usehull) {
    const o = ent.origin;
    return this.sets[ent.model].contents([p[0] - o[0], p[1] - o[1], p[2] - o[2]], usehull === null ? null : PLAYER_MAXS[usehull]) !== CONTENTS.EMPTY;
  }

  // Turns the leaf of a door around its hinge, by an angle in degrees from where the map draws it.
  // It lets players through while it moves, and is solid at both ends of its course, multiples of a right angle.
  turn(ent, angle) {
    const a = (angle * Math.PI) / 180, [px, py] = ent.pivot, { mins, maxs } = ent.shut;
    ent.angle = angle;
    ent.moving = angle % 90 !== 0;
    ent.cos = ent.moving ? Math.cos(a) : Math.round(Math.cos(a));
    ent.sin = ent.moving ? Math.sin(a) : Math.round(Math.sin(a));
    const xs = [], ys = [];
    for (const x of [mins[0] - px, maxs[0] - px]) for (const y of [mins[1] - py, maxs[1] - py]) { xs.push(px + x * ent.cos - y * ent.sin); ys.push(py + x * ent.sin + y * ent.cos); }
    ent.mins = [Math.min(...xs), Math.min(...ys), mins[2]];
    ent.maxs = [Math.max(...xs), Math.max(...ys), maxs[2]];
  }

  // The leaf stays where it is: the trace turns the other way.
  traceTurned(ent, start, end, ext) {
    const [px, py] = ent.pivot, { cos, sin } = ent;
    const back = ([x, y, z]) => [px + (x - px) * cos + (y - py) * sin, py - (x - px) * sin + (y - py) * cos, z];
    const tr = this.sets[ent.model].trace(back(start), back(end), ext && (cos === 0 ? [ext[1], ext[0], ext[2]] : ext));
    const [nx, ny] = tr.normal;
    tr.normal[0] = nx * cos - ny * sin; tr.normal[1] = nx * sin + ny * cos;
    for (let k = 0; k < 3; k++) tr.endpos[k] = start[k] + tr.fraction * (end[k] - start[k]);
    return tr;
  }

  traceEnt(ent, start, end, ext) {
    if (ent.angle) return this.traceTurned(ent, start, end, ext);
    const o = ent.origin;
    if (o[0] === 0 && o[1] === 0 && o[2] === 0) return this.sets[ent.model].trace(start, end, ext);
    const tr = this.sets[ent.model].trace([start[0] - o[0], start[1] - o[1], start[2] - o[2]], [end[0] - o[0], end[1] - o[1], end[2] - o[2]], ext);
    for (let k = 0; k < 3; k++) tr.endpos[k] += o[k];
    return tr;
  }

  // Player-sized trace (PM_PlayerTrace) against world, solid brush entities and other player boxes.
  // usehull: 0 standing, 1 ducked. boxes: [{id, mins:[...], maxs:[...]}] absolute AABBs of other players.
  playerTrace(start, end, usehull, boxes = null) {
    const ext = PLAYER_MAXS[usehull]; // player boxes are centred on their origin
    let total = this.sets[0].trace(start, end, ext);
    total.ent = 0;
    if (total.fraction === 1 && !total.startsolid) total.ent = -1;
    const pmins = PLAYER_MINS[usehull], pmaxs = PLAYER_MAXS[usehull];
    const lo0 = Math.min(start[0], end[0]) + pmins[0] - 1, hi0 = Math.max(start[0], end[0]) + pmaxs[0] + 1;
    const lo1 = Math.min(start[1], end[1]) + pmins[1] - 1, hi1 = Math.max(start[1], end[1]) + pmaxs[1] + 1;
    const lo2 = Math.min(start[2], end[2]) + pmins[2] - 1, hi2 = Math.max(start[2], end[2]) + pmaxs[2] + 1;
    for (const ent of this.solidEnts) {
      if (ent.broken) continue;
      if (ent.maxs[0] < lo0 || ent.mins[0] > hi0 || ent.maxs[1] < lo1 || ent.mins[1] > hi1 || ent.maxs[2] < lo2 || ent.mins[2] > hi2) continue;
      if (ent.moving) continue;
      const tr = this.traceEnt(ent, start, end, ext);
      if (ent.pivot && tr.startsolid) continue; // the leaf came to rest on somebody: they walk out of it
      if (tr.fraction < total.fraction) { tr.ent = 100000 + ent.index; total = tr; }
    }
    if (boxes) {
      for (const b of boxes) {
        const bmin = [b.mins[0] - pmaxs[0], b.mins[1] - pmaxs[1], b.mins[2] - pmaxs[2]];
        const bmax = [b.maxs[0] - pmins[0], b.maxs[1] - pmins[1], b.maxs[2] - pmins[2]];
        const tr = traceAABB(start, end, bmin, bmax);
        if (!tr) continue;
        // Players already overlapping each other may separate freely (avoids spawn lock-ups).
        if (tr.startsolid) continue;
        if (tr.fraction < total.fraction) { tr.ent = 200000 + b.id; total = tr; }
      }
    }
    return total;
  }

  // Bullet trace against world + solid brush entities.
  // skip: Set of brush entity indices to ignore (glass already broken by this bullet).
  traceLine(start, end, skip = null) {
    let total = this.sets[0].trace(start, end, null);
    total.ent = total.fraction < 1 || total.startsolid ? 0 : -1;
    total.sky = total.fraction < 1 && total.contents === CONTENTS.SKY;
    const lo = [Math.min(start[0], end[0]) - 1, Math.min(start[1], end[1]) - 1, Math.min(start[2], end[2]) - 1];
    const hi = [Math.max(start[0], end[0]) + 1, Math.max(start[1], end[1]) + 1, Math.max(start[2], end[2]) + 1];
    for (const ent of this.solidEnts) {
      if (ent.broken || (skip && skip.has(ent.index))) continue;
      if (ent.maxs[0] < lo[0] || ent.mins[0] > hi[0] || ent.maxs[1] < lo[1] || ent.mins[1] > hi[1] || ent.maxs[2] < lo[2] || ent.mins[2] > hi[2]) continue;
      const tr = this.traceEnt(ent, start, end, null);
      if (tr.startsolid) continue; // started inside this brush: ignore it
      if (tr.fraction < total.fraction) { tr.ent = 100000 + ent.index; tr.sky = false; total = tr; }
    }
    return total;
  }

  // Ladder the player is touching, if any (PM_Ladder).
  ladderAt(origin, usehull) {
    for (const l of this.ladders) {
      if (origin[0] + 32 < l.mins[0] || origin[0] - 32 > l.maxs[0] || origin[1] + 32 < l.mins[1] || origin[1] - 32 > l.maxs[1] || origin[2] + 40 < l.mins[2] || origin[2] - 40 > l.maxs[2]) continue;
      if (this.touches(l, origin, usehull)) return l;
    }
    return null;
  }

  // The map has no func_buyzone: buying is allowed around the team's spawn points.
  inBuyZone(team, o) {
    return this.spawns[team].some((s) => Math.hypot(s.origin[0] - o[0], s.origin[1] - o[1]) < RULES.buyZoneRadius && Math.abs(s.origin[2] - o[2]) < 160);
  }

  inBombTarget(origin) {
    for (const b of this.bombTargets) {
      if (origin[0] < b.mins[0] - 16 || origin[0] > b.maxs[0] + 16 || origin[1] < b.mins[1] - 16 || origin[1] > b.maxs[1] + 16 || origin[2] < b.mins[2] - 36 || origin[2] > b.maxs[2] + 36) continue;
      if (this.touches(b, origin, 0)) return b;
    }
    return null;
  }
}
