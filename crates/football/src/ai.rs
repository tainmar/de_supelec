//! The computer: the goalkeepers, the players nobody controls, and those whose owner has let go of the phone.
use crate::math::to_segment;
use crate::*;

/// Places in the team, attacking towards +x: goalkeeper, defender, left, right, forward.
const REACTION: f32 = 0.18; // of a goalkeeper, seconds: at least that, often a little more

const HOME: [V2; 5] = [V2(-19.4, 0.0), V2(-9.5, 0.0), V2(-0.5, 6.8), V2(-0.5, -6.8), V2(7.5, 0.0)];

impl Match {
    pub(crate) fn bot(&mut self, p: usize, live: bool) -> Input {
        self.players[p].think -= DT;
        if self.players[p].think <= 0.0 {
            // not all in the same tick, and with the delay of someone who has to look
            self.players[p].think = (0.12 + 0.08 * self.random()) * self.skill(p).slow;
            if !live {
                self.players[p].goal = HOME[p % 5] * side(team_of(p)) * 0.9;
                self.players[p].fast = false;
            } else if self.ball.owner == Some(p as u8) {
                self.play_ball(p);
            } else if !is_keeper(p) {
                self.move_off_ball(p);
            }
        }
        if live && is_keeper(p) && self.ball.owner != Some(p as u8) {
            self.keep_goal(p);
        }
        let pl = &self.players[p];
        let way = pl.goal - pl.pos;
        let dir = if way.len() < 0.12 { V2::ZERO } else { (way * 1.6).cap(self.skill(p).pace) };
        Input { dir, buttons: if pl.fast { button::SPRINT } else { 0 } }
    }

    // ---------------------------------------------------------------- goalkeeper

    fn keep_goal(&mut self, p: usize) {
        let s = -side(team_of(p)); // on which side of the pitch their goal is
        let goal = V2(GOAL_X * s, 0.0);
        let (ball, pos) = (self.ball, self.players[p].pos);
        let line = goal.0 - 0.45 * s;

        // a shot: where does it cross the line of the goalkeeper?
        let coming = ball.vel.0 * s;
        if ball.owner.is_none() && coming > 5.0 {
            if ball.shot && self.players[p].act == Act::None && (ball.loose <= REACTION || self.random() < 0.75) {
                self.players[p].goal = pos; // caught by surprise
                return;
            }
            let t = (pos.0 - ball.pos.0) * s / coming;
            let y = ball.pos.1 + ball.vel.1 * t;
            let z = (ball.z + ball.vz * t - 0.5 * 9.81 * t * t).abs();
            // it takes them a moment to see where it goes: longer from close range, when people are in front
            if t > 0.0 && t < 1.3 && y.abs() < GOAL_Y + 0.6 {
                let off = y - pos.1;
                self.players[p].goal = V2(pos.0, y);
                self.players[p].fast = false;
                if t < 0.4 && off.abs() > 0.45 && self.players[p].act == Act::None && z < 2.3 {
                    // a guess: the harder the shot, the worse
                    let (across, up) = (self.wobble(), self.wobble());
                    let hard = coming * 0.035;
                    self.dive(p, V2(0.0, (off + across * hard).signum()), (z + up * hard * 1.3).clamp(0.2, 1.8));
                }
                return;
            }
        }
        // a ball left near the goal: come out for it if first there
        if ball.owner.is_none() && (goal.0 - ball.pos.0).abs() < 4.5 && ball.pos.1.abs() < 4.5 {
            let (at, mine) = self.meeting_point(p);
            let them = team_of(p) ^ 1;
            let theirs = (them * 5 + 1..them * 5 + 5).map(|q| self.meeting_point(q).1).fold(f32::MAX, f32::min);
            if mine < theirs || mine < 0.3 {
                (self.players[p].goal, self.players[p].fast) = (at, true);
                return;
            }
        }
        // otherwise on the way from the ball to the goal, closer to the ball when somebody comes alone
        let to_ball = ball.pos - goal;
        let d = to_ball.len();
        let out = if d < 7.0 { (0.5 + (7.0 - d) * 0.35).min(d - 0.8).max(0.3) } else { 0.7 };
        let spot = goal + to_ball.unit() * out;
        self.players[p].goal =
            V2(if s > 0.0 { spot.0.min(line) } else { spot.0.max(line) }, spot.1.clamp(-GOAL_Y - 0.2, GOAL_Y + 0.2));
        self.players[p].fast = d < 6.0;
    }

    // ---------------------------------------------------------------- with the ball

