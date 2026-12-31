//! The « Trophée Ricard » over WebSocket: the race of crates/relay in the rooms of crates/play-server. What travels besides what
//! that crate says:
//!   to the server    binary taps [number u32, tick u32 it was meant for, u8: 0 a sip, 1 to 4 a swipe right, down, left, up],
//!                    and { t: "again", level } once a race is over
//!   to the browser   the table as `write` below, after each tap and ten times a second; the numbers of the rules with the
//!                    names, so that the page judges a tap at once without a copy of them; and once a race is over,
//!                    { t: "asked", slot, in } when somebody wants another one, which starts in so many seconds

use play_server::{Game, Guest, Outcome, Rooms, Word};
use relay::{
    ASLEEP, COUNT_IN, DRINKERS, GAP, GLASS, GLASSES, LONGEST, PACES, RATE, Race, SIPS, SPREAD, Tap, Verdict, WAYS, WINDOWS, Way,
};
use serde_json::{Value, json};
use std::time::Duration;

const SEND_EVERY: u32 = 6; // ticks between two states when nobody taps
const TEAM: usize = 3;
/// How long after the tick it claims a tap may come: what the network takes, and so many ticks more; a swipe is only known at
/// its end. Never more than MOST.
const SLACK: u32 = 6;
const SWIPE: u32 = 11;
const UNKNOWN: u32 = 30; // the network has not been measured yet
const MOST: u32 = 60;
/// Somebody who comes that early in a race starts it again with the others. Later, they wait for the next one.
const EARLY: u32 = 10 * RATE;
/// Ticks from the first who wants another race to its start, if the others say nothing; and when somebody waits for it.
const PATIENCE: u32 = 8 * RATE;
const NEXT: u32 = 6 * RATE;
/// Ticks during which one may read how it ended without being taken for somebody who has left.
const READING: u32 = 30 * RATE;

/// All the tables where it is played.
pub type Relay = Rooms<Table>;

/// Six glasses on each side, and who is around.
pub struct Table {
    race: Race,
    level: usize,
    /// by place: the first three are team 0
    people: [Option<Person>; 2 * TEAM],
    /// what each body wears, team 0 first
    looks: [&'static str; 2 * TEAM],
    seed: u32,
    /// Ticks since the race ended, and since somebody asked for the next one.
    over: u32,
    asked: Option<u32>,
    /// Who has just asked, for the others to know.
    wish: Option<usize>,
    /// Something happened that the screens must show, since the last state and in this tick.
    due: bool,
    send: bool,
}

struct Person {
    look: String,
    /// They came during the race: they play the next one.
    waits: bool,
    away: bool,
    touched: bool,
    again: bool,
    used: u32, // number of their last tap
    sips: u32,
    perfect: u32,
}

impl Table {
    fn on(&self, side: usize) -> impl Iterator<Item = usize> + '_ {
        (side * TEAM..(side + 1) * TEAM).filter(|&slot| self.people[slot].as_ref().is_some_and(|p| !p.waits))
    }

    /// Who drinks the glass a team is at. Computers only make a whole team where nobody is: alone, one drinks for three; two
    /// take turns; three have each their seat.
    fn holder(&self, side: usize) -> Option<usize> {
        let glass = self.race.teams[side].glass.min(GLASSES - 1);
        let all: Vec<usize> = self.on(side).collect();
        match all.len() {
            0 => None,
            TEAM => Some(all[DRINKERS[glass]]),
            n => Some(all[glass % n]),
        }
    }

    /// Another race, with everybody who is there.
    fn start(&mut self) {
        self.seed = self.seed.wrapping_mul(0x9e37_79b1).wrapping_add(1);
        self.race = Race::new(self.race.tick, self.seed);
        (self.over, self.asked, self.wish, self.due) = (0, None, None, true);
        for p in self.people.iter_mut().flatten() {
            (p.waits, p.again, p.sips, p.perfect) = (false, false, 0, 0);
        }
        self.dress();
    }

