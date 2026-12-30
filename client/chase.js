// The camera of the open campus: behind the player and over the right shoulder, closer when a wall is in the way.
import { angleVectors } from '/shared/pmove.js';

const BACK = 104, SIDE = 15, UP = 9, SKIN = 5;
const PANE = [[0, 0], [3.4, 1.7], [-3.4, 1.7], [3.4, -1.7], [-3.4, -1.7]]; // what the camera looks through is as wide as this, two units ahead of it: a corner behind a pillar or under a ceiling would show the inside of the wall

export class ChaseCamera {
  constructor() { this.reset(); }
  reset() { this.far = BACK; }

  // eye: of the player, in game units. Returns where the camera is; this.far tells how far behind.
  place(world, eye, pitch, yaw, dt, rush = 0) {
    const { forward, right } = angleVectors(pitch, yaw);
    // the shoulder first, or the camera could start on the other side of a wall
    const go = (from, dir, l) => {
      const tr = world.traceLine(from, from.map((v, i) => v + dir[i] * (l + SKIN)));
      return Math.max(0, tr.fraction * (l + SKIN) - SKIN);
    };
    const up = go(eye, [0, 0, 1], UP), a = [eye[0], eye[1], eye[2] + up];
    const side = go(a, right, SIDE), b = a.map((v, i) => v + right[i] * side);
    const back = forward.map((v) => -v), over = [0, 1, 2].map((i) => right[(i + 1) % 3] * forward[(i + 2) % 3] - right[(i + 2) % 3] * forward[(i + 1) % 3]);
    // each corner starts on this side of what is beside the shoulder: one inside the top of a door would bring the camera to the neck
    const corner = ([x, y]) => { const to = b.map((v, i) => v + right[i] * x + over[i] * y), { fraction } = world.traceLine(b, to); return fraction < 1 ? b.map((v, i) => v + (to[i] - v) * fraction * 0.9) : to; };
    const free = Math.min(...PANE.map((p) => go(corner(p), back, BACK + 26 * rush)));
    // at once towards the player, slowly away from them
    this.far = free < this.far ? free : this.far + (free - this.far) * (1 - Math.exp(-dt * 5));
    return b.map((v, i) => v + back[i] * this.far);
  }
}
