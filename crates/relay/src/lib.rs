//! The « Trophée Ricard »: two teams of three, two glasses each, one after the other. J1 drinks one, J2 one, J3 both of theirs,
//! J2 their second, J1 their second. The glass stays at the mouth: one tap on the beat is a gulp, and the end of a glass is a
//! long one: the finger goes down on the beat, stays down while the rest goes, and leaves on a beat, which slams the glass on
//! the table. That is what lets the neighbour start, and on the beat it makes the whole team faster. A team that is fast enough
//! blocks its throat: the whole glass is one long gulp. The first team with six empty glasses wins.
//!
//! No clock here: everything is in ticks, 60 a second, and a tap says the tick it was meant for. A beat nobody taps on changes
//! nothing, so a tap that arrives late is judged as if it had come in time.

#[cfg(test)]
mod tests;

pub const RATE: u32 = 60;
/// Ticks between two sips, by how fast the team is.
pub const PACES: [u32; 6] = [46, 42, 38, 34, 30, 26];
/// A sip is perfect, good or poor up to so many ticks from the beat, stray further away; what each empties. The widest is
/// less than half the shortest beat: two beats never claim the same tap.
pub const WINDOWS: [u32; 3] = [3, 6, 9];
pub const SIPS: [u8; 4] = [10, 7, 5, 4];
pub const GLASS: u8 = 100;
/// The finger may leave so many ticks from the beat it is due on, and the glass is still handed over on the beat.
pub const RELEASE: u32 = 8;
/// From that pace on the throat is blocked: a full glass goes in one gulp of so many beats, instead of nine sips and a short one.
pub const GLOTTE: usize = 4;
pub const BLOCK: u32 = 9;
pub const GLASSES: usize = 6;
/// Who drinks each glass: seats of a team, from the first to the last.
pub const DRINKERS: [usize; GLASSES] = [0, 1, 2, 2, 1, 0];
/// Beats before the first sip, and from a handover to the next first sip.
pub const COUNT_IN: u32 = 3;
pub const GAP: u32 = 1;
/// Once a team is done, how long a tap of the other one may still be on its way.
pub const LATE: u32 = 24;
pub const LONGEST: u32 = 90 * RATE;
/// How far from the beat the computers tap, in ticks (90, 60 and 38 ms), by level.
pub const SPREAD: [f64; 3] = [5.4, 3.6, 2.28];
/// And when they only stand in for people who are all asleep: trying, even badly, is worth more.
pub const ASLEEP: f64 = 30.0;

/// What a finger does: it comes down, and it leaves. A sip only needs the first; the long gulp that ends a glass both.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tap {
    Down,
    Up,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[repr(u8)]
pub enum Verdict {
    Perfect,
    Good,
    Poor,
    Stray,
    /// A second tap on the same beat: they choke, and their next sip is a small one.
    Choked,
}

pub fn judge(from_the_beat: u32) -> Verdict {
    match from_the_beat {
        d if d <= WINDOWS[0] => Verdict::Perfect,
        d if d <= WINDOWS[1] => Verdict::Good,
        d if d <= WINDOWS[2] => Verdict::Poor,
        _ => Verdict::Stray,
    }
}

/// What a tap did, for whoever shows it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Told {
    pub tick: u32,
    pub verdict: Verdict,
    /// It finished the glass; and whether it was handed over on the beat.
    pub passed: Option<bool>,
    /// The finger is down for a long gulp, until it leaves.
    pub held: bool,
}

/// A long gulp going on: how good its start was, and the beat the finger is due to leave on.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Held {
    pub verdict: Verdict,
    pub until: u32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Team {
    /// The glass they are at, from 0. GLASSES once they are done.
    pub glass: usize,
    pub left: u8,
    /// How fast they are, in PACES.
    pub pace: usize,
    /// A beat of theirs: the others are a whole number of PACES away from it.
    pub beat: u32,
    pub choked: bool,
    pub perfect: u16,
    pub kept: u8,
    pub done: Option<u32>,
    pub held: Option<Held>,
    /// The beat of their last tap, and the tick of it.
    tapped: Option<(u32, u32)>,
    pub told: Option<Told>,
}

