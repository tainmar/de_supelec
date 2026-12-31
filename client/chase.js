// The cameras behind somebody. On the open campus: behind the player and over the right shoulder, closer when a wall is in the way.
import { angleVectors } from '/shared/pmove.js';

const BACK = 104, SIDE = 15, UP = 9, SKIN = 5;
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
  reset() { this.far = BACK; }

  // eye: of the player, in game units. Returns where the camera is; this.far tells how far behind.
  place(world, eye, pitch, yaw, dt, rush = 0) {
    const { forward, right } = angleVectors(pitch, yaw);
    // the shoulder first, or the camera could start on the other side of a wall
    const up = go(world, eye, [0, 0, 1], UP), a = [eye[0], eye[1], eye[2] + up];
    const side = go(world, a, right, SIDE), b = a.map((v, i) => v + right[i] * side);
    const free = roomBehind(world, b, forward, right, BACK + 26 * rush);
    // at once towards the player, slowly away from them
    this.far = free < this.far ? free : this.far + (free - this.far) * (1 - Math.exp(-dt * 5));
    return b.map((v, i) => v - forward[i] * this.far);
  }
}

// The first seconds of whoever has just been put out. As in CS 1.6: from behind the body that falls, turned towards who did
// it, and moving away. With a wall at their back, from one side or from higher up.
const HEAD = 17, NEAR = 64, FAR = 168, AWAY = 96, TURN = 120; // units, units and degrees a second
const ASIDE = [0, 30, -30, 60, -60, 90, -90].flatMap((y) => [[y, 0], [y, 25]]).concat([[135, 25], [-135, 25], [180, 25]]);

export class DeathCamera {
  constructor() { this.reset(); }
  reset() { this.far = 0; this.aside = null; this.yaw = 0; }

  // body: the middle of who fell, by: of who did it, or null, yaw: where they looked. Returns the camera and where it looks;
  // this.far tells how far from the body.
  place(world, body, by, yaw, dt) {
    const d = by ? by.map((v, i) => v - body[i]) : [0, 0, 0], flat = Math.hypot(d[0], d[1]), known = flat > 1;
    const towards = known ? Math.atan2(d[1], d[0]) * 180 / Math.PI : yaw, tilt = known ? Math.max(-15, Math.min(45, -Math.atan2(d[2], flat) * 180 / Math.PI)) : 30;
    const b = [body[0], body[1], body[2] + go(world, body, [0, 0, 1], HEAD)];
    const room = ([y, p]) => { const { forward, right } = angleVectors(tilt + p, this.yaw + y); return roomBehind(world, b, forward, right, FAR); };
    if (!this.aside) {
      this.yaw = towards;
      const rooms = ASIDE.map(room), most = Math.max(...rooms);
      this.aside = ASIDE[rooms.findIndex((r) => r >= Math.min(most, NEAR))]; // the first ones keep who did it in sight
      this.far = NEAR;
    } else {
      const turn = ((towards - this.yaw) % 360 + 540) % 360 - 180;
      this.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, turn));
      this.far = Math.min(FAR, this.far + AWAY * dt);
    }
    this.far = Math.min(this.far, room(this.aside));
    const pitch = tilt + this.aside[1], { forward } = angleVectors(pitch, this.yaw + this.aside[0]);
    return { at: b.map((v, i) => v - forward[i] * this.far), pitch, yaw: this.yaw + this.aside[0] };
  }
}
