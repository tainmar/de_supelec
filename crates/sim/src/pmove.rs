//! Player movement, ported from the Half-Life / Counter-Strike 1.6 pm_shared code.
//! Deterministic: the server and the browser get the same result from the same commands.
use crate::collision::{NOTHING, Part, PlayerBox, Trace, World};
use crate::constants::{PLAYER_MINS, TICK_DT, VIEW_DUCK, VIEW_STAND, btn, mv};
use crate::mapdata::contents;
use crate::math::{V3, angle_vectors, cross, dot};

const STOP_EPSILON: f64 = 0.1;
const MAX_CLIP_PLANES: usize = 5;
pub const WALK: u8 = 0;
pub const FLY: u8 = 1; // on a ladder

#[derive(Clone, Debug, PartialEq)]
pub struct Body {
    pub origin: V3,
    pub velocity: V3,
    pub usehull: usize,
    pub ducking: bool,
    pub in_duck: bool,
    pub duck_time: f64,
    pub view_ofs: f64,
    /// what one stands on, as traces name it; NOTHING in the air
    pub onground: i64,
    pub old_buttons: i32,
    pub stamina: f64,
    pub fall_velocity: f64,
    pub movetype: u8,
    pub punch: V3,
}

impl Default for Body {
    fn default() -> Self {
        Self {
            origin: [0.0; 3],
            velocity: [0.0; 3],
            usehull: 0,
            ducking: false,
            in_duck: false,
            duck_time: 0.0,
            view_ofs: VIEW_STAND,
            onground: NOTHING,
            old_buttons: 0,
            stamina: 0.0,
            fall_velocity: 0.0,
            movetype: WALK,
            punch: [0.0; 3],
        }
    }
}

impl Body {
    pub fn in_air(&self) -> bool {
        self.onground == NOTHING
    }
    pub fn eye(&self) -> V3 {
        [self.origin[0], self.origin[1], self.origin[2] + self.view_ofs]
    }
}

#[derive(Clone, Copy, Debug)]
pub struct MoveCmd {
    pub buttons: i32,
    pub fmove: f64,
    pub smove: f64,
    pub pitch: f64,
    pub yaw: f64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Moved {
    /// speed of the fall that ends here, or 0
    pub landed: f64,
    pub jumped: bool,
}

fn normalize(v: &mut V3) -> f64 {
    let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    if l != 0.0 {
        let il = 1.0 / l;
        for x in v {
            *x *= il;
        }
    }
    l
}

fn clip_velocity(v: V3, normal: V3) -> V3 {
    let backoff = dot(v, normal);
    [0, 1, 2].map(|i| {
        let c = v[i] - normal[i] * backoff;
        if c > -STOP_EPSILON && c < STOP_EPSILON { 0.0 } else { c }
    })
}

fn stamina_ratio(stamina: f64) -> f64 {
    (100.0 - stamina * 0.001 * 19.0) * 0.01
}

struct Move<'a> {
    ps: &'a mut Body,
    world: &'a World,
    boxes: &'a [PlayerBox],
    maxspeed: f64,
    follows: bool,
    cmd: MoveCmd,
    out: Moved,
}

const DUCK_DROP: f64 = PLAYER_MINS[1][2] - PLAYER_MINS[0][2];