    /// Those who play keep the clothes they wear on the campus. The computers are students: they get what is left of theirs.
    fn dress(&mut self) {
        let all = sim::campus::LOOKS;
        let mut worn: [Option<&'static str>; 2 * TEAM] = [None; 2 * TEAM];
        for side in 0..2 {
            for (i, slot) in self.on(side).enumerate() {
                let theirs = self.people[slot].as_ref().map(|p| p.look.as_str());
                worn[side * TEAM + i] = all.into_iter().find(|l| Some(*l) == theirs && !worn.contains(&Some(l)));
            }
        }
        let from = self.seed as usize % all.len();
        let mut left = (0..all.len()).map(|i| all[(from + i * 4) % all.len()]).filter(|l| !l.starts_with("prof"));
        for i in 0..worn.len() {
            if worn[i].is_none() {
                worn[i] = left.find(|l| !worn.contains(&Some(l)));
            }
            self.looks[i] = worn[i].unwrap_or(all[i]);
        }
    }

    fn advance(&mut self) -> Vec<Word> {
        if self.race.end.is_none() {
            let robots = [0, 1].map(|side| {
                let awake = |slot: usize| self.people[slot].as_ref().is_some_and(|p| !p.away);
                match self.holder(side) {
                    Some(slot) if awake(slot) => None,
                    Some(_) if !self.on(side).any(awake) => Some(ASLEEP),
                    _ => Some(SPREAD[self.level]),
                }
            });
            let before = self.race.teams;
            self.race.step(robots);
            self.due |= before != self.race.teams;
            let Some(won) = self.race.end else { return vec![] };
            self.due = true;
            self.people.iter_mut().flatten().for_each(|p| p.again = p.waits);
            return vec![self.end(won)];
        }
        self.race.tick += 1;
        self.over += 1;
        let here: Vec<bool> = self.people.iter().flatten().filter(|p| !p.away).map(|p| p.again).collect();
        let all = self.asked.is_some() && !here.is_empty() && here.iter().all(|&again| again);
        let waited = self.asked.is_some_and(|at| self.over >= at + PATIENCE);
        let expected = self.over >= NEXT && self.people.iter().flatten().any(|p| p.waits);
        if !(all || waited || expected) {
            let left = |at: u32| (at + PATIENCE - self.over).div_ceil(RATE);
            let (wish, left) = (self.wish.take(), self.asked.map(left));
            return wish.map(|slot| Word::ToAll(json!({ "t": "asked", "slot": slot, "in": left }))).into_iter().collect();
        }
        self.start();
        vec![Word::ToAll(json!({ "t": "start", "level": self.level, "looks": self.looks }))]
    }

    fn end(&mut self, won: Option<usize>) -> Word {
        let teams = &self.race.teams;
        let words = json!({
            "t": "end", "won": won, "level": self.level,
            "ticks": teams.map(|t| t.done.map(|done| done - self.race.start)), "perfect": teams.map(|t| t.perfect),
            "kept": teams.map(|t| t.kept), "glasses": teams.map(|t| t.glass),
        });
        // whoever slept through their glasses has neither won nor lost
        let really = |p: &&Person| !p.waits && !p.away && p.sips >= u32::from(GLASS / SIPS[0]);
        let outcomes = (0..self.people.len())
            .filter_map(|slot| Some((slot, self.people[slot].as_ref().filter(really)?)))
            .map(|(slot, p)| Outcome { slot, won: won == Some(slot / TEAM), points: p.perfect })
            .collect();
        Word::End(words, outcomes)
    }
}

impl Game for Table {
    const PATH: &'static str = "/relais";
    const SEATS: usize = 2 * TEAM;
    const RATE: u32 = RATE;
    const DOZE: u32 = 4;
    const KICK: u32 = 75;
    const QUEST: Option<&'static str> = Some("relais");

    fn new(seed: u64) -> Table {
        let seed = (seed ^ (seed >> 32)) as u32;
        let (people, looks) = (std::array::from_fn(|_| None), [""; 2 * TEAM]);
        Table { race: Race::new(0, seed), level: 0, people, looks, seed, over: 0, asked: None, wish: None, due: true, send: true }
    }

    fn open(&mut self, seed: u64, level: Option<u8>) {
        self.seed = (seed ^ (seed >> 32)) as u32;
        self.level = usize::from(level.unwrap_or(0)).min(SPREAD.len() - 1);
        self.start();
    }

    fn sit(&mut self, guest: &Guest) -> Option<usize> {
        let free = |side: usize| (side * TEAM..(side + 1) * TEAM).find(|&slot| self.people[slot].is_none());
        let crowd = |side: usize| self.people[side * TEAM..(side + 1) * TEAM].iter().flatten().count();
        let asked = guest.team.map(|t| usize::from(t.min(1)));
        let side = asked.filter(|&s| free(s).is_some()).unwrap_or(usize::from(crowd(1) < crowd(0)));
        let slot = free(side)?;
        let early = self.race.end.is_none() && self.race.tick - self.race.start < EARLY;
        self.people[slot] = Some(Person {
            look: guest.look.clone(),
            waits: !early,
            away: false,
            touched: true,
            again: true,
            used: 0,
            sips: 0,
            perfect: 0,
        });
        if early {
            self.start();
        }
        Some(slot)
    }

    fn rise(&mut self, slot: usize) {
        self.people[slot] = None;
        self.due = true;
    }

