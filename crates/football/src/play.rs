//! What the people playing ask for, and what the players do about it: running, passing, shooting, tackling.
use crate::math::{to_segment, turn};
use crate::physics::{rise, roll_speed};
use crate::*;

const JOG: f32 = 4.7;
const SPRINT: f32 = 6.5;
const REACH: f32 = 0.62; // from the body to a ball it can control
const FULL_POWER: f32 = 0.6; // seconds of holding the button

impl Match {
    pub(crate) fn read_humans(&mut self, live: bool) {
        for slot in 0..HUMANS {
            let h = self.humans[slot];
            if !h.used {
                continue;
            }
            if h.away || !live {
                (self.humans[slot].was, self.humans[slot].charge) = (if live { 0xff } else { h.input.buttons }, Kick::None);
                continue;
            }
            let (now, p) = (h.input.buttons, h.player as usize);
            let (down, up) = (now & !h.was, h.was & !now);
            self.humans[slot].was = now;
            let owner = self.ball.owner.map(|o| o as usize);
            if owner.is_some_and(|o| team_of(o) != h.team as usize) {
                self.humans[slot].charge = Kick::None;
                self.wants[p].0 = Kick::None;
                if down & button::SHOOT != 0 {
                    self.tackle(p, h.input, false);
                }
                if down & button::TRICK != 0 {
                    self.tackle(p, h.input, true);
                }
                if down & button::PASS != 0 {
                    self.change_player(slot);
                }
                continue;
            }
            let mine = owner == Some(p)
                || (owner.is_none() && (self.ball.target == Some(p as u8) || self.players[p].pos.dist(self.ball_in(0.25)) < 3.5));
            if down & button::PASS != 0 && !mine {
                if owner.is_some() {
                    self.call[h.team as usize] = (p as u8, 1.0);
                } else {
                    self.change_player(slot);
                }
                continue;
            }
            if down & button::TRICK != 0 && owner == Some(p) && self.trick(p, h.input.dir, now & button::SPRINT != 0) {
                self.humans[slot].charge = Kick::None; // a shot held then let go of: a feint
            }
            for (bit, kick) in [(button::PASS, Kick::Pass), (button::THROUGH, Kick::Through), (button::SHOOT, Kick::Shoot)] {
                let h = &mut self.humans[slot];
                if down & bit != 0 && mine {
                    (h.charge, h.charge_t) = (kick, 0.0);
                } else if up & bit != 0 && h.charge == kick {
                    h.charge = Kick::None;
                    self.wants[p] = (kick, (h.charge_t / FULL_POWER).min(1.0), 0.7);
                }
            }
            self.humans[slot].charge_t += DT;
        }
        for c in &mut self.call {
            c.1 -= DT;
        }
        for p in 0..PLAYERS {
            let (kick, power, left) = self.wants[p];
            if kick == Kick::None {
                continue;
            }
            self.wants[p].2 -= DT;
            if left <= 0.0 {
                self.wants[p].0 = Kick::None;
            } else if self.can_kick(p) {
                let stick = self.human_of(p).map_or(V2::ZERO, |h| self.humans[h].input.dir);
                self.kick(p, kick, power, stick);
            }
        }
    }

    /// How far the button of a kick has been held, for the gauge: 0 to 1.
    pub fn charge(&self, slot: usize) -> f32 {
        let h = &self.humans[slot];
        if h.charge == Kick::None { 0.0 } else { (h.charge_t / FULL_POWER).min(1.0) }
    }

    fn can_kick(&self, p: usize) -> bool {
        let (b, pl) = (&self.ball, &self.players[p]);
        match b.owner {
            Some(o) => o as usize == p,
            None => pl.hands_off <= 0.0 && b.z < 1.7 && pl.pos.dist(b.pos) < 0.85 && matches!(pl.act, Act::None | Act::Kick),
        }
    }

    /// Someone who plays alone in their team is always the one that matters. With friends, each keeps their player.
    fn alone(&self, team: usize) -> Option<usize> {
        let mut all = (0..HUMANS).filter(|&s| self.humans[s].used && self.humans[s].team as usize == team);
        let first = all.next()?;
        all.next().is_none().then_some(first)
    }

