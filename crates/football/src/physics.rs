//! How the ball and the bodies move.
use crate::*;

const GRAVITY: f32 = 9.81;
pub const ROLL: f32 = 2.0; // what the ground takes from a rolling ball, m/s²
const POST_R: f32 = 0.05;

impl Match {
    pub(crate) fn move_ball(&mut self) {
        if let Some(p) = self.ball.owner {
            self.carry(p as usize);
            self.ball.loose = 0.0;
            return;
        }
        self.ball.loose += DT;
        let speed = self.ball.vel.len();
        let steps = (speed * DT / 0.08).ceil().clamp(1.0, 8.0);
        let dt = DT / steps;
        for _ in 0..steps as u32 {
            self.fly(dt);
        }
    }

    fn fly(&mut self, dt: f32) {
        let b = &mut self.ball;
        let was = (b.pos, b.z);
        b.pos += b.vel * dt;
        if b.z > BALL_R + 0.01 || b.vz > 0.0 {
            b.vz -= GRAVITY * dt;
            b.z += b.vz * dt;
            b.vel = b.vel * (1.0 - 0.12 * dt);
        } else {
            let v = b.vel.len();
            b.vel = b.vel.unit() * (v - (ROLL + 0.02 * v * v) * dt).max(0.0);
        }
        if b.z < BALL_R {
            b.z = BALL_R;
            if b.vz < -1.2 {
                self.events.push(Event::Bounce { speed: -b.vz });
                b.vz *= -0.58;
                b.vel = b.vel * 0.9;
            } else {
                b.vz = 0.0;
            }
        }
        // the walls of the gym
        for (pos, vel, wall) in [(&mut b.pos.0, &mut b.vel.0, WALL_X - BALL_R), (&mut b.pos.1, &mut b.vel.1, WALL_Y - BALL_R)] {
            if pos.abs() > wall {
                *pos = wall.copysign(*pos);
                if *vel * *pos > 0.0 {
                    if vel.abs() > 1.0 {
                        self.events.push(Event::Bounce { speed: vel.abs() });
                    }
                    *vel *= -0.7;
                }
            }
        }
        self.meet_goal(was);
    }

    /// Posts, bar and nets. `was`: where the ball was before this step.
    fn meet_goal(&mut self, was: (V2, f32)) {
        let b = &mut self.ball;
        let s = 1f32.copysign(b.pos.0);
        let depth = b.pos.0.abs() - GOAL_X;
        if depth < -0.3 {
            return;
        }
        let r = BALL_R + POST_R;
        for y in [-GOAL_Y - POST_R, GOAL_Y + POST_R] {
            let d = b.pos - V2(GOAL_X * s, y);
            if b.z < GOAL_Z + POST_R && d.len() < r && b.vel.dot(d) < 0.0 {
                let n = d.unit();
                self.events.push(Event::Post { speed: b.vel.len() });
                b.pos = V2(GOAL_X * s, y) + n * r;
                b.vel = (b.vel - n * (2.0 * b.vel.dot(n))) * 0.75;
            }
        }
        if b.pos.1.abs() < GOAL_Y + POST_R {
            let (dx, dz) = (depth * s, b.z - GOAL_Z - POST_R);
            let l = dx.hypot(dz);
            if l < r && b.vel.0 * dx + b.vz * dz < 0.0 {
                let (nx, nz) = (dx / l.max(1e-4), dz / l.max(1e-4));
                let k = 1.75 * (b.vel.0 * nx + b.vz * nz);
                self.events.push(Event::Post { speed: b.vel.len() });
                b.vel.0 -= k * nx;
                b.vz -= k * nz;
                b.pos.0 = GOAL_X * s + nx * r;
                b.z = GOAL_Z + POST_R + nz * r;
            }
        }
        if depth < 0.0 {
            return;
        }
        // the nets stop the ball on both sides
        let inside = was.0.1.abs() < GOAL_Y && was.1 < GOAL_Z;
        if inside {
            let side = GOAL_Y - BALL_R;
            if b.pos.1.abs() > side {
                b.pos.1 = side.copysign(b.pos.1);
                b.vel = V2(b.vel.0 * 0.6, b.vel.1 * -0.15);
            }
            if b.z > GOAL_Z - BALL_R {
                b.z = GOAL_Z - BALL_R;
                b.vz = b.vz.min(0.0) * 0.2;
            }
            if depth > 0.85 {
                b.pos.0 = (GOAL_X + 0.85) * s;
                b.vel = V2(b.vel.0 * -0.12, b.vel.1 * 0.4);
            }
        } else if b.pos.1.abs() < GOAL_Y + BALL_R && b.z < GOAL_Z + BALL_R {
            if was.1 >= GOAL_Z {
                // on the roof of the goal: it rolls back to the pitch
                b.z = GOAL_Z + BALL_R;
                b.vz = b.vz.abs() * 0.3;
                b.vel.0 = -1.6 * s;
            } else {
                b.pos.1 = (GOAL_Y + BALL_R).copysign(was.0.1);
                b.vel.1 *= -0.3;
            }
        }
    }