impl Team {
    pub fn new(start: u32) -> Team {
        let beat = start + COUNT_IN * PACES[0];
        Team {
            glass: 0,
            left: GLASS,
            pace: 0,
            beat,
            choked: false,
            perfect: 0,
            kept: 0,
            done: None,
            held: None,
            tapped: None,
            told: None,
        }
    }

    /// How many beats the finger stays down on the next tap: the long gulp that finishes the glass, whatever it is worth. None
    /// for a plain sip.
    pub fn long(&self) -> Option<u32> {
        if self.pace >= GLOTTE && self.left == GLASS {
            Some(BLOCK)
        } else if self.left <= SIPS[0] {
            Some(1)
        } else {
            None
        }
    }

    /// The beat a tick belongs to: from half an interval before it to half after. None before the first one.
    pub fn beat_of(&self, tick: u32) -> Option<u32> {
        let every = PACES[self.pace];
        (tick + every / 2).checked_sub(self.beat).map(|since| self.beat + since / every * every)
    }

    /// Somebody of the team taps. Returns what it did, None when it counts for nothing.
    pub fn tap(&mut self, tick: u32, tap: Tap) -> Option<Told> {
        if self.done.is_some() || self.tapped.is_some_and(|(_, last)| tick < last) {
            return None;
        }
        if tap == Tap::Up {
            return self.held.is_some().then(|| self.lift(tick));
        }
        if self.held.is_some() {
            return None;
        }
        let beat = self.beat_of(tick)?;
        if self.tapped.is_some_and(|(b, _)| b == beat) {
            self.tapped = Some((beat, tick));
            self.choked = true;
            self.told = Some(Told { tick, verdict: Verdict::Choked, passed: None, held: false });
            return self.told;
        }
        self.tapped = Some((beat, tick));
        let verdict = if std::mem::take(&mut self.choked) { Verdict::Stray } else { judge(tick.abs_diff(beat)) };
        self.perfect += u16::from(verdict == Verdict::Perfect);
        match self.long() {
            Some(beats) => self.held = Some(Held { verdict, until: beat + beats * PACES[self.pace] }),
            None => self.left -= SIPS[verdict as usize],
        }
        self.told = Some(Told { tick, verdict, passed: None, held: self.held.is_some() });
        self.told
    }

    /// The finger leaves, and the glass comes down. On the beat, after a start on the beat, the team gets faster; anything
    /// else starts from nothing. Too early wins no time: the next glass starts from the beat that was due. Later than the
    /// window is all the same tap, so that whoever guesses it and whoever decides it say the same.
    fn lift(&mut self, tick: u32) -> Told {
        let Some(Held { verdict: start, until }) = self.held.take() else { unreachable!("a finger that is not down") };
        let tick = tick.min(until + RELEASE + 1);
        let from = tick.abs_diff(until);
        let kept = start <= Verdict::Good && from <= RELEASE;
        self.tapped = self.tapped.map(|(beat, _)| (beat, tick));
        self.kept += u8::from(kept);
        self.pace = if kept { (self.pace + 1).min(PACES.len() - 1) } else { 0 };
        self.glass += 1;
        if self.glass == GLASSES {
            (self.left, self.done) = (0, Some(tick.max(until)));
        } else {
            (self.left, self.beat) = (GLASS, until + GAP * PACES[self.pace]);
        }
        let told = Told {
            tick,
            verdict: if kept { judge(from).min(Verdict::Good) } else { judge(from) },
            passed: Some(kept),
            held: false,
        };
        self.told = Some(told);
        told
    }

    /// A finger that never leaves: once nothing on its way can still be in time, the glass is put down for them.
    pub fn lapse(&mut self, tick: u32) {
        if self.held.is_some_and(|h| tick > h.until + RELEASE + LATE) {
            self.lift(tick);
        }
    }

    pub fn is_last(&self) -> bool {
        self.long().is_some()
    }

    /// Glasses emptied, then how much of the next one: to tell who is ahead.
    fn drunk(&self) -> (usize, u8) {
        (self.glass, GLASS - self.left)
    }
}

