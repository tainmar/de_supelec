// The swing doors of the school. The server decides when a door is used; both sides turn the same leaves from the time
// it happened, including for a player who joins meanwhile. A door is one or two func_door_rotating with the same
// targetname: each has its hinge ("pivot" "x y") and the angle it opens by ("distance", degrees, counter-clockwise
// seen from above, a multiple of 90). The map draws them shut. Only the map of the campus
// walk has any: in a match the same leaves are walls that never move (maps/src/portes-fixes.map).
import { traceAABB } from './collision.js';
import { angleVectors } from './pmove.js';
import { PLAYER_MAXS } from './constants.js';
import { eyePosition } from './sim.js';

export const SWING_MS = 520;
const REACH = 80, THROUGH = 110; // of an open door, one reaches the leaves folded on the other side of the wall, through the doorway
const LOOK = [2, 2, 2]; // half the width of a look: there is daylight between the two leaves of a door, right in its middle
const AHEAD = 75, HOLD_MS = 2500; // the people of the campus: how far ahead they reach for a door, when it shuts behind them
const LEAF = 3; // how far a leaf goes on each side of the line through the hinges of its door

// From one hinge of a door to the other, unless it stands along an axis: its normal, and how far that is from the origin.
function slant([ax, ay], [bx, by]) {
  const x = bx - ax, y = by - ay;
  if (Math.abs(x) < 1 || Math.abs(y) < 1) return null;
  const long = Math.sqrt(x * x + y * y), nx = -y / long, ny = x / long;
  return [nx, ny, nx * ax + ny * ay];
}

const ease = (t) => t * t * (3 - 2 * t);

export class Doors {
  constructor(world) {
    this.world = world;
    this.state = {}; // name -> { open, at, auto }: which way it last went, when, and whether one of the people did it
    this.all = new Map();
    for (const leaf of world.brushEnts) {
      if (!leaf.pivot) continue;
      const name = leaf.keys.targetname, { mins, maxs } = leaf.shut;
      const door = this.all.get(name) ?? { name, leaves: [], min: [...mins], max: [...maxs], slant: null };
      if (door.leaves.length) door.slant = slant(door.leaves[0].pivot, leaf.pivot);
      door.leaves.push(leaf);
      for (let k = 0; k < 3; k++) { door.min[k] = Math.min(door.min[k], mins[k]); door.max[k] = Math.max(door.max[k], maxs[k]); }
      this.all.set(name, door);
    }
    this.move(0);
  }

  swinging(name, now) { const s = this.state[name]; return !!s && now - s.at < SWING_MS; }

  // The door in front of the eyes, within reach, wherever its leaves are.
  facing(st, view) {
    const eye = eyePosition(st);
    let end = null, best = null;
    for (const door of this.all.values()) for (const leaf of door.leaves) {
      if (leaf.mins.some((v, i) => eye[i] < v - THROUGH || eye[i] > leaf.maxs[i] + THROUGH)) continue;
      if (!end) { const { forward } = angleVectors(view.pitch, view.yaw); end = eye.map((v, i) => v + THROUGH * forward[i]); }
      const hit = this.world.traceEnt(leaf, eye, end, LOOK);
      if (hit.startsolid || hit.fraction === 1 || (best && best.fraction <= hit.fraction)) continue;
      if (hit.fraction * THROUGH > REACH && !this.through(door, eye, eye.map((v, i) => v + (end[i] - v) * hit.fraction))) continue;
      best = { door, fraction: hit.fraction };
    }
    return best && this.world.traceLine(eye, end).fraction + 0.001 >= best.fraction ? best.door : null;
  }

  // Does one look through the doorway of this door, open, to see what is there?
  through(door, eye, there) {
    return !!this.state[door.name]?.open && !!traceAABB(eye, there, door.min, door.max) && this.onLine(door, eye, there, [0, 0]);
  }

  action(st, view, now) {
    const door = this.facing(st, view);
    return !door || this.swinging(door.name, now) ? null : this.state[door.name]?.open ? 'close' : 'open';
  }

