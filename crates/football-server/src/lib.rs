//! Football matches over WebSocket: the match of crates/football in the rooms of crates/play-server. What travels besides what
//! that crate says:
//!   to the server    binary inputs [number u32, x i8, y i8, buttons u8], one per tick, 60 a second
//!   to the browser   the match as written by football::Match::write, 30 times a second

mod story;

use crate::story::Story;
use football::{Event, HALF_TIME, HUMANS, Input, Match, PLAYERS, Phase, TICK_RATE, V2, is_keeper};
use play_server::{Game, Guest, Outcome, Rooms, Word};
use serde_json::{Value, json};
use std::collections::VecDeque;
use std::time::Duration;

const USUAL_LEVEL: u8 = 2; // of the computer, when nobody is alone to choose
const SEND_EVERY: u32 = 2; // ticks between two states
const QUEUE: usize = 8; // inputs kept ahead: more would only be delay
const PLAYED_TO_WIN: u32 = HALF_TIME as u32 * TICK_RATE; // hands on the match for as long as a half: the win is theirs

/// All the matches being played.
pub type Football = Rooms<Pitch>;

// Same list as LOOKS in shared/campus.js: it dresses the computer's players, who are called by what they wear.
const LOOKS: [(&str, &str); 15] = [
    ("etudiant1", "T-shirt bleu"),
    ("etudiante", "Sweat noir et vert"),
    ("etudiant2", "Veste en jean"),
    ("eleve4", "Chemisier rose"),
    ("eleve2", "Coupe-vent"),
    ("eleve6", "T-shirt gris"),
    ("eleve1", "Sweat zippé"),
    ("eleve7", "T-shirt vert"),
    ("eleve3", "Haut rouge"),
    ("eleve5", "Veste rose"),
    ("prof1", "Gilet à losanges"),
    ("prof3", "Tailleur bordeaux"),
    ("prof2", "Veste en tweed"),
    ("prof5", "Long gilet brun"),
    ("prof4", "Pull beige"),
];

/// A match, and what its room needs to know of those who play it.
pub struct Pitch {
    m: Match,
    story: Story,
    /// the place of whoever chose the level of the computer: it leaves with them
    chose: Option<usize>,
    /// who is ready has changed
    news: bool,
    /// what each player wears, in LOOKS
    looks: [usize; PLAYERS],
    /// by place
    people: [Person; HUMANS],
}

#[derive(Default)]
struct Person {
    name: String,
    inputs: VecDeque<(u32, Input)>,
    used: u32, // number of the last input
    goals: u32,
    played: u32, // ticks of this match with the ball in play and hands on it
    ready: bool, // for the kick-off, or for the next match
    /// their connection broke
    cut: bool,
    /// they said something since the last tick
    touched: bool,
    /// the level they like the computer at, for the matches they start alone
    level: Option<u8>,
}

impl Pitch {
    fn name_of(&self, player: usize) -> &str {
        match self.m.human_of(player) {
            Some(slot) => &self.people[slot].name,
            None => LOOKS[self.looks[player]].1,
        }
    }

    fn at_play(&self) -> impl Iterator<Item = usize> + '_ {
        (0..HUMANS).filter(|&slot| self.m.humans[slot].used)
    }

    /// Before the first kick-off, or between two matches.
    fn waits(&self) -> bool {
        matches!(self.m.phase, Phase::Warmup | Phase::End)
    }

    /// Between two matches, whoever is alone against the computer has it at the level they like, whenever they said so: a friend
    /// may have been there, or the match may start as soon as the friend has left. It is not changed on the way.
    fn own_level(&mut self) {
        if self.waits() && self.at_play().count() == 1 {
            let alone = self.at_play().next();
            if let Some((slot, level)) = alone.and_then(|slot| Some((slot, self.people[slot].level?))) {
                (self.m.level, self.chose) = (level, Some(slot));
            }
        }
    }

    /// The level is for someone alone. The others never chose it.
    fn usual_level(&mut self) {
        (self.m.level, self.chose) = (USUAL_LEVEL, None);
    }

    /// Everybody wants to play now: nobody is left to wait for. Someone whose connection broke cannot say so.
    fn start_if_ready(&mut self) {
        if self.waits() {
            let here: Vec<_> = self.at_play().map(|slot| &self.people[slot]).filter(|p| !p.cut).collect();
            if !here.is_empty() && here.iter().all(|p| p.ready) {
                self.m.hurry();
            }
        } else {
            for p in self.people.iter_mut().filter(|p| p.ready) {
                p.ready = false; // and their page is told, or it would still wait for the others at the end
                self.news = true;
            }
        }
    }

    fn end(&mut self, story: Story) -> Word {
        let score = self.m.score;
        let (scorers, best) = story.end();
        let words = json!({ "t": "end", "n": self.m.tick, "score": score, "scorers": scorers, "best": best });
        let outcomes = self
            .at_play()
            .filter(|&slot| self.people[slot].played >= PLAYED_TO_WIN)
            .map(|slot| {
                let ours = self.m.humans[slot].team as usize;
                Outcome { slot, won: score[ours] > score[1 - ours], points: self.people[slot].goals }
            })
            .collect();
        self.people.iter_mut().for_each(|p| (p.goals, p.played) = (0, 0));
        Word::End(words, outcomes)
    }
}

