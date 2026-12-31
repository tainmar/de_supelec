//! The five-a-side match of the Cratère. One `Match` holds everything; `step` moves it by one tick.
//!
//! The server runs it and has the last word. The browser runs the same code, compiled to WebAssembly: it loads
//! the state the server sent, replays the inputs the server had not seen yet, and draws the result. So nothing here
//! may depend on the clock, on the machine or on anything outside `Match`.
//!
//! Metres and seconds. x runs along the pitch, y across it, z up; the origin is the centre spot. Team 0 attacks
//! towards +x. Players 0 to 4 are team 0, 5 to 9 are team 1; 0 and 5 are the goalkeepers, always played by the computer.

mod ai;
mod codec;
mod level;
mod math;
mod physics;
mod play;
mod street;
#[cfg(test)]
mod tests;
#[cfg(target_arch = "wasm32")]
mod wasm;

pub use codec::MAX_BYTES;
pub use math::V2;

pub const TICK_RATE: u32 = 60;
pub const DT: f32 = 1.0 / TICK_RATE as f32;

// The gym: a court of 40 m by 20 m, and around it what the map leaves before the walls, the benches and the wall bars. The
// ball bounces off them.
pub const WALL_X: f32 = 21.3;
pub const WALL_Y: f32 = 11.6;
pub const GOAL_X: f32 = 20.0; // the goal line; there is a metre of ground behind it
pub const GOAL_Y: f32 = 1.6; // half the width of a goal
pub const GOAL_Z: f32 = 2.1;
pub const BALL_R: f32 = 0.11;
pub const BODY_R: f32 = 0.32;

pub const HALF_TIME: f32 = 120.0;
pub const WARMUP: f32 = 30.0;
pub const REMATCH: f32 = 20.0; // to read how it went, before the next match
pub const HUMANS: usize = 8;
pub const PLAYERS: usize = 10;

