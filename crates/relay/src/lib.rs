//! The « Trophée Ricard »: two teams of three, two glasses each, one after the other. J1 drinks one, J2 one, J3 both of theirs,
//! J2 their second, J1 their second. One tap on the beat is a sip; the last sip of a glass is a swipe to the neighbour, and a
//! handover on the beat makes the team faster. The first team with six empty glasses wins.
//!
//! No clock here: everything is in ticks, 60 a second, and a tap says the tick it was meant for. A beat nobody taps on changes
//! nothing, so a tap that arrives late is judged as if it had come in time.

#[cfg(test)]
mod tests;

pub const RATE: u32 = 60;
/// Ticks between two sips, by how fast the team is.
pub const PACES: [u32; 6] = [70, 64, 58, 52, 46, 40];
/// A sip is perfect, good or poor up to so many ticks from the beat, stray further away; what each empties.
pub const WINDOWS: [u32; 3] = [3, 6, 12];
pub const SIPS: [u8; 4] = [10, 7, 5, 4];
pub const GLASS: u8 = 60;
pub const GLASSES: usize = 6;
/// Who drinks each glass: seats of a team, from the first to the last.
pub const DRINKERS: [usize; GLASSES] = [0, 1, 2, 2, 1, 0];
/// Which way each glass is passed on.
pub const WAYS: [Way; GLASSES] = [Way::Right, Way::Right, Way::Down, Way::Left, Way::Left, Way::Up];
/// Beats before the first sip, and from a handover to the next first sip.
pub const COUNT_IN: u32 = 4;
pub const GAP: u32 = 2;
/// Once a team is done, how long a tap of the other one may still be on its way.
pub const LATE: u32 = 24;
pub const LONGEST: u32 = 90 * RATE;
/// How far from the beat the computers tap, in ticks (110, 60 and 38 ms), by level.
pub const SPREAD: [f64; 3] = [6.6, 3.6, 2.28];
/// And when they only stand in for people who are all asleep: trying, even badly, is worth more.
pub const ASLEEP: f64 = 30.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Way {
    Right,
    Down,
    Left,
    Up,
}

/// What a hand does: a plain sip, or a swipe.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tap {
    Sip,
    Pass(Way),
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
    /// The beat of their last tap, and the tick of it.
    tapped: Option<(u32, u32)>,
    pub told: Option<Told>,
}

impl Team {
    pub fn new(start: u32) -> Team {
        let beat = start + COUNT_IN * PACES[0];
        Team { glass: 0, left: GLASS, pace: 0, beat, choked: false, perfect: 0, kept: 0, done: None, tapped: None, told: None }
    }

    /// The sip that finishes the glass, whatever it is worth.
    pub fn is_last(&self) -> bool {
        self.left <= SIPS[0]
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
        let beat = self.beat_of(tick)?;
        if self.tapped.is_some_and(|(b, _)| b == beat) {
            self.tapped = Some((beat, tick));
            self.choked = true;
            self.told = Some(Told { tick, verdict: Verdict::Choked, passed: None });
            return self.told;
        }
        self.tapped = Some((beat, tick));
        let verdict = if std::mem::take(&mut self.choked) { Verdict::Stray } else { judge(tick.abs_diff(beat)) };
        self.perfect += u16::from(verdict == Verdict::Perfect);
        let mut passed = None;
        if self.is_last() {
            let kept = tap == Tap::Pass(WAYS[self.glass]) && verdict <= Verdict::Good;
            passed = Some(kept);
            self.kept += u8::from(kept);
            self.pace = if kept { (self.pace + 1).min(PACES.len() - 1) } else { 0 };
            self.glass += 1;
            if self.glass == GLASSES {
                (self.left, self.done) = (0, Some(tick));
            } else {
                (self.left, self.beat) = (GLASS, beat + GAP * PACES[self.pace]);
            }
        } else {
            self.left -= SIPS[verdict as usize];
        }
        self.told = Some(Told { tick, verdict, passed });
        self.told
    }

    /// Glasses emptied, then how much of the next one: to tell who is ahead.
    fn drunk(&self) -> (usize, u8) {
        (self.glass, GLASS - self.left)
    }
}

/// A computer at the table: one tap per beat, always the right way.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Robot {
    /// The beat it has a tap for, and when it comes.
    next: Option<(u32, u32)>,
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
                None => self.robots[t].next = None,
            }
        }
        let first = self.teams.iter().filter_map(|t| t.done).min();
        let late = self.tick - self.start >= LONGEST;
        if late || first.is_some_and(|done| self.teams.iter().all(|t| t.done.is_some()) || self.tick >= done + LATE) {
            self.end = Some(self.winner());
        }
    }

    fn think(&mut self, t: usize, spread: f64) {
        let team = self.teams[t];
        if team.done.is_some() {
            return;
        }
        let every = PACES[team.pace];
        // the beat to come, or the one there is still time for
        let beat = team.beat_of(self.tick).unwrap_or(team.beat);
        let fresh = team.tapped.is_none_or(|(b, _)| b != beat);
        if fresh && self.robots[t].next.is_none_or(|(b, _)| b != beat) {
            let (a, b) = (self.random(), self.random());
            let off = (-2.0 * (1.0 - a).ln()).sqrt() * (std::f64::consts::TAU * b).cos() * spread;
            let most = f64::from(every / 2 - 1);
            self.robots[t].next = Some((beat, beat.saturating_add_signed(off.round().clamp(-most, most) as i32)));
        }
        if let Some((b, at)) = self.robots[t].next
            && fresh
            && b == beat
            && self.tick >= at
        {
            let tap = if team.is_last() { Tap::Pass(WAYS[team.glass]) } else { Tap::Sip };
            self.teams[t].tap(self.tick, tap);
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