    fn hear(&mut self, slot: usize, bytes: &[u8], trip: Option<Duration>) {
        let [a, b, c, d, e, f, g, h, kind] = *bytes else { return };
        let (number, claimed) = (u32::from_le_bytes([a, b, c, d]), u32::from_le_bytes([e, f, g, h]));
        let tap = match kind {
            0 => Tap::Sip,
            1 => Tap::Pass(Way::Right),
            2 => Tap::Pass(Way::Down),
            3 => Tap::Pass(Way::Left),
            4 => Tap::Pass(Way::Up),
            _ => return,
        };
        let Some(p) = self.people[slot].as_mut().filter(|p| number > p.used) else { return };
        (p.used, p.touched, p.away) = (number, true, false);
        let side = slot / TEAM;
        if self.race.end.is_some() || self.holder(side) != Some(slot) {
            return; // they clap along
        }
        // they are believed within what the network explains; past that, the tap was when it came
        let now = self.race.tick;
        let network = trip.map_or(UNKNOWN, |t| (t.as_secs_f64() * f64::from(RATE)).ceil() as u32 + SLACK);
        let most = (network + if tap == Tap::Sip { 0 } else { SWIPE }).min(MOST);
        let tick = if claimed <= now && now - claimed <= most { claimed } else { now };
        if let (Some(told), Some(p)) = (self.race.teams[side].tap(tick, tap), self.people[slot].as_mut()) {
            p.sips += u32::from(told.verdict != Verdict::Choked);
            p.perfect += u32::from(told.verdict == Verdict::Perfect);
            self.due = true;
        }
    }

    fn asked(&mut self, slot: usize, words: &Value) {
        if self.race.end.is_none() || words["t"] != "again" {
            return;
        }
        let Some(p) = self.people[slot].as_mut() else { return };
        (p.again, p.touched) = (true, true);
        if let Some(level) = words["level"].as_u64() {
            self.level = (level as usize).min(SPREAD.len() - 1);
        }
        self.asked = self.asked.or(Some(self.over));
        self.wish = Some(slot);
        self.due = true;
    }

    fn hands(&mut self, slot: usize, cut: bool) -> bool {
        // nobody has to touch anything while a neighbour drinks, nor while they read how it ended
        let idle = match self.race.end {
            None => self.holder(slot / TEAM) != Some(slot) || self.race.tick < self.race.teams[slot / TEAM].beat,
            Some(_) => self.over < READING,
        };
        self.people[slot].as_mut().is_some_and(|p| std::mem::take(&mut p.touched) || idle) && !cut
    }

    fn away(&mut self, slot: usize, away: bool) {
        if let Some(p) = &mut self.people[slot] {
            self.due |= p.away != away;
            p.away = away;
        }
    }

    fn step(&mut self) -> Vec<Word> {
        let words = self.advance();
        self.send = std::mem::take(&mut self.due);
        words
    }

    fn side(&self, slot: usize) -> u8 {
        (slot / TEAM) as u8
    }

    fn score(&self) -> [u8; 2] {
        self.race.teams.map(|t| t.glass as u8)
    }

    fn used(&self, slot: usize) -> u32 {
        self.people[slot].as_ref().map_or(0, |p| p.used)
    }

    fn is_due(&self) -> bool {
        self.send || self.race.tick.is_multiple_of(SEND_EVERY)
    }

    /// tick u32, start u32, u8: 255 a race goes on, 0 or 1 who won, 2 nobody, level u8. Then for each team: glass u8, left u8,
    /// pace u8, choked u8, beat u32, perfect u16, kept u8, place of who drinks u8 (255: a computer), and its last tap: tick u32,
    /// verdict u8 (255: none yet), u8: 0 a sip, 1 handed over on the beat, 2 not.
    fn write(&self, out: &mut Vec<u8>) {
        let race = &self.race;
        out.extend(race.tick.to_le_bytes());
        out.extend(race.start.to_le_bytes());
        out.push(race.end.map_or(255, |won| won.unwrap_or(2) as u8));
        out.push(self.level as u8);
        for (side, team) in race.teams.iter().enumerate() {
            let there = |slot: &usize| self.people[*slot].as_ref().is_some_and(|p| !p.away);
            out.extend([team.glass as u8, team.left, team.pace as u8, u8::from(team.choked)]);
            out.extend(team.beat.to_le_bytes());
            out.extend(team.perfect.to_le_bytes());
            out.extend([team.kept, self.holder(side).filter(there).map_or(255, |slot| slot as u8)]);
            out.extend(team.told.map_or(0, |t| t.tick).to_le_bytes());
            out.push(team.told.map_or(255, |t| t.verdict as u8));
            out.push(team.told.and_then(|t| t.passed).map_or(0, |kept| if kept { 1 } else { 2 }));
        }
    }

    fn roster(&self) -> Value {
        let waits: Vec<usize> = (0..self.people.len()).filter(|&i| self.people[i].as_ref().is_some_and(|p| p.waits)).collect();
        json!({
            "looks": self.looks, "waits": waits, "level": self.level,
            "rules": {
                "rate": RATE, "paces": PACES, "windows": WINDOWS, "sips": SIPS, "glass": GLASS, "drinkers": DRINKERS,
                "ways": WAYS.map(|w| w as u8 + 1), "countIn": COUNT_IN, "gap": GAP, "longest": LONGEST,
            },
        })
    }

    fn state(&self) -> Value {
        let teams = self.race.teams.map(|t| json!({ "glass": t.glass, "left": t.left, "pace": t.pace, "beat": t.beat }));
        json!({ "tick": self.race.tick, "start": self.race.start, "over": self.race.end.is_some(), "teams": teams })
    }
}

#[cfg(test)]
mod tests;
