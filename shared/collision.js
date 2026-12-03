// Collision against the BSP clip hulls, ported from the Quake / GoldSrc engine
// (SV_RecursiveHullCheck, SV_HullPointContents) plus axis-aligned boxes for players.

import { CONTENTS } from './bsp.js';
import { PLAYER_MINS, PLAYER_MAXS, BSP_HULL_FOR } from './constants.js';

const DIST_EPSILON = 0.03125;

export function newTrace(end) {
  return {
    fraction: 1, allsolid: true, startsolid: false, inopen: false, inwater: false,
    endpos: [end[0], end[1], end[2]], normal: [0, 0, 0], dist: 0, ent: -1, contents: CONTENTS.EMPTY,
  };
}

// A hull is a view into a clipnode tree. Children < 0 are contents values.
class Hull {
  constructor(planeNormals, planeDists, planeTypes, clipPlane, clipChildren, firstclipnode) {
    this.n = planeNormals; this.d = planeDists; this.t = planeTypes;
    this.cp = clipPlane; this.cc = clipChildren; this.first = firstclipnode;
  }

  pointContents(num, p) {
    const { n, d, t, cp, cc } = this;
    while (num >= 0) {
      const pl = cp[num];
      const type = t[pl];
      const dist = type < 3 ? p[type] - d[pl] : n[pl * 3] * p[0] + n[pl * 3 + 1] * p[1] + n[pl * 3 + 2] * p[2] - d[pl];
      num = dist < 0 ? cc[num * 2 + 1] : cc[num * 2];
    }
    return num;
  }

  // Returns false when the trace was clipped (impact found), true when it passed.
  recursiveCheck(num, p1f, p2f, p1, p2, tr) {
    if (num < 0) {
      if (num !== CONTENTS.SOLID) {
        tr.allsolid = false;
        if (num === CONTENTS.EMPTY) tr.inopen = true;
        else tr.inwater = true;
        tr.contents = num;
      } else tr.startsolid = true;
      return true;
    }
    const { n, d, t, cp, cc } = this;
    const pl = cp[num];
    const type = t[pl];
    let t1, t2;
    if (type < 3) {
      t1 = p1[type] - d[pl];
      t2 = p2[type] - d[pl];
    } else {
      const nx = n[pl * 3], ny = n[pl * 3 + 1], nz = n[pl * 3 + 2];
      t1 = nx * p1[0] + ny * p1[1] + nz * p1[2] - d[pl];
      t2 = nx * p2[0] + ny * p2[1] + nz * p2[2] - d[pl];
    }
    if (t1 >= 0 && t2 >= 0) return this.recursiveCheck(cc[num * 2], p1f, p2f, p1, p2, tr);
    if (t1 < 0 && t2 < 0) return this.recursiveCheck(cc[num * 2 + 1], p1f, p2f, p1, p2, tr);

    let frac = t1 < 0 ? (t1 + DIST_EPSILON) / (t1 - t2) : (t1 - DIST_EPSILON) / (t1 - t2);
    if (frac < 0) frac = 0;
    if (frac > 1) frac = 1;
    let midf = p1f + (p2f - p1f) * frac;
    const mid = [p1[0] + frac * (p2[0] - p1[0]), p1[1] + frac * (p2[1] - p1[1]), p1[2] + frac * (p2[2] - p1[2])];
    const side = t1 < 0 ? 1 : 0;

    if (!this.recursiveCheck(cc[num * 2 + side], p1f, midf, p1, mid, tr)) return false;

    if (this.pointContents(cc[num * 2 + (side ^ 1)], mid) !== CONTENTS.SOLID) {
      return this.recursiveCheck(cc[num * 2 + (side ^ 1)], midf, p2f, mid, p2, tr);
    }

    if (tr.allsolid) return false;

    if (!side) {
      tr.normal[0] = n[pl * 3]; tr.normal[1] = n[pl * 3 + 1]; tr.normal[2] = n[pl * 3 + 2];
      tr.dist = d[pl];
    } else {
      tr.normal[0] = -n[pl * 3]; tr.normal[1] = -n[pl * 3 + 1]; tr.normal[2] = -n[pl * 3 + 2];
      tr.dist = -d[pl];
    }

    while (this.pointContents(this.first, mid) === CONTENTS.SOLID) {
      frac -= 0.1;
      if (frac < 0) {
        tr.fraction = midf;
        tr.endpos[0] = mid[0]; tr.endpos[1] = mid[1]; tr.endpos[2] = mid[2];
        return false;
      }
      midf = p1f + (p2f - p1f) * frac;
      mid[0] = p1[0] + frac * (p2[0] - p1[0]);
      mid[1] = p1[1] + frac * (p2[1] - p1[1]);
      mid[2] = p1[2] + frac * (p2[2] - p1[2]);
    }
    tr.fraction = midf;
    tr.endpos[0] = mid[0]; tr.endpos[1] = mid[1]; tr.endpos[2] = mid[2];
    return false;
  }

