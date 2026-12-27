// What the camera adds to the simulated position. Pure functions of the player's movement: nothing here reaches
// the simulation, so bullets still leave from the real eye. Offsets stay small for that reason.

const FOLLOW = 0.2;   // share of the error corrected at each tick
const VELOCITY = 0.02; // share of the error that corrects the climbing speed
const TOP = 5;         // ticks without a step after which the climb is over
const MAX_OFFSET = 10; // units the camera may be away from the real eye

// Stairs raise the player by a whole step in one tick. The camera follows a smoothed height instead, which also
// learns the climbing speed: a plain delay would keep the camera, and so the aim, low all the way up.
export class StepSmoother {
  constructor() { this.reset(); }

  reset() { this.offset = 0; this.prev = 0; this.vel = 0; this.flat = 0; }

  // rise: height gained during this tick; walking: on the ground before and after, same hull
  tick(rise, walking) {
    this.prev = this.offset;
    if (!walking) { this.vel = 0; this.offset *= 1 - FOLLOW; return; }
    this.flat = rise === 0 ? this.flat + 1 : 0;
    if (this.flat > TOP) this.vel *= 0.6;
    this.offset += this.vel - rise;
    const error = this.offset;
    this.offset -= FOLLOW * error;
    this.vel -= VELOCITY * error;
    if (Math.abs(this.vel) < 0.01 && Math.abs(this.offset) < 0.05) { this.vel = 0; this.offset = 0; }
    this.offset = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, this.offset));
  }

  at(alpha) { return this.prev + (this.offset - this.prev) * alpha; }
}

// The knees bend on landing: down in about 60 ms, back up in about 200 ms.
export class LandingDip {
  constructor() { this.reset(); }

  reset() { this.t = Infinity; this.depth = 0; }

  land(speed) {
    if (speed < 150) return;
    this.depth = Math.min(6, speed / 110);
    this.t = 0;
  }

  update(dt) {
    this.t += dt;
    const k = this.t / 0.06;
    return this.depth === 0 || k > 12 ? 0 : -this.depth * k * Math.exp(1 - k);
  }
}

// Distance in pixels between the centre of the screen and the edge of the cone the next bullet can take.
export function spreadPixels(spread, height, fovV) {
  return spread * (height / 2) / Math.tan(fovV * Math.PI / 360);
}
