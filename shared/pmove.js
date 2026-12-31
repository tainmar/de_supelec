// Player movement, ported from the Half-Life / Counter-Strike 1.6 pm_shared code.
// Deterministic: the server and the client run the exact same function on the same commands.

import { BTN, MOVE, PLAYER_MINS, VIEW_STAND, VIEW_DUCK, TICK_DT } from './constants.js';
import { CONTENTS } from './mapdata.js';

const STOP_EPSILON = 0.1;
const MAX_CLIP_PLANES = 5;
const MOVETYPE_WALK = 0;
const MOVETYPE_FLY = 1;

export function newPlayerState() {
  return {
    origin: [0, 0, 0],
    velocity: [0, 0, 0],
    usehull: 0,
    ducking: false,
    inDuck: false,
    duckTime: 0,
    viewOfs: VIEW_STAND,
    onground: -1,
    oldButtons: 0,
    stamina: 0,
    fallVelocity: 0,
    movetype: MOVETYPE_WALK,
    punch: [0, 0, 0],
  };
}

export function copyMoveState(src, dst = newPlayerState()) {
  dst.origin[0] = src.origin[0]; dst.origin[1] = src.origin[1]; dst.origin[2] = src.origin[2];
  dst.velocity[0] = src.velocity[0]; dst.velocity[1] = src.velocity[1]; dst.velocity[2] = src.velocity[2];
  dst.usehull = src.usehull; dst.ducking = src.ducking; dst.inDuck = src.inDuck; dst.duckTime = src.duckTime;
  dst.viewOfs = src.viewOfs; dst.onground = src.onground; dst.oldButtons = src.oldButtons; dst.stamina = src.stamina;
  dst.fallVelocity = src.fallVelocity; dst.movetype = src.movetype;
  dst.punch[0] = src.punch[0]; dst.punch[1] = src.punch[1]; dst.punch[2] = src.punch[2];
  return dst;
}

const DEG = Math.PI / 180;

export function angleVectors(pitch, yaw, roll = 0) {
  const sy = Math.sin(yaw * DEG), cy = Math.cos(yaw * DEG);
  const sp = Math.sin(pitch * DEG), cp = Math.cos(pitch * DEG);
  const sr = Math.sin(roll * DEG), cr = Math.cos(roll * DEG);
  return {
    forward: [cp * cy, cp * sy, -sp],
    right: [-1 * sr * sp * cy + -1 * cr * -sy, -1 * sr * sp * sy + -1 * cr * cy, -1 * sr * cp],
    up: [cr * sp * cy + -sr * -sy, cr * sp * sy + -sr * cy, cr * cp],
  };
}

function normalize(v) {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (l) { const il = 1 / l; v[0] *= il; v[1] *= il; v[2] *= il; }
  return l;
}

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

function splineFraction(value, scale) {
  const v = scale * value;
  const sq = v * v;
  return 3 * sq - 2 * sq * v;
}

// Context object reused for one move.
class PM {
  constructor(ps, cmd, world, opts) {
    this.ps = ps;
    this.world = world;
    this.boxes = opts.boxes || null;
    this.maxspeed = opts.maxspeed;
    this.follows = !!opts.follows;
    this.frametime = TICK_DT;
    this.buttons = cmd.buttons | 0;
    this.fmove = cmd.fmove;
    this.smove = cmd.smove;
    this.pitch = cmd.pitch;
    this.yaw = cmd.yaw;
    this.events = { landed: 0, jumped: false, ladder: false };
  }

  trace(start, end) { return this.world.playerTrace(start, end, this.ps.usehull, this.boxes); }

  checkVelocity() {
    const v = this.ps.velocity;
    for (let i = 0; i < 3; i++) {
      if (!Number.isFinite(v[i])) v[i] = 0;
      if (v[i] > MOVE.maxvelocity) v[i] = MOVE.maxvelocity;
      else if (v[i] < -MOVE.maxvelocity) v[i] = -MOVE.maxvelocity;
    }
    const o = this.ps.origin;
    for (let i = 0; i < 3; i++) if (!Number.isFinite(o[i])) o[i] = 0;
  }