    fn change_player(&mut self, slot: usize) {
        let h = self.humans[slot];
        let ball = self.ball_in(0.3);
        let own_goal = V2(-GOAL_X * side(h.team as usize), 0.0);
        // between the ball and one's own goal is better than behind the play
        let worth = |p: usize| {
            let q = self.players[p].pos;
            q.dist(ball) + if q.dist(own_goal) > ball.dist(own_goal) + 1.0 { 2.0 } else { 0.0 }
        };
        if let Some(p) = self.free_players(h.team).min_by(|&a, &b| worth(a).total_cmp(&worth(b))) {
            self.humans[slot].player = p as u8;
        }
    }

    pub(crate) fn input_of(&mut self, p: usize, live: bool) -> Input {
        let Some(slot) = self.human_of(p).filter(|&s| !self.humans[s].away) else { return self.bot(p, live) };
        let mut input = self.humans[slot].input;
        if !live {
            return input;
        }
        match self.ball.owner {
            Some(o) if team_of(o as usize) != team_of(p) && input.buttons & button::THROUGH != 0 => {
                input.dir = (self.ball.pos + self.players[o as usize].vel * 0.25 - self.players[p].pos).unit();
            }
            // the receiver of a pass goes to meet it
            None if self.ball.target == Some(p as u8) => {
                let to = (self.meeting_point(p).0 - self.players[p].pos).cap(1.0);
                input.dir = if input.dir.len() < 0.25 { to } else { input.dir.mix(to, 0.5) };
            }
            _ => {}
        }
        input
    }

    /// Where and when this player can reach a free ball.
    pub(crate) fn meeting_point(&self, p: usize) -> (V2, f32) {
        let from = self.players[p].pos + self.players[p].vel * 0.15;
        let mut t = 0.0;
        loop {
            let at = self.ball_in(t);
            if t >= 3.0 || from.dist(at) < 0.35 + 5.2 * t {
                return (at, t);
            }
            t += 0.12;
        }
    }

    pub(crate) fn move_player(&mut self, p: usize, input: Input) {
        let has_ball = self.ball.owner == Some(p as u8);
        let ball = self.ball.pos;
        let bot = self.human_of(p).is_none();
        let shield = if has_ball && !bot { self.closest_foe(p, 2.2).map(|q| self.players[q].pos) } else { None };
        let pl = &mut self.players[p];
        pl.act_t += DT;
        pl.hands_off -= DT;
        pl.safe -= DT;
        pl.rest -= DT;
        pl.held = if has_ball { pl.held + DT } else { 0.0 };
        let t = pl.act_t;
        let end = match pl.act {
            Act::None | Act::Hold => f32::MAX,
            Act::Kick => 0.28,
            Act::Tackle => 0.55,
            Act::Slide => 1.05,
            Act::Stumble => 0.45,
            Act::Fall => 1.0,
            Act::Dive => 0.95,
            Act::Beaten => 0.8,
            trick => crate::street::lasts(trick),
        };
        if t > end || (pl.act == Act::Hold && !has_ball) {
            (pl.act, pl.act_t) = (Act::None, 0.0);
        }

        let running = input.dir.len() > 0.6 && input.buttons & button::SPRINT != 0 && !pl.winded;
        pl.stamina = (pl.stamina + if running { -0.15 } else { 0.11 } * DT).clamp(0.0, 1.0);
        pl.winded = pl.stamina <= 0.0 || (pl.winded && pl.stamina < 0.25);

        let push = |pl: &mut Player, to: V2, a: f32| pl.vel += (to - pl.vel).cap(a * DT);
        match pl.act {
            Act::Tackle => {
                let v = if t < 0.24 { 6.6 } else { 0.8 };
                push(pl, pl.act_dir * v, 60.0);
            }
            Act::Slide => {
                let v = 7.8 * (1.0 - t / 0.65).max(0.0);
                push(pl, pl.act_dir * v, 50.0);
            }
            Act::Fall => push(pl, V2::ZERO, 12.0),
            Act::Dive => {
                let v = 3.6 * (1.0 - (t - 0.3).max(0.0) / 0.3).max(0.0);
                push(pl, pl.act_dir * v, 80.0);
            }
            Act::Nutmeg | Act::Elastico | Act::Roulette | Act::Flick => {
                push(pl, pl.act_dir * crate::street::speed(pl.act), 70.0);
            }
            _ => {
                let mut top = if running { SPRINT } else { JOG };
                top *= match pl.act {
                    Act::Stumble => 0.4,
                    Act::Beaten => 0.15,
                    Act::Kick => 0.75,
                    Act::Hold => 0.5,
                    _ => 1.0,
                };
                top *= if has_ball { 0.92 } else { 1.0 } * if bot { 0.95 } else { 1.0 };
                let want = input.dir.len();
                if has_ball && want > 0.1 {
                    // with the ball one turns first, then goes: slower at a sprint
                    let off = turn(pl.face, input.dir.to_angle());
                    let rate = if running { 8.0 } else { 15.0 } * DT;
                    pl.face += off.clamp(-rate, rate);
                    push(pl, V2::angle(pl.face) * (top * want * off.cos().max(0.3)), 32.0);
                } else {
                    push(pl, input.dir * top, if want < 0.1 { 20.0 } else { 27.0 });
                    let look = if pl.vel.len() > 1.2 { pl.vel.to_angle() } else { (ball - pl.pos).to_angle() };
                    if let Some(from) = shield {
                        // the ball on the far side of whoever wants it
                        pl.face += turn(pl.face, (pl.pos - from).to_angle()).clamp(-9.0 * DT, 9.0 * DT);
                    } else if !has_ball {
                        pl.face += turn(pl.face, look).clamp(-12.0 * DT, 12.0 * DT);
                    }
                }
            }
        }
        pl.pos += pl.vel * DT;
    }