impl Game for Pitch {
    const PATH: &'static str = "/foot";
    const SEATS: usize = HUMANS;
    const RATE: u32 = TICK_RATE;
    const DOZE: u32 = 10;
    const KICK: u32 = 5 * 60; // as IDLE_KICK in crates/sim
    const QUEST: Option<&'static str> = Some("foot");

    fn new(seed: u64) -> Pitch {
        // everyone wears something else
        let mut looks: [usize; 15] = std::array::from_fn(|i| i);
        for i in (1..15).rev() {
            looks.swap(i, (seed >> (i * 3)) as usize % (i + 1));
        }
        Pitch {
            m: Match::new(seed as u32),
            story: Story::default(),
            chose: None,
            news: false,
            looks: std::array::from_fn(|i| looks[i]),
            people: Default::default(),
        }
    }

    fn open(&mut self, seed: u64, _level: Option<u8>) {
        self.m = Match::new(seed as u32);
        (self.story, self.chose) = (Story::default(), None);
    }

    fn sit(&mut self, guest: &Guest) -> Option<usize> {
        let slot = self.m.join(guest.team)?;
        // they keep the clothes they wear on the campus; whoever wore them takes theirs
        let player = self.m.humans[slot].player as usize;
        if let Some(look) = LOOKS.iter().position(|l| l.0 == guest.look) {
            if let Some(other) = self.looks.iter().position(|&l| l == look) {
                self.looks[other] = self.looks[player];
            }
            self.looks[player] = look;
        }
        self.people[slot] = Person { name: guest.name.clone(), ..Person::default() };
        Some(slot)
    }

    fn rise(&mut self, slot: usize) {
        self.m.leave(slot);
        self.people[slot] = Person::default();
        if self.chose == Some(slot) {
            self.usual_level();
        }
    }

    fn asked(&mut self, slot: usize, words: &Value) {
        let waits = self.waits();
        let p = &mut self.people[slot];
        match (words["t"].as_str(), words["n"].as_u64()) {
            (Some("level"), Some(n @ 1..=3)) => {
                p.level = Some(n as u8);
                self.own_level();
            }
            (Some("ready"), _) if waits && !p.ready => {
                (p.ready, p.touched) = (true, true);
                self.news = true;
            }
            _ => {}
        }
    }

    fn hear(&mut self, slot: usize, bytes: &[u8], _trip: Option<Duration>) {
        let [a, b, c, d, x, y, buttons] = *bytes else { return };
        let number = u32::from_le_bytes([a, b, c, d]);
        let p = &mut self.people[slot];
        // in order, whatever happens
        if number <= p.inputs.back().map_or(p.used, |i| i.0) {
            return;
        }
        if p.inputs.len() >= QUEUE {
            p.inputs.pop_front();
        }
        p.inputs.push_back((number, Input { dir: V2(f32::from(x as i8) / 127.0, f32::from(y as i8) / 127.0), buttons }));
    }

    fn hands(&mut self, slot: usize, cut: bool) -> bool {
        let p = &mut self.people[slot];
        p.cut = cut;
        if cut {
            p.inputs.clear();
            self.m.set_input(slot, Input::default());
            return false;
        }
        let (before, touched) = (self.m.humans[slot].input, std::mem::take(&mut p.touched));
        if let Some((number, input)) = p.inputs.pop_front() {
            p.used = number;
            self.m.set_input(slot, input);
        }
        // a second one when they pile up, unless it would swallow a button
        if p.inputs.len() > 3 && p.inputs[0].1.buttons == self.m.humans[slot].input.buttons {
            let (number, input) = p.inputs.pop_front().unwrap();
            p.used = number;
            self.m.set_input(slot, input);
        }
        touched || self.m.humans[slot].input != before
    }

