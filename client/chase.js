// The cameras behind somebody. On the open campus: behind the player and over the right shoulder, closer when a wall is in the way.
import { angleVectors } from '/shared/pmove.js';

const BACK = 104, SIDE = 15, UP = 9, SKIN = 5;
const CLOSE = 58, ASIDE_OF = 48, DOWN = 8; // units and degrees, when one speaks to somebody who sits: beside the player, not behind
const PANE = [[0, 0], [3.4, 1.7], [-3.4, 1.7], [3.4, -1.7], [-3.4, -1.7]]; // what the camera looks through is as wide as this, two units ahead of it: a corner behind a pillar or under a ceiling would show the inside of the wall

// Goes from a point in a direction, as far as l, and stops short of a wall.
const go = (world, from, dir, l) => Math.max(0, world.traceLine(from, from.map((v, i) => v + dir[i] * (l + SKIN))).fraction * (l + SKIN) - SKIN);

// How far one can step back from b, l at most, and still see nothing through a wall.
function roomBehind(world, b, forward, right, l) {
  const back = forward.map((v) => -v), over = [0, 1, 2].map((i) => right[(i + 1) % 3] * forward[(i + 2) % 3] - right[(i + 2) % 3] * forward[(i + 1) % 3]);
  // each corner starts on this side of what is beside the shoulder: one inside the top of a door would bring the camera to the neck
  const corner = ([x, y]) => { const to = b.map((v, i) => v + right[i] * x + over[i] * y), { fraction } = world.traceLine(b, to); return fraction < 1 ? b.map((v, i) => v + (to[i] - v) * fraction * 0.9) : to; };
  return Math.min(...PANE.map((p) => go(world, corner(p), back, l)));
}

export class ChaseCamera {
  constructor() { this.reset(); }
  reset() { this.far = BACK; this.low = this.tilt = 0; this.near = false; this.hand = this.shoulder = 1; }

  // eye: of the player, in game units. to: where somebody is who sits, and to whom they speak. Returns where the camera is;
  // this.far tells how far behind, this.tilt how much more it looks down.
  place(world, eye, pitch, yaw, dt, rush = 0, to = null) {
    const { forward, right } = angleVectors(pitch, yaw);
    // the shoulder first, or the camera could start on the other side of a wall
    const up = go(world, eye, [0, 0, 1], UP), a = [eye[0], eye[1], eye[2] + up];
    const [x, y] = to ? [to[0] - eye[0], to[1] - eye[1]] : [0, 0], d = Math.hypot(x, y) || 1, aside = (x * right[0] + y * right[1]) / d, ahead = (y * right[0] - x * right[1]) / d;
    // Only while one looks towards them. This goes by the player, never by what the camera sees: it would come closer, lose sight of
    // them, step back, see them, and tremble.
    this.near = !!to && ahead > (this.near ? 0 : 0.3);
    // over the shoulder on their side, and over the other one for whoever goes round them
    const gone = this.low < 0.001; // from that far, changing shoulder moves nothing
    if (gone) this.hand = this.shoulder = 1;
    if (this.near && aside * this.shoulder < -0.25) { this.shoulder = -this.shoulder; if (gone) this.hand = this.shoulder; }
    this.hand += (this.shoulder - this.hand) * (1 - Math.exp(-dt * 4));
    this.low += ((this.near ? 1 : 0) - this.low) * (1 - Math.exp(-dt * 4));
    this.tilt = DOWN * this.low;
    const wide = SIDE + (ASIDE_OF * this.hand - SIDE) * this.low, across = right.map((v) => v * Math.sign(wide));
    const side = go(world, a, across, Math.abs(wide)), b = a.map((v, i) => v + across[i] * side);
    const free = roomBehind(world, b, forward, right, BACK + 26 * rush + (CLOSE - BACK) * this.low);
    // at once towards the player, slowly away from them
    this.far = free < this.far ? free : this.far + (free - this.far) * (1 - Math.exp(-dt * 5));
    return b.map((v, i) => v - forward[i] * this.far);
  }
}

// The first seconds of whoever has just been put out. As in CS 1.6: from behind the body that falls, turned towards who did
// it, and moving away. With a wall at their back, from one side or from higher up.
const HEAD = 17, NEAR = 64, FAR = 168, AWAY = 96, TURN = 120, CLOSER = 240; // units, units and degrees a second
const ASIDE = [0, 30, -30, 60, -60, 90, -90].flatMap((y) => [[y, 0], [y, 25]]).concat([[135, 25], [-135, 25], [180, 25]]);

export class DeathCamera {
  constructor() { this.reset(); }
  reset() { this.far = 0; this.aside = null; this.yaw = this.tilt = 0; }

  // body: the middle of who fell, by: of who did it, or null, yaw: where they looked. Returns the camera and where it looks;
  // this.far tells how far from the body.
  place(world, body, by, yaw, dt) {
    const d = by ? by.map((v, i) => v - body[i]) : [0, 0, 0], flat = Math.hypot(d[0], d[1]), known = flat > 1;
    const towards = Math.atan2(d[1], d[0]) * 180 / Math.PI, down = Math.max(-15, Math.min(45, -Math.atan2(d[2], flat) * 180 / Math.PI));
    const b = [body[0], body[1], body[2] + go(world, body, [0, 0, 1], HEAD)];
    const room = (y, p) => { const { forward, right } = angleVectors(p + this.aside[1], y + this.aside[0]); return roomBehind(world, b, forward, right, FAR); };
    if (!this.aside) {
      [this.yaw, this.tilt] = known ? [towards, down] : [yaw, 30];
      const rooms = ASIDE.map((aside) => { this.aside = aside; return room(this.yaw, this.tilt); }), most = Math.max(...rooms);
      this.aside = ASIDE[rooms.findIndex((r) => r >= Math.min(most, NEAR))]; // the first ones keep who did it in sight
      this.far = Math.min(NEAR, most);
    } else {
      // Whoever did it goes on running. It turns with them as far as the walls let it: never back into the body, never at once
      // from far to near.
      const step = (v) => Math.max(-TURN * dt, Math.min(TURN * dt, v));
      const turn = known ? step(((towards - this.yaw) % 360 + 540) % 360 - 180) : 0, tilt = known ? step(down - this.tilt) : 0;
      let far = room(this.yaw, this.tilt);
      const least = Math.min(NEAR, this.far, far);
      for (const [y, p] of [[turn, tilt], [turn / 2, tilt / 2], [turn / 4, tilt / 4], [turn, 0], [0, tilt]]) {
        const free = y || p ? room(this.yaw + y, this.tilt + p) : 0;
        if (free < Math.max(least, Math.min(this.far, far) - CLOSER * dt)) continue;
        this.yaw += y; this.tilt += p; far = free;
        break;
      }
      this.far = Math.min(FAR, this.far + AWAY * dt, far);
    }
    const pitch = this.tilt + this.aside[1], { forward } = angleVectors(pitch, this.yaw + this.aside[0]);
    return { at: b.map((v, i) => v - forward[i] * this.far), pitch, yaw: this.yaw + this.aside[0] };
  }
}