    pub(crate) fn act(&mut self, p: usize, act: Act, dir: V2) {
        let pl = &mut self.players[p];
        (pl.act, pl.act_t, pl.act_dir) = (act, 0.0, dir);
        if dir != V2::ZERO {
            pl.face = dir.to_angle();
        }
    }

    /// Standing or sliding. It goes for the ball when it is near, or a phone could never aim it.
    pub(crate) fn tackle(&mut self, p: usize, input: Input, slide: bool) {
        let pl = self.players[p];
        if !matches!(pl.act, Act::None | Act::Kick) {
            return;
        }
        let ball = self.ball.pos + self.ball.vel * 0.1 - pl.pos;
        let ahead = if input.dir.len() > 0.3 { input.dir.unit() } else { V2::angle(pl.face) };
        let dir = if ball.len() < 2.6 { ball.unit() } else { ahead };
        self.act(p, if slide { Act::Slide } else { Act::Tackle }, dir);
    }

    pub(crate) fn dive(&mut self, p: usize, dir: V2, height: f32) {
        let face = self.players[p].face;
        self.act(p, Act::Dive, dir);
        self.players[p].face = face;
        self.players[p].act_z = height;
    }

    /// Someone gets the ball under control.
    pub(crate) fn take_ball(&mut self, p: usize) {
        let (old, new) = (self.ball.touched, p as u8);
        let b = &mut self.ball;
        if old != new {
            b.assist = (team_of(old as usize) == team_of(p)).then_some(old);
        }
        (b.owner, b.touched, b.target, b.shot, b.fire) = (Some(new), new, None, false, false);
        self.players[p].held = 0.0;
        let team = team_of(p);
        if let Some(s) = self.alone(team).filter(|_| !is_keeper(p)) {
            self.humans[s].player = new;
        }
        if let Some(s) = self.alone(1 - team).filter(|_| team_of(old as usize) != team) {
            let me = self.players[self.humans[s].player as usize].pos;
            let near = self.free_players(1 - team as u8).map(|q| self.players[q].pos.dist(self.ball.pos)).fold(f32::MAX, f32::min);
            if me.dist(self.ball.pos) > near + 2.5 {
                self.change_player(s);
            }
        }
    }

    fn lose_ball(&mut self, p: usize, act: Act) {
        self.act(p, act, V2::ZERO);
        self.players[p].hands_off = 0.5;
        self.wants[p].0 = Kick::None;
    }

    pub(crate) fn contest_ball(&mut self) {
        for p in 0..PLAYERS {
            let pl = self.players[p];
            let (until, reach) = match pl.act {
                Act::Tackle => (0.28, 0.72),
                Act::Slide => (0.6, 0.85),
                _ => continue,
            };
            if pl.act_t > until || pl.hands_off > 0.0 || self.ball.z > 0.8 || self.ball.pos.dist(pl.pos + pl.act_dir * 0.45) > reach
            {
                continue;
            }
            match self.ball.owner.map(|o| o as usize) {
                Some(q) if team_of(q) != team_of(p) && self.players[q].act != Act::Hold => {
                    let owner = self.players[q];
                    if owner.safe > 0.0 {
                        self.leave_behind(p);
                        self.add_style(q, 0.12);
                        self.events.push(Event::Tackle { player: p as u8, won: false });
                        continue;
                    }
                    // a body in between: one has to go round it, or to slide
                    if pl.act == Act::Tackle && self.shielded_from(q, p) {
                        continue;
                    }
                    self.add_style(p, 0.1);
                    self.lose_ball(q, if pl.act == Act::Slide { Act::Fall } else { Act::Stumble });
                    self.events.push(Event::Tackle { player: p as u8, won: true });
                }
                None => {}
                _ => continue,
            }
            if pl.act == Act::Slide {
                // the ball goes away, whoever is there gets it
                let b = &mut self.ball;
                (b.owner, b.target, b.touched, b.shot) = (None, None, p as u8, false);
                b.vel = pl.act_dir * 5.5;
                self.players[p].hands_off = 0.6;
            } else {
                self.players[p].act = Act::None;
                self.take_ball(p);
            }
            return;
        }
        match self.ball.owner {
            Some(o) => self.wrestle(o as usize),
            None => self.receive(),
        }
    }