    fn play_ball(&mut self, p: usize) {
        let team = team_of(p);
        let s = side(team);
        let pl = self.players[p];
        let goal = V2(GOAL_X * s, 0.0);
        let near = self.clearance_around(p);
        let skill = self.skill(p);

        if is_keeper(p) {
            self.players[p].goal = pl.pos + V2(s * 0.5, 0.0);
            self.players[p].fast = false;
            if pl.held > 0.9
                && let Some((q, _)) = self.best_pass(p)
            {
                self.pass_to(p, q);
            }
            return;
        }
        if pl.held < 0.22 * skill.slow {
            return;
        }
        // a teammate at a keyboard asks for it
        let (caller, left) = self.call[team];
        if left > 0.0 && caller as usize != p && self.clearance(p, pl.pos, self.players[caller as usize].pos) > 0.4 {
            self.call[team].1 = 0.0;
            self.pass_to(p, caller as usize);
            return;
        }

        let d = pl.pos.dist(goal);
        let angle = ((goal - pl.pos).unit().0 * s).max(0.0); // 1 in front of the goal, 0 beside it
        let open = [-0.9, 0.0, 0.9].iter().map(|&y| self.lane(p, V2(goal.0, y))).fold(0.0, f32::max);
        if d < 14.0 && angle > 0.45 && open > 0.45 {
            let eager = (1.15 - d / 15.0) * angle * if near < 1.3 { 0.75 } else { 0.5 } * skill.shoot;
            if self.random() < eager {
                let power = 0.25 + 0.5 * self.random();
                self.kick(p, Kick::Shoot, power, V2::ZERO);
                return;
            }
        }
        // a move, when somebody is right there
        if near < 1.6 && pl.rest <= 0.0 && self.random() < 0.09 {
            let ahead = (goal - pl.pos).unit();
            let stick = match (self.random() * 3.0) as u32 {
                0 => V2::ZERO,
                1 => ahead,
                _ => ahead.left() * if pl.pos.1 * s > 0.0 { -1.0 } else { 1.0 },
            };
            self.trick(p, stick, false);
            return;
        }
        if let Some((q, worth)) = self.best_pass(p) {
            let need = if near < 1.2 {
                0.1
            } else if near < 2.2 {
                0.75
            } else {
                1.5
            } - 0.25 * pl.held;
            if worth > need && self.random() < 0.55 {
                self.pass_to(p, q);
                return;
            }
        }
        // run with it: towards the goal, around whoever is in front
        let mut best = (f32::MIN, pl.pos);
        for k in 0..12 {
            let dir = V2::angle(k as f32 * core::f32::consts::TAU / 12.0);
            let to = pl.pos + dir * 2.2;
            if to.0.abs() > GOAL_X - 0.5 || to.1.abs() > WALL_Y - 0.6 {
                continue;
            }
            let room = self.clearance(p, pl.pos + dir * 0.4, to).min(2.0);
            let gain = d - to.dist(goal);
            let score = 1.5 * room + 0.75 * gain + 0.4 * dir.dot(V2::angle(pl.face)) + 0.3 * self.random();
            if score > best.0 {
                best = (score, to);
            }
        }
        self.players[p].goal = best.1;
        self.players[p].fast = near > 1.6 && pl.stamina > 0.3 && d > 5.0;
    }

    /// Room around a shot: like `clearance`, without the goalkeeper.
    fn lane(&self, p: usize, to: V2) -> f32 {
        let them = 1 - team_of(p);
        let from = self.players[p].pos;
        (them * 5 + 1..them * 5 + 5).map(|q| to_segment(self.players[q].pos, from, to).0).fold(3.0, f32::min)
    }

    /// The teammate it is best to pass to, and how good it is: above 1 it is clearly better than keeping the ball.
    fn best_pass(&self, p: usize) -> Option<(usize, f32)> {
        let (team, from) = (team_of(p), self.players[p].pos);
        let goal = V2(GOAL_X * side(team), 0.0);
        (team * 5 + 1..team * 5 + 5)
            .filter(|&q| q != p)
            .filter_map(|q| {
                let to = self.players[q].pos;
                let d = from.dist(to);
                let way = self.clearance(p, from, to);
                if !(1.8..22.0).contains(&d) || (way < 0.55 && !is_keeper(p)) {
                    return None;
                }
                let gain = (from.dist(goal) - to.dist(goal)) * 0.11;
                Some((q, way.min(2.0) * 0.4 + self.clearance_around(q).min(3.0) * 0.25 + gain - 0.02 * d))
            })
            .max_by(|a, b| a.1.total_cmp(&b.1))
    }

    fn pass_to(&mut self, p: usize, q: usize) {
        let aim = (self.players[q].pos - self.players[p].pos).unit();
        let blocked = self.clearance(p, self.players[p].pos, self.players[q].pos) < 0.6;
        let run = !is_keeper(p) && self.players[q].vel.0 * side(team_of(p)) > 2.5;
        self.kick(p, if run { Kick::Through } else { Kick::Pass }, if blocked { 0.6 } else { 0.1 }, aim);
    }