  // Is there somebody in the doorway? bodies: { o: middle of the body, ext: its half size }
  occupied(door, bodies) {
    return bodies.some(({ o, ext }) => o.every((v, i) => v + ext[i] > door.min[i] && v - ext[i] < door.max[i]) && this.onLine(door, o, o, ext));
  }

  // Does a box of half size ext that goes from one place to another touch the line of the door? Always, along an axis: the
  // box of the door says it all. That of a door at an angle takes all that is within arm's reach: nobody could shut it.
  onLine({ slant }, from, to, ext) {
    if (!slant) return true;
    const [nx, ny, d] = slant, a = nx * from[0] + ny * from[1] - d, b = nx * to[0] + ny * to[1] - d;
    const reach = Math.abs(nx) * ext[0] + Math.abs(ny) * ext[1] + LEAF;
    return Math.min(a, b) < reach && Math.max(a, b) > -reach;
  }

  bodies(players, people = []) {
    const out = [];
    for (const p of players.values()) if (p.alive) out.push({ o: p.sim.origin, ext: PLAYER_MAXS[p.sim.usehull] });
    for (const p of people) out.push({ o: [p.x, p.y, p.z + 36], ext: PLAYER_MAXS[0] });
    return out;
  }

  // A player pressed the key. Returns whether something moved: a door does not shut on somebody.
  use(st, view, now, players, people) {
    const door = this.facing(st, view);
    if (!door || this.swinging(door.name, now)) return false;
    const open = !this.state[door.name]?.open;
    if (!open && this.occupied(door, this.bodies(players, people))) return false;
    this.state[door.name] = { open, at: now };
    this.move(now);
    return true;
  }

  // People who walk open the doors in their way, and those shut again behind them. ahead(person, distance): where their
  // way takes them.
  serve(people, ahead, now, players) {
    let changed = false;
    const walkers = people.filter((p) => p.way);
    for (const door of this.all.values()) {
      const { name, min, max } = door, s = this.state[name];
      if (this.swinging(name, now) || (s?.open && !s.auto)) continue;
      const coming = walkers.some((p) => {
        if (p.z > max[2] || p.z + 72 < min[2] || p.x < min[0] - 120 || p.x > max[0] + 120 || p.y < min[1] - 120 || p.y > max[1] + 120) return false;
        const [x, y] = ahead(p, AHEAD), z = (min[2] + max[2]) / 2, grown = [16, 16, 0];
        return !!traceAABB([p.x, p.y, z], [x, y, z], min.map((v, i) => v - grown[i]), max.map((v, i) => v + grown[i])) && this.onLine(door, [p.x, p.y], [x, y], grown);
      });
      if (coming) {
        if (s?.open) s.held = now;
        else { this.state[name] = { open: true, at: now, auto: true, held: now }; changed = true; }
      } else if (s?.open && now - s.held > HOLD_MS && !this.occupied(door, this.bodies(players, people))) {
        this.state[name] = { open: false, at: now };
        changed = true;
      }
    }
    return changed;
  }

  // Every tick on the server. Somebody who steps in while it shuts makes it open again.
  step(now, players, people) {
    let changed = false;
    for (const door of this.all.values()) {
      const s = this.state[door.name];
      if (!s || s.open || now - s.at >= SWING_MS || !this.occupied(door, this.bodies(players, people))) continue;
      this.state[door.name] = { open: true, at: now - (SWING_MS - (now - s.at)) };
      changed = true;
    }
    this.move(now);
    return changed;
  }

  move(now) {
    for (const { name, leaves } of this.all.values()) {
      const s = this.state[name], t = s ? ease(Math.max(0, Math.min(1, (now - s.at) / SWING_MS))) : 1;
      const share = s?.open ? t : 1 - t;
      for (const leaf of leaves) {
        const angle = Number(leaf.keys.distance) * share;
        if (angle !== leaf.angle) this.world.turn(leaf, angle);
      }
    }
  }
}