    /// A goalkeeper takes the ball from the feet of whoever comes too close. The others have to tackle.
    fn wrestle(&mut self, q: usize) {
        if self.players[q].act == Act::Hold || self.players[q].safe > 0.0 {
            return;
        }
        let ball = self.ball.pos;
        let p = (1 - team_of(q)) * 5;
        let pl = self.players[p];
        let d = pl.pos.dist(ball);
        let first = d <= self.players[q].pos.dist(ball) + 0.05;
        if pl.act == Act::None && pl.hands_off <= 0.0 && d <= 0.55 && first && self.random() < 0.3 {
            self.lose_ball(q, Act::Stumble);
            self.take_ball(p);
        }
    }

    fn receive(&mut self) {
        let b = self.ball;
        let mut best = None;
        let mut least = f32::MAX;
        for (p, pl) in self.players.iter().enumerate() {
            if pl.hands_off > 0.0 {
                continue;
            }
            let d = match pl.act {
                Act::Dive => {
                    let (d, _) = to_segment(b.pos, pl.pos, pl.pos + pl.act_dir * (0.2 + 2.6 * pl.act_t).min(0.85)); // the arms take a moment to stretch
                    if d > 0.3 || b.z > 2.1 || (b.z - pl.act_z).abs() > 0.45 { continue } else { d }
                }
                Act::None | Act::Kick | Act::Tackle => {
                    let (reach, high) = if is_keeper(p) { (0.7, 2.1) } else { (REACH, 1.15) };
                    let d = pl.pos.dist(b.pos);
                    if d > reach || b.z > high { continue } else { d }
                }
                _ => continue,
            };
            if d < least {
                (best, least) = (Some(p), d);
            }
        }
        let Some(p) = best else { return };
        let speed = (b.vel - self.players[p].vel).len();
        if is_keeper(p) {
            self.save(p, speed);
        } else if b.fire && speed > 13.0 {
            // nobody stops that one with their legs
            self.act(p, Act::Fall, V2::ZERO);
            self.players[p].hands_off = 0.5;
            self.ball.vel = b.vel * 0.93;
            self.events.push(Event::Bounce { speed });
        } else if speed > 13.0 && b.target != Some(p as u8) {
            // too fast to control: it bounces off the legs
            let a = self.wobble() * 1.4;
            let away = V2::angle((-b.vel).to_angle() + a);
            self.ball.vel = away * (speed * 0.3);
            self.ball.vz = 1.5 * self.random();
            self.ball.shot = false;
            self.players[p].hands_off = 0.3;
            self.events.push(Event::Bounce { speed });
        } else {
            self.take_ball(p);
        }
    }

    fn save(&mut self, p: usize, speed: f32) {
        let own = side(team_of(p));
        let pl = self.players[p];
        let from_mate = team_of(self.ball.touched as usize) == team_of(p) && self.ball.touched as usize != p && !self.ball.shot;
        let slip = ((speed - 11.0) * 0.055).clamp(0.0, 0.75)
            + if pl.act == Act::Dive { 0.12 } else { 0.0 }
            + if self.ball.fire { 0.2 } else { 0.0 };
        if self.ball.shot && speed > 8.0 {
            self.events.push(Event::Save { player: p as u8 });
        }
        if self.random() < slip && self.ball.shot {
            // pushed away, to the sides rather than back in front
            let out = V2(own * (0.4 + 0.5 * self.random()), if self.ball.pos.1 > pl.pos.1 { 1.0 } else { -1.0 }).unit();
            self.ball.vel = out * (4.0 + 0.2 * speed);
            self.ball.vz = 2.0 * self.random();
            (self.ball.shot, self.ball.fire) = (false, false);
            self.ball.target = None;
            self.players[p].hands_off = 0.45;
            return;
        }
        self.take_ball(p);
        // hands are for the area, and not for a pass from a teammate
        if pl.pos.0 * -own > GOAL_X - 4.5 && !from_mate {
            self.act(p, Act::Hold, V2::ZERO);
        }
    }