    fn away(&mut self, slot: usize, away: bool) {
        self.m.humans[slot].away = away;
        self.people[slot].played += u32::from(self.m.phase == Phase::Play && !away);
    }

    fn step(&mut self) -> Vec<Word> {
        self.own_level();
        self.start_if_ready();
        let waited = self.waits();
        self.m.step();
        if waited && !self.waits() && self.at_play().count() > 1 {
            self.usual_level();
        }
        let mut words = vec![];
        if std::mem::take(&mut self.news) {
            words.push(Word::Roster);
        }
        let mut story = std::mem::take(&mut self.story);
        for e in self.m.events.clone() {
            story.hear(&e, &self.m, &|p| (self.name_of(p as usize).to_string(), self.m.human_of(p as usize).is_some()));
            match e {
                Event::Goal { team, scorer, assist, own } => {
                    if let Some(slot) = self.m.human_of(scorer as usize).filter(|_| !own) {
                        self.people[slot].goals += 1;
                    }
                    let assist = assist.filter(|&a| a != scorer && !is_keeper(a as usize)).map(|a| self.name_of(a as usize));
                    words.push(Word::ToAll(json!({ "t": "goal", "team": team, "who": self.name_of(scorer as usize), "assist": assist, "own": own, "score": self.m.score })));
                }
                Event::End => words.push(self.end(std::mem::take(&mut story))),
                _ => {}
            }
        }
        self.story = story;
        words
    }

    fn is_read(&self) -> bool {
        self.m.phase == Phase::End
    }

    fn side(&self, slot: usize) -> u8 {
        self.m.humans[slot].team
    }

    fn score(&self) -> [u8; 2] {
        self.m.score
    }

    fn used(&self, slot: usize) -> u32 {
        self.people[slot].used
    }

    fn is_due(&self) -> bool {
        self.m.tick.is_multiple_of(SEND_EVERY) || self.m.phase == Phase::Kickoff && self.m.phase_t > 2.95
    }

    fn write(&self, out: &mut Vec<u8>) {
        self.m.write(out);
    }

    fn roster(&self) -> Value {
        let ready: Vec<_> = self.at_play().filter(|&slot| self.people[slot].ready).collect();
        json!({ "looks": self.looks.map(|l| LOOKS[l].0), "names": self.looks.map(|l| LOOKS[l].1), "ready": ready })
    }