    // ---------------------------------------------------------------- without the ball

    fn move_off_ball(&mut self, p: usize) {
        let team = team_of(p);
        let s = side(team);
        let ball = self.ball;
        let pos = self.players[p].pos;
        let mates = team * 5 + 1..team * 5 + 5;

        let Some(owner) = ball.owner.map(|o| o as usize) else {
            // a free ball is for the one it was sent to, or the first who can get there
            let (at, mine) = self.meeting_point(p);
            let first = match ball.target.map(|t| t as usize) {
                Some(t) if team_of(t) == team => t == p,
                _ => mates.clone().all(|q| q == p || self.meeting_point(q).1 > mine - if q < p { 0.0 } else { 0.01 }),
            };
            if first {
                (self.players[p].goal, self.players[p].fast) = (at, true);
            } else {
                self.take_place(p, team_of(ball.touched as usize) == team);
            }
            return;
        };
        if team_of(owner) == team {
            self.take_place(p, true);
            return;
        }
        // they have it: the closest one goes, unless someone at a keyboard is already on it
        let goal = V2(-GOAL_X * s, 0.0);
        let cost = |q: usize| {
            // someone on the ground, or left behind, cannot go: the next one covers
            self.players[q].pos.dist(ball.pos)
                + if self.players[q].pos.dist(goal) > ball.pos.dist(goal) + 0.5 { 1.5 } else { 0.0 }
                + if matches!(self.players[q].act, Act::Beaten | Act::Fall | Act::Slide) { 5.0 } else { 0.0 }
        };
        let mine = cost(p);
        let people = mates.clone().any(|q| q != p && self.human_of(q).is_some() && cost(q) < mine.min(3.0));
        let before = mates.clone().filter(|&q| q != p && self.human_of(q).is_none() && cost(q) <= mine).count();
        let skill = self.skill(p);
        let hands = self.players[owner].act == Act::Hold;
        if before < skill.press && !people && !hands {
            let carrier = self.players[owner];
            let block = (goal - ball.pos).unit();
            // stay goal side, then go in when close
            self.players[p].goal = ball.pos + carrier.vel * 0.3 + block * if mine > 2.0 { 0.9 } else { 0.1 };
            self.players[p].fast = mine > 1.5;
            // a slide costs a second on the ground: only against a back that would stop a tackle
            let back = self.shielded_from(owner, p);
            let (reach, eager) = if back { (1.7, 0.09) } else { (1.35, 0.2) };
            if pos.dist(ball.pos) < reach && self.random() < eager * skill.bite {
                self.tackle(p, Input::default(), back);
            }
            return;
        }
        self.take_place(p, false);
    }

    /// Where to be when somebody else plays the ball: open for a pass, or between an opponent and the goal.
    fn take_place(&mut self, p: usize, attack: bool) {
        let team = team_of(p);
        let s = side(team);
        let role = p % 5;
        let ball = self.ball.pos;
        let base = HOME[role] * s;
        let shift = V2(ball.0 * 0.6 + (if attack { 5.0 } else { -3.5 }) * s, ball.1 * if role == 1 { 0.3 } else { 0.22 });
        let inside = |v: V2| V2(v.0.clamp(-GOAL_X + 1.2, GOAL_X - 1.2), v.1.clamp(-WALL_Y + 1.0, WALL_Y - 1.0));
        let home = inside(base + shift);
        let pl = self.players[p];
        if attack {
            let mut best = (f32::MIN, home);
            for k in 0..6 {
                // the place they are going to is kept unless another one is clearly better
                let at = if k == 0 { pl.goal } else { inside(home + V2(self.wobble() * 4.2, self.wobble() * 4.2)) };
                let room = self.clearance(p, ball, at).min(1.6) + self.players_near(p, at).min(2.5) * 0.7;
                let score = room - 0.28 * at.dist(home) + if k == 0 { 0.35 } else { 0.0 };
                if score > best.0 {
                    best = (score, at);
                }
            }
            self.players[p].goal = best.1;
        } else {
            // each one looks after the opponent who plays in front of them
            let mark = (1 - team) * 5 + [0, 4, 3, 2, 1][role];
            let goal = V2(-GOAL_X * s, 0.0);
            let guard = self.players[mark].pos.mix(goal, 0.22);
            self.players[p].goal = inside(home.mix(guard, if role == 4 { 0.25 } else { 0.6 }));
        }
        let far = pl.pos.dist(self.players[p].goal);
        self.players[p].fast = far > 3.5 && pl.stamina > 0.35;
    }

    /// Distance from `at` to the closest other outfield player, friend or not.
    fn players_near(&self, p: usize, at: V2) -> f32 {
        (0..PLAYERS).filter(|&q| q != p && !is_keeper(q)).map(|q| self.players[q].pos.dist(at)).fold(f32::MAX, f32::min)
    }
}