    /// Is an opponent of `p` near the way from `a` to `b`? Returns the distance of the closest one.
    pub(crate) fn clearance(&self, p: usize, a: V2, b: V2) -> f32 {
        let them = 1 - team_of(p);
        (them * 5..them * 5 + 5)
            .map(|q| {
                let (d, k) = to_segment(self.players[q].pos, a, b);
                // someone at the very start is not on the way, they are next to the kicker
                if k < 0.05 { d + 0.5 } else { d }
            })
            .fold(f32::MAX, f32::min)
    }

    fn mate_towards(&self, p: usize, aim: V2, free: bool) -> Option<usize> {
        let first = team_of(p) * 5;
        let from = self.players[p].pos;
        let mut best = None;
        let mut least = if free { 9.0 } else { 1.15 };
        for q in first..first + 5 {
            let to = self.players[q].pos - from;
            if q == p || to.len() < 1.0 {
                continue;
            }
            let off = turn(aim.to_angle(), to.to_angle()).abs();
            let mut cost = off + 0.025 * to.len();
            if off > 0.35 {
                cost += if is_keeper(q) { 0.5 } else { 0.0 };
            }
            if self.clearance(p, from, self.players[q].pos) < 0.5 {
                cost += 0.2;
            }
            if cost < least {
                (best, least) = (Some(q), cost);
            }
        }
        best
    }

    /// `stick`: where it is pushed, zero when it is not.
    pub(crate) fn kick(&mut self, p: usize, kick: Kick, power: f32, stick: V2) {
        self.wants[p].0 = Kick::None;
        let pushed = stick.len() > 0.3;
        let aim = if pushed { stick.unit() } else { V2::angle(self.players[p].face) };
        let s = side(team_of(p));
        let from = self.ball.pos;
        let z = self.ball.z;
        let (vel, vz, target);
        let fire = kick == Kick::Shoot && power >= 0.5 && self.style[team_of(p)] >= 1.0 && !is_keeper(p);
        if kick == Kick::Shoot {
            (vel, vz) = self.aim_shot(p, power, stick, fire);
            target = None;
        } else if let Some(q) = self.mate_towards(p, aim, !pushed) {
            let mate = self.players[q];
            let through = kick == Kick::Through;
            let mut to = mate.pos;
            // where they will be when the ball arrives
            for _ in 0..2 {
                let t = from.dist(to) / 7.5;
                to = mate.pos + mate.vel * (t * 0.8);
                if through {
                    let ahead = (V2(GOAL_X * s, mate.pos.1 * 0.4) - mate.pos).unit();
                    to = mate.pos + mate.vel * (t * 0.5) + ahead * (3.0 + 2.5 * power);
                }
            }
            to = V2(to.0.clamp(-GOAL_X + 0.8, GOAL_X - 0.8), to.1.clamp(-WALL_Y + 0.6, WALL_Y - 0.6));
            let d = from.dist(to);
            let blocked = self.clearance(p, from, to) < 0.45;
            if d > 4.0 && (power > 0.55 || (blocked && power > 0.25)) {
                let t = (d / 9.5).clamp(0.55, 1.2);
                vel = (to - from) * (0.93 / t);
                vz = rise(z, 0.3, t);
            } else {
                vel = (to - from).unit() * roll_speed(d, if through { 2.5 } else { 3.8 }).clamp(6.0, 17.0);
                vz = 0.0;
            }
            target = Some(q as u8);
        } else {
            (vel, vz, target) = (aim * (8.0 + 7.0 * power), 2.5 * power, None);
        }
        let b = &mut self.ball;
        if b.touched as usize != p {
            b.assist = (team_of(b.touched as usize) == team_of(p)).then_some(b.touched);
        }
        (b.owner, b.vel, b.vz, b.target, b.touched, b.shot, b.fire, b.loose) =
            (None, vel, vz, target, p as u8, kick == Kick::Shoot, fire, 0.0);
        b.z = b.z.min(1.2);
        self.act(p, Act::Kick, vel.unit());
        self.players[p].hands_off = 0.35;
        self.events.push(Event::Kick { player: p as u8, power: (vel.len() / 24.0).min(1.0) });
        if fire {
            self.style[team_of(p)] = 0.0;
            self.events.push(Event::Super { player: p as u8 });
        }
        // the one who passed becomes the one who receives
        if let (Some(q), Some(slot)) = (target.filter(|&q| !is_keeper(q as usize)), self.alone(team_of(p)))
            && !self.humans[slot].away
        {
            self.humans[slot].player = q;
        }
    }