  trace(start, end) {
    const tr = newTrace(end);
    this.recursiveCheck(this.first, 0, 1, start, end, tr);
    if (tr.allsolid) tr.startsolid = true;
    if (tr.startsolid) tr.fraction = 0;
    return tr;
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
  constructor(bsp) {
    this.bsp = bsp;
    const { planeNormals, planeDists, planeTypes, clipPlane, clipChildren, nodePlane, nodeChildren, leafContents } = bsp;

    // Hull 0 from the render nodes (Mod_MakeHull0).
    const nNodes = nodePlane.length;
    const c0 = new Int32Array(nNodes * 2);
    for (let i = 0; i < nNodes; i++) {
      for (let j = 0; j < 2; j++) {
        const c = nodeChildren[i * 2 + j];
        c0[i * 2 + j] = c >= 0 ? c : leafContents[-1 - c];
      }
    }
    this.hull0Tree = { clipPlane: nodePlane, clipChildren: c0 };
    this.clipTree = { clipPlane, clipChildren };
    this._hullCache = new Map();

    this.worldspawn = bsp.entities.find((e) => e.classname === 'worldspawn') || {};
    this.spawns = { 1: [], 2: [] };
    this.brushEnts = [];
    this.bombTargets = [];
    this.ladders = [];
    this.buyZones = [];

    for (const e of bsp.entities) {
      if (e.classname === 'info_player_start') this.spawns[2].push({ origin: vec3(e.origin), yaw: vec3(e.angles)[1] });
      else if (e.classname === 'info_player_deathmatch') this.spawns[1].push({ origin: vec3(e.origin), yaw: vec3(e.angles)[1] });
      if (!e.model || e.model[0] !== '*') continue;
      const mi = parseInt(e.model.slice(1), 10);
      const m = bsp.models[mi];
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

  hull(modelIndex, hullIndex) {
    const key = modelIndex * 4 + hullIndex;
    let h = this._hullCache.get(key);
    if (!h) {
      const m = this.bsp.models[modelIndex];
      const tree = hullIndex === 0 ? this.hull0Tree : this.clipTree;
      h = new Hull(this.bsp.planeNormals, this.bsp.planeDists, this.bsp.planeTypes, tree.clipPlane, tree.clipChildren, m.headnode[hullIndex]);
      this._hullCache.set(key, h);
    }
    return h;
  }

  pointContents(p) {
    const h = this.hull(0, 0);
    return h.pointContents(h.first, p);
  }

  // Contents of point p in a brush model's hull (used for ladders / bomb sites).
  entPointContents(ent, p, hullIndex) {
    const h = this.hull(ent.model, hullIndex);
    const lp = [p[0] - ent.origin[0], p[1] - ent.origin[1], p[2] - ent.origin[2]];
    return h.pointContents(h.first, lp);
  }

  traceEnt(ent, start, end, hullIndex) {
    const h = this.hull(ent.model, hullIndex);
    const o = ent.origin;
    if (o[0] === 0 && o[1] === 0 && o[2] === 0) return h.trace(start, end);
    const tr = h.trace([start[0] - o[0], start[1] - o[1], start[2] - o[2]], [end[0] - o[0], end[1] - o[1], end[2] - o[2]]);
    if (tr.fraction !== 1) for (let k = 0; k < 3; k++) tr.endpos[k] += o[k];
    else for (let k = 0; k < 3; k++) tr.endpos[k] = end[k];
    return tr;
  }

  // Player-sized trace (PM_PlayerTrace) against world, solid brush entities and other player boxes.
  // usehull: 0 standing, 1 ducked. boxes: [{id, mins:[...], maxs:[...]}] absolute AABBs of other players.
  playerTrace(start, end, usehull, boxes = null) {
    const hullIndex = BSP_HULL_FOR[usehull];
    let total = this.hull(0, hullIndex).trace(start, end);
    total.ent = 0;
    if (total.fraction === 1 && !total.startsolid) total.ent = -1;
    const pmins = PLAYER_MINS[usehull], pmaxs = PLAYER_MAXS[usehull];
    const lo0 = Math.min(start[0], end[0]) + pmins[0] - 1, hi0 = Math.max(start[0], end[0]) + pmaxs[0] + 1;
    const lo1 = Math.min(start[1], end[1]) + pmins[1] - 1, hi1 = Math.max(start[1], end[1]) + pmaxs[1] + 1;
    const lo2 = Math.min(start[2], end[2]) + pmins[2] - 1, hi2 = Math.max(start[2], end[2]) + pmaxs[2] + 1;
    for (const ent of this.solidEnts) {
      if (ent.broken) continue;
      if (ent.maxs[0] < lo0 || ent.mins[0] > hi0 || ent.maxs[1] < lo1 || ent.mins[1] > hi1 || ent.maxs[2] < lo2 || ent.mins[2] > hi2) continue;
      const tr = this.traceEnt(ent, start, end, hullIndex);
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

  // Bullet trace (hull 0) against world + solid brush entities.
  // skip: Set of brush entity indices to ignore (glass already broken by this bullet).
  traceLine(start, end, skip = null) {
    let total = this.hull(0, 0).trace(start, end);
    total.ent = total.fraction < 1 || total.startsolid ? 0 : -1;
    total.sky = total.fraction < 1 && total.contents === CONTENTS.SKY;
    const lo = [Math.min(start[0], end[0]) - 1, Math.min(start[1], end[1]) - 1, Math.min(start[2], end[2]) - 1];
    const hi = [Math.max(start[0], end[0]) + 1, Math.max(start[1], end[1]) + 1, Math.max(start[2], end[2]) + 1];
    for (const ent of this.solidEnts) {
      if (ent.broken || (skip && skip.has(ent.index))) continue;
      if (ent.maxs[0] < lo[0] || ent.mins[0] > hi[0] || ent.maxs[1] < lo[1] || ent.mins[1] > hi[1] || ent.maxs[2] < lo[2] || ent.mins[2] > hi[2]) continue;
      const tr = this.traceEnt(ent, start, end, 0);
      if (tr.startsolid) continue; // started inside this brush: ignore it
      if (tr.fraction < total.fraction) { tr.ent = 100000 + ent.index; tr.sky = false; total = tr; }
    }
    return total;
  }

  // Ladder the player is touching, if any (PM_Ladder).
  ladderAt(origin, usehull) {
    const hullIndex = BSP_HULL_FOR[usehull];
    for (const l of this.ladders) {
      if (origin[0] + 32 < l.mins[0] || origin[0] - 32 > l.maxs[0] || origin[1] + 32 < l.mins[1] || origin[1] - 32 > l.maxs[1] || origin[2] + 40 < l.mins[2] || origin[2] - 40 > l.maxs[2]) continue;
      if (this.entPointContents(l, origin, hullIndex) !== CONTENTS.EMPTY) return l;
    }
    return null;
  }

  inBombTarget(origin) {
    for (const b of this.bombTargets) {
      if (origin[0] < b.mins[0] - 16 || origin[0] > b.maxs[0] + 16 || origin[1] < b.mins[1] - 16 || origin[1] > b.maxs[1] + 16 || origin[2] < b.mins[2] - 36 || origin[2] > b.maxs[2] + 36) continue;
      // The player box (hull 1) overlaps the trigger brush.
      if (this.entPointContents(b, origin, 1) !== CONTENTS.EMPTY) return b;
    }
    return null;
  }
}