/// A computer at the table: one tap per beat, and it holds the long ones.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Robot {
    /// The beat it has a tap for, and when it comes.
    next: Option<(u32, u32)>,
    /// When its finger leaves, while it is down.
    lift: Option<u32>,
}

/// One race. Whoever holds it says who taps.
#[derive(Clone, Debug)]
pub struct Race {
    pub start: u32,
    pub tick: u32,
    pub teams: [Team; 2],
    robots: [Robot; 2],
    /// Which team won, once it is over; Some(None) when nobody did.
    pub end: Option<Option<usize>>,
    seed: u32,
}

impl Race {
    /// tick: when it starts. The ticks go on from one race to the next.
    pub fn new(tick: u32, seed: u32) -> Race {
        Race { start: tick, tick, teams: [Team::new(tick); 2], robots: Default::default(), end: None, seed }
    }

    fn random(&mut self) -> f64 {
        self.seed = self.seed.wrapping_add(0x6d2b_79f5);
        let mut t = (self.seed ^ (self.seed >> 15)).wrapping_mul(1 | self.seed);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        f64::from(t ^ (t >> 14)) / 4_294_967_296.0
    }

    /// One tick. robots: how far from the beat the computer that plays for each team taps, None where somebody does.
    pub fn step(&mut self, robots: [Option<f64>; 2]) {
        self.tick += 1;
        if self.end.is_some() {
            return;
        }
        for (t, spread) in robots.into_iter().enumerate() {
            match spread {
                Some(spread) => self.think(t, spread),
                None => self.robots[t] = Robot::default(),
            }
            self.teams[t].lapse(self.tick);
        }
        let first = self.teams.iter().filter_map(|t| t.done).min();
        let late = self.tick - self.start >= LONGEST;
        if late || first.is_some_and(|done| self.teams.iter().all(|t| t.done.is_some()) || self.tick >= done + LATE) {
            self.end = Some(self.winner());
        }
    }

    /// How far from a beat a computer is, this time: never nearer the next beat than this one.
    fn off(&mut self, spread: f64, every: u32) -> i32 {
        let (a, b) = (self.random(), self.random());
        let off = (-2.0 * (1.0 - a).ln()).sqrt() * (std::f64::consts::TAU * b).cos() * spread;
        let most = f64::from(every / 2 - 1);
        off.round().clamp(-most, most) as i32
    }

    fn think(&mut self, t: usize, spread: f64) {
        let team = self.teams[t];
        if team.done.is_some() {
            return;
        }
        let every = PACES[team.pace];
        if let Some(held) = team.held {
            let at = match self.robots[t].lift {
                Some(at) => at,
                None => held.until.saturating_add_signed(self.off(spread, every)),
            };
            self.robots[t].lift = Some(at);
            if self.tick >= at {
                self.robots[t].lift = None;
                self.teams[t].tap(self.tick, Tap::Up);
            }
            return;
        }
        // the beat to come, or the one there is still time for
        let beat = team.beat_of(self.tick).unwrap_or(team.beat);
        let fresh = team.tapped.is_none_or(|(b, _)| b != beat);
        if fresh && self.robots[t].next.is_none_or(|(b, _)| b != beat) {
            let off = self.off(spread, every);
            self.robots[t].next = Some((beat, beat.saturating_add_signed(off)));
        }
        if let Some((b, at)) = self.robots[t].next
            && fresh
            && b == beat
            && self.tick >= at
        {
            self.teams[t].tap(self.tick, Tap::Down);
        }
    }

    /// The first to finish; as fast as each other, the most precise. At the end of the time, whoever drank the most.
    fn winner(&self) -> Option<usize> {
        let [a, b] = &self.teams;
        let order = match (a.done, b.done) {
            (Some(x), Some(y)) => y.cmp(&x).then(a.perfect.cmp(&b.perfect)),
            (x, y) => x.is_some().cmp(&y.is_some()).then(a.drunk().cmp(&b.drunk())),
        };
        match order {
            std::cmp::Ordering::Greater => Some(0),
            std::cmp::Ordering::Less => Some(1),
            std::cmp::Ordering::Equal => None,
        }
    }
}