    /// The ball stays at the feet of its owner: near when turning, further with each stride of a sprint.
    fn carry(&mut self, p: usize) {
        let pl = self.players[p];
        let f = V2::angle(pl.face);
        let b = &mut self.ball;
        if pl.act == Act::Hold {
            b.pos = pl.pos + f * 0.32;
            b.z = 1.05;
            b.vel = pl.vel;
            return;
        }
        if let Some((at, z)) = self.trick_ball(p) {
            let b = &mut self.ball;
            b.vel = (at - b.pos) * (1.0 / DT);
            b.vel = b.vel.cap(16.0);
            b.pos += b.vel * DT;
            (b.z, b.vz) = (z, 0.0);
            self.keep_in(p);
            return;
        }
        let b = &mut self.ball;
        let speed = pl.vel.len();
        let stride = 0.5 + 0.5 * (pl.held * 9.0).sin();
        let want = pl.pos + f * (0.42 + speed * (0.035 + 0.035 * stride));
        b.vel = pl.vel + (want - b.pos) * 14.0;
        b.pos += b.vel * DT;
        b.z = (b.z - 4.0 * DT).max(BALL_R);
        b.vz = 0.0;
        self.keep_in(p);
    }

    /// A ball at somebody's feet stays on the pitch and out of the goals.
    fn keep_in(&mut self, p: usize) {
        let (pl, b) = (self.players[p], &mut self.ball);
        b.pos.0 = b.pos.0.clamp(-WALL_X + BALL_R, WALL_X - BALL_R);
        b.pos.1 = b.pos.1.clamp(-WALL_Y + BALL_R, WALL_Y - BALL_R);
        // not into the goal, nor through its side
        if b.pos.0.abs() > GOAL_X - 0.05 && b.pos.1.abs() < GOAL_Y + 0.15 {
            if pl.pos.0.abs() < GOAL_X {
                b.pos.0 = (GOAL_X - 0.05).copysign(b.pos.0);
            } else {
                b.pos.1 = (GOAL_Y + 0.15).copysign(pl.pos.1);
            }
        }
    }

    pub(crate) fn part_bodies(&mut self) {
        for a in 0..PLAYERS {
            for b in a + 1..PLAYERS {
                let d = self.players[b].pos - self.players[a].pos;
                let l = d.len();
                if l >= 2.0 * BODY_R {
                    continue;
                }
                let push = if l > 1e-3 { d * ((2.0 * BODY_R - l) * 0.5 / l) } else { V2(0.0, BODY_R) };
                self.players[a].pos += -push;
                self.players[b].pos += push;
            }
        }
        for pl in &mut self.players {
            let p = &mut pl.pos;
            p.0 = p.0.clamp(-WALL_X + BODY_R, WALL_X - BODY_R);
            p.1 = p.1.clamp(-WALL_Y + BODY_R, WALL_Y - BODY_R);
            // nobody runs into the goals: they are against the wall, and a player would stay in the net
            let deep = p.0.abs() - (GOAL_X - 0.1);
            let across = GOAL_Y + BODY_R - p.1.abs();
            if deep > 0.0 && across > 0.0 {
                if deep < across {
                    p.0 = (GOAL_X - 0.1).copysign(p.0);
                } else {
                    p.1 = (GOAL_Y + BODY_R).copysign(p.1);
                }
            }
        }
    }

    /// Where the ball will be in `t` seconds if nobody touches it. Good enough to run to it: walls, no goals.
    pub fn ball_in(&self, t: f32) -> V2 {
        let b = &self.ball;
        let v = b.vel.len();
        let air = if b.z > 0.3 { ((b.vz + (b.vz * b.vz + 2.0 * GRAVITY * b.z).sqrt()) / GRAVITY).min(t) } else { 0.0 };
        let roll = (t - air).min(v / ROLL);
        let p = b.pos + b.vel.unit() * (v * (air + roll) - 0.5 * ROLL * roll * roll);
        let fold = |x: f32, w: f32| if x.abs() > w { (w - (x.abs() - w) * 0.7).copysign(x) } else { x };
        V2(fold(p.0, WALL_X - 0.2), fold(p.1, WALL_Y - 0.2))
    }
}

/// Speed to give a rolling ball for it to cover `d` and arrive at `end`.
pub fn roll_speed(d: f32, end: f32) -> f32 {
    (end * end + 2.0 * (ROLL + 0.9) * d).sqrt()
}

/// Vertical speed for a ball at height `z` to be at height `to` after `t` seconds.
pub fn rise(z: f32, to: f32, t: f32) -> f32 {
    (to - z) / t + 0.5 * GRAVITY * t
}