  categorizePosition() {
    const ps = this.ps;
    const point = [ps.origin[0], ps.origin[1], ps.origin[2] - 2];
    if (ps.velocity[2] > 180) {
      ps.onground = -1;
      return;
    }
    const tr = this.trace(ps.origin, point);
    if (tr.normal[2] < 0.7) ps.onground = -1;
    else ps.onground = tr.ent < 0 ? 0 : tr.ent;
    if (ps.onground !== -1 && !tr.startsolid && !tr.allsolid) {
      ps.origin[0] = tr.endpos[0]; ps.origin[1] = tr.endpos[1]; ps.origin[2] = tr.endpos[2];
    }
  }

  checkStuck() {
    const ps = this.ps;
    const tr = this.trace(ps.origin, ps.origin);
    if (!tr.startsolid) return false;
    // Try small nudges, closest first.
    const base = [ps.origin[0], ps.origin[1], ps.origin[2]];
    for (let r = 1; r <= 24; r += (r < 4 ? 1 : 4)) {
      const cand = [[0, 0, r], [0, 0, -r], [r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [r, r, 0], [-r, r, 0], [r, -r, 0], [-r, -r, 0], [0, 0, r * 2]];
      for (const c of cand) {
        const p = [base[0] + c[0], base[1] + c[1], base[2] + c[2]];
        const t = this.trace(p, p);
        if (!t.startsolid) { ps.origin[0] = p[0]; ps.origin[1] = p[1]; ps.origin[2] = p[2]; return false; }
      }
    }
    return true;
  }

  friction() {
    const ps = this.ps;
    const vel = ps.velocity;
    const speed = Math.sqrt(vel[0] * vel[0] + vel[1] * vel[1] + vel[2] * vel[2]);
    if (speed < 0.1) return;
    let drop = 0;
    if (ps.onground !== -1) {
      const start = [ps.origin[0] + vel[0] / speed * 16, ps.origin[1] + vel[1] / speed * 16, ps.origin[2] + PLAYER_MINS[ps.usehull][2]];
      const stop = [start[0], start[1], start[2] - 34];
      const tr = this.trace(start, stop);
      const fric = tr.fraction === 1 ? MOVE.friction * MOVE.edgefriction : MOVE.friction;
      const control = speed < MOVE.stopspeed ? MOVE.stopspeed : speed;
      drop += control * fric * this.frametime;
    }
    let newspeed = speed - drop;
    if (newspeed < 0) newspeed = 0;
    newspeed /= speed;
    vel[0] *= newspeed; vel[1] *= newspeed; vel[2] *= newspeed;
  }

  accelerate(wishdir, wishspeed, accel) {
    const v = this.ps.velocity;
    const currentspeed = dot(v, wishdir);
    const addspeed = wishspeed - currentspeed;
    if (addspeed <= 0) return;
    let accelspeed = accel * this.frametime * wishspeed;
    if (accelspeed > addspeed) accelspeed = addspeed;
    v[0] += accelspeed * wishdir[0]; v[1] += accelspeed * wishdir[1]; v[2] += accelspeed * wishdir[2];
  }

  airAccelerate(wishdir, wishspeed, accel) {
    const v = this.ps.velocity;
    let wishspd = wishspeed;
    if (wishspd > 30) wishspd = 30;
    const currentspeed = dot(v, wishdir);
    const addspeed = wishspd - currentspeed;
    if (addspeed <= 0) return;
    let accelspeed = accel * wishspeed * this.frametime;
    if (accelspeed > addspeed) accelspeed = addspeed;
    v[0] += accelspeed * wishdir[0]; v[1] += accelspeed * wishdir[1]; v[2] += accelspeed * wishdir[2];
  }

  clipVelocity(inv, normal, out, overbounce) {
    const backoff = dot(inv, normal) * overbounce;
    for (let i = 0; i < 3; i++) {
      out[i] = inv[i] - normal[i] * backoff;
      if (out[i] > -STOP_EPSILON && out[i] < STOP_EPSILON) out[i] = 0;
    }
  }

  flyMove() {
    const ps = this.ps;
    const numbumps = 4;
    let blocked = 0;
    let numplanes = 0;
    const planes = [];
    const original = [ps.velocity[0], ps.velocity[1], ps.velocity[2]];
    const primal = [ps.velocity[0], ps.velocity[1], ps.velocity[2]];
    let allFraction = 0;
    let timeLeft = this.frametime;
    const newVel = [0, 0, 0];

    for (let bump = 0; bump < numbumps; bump++) {
      const v = ps.velocity;
      if (!v[0] && !v[1] && !v[2]) break;
      const end = [ps.origin[0] + timeLeft * v[0], ps.origin[1] + timeLeft * v[1], ps.origin[2] + timeLeft * v[2]];
      const tr = this.trace(ps.origin, end);
      allFraction += tr.fraction;
      if (tr.allsolid) {
        v[0] = v[1] = v[2] = 0;
        return 4;
      }
      if (tr.fraction > 0) {
        ps.origin[0] = tr.endpos[0]; ps.origin[1] = tr.endpos[1]; ps.origin[2] = tr.endpos[2];
        original[0] = v[0]; original[1] = v[1]; original[2] = v[2];
        numplanes = 0;
      }
      if (tr.fraction === 1) break;
      if (tr.normal[2] > 0.7) blocked |= 1;
      if (!tr.normal[2]) blocked |= 2;
      timeLeft -= timeLeft * tr.fraction;
      if (numplanes >= MAX_CLIP_PLANES) {
        v[0] = v[1] = v[2] = 0;
        break;
      }
      planes[numplanes] = [tr.normal[0], tr.normal[1], tr.normal[2]];
      numplanes++;

      if (ps.movetype === MOVETYPE_WALK && ps.onground === -1) {
        for (let i = 0; i < numplanes; i++) {
          if (planes[i][2] > 0.7) {
            this.clipVelocity(original, planes[i], newVel, 1);
            original[0] = newVel[0]; original[1] = newVel[1]; original[2] = newVel[2];
          } else {
            this.clipVelocity(original, planes[i], newVel, 1);
          }
        }
        v[0] = newVel[0]; v[1] = newVel[1]; v[2] = newVel[2];
        original[0] = newVel[0]; original[1] = newVel[1]; original[2] = newVel[2];
      } else {
        let i;
        for (i = 0; i < numplanes; i++) {
          this.clipVelocity(original, planes[i], v, 1);
          let j;
          for (j = 0; j < numplanes; j++) {
            if (j !== i && dot(v, planes[j]) < 0) break;
          }
          if (j === numplanes) break;
        }
        if (i === numplanes) {
          if (numplanes !== 2) {
            v[0] = v[1] = v[2] = 0;
            break;
          }
          const dir = cross(planes[0], planes[1]);
          const d = dot(dir, v);
          v[0] = dir[0] * d; v[1] = dir[1] * d; v[2] = dir[2] * d;
        }
        if (dot(v, primal) <= 0) {
          v[0] = v[1] = v[2] = 0;
          break;
        }
      }
    }
    if (allFraction === 0) {
      ps.velocity[0] = ps.velocity[1] = ps.velocity[2] = 0;
    }
    return blocked;
  }

  wish() {
    const { forward, right } = angleVectors(this.pitch, this.yaw);
    forward[2] = 0; right[2] = 0;
    normalize(forward); normalize(right);
    const wishvel = [forward[0] * this.fmove + right[0] * this.smove, forward[1] * this.fmove + right[1] * this.smove, 0];
    const wishdir = [wishvel[0], wishvel[1], 0];
    let wishspeed = normalize(wishdir);
    if (wishspeed > this.maxspeed) wishspeed = this.maxspeed;
    return { wishdir, wishspeed };
  }

  walkMove() {
    const ps = this.ps;
    const { wishdir, wishspeed } = this.wish();
    ps.velocity[2] = 0;
    this.accelerate(wishdir, wishspeed, MOVE.accelerate);
    ps.velocity[2] = 0;

    // CS 1.6: landing / jump stamina slows horizontal movement.
    if (ps.stamina > 0) {
      const ratio = (100 - ps.stamina * 0.001 * 19) * 0.01;
      ps.velocity[0] *= ratio;
      ps.velocity[1] *= ratio;
    }

    const v = ps.velocity;
    const spd = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    if (spd < 1) { v[0] = v[1] = v[2] = 0; return; }

    const oldonground = ps.onground;
    const dest = [ps.origin[0] + v[0] * this.frametime, ps.origin[1] + v[1] * this.frametime, ps.origin[2]];
    let tr = this.trace(ps.origin, dest);
    if (tr.fraction === 1) {
      ps.origin[0] = tr.endpos[0]; ps.origin[1] = tr.endpos[1]; ps.origin[2] = tr.endpos[2];
      return;
    }
    if (oldonground === -1) return;

    const original = [ps.origin[0], ps.origin[1], ps.origin[2]];
    const originalvel = [v[0], v[1], v[2]];

    this.flyMove();
    const down = [ps.origin[0], ps.origin[1], ps.origin[2]];
    const downvel = [ps.velocity[0], ps.velocity[1], ps.velocity[2]];

    ps.origin[0] = original[0]; ps.origin[1] = original[1]; ps.origin[2] = original[2];
    ps.velocity[0] = originalvel[0]; ps.velocity[1] = originalvel[1]; ps.velocity[2] = originalvel[2];

    let up = [ps.origin[0], ps.origin[1], ps.origin[2] + MOVE.stepsize];
    tr = this.trace(ps.origin, up);
    if (!tr.startsolid && !tr.allsolid) { ps.origin[0] = tr.endpos[0]; ps.origin[1] = tr.endpos[1]; ps.origin[2] = tr.endpos[2]; }

    this.flyMove();

    const dn = [ps.origin[0], ps.origin[1], ps.origin[2] - MOVE.stepsize];
    tr = this.trace(ps.origin, dn);
    let useDown = false;
    if (tr.normal[2] < 0.7) useDown = true;
    else {
      if (!tr.startsolid && !tr.allsolid) { ps.origin[0] = tr.endpos[0]; ps.origin[1] = tr.endpos[1]; ps.origin[2] = tr.endpos[2]; }
      up = [ps.origin[0], ps.origin[1], ps.origin[2]];
      const downdist = (down[0] - original[0]) ** 2 + (down[1] - original[1]) ** 2;
      const updist = (up[0] - original[0]) ** 2 + (up[1] - original[1]) ** 2;
      if (downdist > updist) useDown = true;
      else ps.velocity[2] = downvel[2];
    }
    if (useDown) {
      ps.origin[0] = down[0]; ps.origin[1] = down[1]; ps.origin[2] = down[2];
      ps.velocity[0] = downvel[0]; ps.velocity[1] = downvel[1]; ps.velocity[2] = downvel[2];
    }
  }

  // On the campus, the feet follow the stairs down as they do up. In a match one falls from each step to the next, as in CS 1.6.
  stepDown() {
    const o = this.ps.origin, tr = this.trace(o, [o[0], o[1], o[2] - MOVE.stepsize]);
    if (tr.fraction < 1 && !tr.startsolid && !tr.allsolid && tr.normal[2] >= 0.7) { o[0] = tr.endpos[0]; o[1] = tr.endpos[1]; o[2] = tr.endpos[2]; }
  }

  airMove() {
    const { wishdir, wishspeed } = this.wish();
    this.airAccelerate(wishdir, wishspeed, MOVE.airaccelerate);
    this.flyMove();
  }

  addCorrectGravity() {
    this.ps.velocity[2] -= MOVE.gravity * 0.5 * this.frametime;
    this.checkVelocity();
  }

  fixupGravityVelocity() {
    this.ps.velocity[2] -= MOVE.gravity * this.frametime * 0.5;
    this.checkVelocity();
  }

  jump() {
    const ps = this.ps;
    if (ps.onground === -1) { ps.oldButtons |= BTN.JUMP; return; }
    if (ps.oldButtons & BTN.JUMP) return;
    ps.onground = -1;
    ps.velocity[2] = MOVE.jumpSpeed;
    if (ps.stamina > 0) {
      const ratio = (100 - ps.stamina * 0.001 * 19) * 0.01;
      ps.velocity[2] *= ratio;
    }
    ps.stamina = 1315.789429;
    this.fixupGravityVelocity();
    ps.oldButtons |= BTN.JUMP;
    this.events.jumped = true;
  }

  unDuck() {
    const ps = this.ps;
    const newOrigin = [ps.origin[0], ps.origin[1], ps.origin[2]];
    if (ps.onground !== -1) newOrigin[2] += PLAYER_MINS[1][2] - PLAYER_MINS[0][2];
    const tr = this.world.playerTrace(newOrigin, newOrigin, 0, this.boxes);
    if (tr.startsolid) return; // no room to stand up yet
    ps.usehull = 0;
    ps.ducking = false;
    ps.inDuck = false;
    ps.viewOfs = VIEW_STAND;
    ps.duckTime = 0;
    ps.origin[0] = newOrigin[0]; ps.origin[1] = newOrigin[1]; ps.origin[2] = newOrigin[2];
    this.categorizePosition();
  }

  duck() {
    const ps = this.ps;
    const changed = ps.oldButtons ^ this.buttons;
    const pressed = changed & this.buttons;
    if (this.buttons & BTN.DUCK) ps.oldButtons |= BTN.DUCK;
    else ps.oldButtons &= ~BTN.DUCK;

    if (ps.ducking) {
      this.fmove *= MOVE.duckFactor;
      this.smove *= MOVE.duckFactor;
    }

    if ((this.buttons & BTN.DUCK) || ps.inDuck || ps.ducking) {
      if (this.buttons & BTN.DUCK) {
        if ((pressed & BTN.DUCK) && !ps.ducking) {
          ps.duckTime = 1000;
          ps.inDuck = true;
        }
        const time = Math.max(0, 1 - ps.duckTime / 1000);
        if (ps.inDuck) {
          if (ps.duckTime / 1000 <= 1 - MOVE.duckTime || ps.onground === -1) {
            ps.usehull = 1;
            ps.viewOfs = VIEW_DUCK;
            ps.ducking = true;
            ps.inDuck = false;
            if (ps.onground !== -1) {
              ps.origin[2] -= PLAYER_MINS[1][2] - PLAYER_MINS[0][2];
              // Ducking on ground can never get us stuck (the ducked hull is contained in the standing one).
              this.categorizePosition();
            }
          } else {
            const fMore = PLAYER_MINS[1][2] - PLAYER_MINS[0][2];
            const duckFraction = splineFraction(time, 1 / MOVE.duckTime);
            ps.viewOfs = (VIEW_DUCK - fMore) * duckFraction + VIEW_STAND * (1 - duckFraction);
          }
        }
      } else {
        this.unDuck();
      }
    }
  }

  ladderMove(ladder) {
    const ps = this.ps;
    const center = [(ladder.mins[0] + ladder.maxs[0]) / 2, (ladder.mins[1] + ladder.maxs[1]) / 2, (ladder.mins[2] + ladder.maxs[2]) / 2];
    ps.movetype = MOVETYPE_FLY;
    const floor = [ps.origin[0], ps.origin[1], ps.origin[2] + PLAYER_MINS[ps.usehull][2] - 1];
    const onFloor = this.world.pointContents(floor) === CONTENTS.SOLID;
    const tr = this.world.traceEnt(ladder, ps.origin, center, 0);
    if (tr.fraction !== 1 && !tr.startsolid) {
      const { forward: vpn, right: vright } = angleVectors(this.pitch, this.yaw);
      let fwd = 0, rgt = 0;
      const cs = MOVE.climbSpeed;
      if (this.buttons & BTN.BACK) fwd -= cs;
      if (this.buttons & BTN.FORWARD) fwd += cs;
      if (this.buttons & BTN.LEFT) rgt -= cs;
      if (this.buttons & BTN.RIGHT) rgt += cs;
      const n = tr.normal;
      if (this.buttons & BTN.JUMP) {
        ps.movetype = MOVETYPE_WALK;
        ps.velocity[0] = n[0] * 270; ps.velocity[1] = n[1] * 270; ps.velocity[2] = n[2] * 270;
      } else if (fwd !== 0 || rgt !== 0) {
        const velocity = [vpn[0] * fwd + vright[0] * rgt, vpn[1] * fwd + vright[1] * rgt, vpn[2] * fwd + vright[2] * rgt];
        const perp = cross([0, 0, 1], n);
        normalize(perp);
        const normal = dot(velocity, n);
        const crossv = [n[0] * normal, n[1] * normal, n[2] * normal];
        const lateral = [velocity[0] - crossv[0], velocity[1] - crossv[1], velocity[2] - crossv[2]];
        const tmp = cross(n, perp);
        ps.velocity[0] = lateral[0] - normal * tmp[0];
        ps.velocity[1] = lateral[1] - normal * tmp[1];
        ps.velocity[2] = lateral[2] - normal * tmp[2];
        if (onFloor && normal > 0) {
          ps.velocity[0] += cs * n[0]; ps.velocity[1] += cs * n[1]; ps.velocity[2] += cs * n[2];
        }
      } else {
        ps.velocity[0] = ps.velocity[1] = ps.velocity[2] = 0;
      }
    }
  }

  dropPunchAngle() {
    const p = this.ps.punch;
    let len = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
    if (!len) return;
    const nx = p[0] / len, ny = p[1] / len, nz = p[2] / len;
    len -= (10 + len * 0.5) * this.frametime;
    if (len < 0) len = 0;
    p[0] = nx * len; p[1] = ny * len; p[2] = nz * len;
  }

  run() {
    const ps = this.ps;
    const msec = this.frametime * 1000;
    // Reduce timers
    if (ps.duckTime > 0) { ps.duckTime -= msec; if (ps.duckTime < 0) ps.duckTime = 0; }
    if (ps.stamina > 0) { ps.stamina -= msec; if (ps.stamina < 0) ps.stamina = 0; }
    this.dropPunchAngle();

    this.checkVelocity();
    if (this.checkStuck()) return this.events;

    this.categorizePosition();
    if (ps.onground === -1) ps.fallVelocity = -ps.velocity[2];

    const ladder = this.world.ladderAt(ps.origin, ps.usehull);
    this.events.ladder = !!ladder;

    this.duck();

    if (ladder) this.ladderMove(ladder);
    else if (ps.movetype !== MOVETYPE_WALK) ps.movetype = MOVETYPE_WALK;

    if (ps.movetype === MOVETYPE_FLY) {
      if (!(this.buttons & BTN.JUMP)) ps.oldButtons &= ~BTN.JUMP;
      this.flyMove();
    } else {
      this.addCorrectGravity();
      if (this.buttons & BTN.JUMP) {
        if (!ladder) this.jump();
      } else {
        ps.oldButtons &= ~BTN.JUMP;
      }
      if (ps.onground !== -1) {
        ps.velocity[2] = 0;
        this.friction();
      }
      this.checkVelocity();
      if (ps.onground !== -1) {
        this.walkMove();
        if (this.follows) this.stepDown();
      } else {
        this.airMove();
      }
      this.categorizePosition();
      this.checkVelocity();
      this.fixupGravityVelocity();
      if (ps.onground !== -1) ps.velocity[2] = 0;
      if (ps.onground !== -1) {
        if (ps.fallVelocity > 0) this.events.landed = ps.fallVelocity;
        ps.fallVelocity = 0;
      }
    }
    return this.events;
  }
}

// cmd: { buttons, fmove, smove, pitch, yaw }
// opts: { maxspeed, boxes, follows }: see stepDown for the last one
export function playerMove(ps, cmd, world, opts) {
  // Like GoldSrc, oldButtons only tracks JUMP and DUCK (maintained inside the move code).
  const pm = new PM(ps, cmd, world, opts);
  return pm.run();
}

// Movement intent from buttons (keyboard), like CL_CreateMove: +/-400 per axis, walk scales by 0.52 of max speed.
export function moveFromButtons(buttons, maxspeed) {
  let f = 0, s = 0;
  if (buttons & BTN.FORWARD) f += 1;
  if (buttons & BTN.BACK) f -= 1;
  if (buttons & BTN.RIGHT) s += 1;
  if (buttons & BTN.LEFT) s -= 1;
  let speed = MOVE.forwardspeed;
  if (buttons & BTN.WALK) speed = maxspeed * MOVE.walkFactor;
  return { fmove: f * speed, smove: s * speed };
}