    fn state(&self) -> Value {
        let m = &self.m;
        let players: Vec<_> = m.players.iter().map(|p| [p.pos.0, p.pos.1]).collect();
        json!({ "tick": m.tick, "phase": format!("{:?}", m.phase), "left": m.phase_t, "clock": m.clock, "half": m.half, "score": m.score, "players": players, "ball": [m.ball.pos.0, m.ball.pos.1, m.ball.z] })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The room: those who touch nothing doze, and nobody is sent away.
    struct Room {
        pitch: Pitch,
        still: [u32; HUMANS],
        number: u32,
    }

    impl Room {
        fn new() -> Room {
            let mut pitch = Pitch::new(1);
            pitch.open(1, None);
            Room { pitch, still: [0; HUMANS], number: 0 }
        }

        fn enter(&mut self, team: u8) -> usize {
            self.pitch.sit(&Guest { name: "A".into(), look: String::new(), team: Some(team) }).unwrap()
        }

        /// Up to the end of the match, whatever happens on the pitch. busy: those who touch their keys. Returns who won or lost
        /// at the end, if it came: place, won, goals.
        fn play(&mut self, score: [u8; 2], busy: &[usize], until: impl Fn(&Match) -> bool) -> Vec<(usize, bool, u32)> {
            loop {
                self.pitch.m.score = score;
                self.number += 1;
                let x: i8 = if (self.number / 60).is_multiple_of(2) { 100 } else { -100 };
                for &slot in busy {
                    let mut bytes = self.number.to_le_bytes().to_vec();
                    bytes.extend([x as u8, 0, 0]);
                    self.pitch.hear(slot, &bytes, None);
                }
                for slot in 0..HUMANS {
                    if self.pitch.m.humans[slot].used {
                        self.still[slot] = if self.pitch.hands(slot, false) { 0 } else { self.still[slot] + 1 };
                        self.pitch.away(slot, self.still[slot] > Pitch::DOZE * Pitch::RATE);
                    }
                }
                let words = self.pitch.step();
                if until(&self.pitch.m) {
                    let ends = words.into_iter().filter_map(|w| if let Word::End(_, all) = w { Some(all) } else { None });
                    return ends.flatten().map(|o| (o.slot, o.won, o.points)).collect();
                }
            }
        }
    }

    #[test]
    fn a_match_counts_for_whoever_played_at_least_a_half_and_is_won_by_the_winners() {
        let over = |m: &Match| m.phase == Phase::End;
        let mut room = Room::new();
        let (a, b, _asleep) = (room.enter(0), room.enter(1), room.enter(0));
        room.play([2, 1], &[a, b], |m| m.half == 1 && m.clock < 100.0);
        let late = room.enter(0);
        room.play([2, 1], &[a, b, late], |m| m.half == 1 && m.clock < 1.0);
        room.pitch.people[a].goals = 2;
        let goals = room.pitch.people[b].goals;
        let end = room.play([2, 1], &[a, b, late], over);
        assert_eq!(end.iter().map(|o| (o.0, o.1)).collect::<Vec<_>>(), [(a, true), (b, false)]);
        assert!(end[0].2 >= 2 && end[1].2 >= goals);

        // the next one starts from nothing, and a draw is not a win
        room.play([0, 0], &[a, b, late], |m| m.phase == Phase::Play);
        assert!(room.pitch.people.iter().all(|p| p.goals == 0 && p.played < 60));
        let end = room.play([1, 1], &[a, b, late], over);
        assert_eq!(end.iter().map(|o| (o.0, o.1)).collect::<Vec<_>>(), [(a, false), (b, false), (late, false)]);
        // the other team this time, and whoever came late has now played a whole match
        room.play([0, 0], &[a, b, late], |m| m.phase == Phase::Play);
        let end = room.play([0, 3], &[a, b, late], over);
        assert_eq!(end.iter().map(|o| (o.0, o.1)).collect::<Vec<_>>(), [(a, false), (b, true), (late, false)]);
    }

    /// Seconds until the ball is in play, 40 at most. cut: whose connection broke.
    fn wait(room: &mut Room, cut: &[usize]) -> f32 {
        let play = |room: &mut Room| {
            for slot in (0..HUMANS).filter(|&slot| room.pitch.m.humans[slot].used).collect::<Vec<_>>() {
                room.pitch.hands(slot, cut.contains(&slot));
            }
            room.pitch.step();
            room.pitch.m.phase != Phase::Play
        };
        (0..40 * TICK_RATE).take_while(|_| play(room)).count() as f32 / TICK_RATE as f32
    }
    fn say(room: &mut Room, slot: usize, what: Value) {
        room.pitch.asked(slot, &what);
    }
    fn ready() -> Value {
        json!({ "t": "ready" })
    }

    #[test]
    fn alone_one_plays_at_once_and_again_at_once() {
        let mut room = Room::new();
        let a = room.enter(0);
        let told = |room: &mut Room| room.pitch.step().iter().any(|w| matches!(w, Word::Roster));
        assert!(!told(&mut room));
        say(&mut room, a, ready());
        assert!(room.pitch.hands(a, false), "it counts as touching something");
        assert_eq!(room.pitch.roster()["ready"], json!([a]));
        assert!(told(&mut room), "the others see it");
        assert!(wait(&mut room, &[]) < 5.0);
        assert_eq!(room.pitch.roster()["ready"], json!([]));
        room.play([1, 0], &[a], |m| m.phase == Phase::End);
        assert!(!room.pitch.people[a].ready && room.pitch.is_read(), "said for the first one, not for the next");
        say(&mut room, a, ready());
        assert!(wait(&mut room, &[]) < 5.0);
        assert_eq!((room.pitch.m.score, room.pitch.m.half, room.pitch.is_read()), ([0, 0], 0, false));
        say(&mut room, a, ready());
        assert!(!room.pitch.people[a].ready, "nobody waits in the middle of a match");
    }

    #[test]
    fn together_everybody_has_to_be_ready() {
        let two = |all: bool| {
            let mut room = Room::new();
            let (a, b) = (room.enter(0), room.enter(1));
            say(&mut room, a, ready());
            if all {
                say(&mut room, b, ready());
            }
            room.pitch.step();
            assert_eq!(room.pitch.m.phase == Phase::Warmup, !all);
            (room, b)
        };
        assert!(wait(&mut two(false).0, &[]) > 25.0, "the other one is still warming up");
        assert!(wait(&mut two(true).0, &[]) < 5.0);
        // it does not hang on somebody who left, or whose connection broke
        let (mut room, b) = two(false);
        room.pitch.rise(b);
        assert!(wait(&mut room, &[]) < 5.0);
        let (mut room, b) = two(false);
        assert!(wait(&mut room, &[b]) < 5.0);
    }

    #[test]
    fn the_level_is_chosen_by_someone_alone_between_two_matches() {
        let mut room = Room::new();
        let level = |room: &mut Room, slot: usize, n: Value| {
            say(room, slot, json!({ "t": "level", "n": n }));
            room.pitch.m.level
        };
        let a = room.enter(0);
        assert_eq!(level(&mut room, a, json!(1)), 1);
        assert_eq!(level(&mut room, a, json!(3)), 3);
        for wrong in [json!(0), json!(4), json!(257), json!(-1), json!("2"), json!(1.5), Value::Null] {
            assert_eq!(level(&mut room, a, wrong), 3);
        }
        room.play([0, 0], &[a], |m| m.phase == Phase::Play);
        assert_eq!(level(&mut room, a, json!(1)), 3, "not to win at the last minute");
        room.play([0, 1], &[a], |m| m.phase == Phase::End);
        assert_eq!(level(&mut room, a, json!(1)), 1);
        let b = room.enter(1);
        assert_eq!(level(&mut room, b, json!(2)), 1, "with two there is nobody to choose for");
    }

    #[test]
    fn nobody_plays_at_the_level_that_somebody_else_chose() {
        let three = json!({ "t": "level", "n": 3 });
        let mut room = Room::new();
        let a = room.enter(0);
        say(&mut room, a, three.clone());
        room.play([0, 0], &[a], |m| m.phase == Phase::Play);
        // somebody comes in the middle of the match, then the one who chose leaves
        let b = room.enter(0);
        room.pitch.step();
        assert_eq!(room.pitch.m.level, 3, "it does not change as long as whoever chose it is there");
        room.pitch.rise(a);
        assert_eq!(room.pitch.m.level, USUAL_LEVEL);
        // alone, they choose for the next one; a match that starts with a friend is at the usual level
        room.play([0, 1], &[b], |m| m.phase == Phase::End);
        say(&mut room, b, three);
        assert_eq!(room.pitch.m.level, 3);
        let c = room.enter(0);
        room.play([0, 0], &[b, c], |m| m.phase == Phase::Play);
        assert_eq!(room.pitch.m.level, USUAL_LEVEL);
    }

    #[test]
    fn once_the_friend_has_left_one_has_ones_own_level_back() {
        let mut room = Room::new();
        let (a, b) = (room.enter(0), room.enter(1));
        say(&mut room, a, json!({ "t": "level", "n": 1 })); // as soon as they come in: the friend is there
        room.play([0, 0], &[a, b], |m| m.phase == Phase::Play);
        assert_eq!(room.pitch.m.level, USUAL_LEVEL);
        room.play([0, 1], &[a, b], |m| m.phase == Phase::End);
        say(&mut room, a, ready());
        room.pitch.rise(b);
        room.play([0, 0], &[a], |m| m.phase == Phase::Play); // at once
        assert_eq!(room.pitch.m.level, 1);
    }

    #[test]
    fn whoever_is_cut_off_lets_go_of_their_keys() {
        let mut room = Room::new();
        let a = room.enter(0);
        room.play([0, 0], &[a], |m| m.tick > 10);
        let held = |room: &Room| room.pitch.m.humans[a].input != Input::default();
        assert!(held(&room));
        room.pitch.hear(a, &[0xff, 0, 0, 0, 100, 0, 0], None);
        room.pitch.hands(a, true);
        assert!(!held(&room));
        assert!(!room.pitch.hands(a, false) && !held(&room), "nor does what they had sent before come back");
    }

    #[test]
    fn everyone_can_play_in_their_own_clothes() {
        let mut ours = LOOKS.map(|l| l.0);
        let mut campus = sim::campus::LOOKS;
        ours.sort();
        campus.sort();
        assert_eq!(ours, campus);
    }
}