    /// The place in the goal a shot goes for: across, and how high. None when turned away from the goal.
    fn shot_goal(&self, p: usize, power: f32, stick: V2) -> Option<(f32, f32)> {
        let s = side(team_of(p));
        let from = self.ball.pos;
        let keeper = self.players[(1 - team_of(p)) * 5].pos;
        let away = V2(from.0 - GOAL_X * s, from.1);
        if stick.len() > 0.3 && stick.unit().dot(-away.unit()) < -0.2 {
            return None;
        }
        // the stick chooses the corner; without it, the one the goalkeeper leaves
        let corner = if stick.1.abs() > 0.3 {
            stick.1.signum()
        } else if keeper.1 > 0.0 {
            -1.0
        } else {
            1.0
        };
        Some((corner * (GOAL_Y - 0.4), 0.25 + 1.45 * power))
    }

    fn aim_shot(&mut self, p: usize, power: f32, stick: V2, fire: bool) -> (V2, f32) {
        let Some((y, height)) = self.shot_goal(p, power, stick) else {
            // one just kicks where the stick says
            return (stick.unit() * (12.0 + 8.0 * power), 1.0 + 3.0 * power);
        };
        let s = side(team_of(p));
        let from = self.ball.pos;
        let d = from.dist(V2(GOAL_X * s, y));
        let pressure = (1.4 - self.clearance_around(p)).clamp(0.0, 1.0);
        let moving = self.players[p].vel.len() / SPRINT;
        // someone who aims gets what they aimed at, more or less
        let hand = if fire {
            0.3
        } else if self.human_of(p).is_some_and(|h| !self.humans[h].away) {
            0.8
        } else {
            1.0
        };
        let spread = (0.12 + 0.025 * d + 0.35 * pressure + 0.18 * moving + 0.35 * (power - 0.75).max(0.0)) * hand;
        let y = y + self.wobble() * spread * 1.3;
        let height = (height + self.wobble() * (0.15 * hand + spread * 0.8)).max(BALL_R);
        let speed = (14.5 + 9.0 * power) * if fire { 1.3 } else { 1.0 };
        let t = d / speed;
        ((V2(GOAL_X * s, y) - from) * (1.0 / t), rise(self.ball.z, height, t))
    }

    /// Whom a pass would go to if it was let go of now, for the mark on the pitch.
    pub fn pass_mate(&self, slot: usize) -> Option<u8> {
        let h = &self.humans[slot];
        let p = h.player as usize;
        if self.ball.owner != Some(h.player) {
            return None;
        }
        let pushed = h.input.dir.len() > 0.3;
        let aim = if pushed { h.input.dir.unit() } else { V2::angle(self.players[p].face) };
        self.mate_towards(p, aim, !pushed).map(|q| q as u8)
    }

    /// Where the shot being held aims at, for the mark in the goal.
    pub fn shot_mark(&self, slot: usize) -> Option<(f32, f32)> {
        let h = &self.humans[slot];
        if h.charge != Kick::Shoot {
            return None;
        }
        self.shot_goal(h.player as usize, self.charge(slot), h.input.dir)
    }

    /// Is the body of the owner of the ball between it and `p`?
    pub(crate) fn shielded_from(&self, owner: usize, p: usize) -> bool {
        let body = self.players[owner].pos;
        (self.ball.pos - body).unit().dot((self.players[p].pos - body).unit()) < -0.6
    }

    /// The closest opponent, goalkeeper aside, when they are that near.
    pub(crate) fn closest_foe(&self, p: usize, within: f32) -> Option<usize> {
        let them = (1 - team_of(p)) * 5;
        let far = |q: &usize| self.players[*q].pos.dist(self.players[p].pos);
        (them + 1..them + 5).filter(|q| far(q) < within).min_by(|a, b| far(a).total_cmp(&far(b)))
    }

    /// Distance of the closest opponent.
    pub(crate) fn clearance_around(&self, p: usize) -> f32 {
        let them = 1 - team_of(p);
        (them * 5..them * 5 + 5).map(|q| self.players[q].pos.dist(self.players[p].pos)).fold(f32::MAX, f32::min)
    }
}