impl Move<'_> {
    fn trace(&self, start: V3, end: V3) -> Trace {
        self.world.player_trace(start, end, self.ps.usehull, self.boxes)
    }

    fn check_velocity(&mut self) {
        for v in &mut self.ps.velocity {
            *v = if v.is_finite() { v.clamp(-mv::MAXVELOCITY, mv::MAXVELOCITY) } else { 0.0 };
        }
        for o in &mut self.ps.origin {
            if !o.is_finite() {
                *o = 0.0;
            }
        }
    }

    fn categorize_position(&mut self) {
        if self.ps.velocity[2] > 180.0 {
            self.ps.onground = NOTHING;
            return;
        }
        let o = self.ps.origin;
        let tr = self.trace(o, [o[0], o[1], o[2] - 2.0]);
        self.ps.onground = if tr.normal[2] < 0.7 { NOTHING } else { tr.ent.max(0) };
        if !self.ps.in_air() && !tr.startsolid && !tr.allsolid {
            self.ps.origin = tr.endpos;
        }
    }

    /// Returns whether the player is held in something, after trying small nudges, closest first.
    fn check_stuck(&mut self) -> bool {
        let base = self.ps.origin;
        if !self.trace(base, base).startsolid {
            return false;
        }
        for r in [1.0, 2.0, 3.0, 4.0, 8.0, 12.0, 16.0, 20.0, 24.0] {
            let nudges = [
                [0.0, 0.0, r],
                [0.0, 0.0, -r],
                [r, 0.0, 0.0],
                [-r, 0.0, 0.0],
                [0.0, r, 0.0],
                [0.0, -r, 0.0],
                [r, r, 0.0],
                [-r, r, 0.0],
                [r, -r, 0.0],
                [-r, -r, 0.0],
                [0.0, 0.0, r * 2.0],
            ];
            for c in nudges {
                let p = [base[0] + c[0], base[1] + c[1], base[2] + c[2]];
                if !self.trace(p, p).startsolid {
                    self.ps.origin = p;
                    return false;
                }
            }
        }
        true
    }

    fn friction(&mut self) {
        let vel = self.ps.velocity;
        let speed = (vel[0] * vel[0] + vel[1] * vel[1] + vel[2] * vel[2]).sqrt();
        if speed < 0.1 {
            return;
        }
        let mut drop = 0.0;
        if !self.ps.in_air() {
            let o = self.ps.origin;
            let start = [o[0] + vel[0] / speed * 16.0, o[1] + vel[1] / speed * 16.0, o[2] + PLAYER_MINS[self.ps.usehull][2]];
            let tr = self.trace(start, [start[0], start[1], start[2] - 34.0]);
            let friction = if tr.fraction == 1.0 { mv::FRICTION * mv::EDGEFRICTION } else { mv::FRICTION };
            let control = if speed < mv::STOPSPEED { mv::STOPSPEED } else { speed };
            drop += control * friction * TICK_DT;
        }
        let mut newspeed = speed - drop;
        if newspeed < 0.0 {
            newspeed = 0.0;
        }
        newspeed /= speed;
        self.ps.velocity = vel.map(|v| v * newspeed);
    }

    // limit: the speed one can reach along wishdir; push: how fast one gets there
    fn accelerate(&mut self, wishdir: V3, limit: f64, push: f64) {
        let v = &mut self.ps.velocity;
        let addspeed = limit - dot(*v, wishdir);
        if addspeed <= 0.0 {
            return;
        }
        let accelspeed = if push > addspeed { addspeed } else { push };
        for k in 0..3 {
            v[k] += accelspeed * wishdir[k];
        }
    }

    fn fly_move(&mut self) {
        let mut planes: Vec<V3> = Vec::with_capacity(MAX_CLIP_PLANES);
        let mut original = self.ps.velocity;
        let primal = self.ps.velocity;
        let mut all_fraction = 0.0;
        let mut time_left = TICK_DT;

        for _ in 0..4 {
            let v = self.ps.velocity;
            if v == [0.0; 3] {
                break;
            }
            let o = self.ps.origin;
            let tr = self.trace(o, [o[0] + time_left * v[0], o[1] + time_left * v[1], o[2] + time_left * v[2]]);
            all_fraction += tr.fraction;
            if tr.allsolid {
                self.ps.velocity = [0.0; 3];
                return;
            }
            if tr.fraction > 0.0 {
                self.ps.origin = tr.endpos;
                original = v;
                planes.clear();
            }
            if tr.fraction == 1.0 {
                break;
            }
            time_left -= time_left * tr.fraction;
            if planes.len() >= MAX_CLIP_PLANES {
                self.ps.velocity = [0.0; 3];
                break;
            }
            planes.push(tr.normal);

            if self.ps.movetype == WALK && self.ps.in_air() {
                let mut new_vel = [0.0; 3];
                for p in &planes {
                    new_vel = clip_velocity(original, *p);
                    if p[2] > 0.7 {
                        original = new_vel;
                    }
                }
                self.ps.velocity = new_vel;
                original = new_vel;
            } else {
                let mut clear = false;
                for (i, p) in planes.iter().enumerate() {
                    self.ps.velocity = clip_velocity(original, *p);
                    let v = self.ps.velocity;
                    if planes.iter().enumerate().all(|(j, q)| j == i || dot(v, *q) >= 0.0) {
                        clear = true;
                        break;
                    }
                }
                if !clear {
                    if planes.len() != 2 {
                        self.ps.velocity = [0.0; 3];
                        break;
                    }
                    let dir = cross(planes[0], planes[1]);
                    let d = dot(dir, self.ps.velocity);
                    self.ps.velocity = dir.map(|x| x * d);
                }
                if dot(self.ps.velocity, primal) <= 0.0 {
                    self.ps.velocity = [0.0; 3];
                    break;
                }
            }
        }
        if all_fraction == 0.0 {
            self.ps.velocity = [0.0; 3];
        }
    }

    /// Where the player wants to go, and how fast.
    fn wish(&self) -> (V3, f64) {
        let axes = angle_vectors(self.cmd.pitch, self.cmd.yaw);
        let (mut forward, mut right) = (axes.forward, axes.right);
        forward[2] = 0.0;
        right[2] = 0.0;
        normalize(&mut forward);
        normalize(&mut right);
        let (f, s) = (self.cmd.fmove, self.cmd.smove);
        let mut dir = [forward[0] * f + right[0] * s, forward[1] * f + right[1] * s, 0.0];
        let speed = normalize(&mut dir);
        (dir, if speed > self.maxspeed { self.maxspeed } else { speed })
    }

    fn walk_move(&mut self) {
        let (wishdir, wishspeed) = self.wish();
        self.ps.velocity[2] = 0.0;
        self.accelerate(wishdir, wishspeed, mv::ACCELERATE * TICK_DT * wishspeed);
        self.ps.velocity[2] = 0.0;

        // CS 1.6: landing / jump stamina slows horizontal movement.
        if self.ps.stamina > 0.0 {
            let ratio = stamina_ratio(self.ps.stamina);
            self.ps.velocity[0] *= ratio;
            self.ps.velocity[1] *= ratio;
        }

        let v = self.ps.velocity;
        if (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt() < 1.0 {
            self.ps.velocity = [0.0; 3];
            return;
        }

        let original = self.ps.origin;
        let tr = self.trace(original, [original[0] + v[0] * TICK_DT, original[1] + v[1] * TICK_DT, original[2]]);
        if tr.fraction == 1.0 {
            self.ps.origin = tr.endpos;
            return;
        }

        // Along the obstacle, or over it if that goes further.
        self.fly_move();
        let (down, downvel) = (self.ps.origin, self.ps.velocity);
        self.ps.origin = original;
        self.ps.velocity = v;
        self.move_free([original[0], original[1], original[2] + mv::STEPSIZE]);
        self.fly_move();

        let o = self.ps.origin;
        let tr = self.move_free([o[0], o[1], o[2] - mv::STEPSIZE]);
        let far = |p: V3| (p[0] - original[0]) * (p[0] - original[0]) + (p[1] - original[1]) * (p[1] - original[1]);
        if tr.normal[2] < 0.7 || far(down) > far(self.ps.origin) {
            self.ps.origin = down;
            self.ps.velocity = downvel;
        } else {
            self.ps.velocity[2] = downvel[2];
        }
    }

    /// On the campus, the feet follow the stairs down as they do up. In a match one falls from each step to the next, as in
    /// CS 1.6.
    fn step_down(&mut self) {
        let o = self.ps.origin;
        let tr = self.trace(o, [o[0], o[1], o[2] - mv::STEPSIZE]);
        if tr.fraction < 1.0 && !tr.startsolid && !tr.allsolid && tr.normal[2] >= 0.7 {
            self.ps.origin = tr.endpos;
        }
    }

    /// Goes there, as far as nothing is in the way.
    fn move_free(&mut self, to: V3) -> Trace {
        let tr = self.trace(self.ps.origin, to);
        if !tr.startsolid && !tr.allsolid {
            self.ps.origin = tr.endpos;
        }
        tr
    }

    fn half_gravity(&mut self) {
        self.ps.velocity[2] -= mv::GRAVITY * 0.5 * TICK_DT;
        self.check_velocity();
    }

    fn jump(&mut self) {
        let held = self.ps.old_buttons & btn::JUMP != 0;
        self.ps.old_buttons |= btn::JUMP;
        if self.ps.in_air() || held {
            return;
        }
        self.ps.onground = NOTHING;
        self.ps.velocity[2] = mv::JUMP_SPEED;
        if self.ps.stamina > 0.0 {
            self.ps.velocity[2] *= stamina_ratio(self.ps.stamina);
        }
        self.ps.stamina = 1315.789429;
        self.half_gravity();
        self.out.jumped = true;
    }

    fn unduck(&mut self) {
        let mut o = self.ps.origin;
        if !self.ps.in_air() {
            o[2] += DUCK_DROP;
        }
        if self.world.stuck(o, 0, self.boxes) {
            return; // no room to stand up yet
        }
        self.ps.usehull = 0;
        self.ps.ducking = false;
        self.ps.in_duck = false;
        self.ps.view_ofs = VIEW_STAND;
        self.ps.duck_time = 0.0;
        self.ps.origin = o;
        self.categorize_position();
    }

    fn duck(&mut self) {
        let buttons = self.cmd.buttons;
        let pressed = (self.ps.old_buttons ^ buttons) & buttons & btn::DUCK != 0;
        let held = buttons & btn::DUCK != 0;
        if held {
            self.ps.old_buttons |= btn::DUCK;
        } else {
            self.ps.old_buttons &= !btn::DUCK;
        }
        if self.ps.ducking {
            self.cmd.fmove *= mv::DUCK_FACTOR;
            self.cmd.smove *= mv::DUCK_FACTOR;
        }
        if !held {
            if self.ps.in_duck || self.ps.ducking {
                self.unduck();
            }
            return;
        }
        if pressed && !self.ps.ducking {
            self.ps.duck_time = 1000.0;
            self.ps.in_duck = true;
        }
        if !self.ps.in_duck {
            return;
        }
        let time = (1.0 - self.ps.duck_time / 1000.0).max(0.0);
        if self.ps.duck_time / 1000.0 <= 1.0 - mv::DUCK_TIME || self.ps.in_air() {
            self.ps.usehull = 1;
            self.ps.view_ofs = VIEW_DUCK;
            self.ps.ducking = true;
            self.ps.in_duck = false;
            if !self.ps.in_air() {
                // Never gets stuck: the ducked box is contained in the standing one.
                self.ps.origin[2] -= DUCK_DROP;
                self.categorize_position();
            }
        } else {
            let v = 1.0 / mv::DUCK_TIME * time;
            let sq = v * v;
            let fraction = 3.0 * sq - 2.0 * sq * v;
            self.ps.view_ofs = (VIEW_DUCK - DUCK_DROP) * fraction + VIEW_STAND * (1.0 - fraction);
        }
    }

    fn ladder_move(&mut self, ladder: &Part) {
        let o = self.ps.origin;
        self.ps.movetype = FLY;
        let floor = [o[0], o[1], o[2] + PLAYER_MINS[self.ps.usehull][2] - 1.0];
        let on_floor = self.world.point_contents(floor) == contents::SOLID;
        // The size of the player does not matter to know which way the ladder faces.
        let tr = self.world.trace_part(ladder, o, ladder.centre(), None);
        if tr.fraction == 1.0 || tr.startsolid {
            return;
        }
        let axes = angle_vectors(self.cmd.pitch, self.cmd.yaw);
        let held = |b: i32| if self.cmd.buttons & b != 0 { mv::CLIMB_SPEED } else { 0.0 };
        let fwd = held(btn::FORWARD) - held(btn::BACK);
        let rgt = held(btn::RIGHT) - held(btn::LEFT);
        let n = tr.normal;
        if self.cmd.buttons & btn::JUMP != 0 {
            self.ps.movetype = WALK;
            self.ps.velocity = n.map(|x| x * 270.0);
        } else if fwd != 0.0 || rgt != 0.0 {
            let velocity = [0, 1, 2].map(|k| axes.forward[k] * fwd + axes.right[k] * rgt);
            let mut perp = cross([0.0, 0.0, 1.0], n);
            normalize(&mut perp);
            let normal = dot(velocity, n);
            let tmp = cross(n, perp);
            self.ps.velocity = [0, 1, 2].map(|k| velocity[k] - n[k] * normal - normal * tmp[k]);
            if on_floor && normal > 0.0 {
                for k in 0..3 {
                    self.ps.velocity[k] += mv::CLIMB_SPEED * n[k];
                }
            }
        } else {
            self.ps.velocity = [0.0; 3];
        }
    }

    fn drop_punch_angle(&mut self) {
        let p = &mut self.ps.punch;
        let len = (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt();
        if len == 0.0 {
            return;
        }
        let less = (len - (10.0 + len * 0.5) * TICK_DT).max(0.0);
        *p = p.map(|x| x / len * less);
    }

    fn run(mut self) -> Moved {
        let msec = TICK_DT * 1000.0;
        self.ps.duck_time = (self.ps.duck_time - msec).max(0.0);
        self.ps.stamina = (self.ps.stamina - msec).max(0.0);
        self.drop_punch_angle();

        self.check_velocity();
        if self.check_stuck() {
            return self.out;
        }

        self.categorize_position();
        if self.ps.in_air() {
            self.ps.fall_velocity = -self.ps.velocity[2];
        }

        let world = self.world;
        let ladder = world.ladder_at(self.ps.origin, self.ps.usehull);
        self.duck();
        match ladder {
            Some(l) => self.ladder_move(l),
            None => self.ps.movetype = WALK,
        }

        let jump = self.cmd.buttons & btn::JUMP != 0;
        if self.ps.movetype == FLY {
            if !jump {
                self.ps.old_buttons &= !btn::JUMP;
            }
            self.fly_move();
            return self.out;
        }
        self.half_gravity();
        if !jump {
            self.ps.old_buttons &= !btn::JUMP;
        } else if ladder.is_none() {
            self.jump();
        }
        if !self.ps.in_air() {
            self.ps.velocity[2] = 0.0;
            self.friction();
        }
        self.check_velocity();
        if self.ps.in_air() {
            let (wishdir, wishspeed) = self.wish();
            self.accelerate(wishdir, wishspeed.min(30.0), mv::AIRACCELERATE * wishspeed * TICK_DT);
            self.fly_move();
        } else {
            self.walk_move();
            if self.follows {
                self.step_down();
            }
        }
        self.categorize_position();
        self.check_velocity();
        self.half_gravity();
        if !self.ps.in_air() {
            self.ps.velocity[2] = 0.0;
            if self.ps.fall_velocity > 0.0 {
                self.out.landed = self.ps.fall_velocity;
            }
            self.ps.fall_velocity = 0.0;
        }
        self.out
    }
}

/// Moves a player by one command. Like GoldSrc, old_buttons only tracks JUMP and DUCK. follows: see step_down.
pub fn player_move(ps: &mut Body, cmd: MoveCmd, world: &World, maxspeed: f64, boxes: &[PlayerBox], follows: bool) -> Moved {
    Move { ps, world, boxes, maxspeed, follows, cmd, out: Moved::default() }.run()
}

/// Movement intent from buttons, like CL_CreateMove: +/-400 per axis, walking is 0.52 of the maximum speed.
pub fn move_from_buttons(buttons: i32, maxspeed: f64) -> (f64, f64) {
    let held = |b: i32| if buttons & b != 0 { 1.0 } else { 0.0 };
    let speed = if buttons & btn::WALK != 0 { maxspeed * mv::WALK_FACTOR } else { mv::FORWARDSPEED };
    ((held(btn::FORWARD) - held(btn::BACK)) * speed, (held(btn::RIGHT) - held(btn::LEFT)) * speed)
}