/// Bits of `Input::buttons`. What they do depends on who has the ball, see `play.rs`.
pub mod button {
    pub const PASS: u8 = 1; // without the ball: change player
    pub const SHOOT: u8 = 2; // without the ball: tackle
    pub const THROUGH: u8 = 4; // without the ball: hold to press the carrier
    pub const SPRINT: u8 = 8;
    pub const TRICK: u8 = 16; // without the ball: slide
}

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Input {
    /// The stick, in the axes of the pitch. Its length is at most 1.
    pub dir: V2,
    pub buttons: u8,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Phase {
    Kickoff,
    Play,
    Goal,
    HalfTime,
    End,
    Warmup, // the others have been told: a kickabout until they arrive
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Act {
    None,
    Kick,
    Tackle,
    Slide,
    Stumble,
    Fall,
    Dive,
    Hold, // a goalkeeper with the ball in the hands
    // the moves of street.rs, always with the ball
    Nutmeg,
    Elastico,
    Roulette,
    Flick,
    Beaten, // left behind by one of them
}

/// A kick asked for: decided when the button is let go, done as soon as the ball is within reach.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Kick {
    None,
    Pass,
    Shoot,
    Through,
}

#[derive(Clone, Copy, Debug)]
pub struct Player {
    pub pos: V2,
    pub vel: V2,
    pub face: f32,
    pub act: Act,
    pub act_t: f32,     // time since the act began
    pub act_dir: V2,    // where a tackle or a dive goes
    pub act_z: f32,     // height of a dive
    pub hands_off: f32, // time before this player may touch the ball again
    pub stamina: f32,
    pub winded: bool,
    pub held: f32, // how long they have had the ball
    pub safe: f32, // time during which a move keeps the ball out of reach
    pub rest: f32, // time before the next move
    last: Act,     // the last move: the same one again surprises nobody
    // the computer's plan, looked at again several times a second
    think: f32,
    goal: V2,
    fast: bool,
}

/// Someone at a keyboard or a phone.
#[derive(Clone, Copy, Debug)]
pub struct Human {
    pub used: bool,
    pub team: u8,
    pub player: u8,
    pub away: bool, // the computer plays for them
    pub input: Input,
    was: u8, // buttons at the last tick
    charge: Kick,
    charge_t: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct Ball {
    pub pos: V2,
    pub z: f32,
    pub vel: V2,
    pub vz: f32,
    pub owner: Option<u8>,
    pub touched: u8,        // last player who touched it
    pub assist: Option<u8>, // and the teammate before them
    pub target: Option<u8>, // whom the pass is for
    pub loose: f32,         // time since nobody has it
    pub shot: bool,         // the last kick was a shot: goalkeepers dive
    pub fire: bool,         // a super shot, until somebody stops it
}

/// What just happened, for sounds and announcements. Not part of the state.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Event {
    Whistle,
    Kick { player: u8, power: f32 },
    Bounce { speed: f32 },
    Post { speed: f32 },
    Net,
    Save { player: u8 },
    Tackle { player: u8, won: bool },
    Goal { team: u8, scorer: u8, assist: Option<u8>, own: bool },
    Trick { player: u8, act: Act, beaten: u8 },
    Super { player: u8 },
    HalfTime,
    End,
}

#[derive(Clone, Debug)]
pub struct Match {
    pub tick: u32,
    pub phase: Phase,
    pub phase_t: f32, // time left in it, except in Play
    pub clock: f32,   // time left in the half
    pub half: u8,
    pub score: [u8; 2],
    pub kicking: u8,     // the team that kicks off
    pub level: u8,       // how well the computer plays against people, 1 to 3: see level.rs
    pub style: [f32; 2], // the gauge of each team: at 1, their next strong shot is a super shot
    pub ball: Ball,
    pub players: [Player; PLAYERS],
    pub humans: [Human; HUMANS],
    /// The kick each player has in mind, how strong, and for how long it stays wanted.
    wants: [(Kick, f32, f32); PLAYERS],
    /// Teammate asking for the ball, and for how long.
    call: [(u8, f32); 2],
    rng: u32,
    pub events: Vec<Event>,
}

pub fn team_of(p: usize) -> usize {
    p / 5
}
pub fn is_keeper(p: usize) -> bool {
    p.is_multiple_of(5)
}
/// +1 for the team that attacks towards +x.
pub fn side(team: usize) -> f32 {
    if team == 0 { 1.0 } else { -1.0 }
}

impl Match {
    pub fn new(seed: u32) -> Self {
        let player = Player {
            pos: V2::ZERO,
            vel: V2::ZERO,
            face: 0.0,
            act: Act::None,
            act_t: 0.0,
            act_dir: V2::ZERO,
            act_z: 0.0,
            hands_off: 0.0,
            stamina: 1.0,
            winded: false,
            held: 0.0,
            safe: 0.0,
            rest: 0.0,
            last: Act::None,
            think: 0.0,
            goal: V2::ZERO,
            fast: false,
        };
        let human = Human {
            used: false,
            team: 0,
            player: 0,
            away: false,
            input: Input::default(),
            was: 0,
            charge: Kick::None,
            charge_t: 0.0,
        };
        let mut m = Match {
            tick: 0,
            phase: Phase::Kickoff,
            phase_t: 0.0,
            clock: HALF_TIME,
            half: 0,
            score: [0, 0],
            kicking: (seed & 1) as u8,
            level: 2,
            style: [0.0; 2],
            ball: Ball {
                pos: V2::ZERO,
                z: BALL_R,
                vel: V2::ZERO,
                vz: 0.0,
                owner: None,
                touched: 0,
                assist: None,
                target: None,
                loose: 0.0,
                shot: false,
                fire: false,
            },
            players: [player; PLAYERS],
            humans: [human; HUMANS],
            wants: [(Kick::None, 0.0, 0.0); PLAYERS],
            call: [(0, 0.0); 2],
            rng: seed | 1,
            events: Vec::new(),
        };
        m.kick_off(0.0);
        m.enter(Phase::Warmup, WARMUP);
        m
    }

    /// Someone comes in, on the team with fewer people unless they chose. Returns their slot.
    pub fn join(&mut self, team: Option<u8>) -> Option<usize> {
        let count = |t: u8| self.humans.iter().filter(|h| h.used && h.team == t).count();
        let team = team.filter(|&t| t < 2 && count(t) < 4).unwrap_or(if count(1) < count(0) { 1 } else { 0 });
        if count(team) >= 4 {
            return None;
        }
        let slot = self.humans.iter().position(|h| !h.used)?;
        let ball = self.ball.pos;
        let player =
            self.free_players(team).min_by(|&a, &b| self.players[a].pos.dist(ball).total_cmp(&self.players[b].pos.dist(ball)))?;
        if self.phase == Phase::Warmup && count(0) + count(1) + 1 == HUMANS {
            self.phase_t = self.phase_t.min(3.0); // nobody left to wait for
        }
        self.humans[slot] = Human {
            used: true,
            team,
            player: player as u8,
            away: false,
            input: Input::default(),
            was: 0xff,
            charge: Kick::None,
            charge_t: 0.0,
        };
        Some(slot)
    }

    /// Nobody is waited for any more: before the first kick-off, or between two matches.
    pub fn hurry(&mut self) {
        if matches!(self.phase, Phase::Warmup | Phase::End) {
            self.phase_t = 0.0;
        }
    }

    pub fn leave(&mut self, slot: usize) {
        self.humans[slot].used = false;
    }

    pub fn set_input(&mut self, slot: usize, input: Input) {
        self.humans[slot].input = Input { dir: input.dir.cap(1.0), ..input };
    }

    pub fn human_of(&self, player: usize) -> Option<usize> {
        self.humans.iter().position(|h| h.used && h.player as usize == player)
    }

    /// Outfield players of a team that nobody controls.
    fn free_players(&self, team: u8) -> impl Iterator<Item = usize> + '_ {
        let first = team as usize * 5;
        (first + 1..first + 5).filter(|&p| self.human_of(p).is_none())
    }

    pub fn random(&mut self) -> f32 {
        self.rng ^= self.rng << 13;
        self.rng ^= self.rng >> 17;
        self.rng ^= self.rng << 5;
        (self.rng >> 8) as f32 / (1u32 << 24) as f32
    }

    /// Between -1 and 1, more often near 0.
    pub fn wobble(&mut self) -> f32 {
        self.random() + self.random() - 1.0
    }

    fn enter(&mut self, phase: Phase, time: f32) {
        self.phase = phase;
        self.phase_t = time;
    }

    fn kick_off(&mut self, wait: f32) {
        self.enter(Phase::Kickoff, wait);
        self.wants = [(Kick::None, 0.0, 0.0); PLAYERS];
        self.call = [(0, 0.0); 2];
        let taker = self.kicking as usize * 5 + 4;
        for p in 0..PLAYERS {
            let team = team_of(p);
            let home = [V2(-19.4, 0.0), V2(-11.5, 0.0), V2(-4.5, 6.0), V2(-4.5, -6.0), V2(-3.2, 0.0)][p % 5];
            let pl = &mut self.players[p];
            pl.pos = home * side(team);
            if p == taker {
                pl.pos = V2(-0.65, 0.0) * side(team);
            }
            (pl.vel, pl.act, pl.act_t, pl.hands_off, pl.held, pl.think) = (V2::ZERO, Act::None, 0.0, 0.0, 0.0, 0.0);
            (pl.safe, pl.rest, pl.last) = (0.0, 0.0, Act::None);
            pl.face = if team == 0 { 0.0 } else { core::f32::consts::PI };
            pl.goal = pl.pos;
            pl.stamina = pl.stamina.max(0.8);
        }
        self.ball = Ball {
            pos: V2::ZERO,
            z: BALL_R,
            vel: V2::ZERO,
            vz: 0.0,
            owner: Some(taker as u8),
            touched: taker as u8,
            assist: None,
            target: None,
            loose: 0.0,
            shot: false,
            fire: false,
        };
        // whoever is alone on the kicking team takes it
        let mut alone = self.humans.iter_mut().filter(|h| h.used && h.team == self.kicking);
        if let (Some(h), None) = (alone.next(), alone.next()) {
            h.player = taker as u8;
        }
    }

    pub fn step(&mut self) {
        self.tick = self.tick.wrapping_add(1);
        self.events.clear();
        if self.phase == Phase::Play {
            self.clock -= DT;
        } else {
            self.phase_t -= DT;
        }
        match self.phase {
            Phase::Kickoff => {
                self.read_humans(false);
                if self.phase_t <= 0.0 {
                    self.phase = Phase::Play;
                    self.events.push(Event::Whistle);
                }
                return;
            }
            Phase::Warmup if self.phase_t <= 0.0 => {
                self.events.push(Event::Whistle);
                self.style = [0.0; 2];
                return self.kick_off(3.0);
            }
            Phase::Play if self.clock <= 0.0 => {
                self.clock = 0.0;
                self.ball.owner = None;
                self.events.push(Event::Whistle);
                if self.half == 0 {
                    self.enter(Phase::HalfTime, 5.0);
                    self.events.push(Event::HalfTime);
                } else {
                    self.enter(Phase::End, REMATCH);
                    self.events.push(Event::End);
                }
            }
            Phase::Goal if self.phase_t <= 0.0 => return self.kick_off(1.8),
            Phase::HalfTime if self.phase_t <= 0.0 => {
                (self.half, self.clock, self.kicking) = (1, HALF_TIME, 1 - self.kicking);
                return self.kick_off(2.5);
            }
            Phase::End if self.phase_t <= 0.0 => {
                (self.half, self.clock, self.score, self.style) = (0, HALF_TIME, [0, 0], [0.0; 2]);
                return self.kick_off(3.0);
            }
            _ => {}
        }
        let live = matches!(self.phase, Phase::Play | Phase::Warmup);
        self.read_humans(live);
        for p in 0..PLAYERS {
            let input = self.input_of(p, live);
            self.move_player(p, input);
        }
        self.part_bodies();
        if live {
            self.contest_ball();
        }
        self.move_ball();
        if live {
            self.check_goal();
        }
    }

    fn check_goal(&mut self) {
        let b = self.ball;
        if b.pos.0.abs() < GOAL_X + BALL_R || b.pos.1.abs() > GOAL_Y || b.z > GOAL_Z || b.owner.is_some() {
            return;
        }
        if self.phase == Phase::Warmup {
            // it does not count: the keeper starts again
            self.events.push(Event::Net);
            let keeper = if b.pos.0 > 0.0 { 5 } else { 0 };
            self.ball.pos = V2(b.pos.0.signum() * (GOAL_X - 2.0), 0.0);
            (self.ball.z, self.ball.vz, self.ball.vel, self.ball.shot, self.ball.target) = (BALL_R, 0.0, V2::ZERO, false, None);
            (self.ball.touched, self.ball.fire) = (keeper, false);
            return;
        }
        let team = if b.pos.0 > 0.0 { 0 } else { 1 };
        let own = team_of(b.touched as usize) != team;
        self.ball.fire = false;
        self.score[team] = self.score[team].saturating_add(1);
        self.kicking = 1 - team as u8;
        self.events.push(Event::Net);
        self.events.push(Event::Goal { team: team as u8, scorer: b.touched, assist: b.assist.filter(|_| !own), own });
        self.enter(Phase::Goal, 4.0);
    }
}
