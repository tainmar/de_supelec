//! One game and the people in it.
use crate::{Announce, Held, Keep, MAX_WATCHERS, Played, Summary};
use axum::body::Bytes;
use axum::extract::ws::{CloseFrame, Message};
use rand::RngExt;
use serde_json::{Value, json};
use sim::constants::{CLOSE_AGAIN, rules};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::sync::{mpsc, oneshot, watch};
use tokio::time::MissedTickBehavior;

/// Seconds that a room stays open without anybody: once they have left, and before the first one when it is kept for them. A
/// phone has the files of the game to fetch first.
const LEFT: u32 = 5;
const ON_THEIR_WAY: u32 = 60;

const LETTERS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/// The rules of a mini-game, as its room sees them. A place (`slot`) is where one person plays, from 0 to `SEATS` - 1. The
/// game never knows who is there: a computer plays wherever nobody does, and for whoever is `away`.
pub trait Game: Send + 'static {
    /// The path of its WebSocket.
    const PATH: &'static str;
    /// Places for people.
    const SEATS: usize;
    /// Ticks a second.
    const RATE: u32;
    /// Seconds without touching anything: the computer plays for them until they come back.
    const DOZE: u32;
    /// Seconds without touching anything: their place goes to somebody else. They are told half a minute before.
    const KICK: u32;
    /// The quest of shared/quests.js that a win completes. Beating the computer counts: that is what someone alone plays against.
    const QUEST: Option<&'static str>;

    fn new(seed: u64) -> Self;
    /// Somebody comes into an empty room: everything starts again.
    fn open(&mut self, seed: u64, level: Option<u8>);
    /// Somebody takes a place. None when there is none left for them.
    fn sit(&mut self, guest: &Guest) -> Option<usize>;
    fn rise(&mut self, slot: usize);
    /// What the hands of somebody do, as their browser wrote it. trip: how long the network takes there and back, once known.
    fn hear(&mut self, slot: usize, bytes: &[u8], trip: Option<Duration>);
    /// Something rare they ask for, in JSON.
    fn asked(&mut self, _slot: usize, _words: &Value) {}
    /// Called for each place that somebody holds, before `step`: whether they touched anything since the last time. cut: their
    /// connection broke, their hands are off.
    fn hands(&mut self, slot: usize, cut: bool) -> bool;
    fn away(&mut self, slot: usize, away: bool);
    /// One tick, and what there is to tell about it.
    fn step(&mut self) -> Vec<Word>;
    /// Between two games, while one reads how the last one ended: whoever comes in is told too.
    fn is_read(&self) -> bool {
        false
    }

    fn side(&self, slot: usize) -> u8;
    fn score(&self) -> [u8; 2];
    /// The number of the last input used.
    fn used(&self, slot: usize) -> u32;
    /// Whether the state goes out after this tick, and the state.
    fn is_due(&self) -> bool;
    fn write(&self, out: &mut Vec<u8>);
    /// What is told of the players besides their names, sides and who they are on the campus.
    fn roster(&self) -> Value;
    /// How things stand, for the tests.
    fn state(&self) -> Value;
}

/// Who asks for a place.
pub struct Guest {
    pub name: String,
    pub look: String,
    pub team: Option<u8>,
}

/// What a game has to say.
pub enum Word {
    ToAll(Value),
    /// The game is over. It is told to all, and again to whoever was cut off and comes back.
    End(Value, Vec<Outcome>),
    /// What `roster` says has changed.
    Roster,
}

/// The end of a game for somebody who really played it: neither asleep nor just arrived.
pub struct Outcome {
    pub slot: usize,
    pub won: bool,
    pub points: u32,
}

pub struct Join {
    pub watch: bool,
    /// The key of a player who is already there and whose connection broke.
    pub back: Option<String>,
    pub name: String,
    pub look: String,
    pub team: Option<u8>,
    pub level: Option<u8>,
    pub campus: Option<(String, u32)>,
    pub account: Option<i64>,
    /// What is rare: who plays, goals.
    pub out: mpsc::Sender<Message>,
    /// The last state, which replaces the one before.
    pub state: watch::Sender<Vec<u8>>,
    /// Dropped without an answer when there is no place left.
    pub answer: oneshot::Sender<u32>,
}

pub enum ToRoom {
    Join(Join),
    Leave(u32),
    /// The connection broke, nobody said goodbye. With what the player keeps until they are back.
    Lose(u32, Option<Held>),
    Input {
        id: u32,
        bytes: Bytes,
        trip: Option<Duration>,
    },
    Text {
        id: u32,
        text: String,
    },
}

/// The way to a room, held by every connection.
#[derive(Clone)]
pub struct Room {
    to: mpsc::Sender<ToRoom>,
    summary: Arc<Mutex<Summary>>,
    /// since when it is kept for two people who are on their way
    kept: Option<Instant>,
}

impl Room {
    /// seed: for the tests, see Rooms::by_hand. kept: for people who are on their way.
    pub fn open<G: Game>(code: String, announce: Announce, keep: Keep, seed: Option<u64>, kept: bool) -> Room {
        let (to, inbox) = mpsc::channel(1024);
        let summary = Summary { code, host: String::new(), players: 0, max: G::SEATS, score: [0, 0], from: None };
        let summary = Arc::new(Mutex::new(summary));
        tokio::spawn(
            Live::<G>::new(summary.clone(), announce, keep, seed, kept).run(inbox, if kept { ON_THEIR_WAY } else { LEFT }),
        );
        Room { to, summary, kept: kept.then(Instant::now) }
    }

    pub async fn send(&self, m: ToRoom) -> Result<(), ()> {
        self.to.send(m).await.map_err(|_| ())
    }

    /// One of the two is still on their way, and their place is not for whoever passes by.
    pub fn is_kept(&self) -> bool {
        self.kept.is_some_and(|since| since.elapsed().as_secs() < u64::from(ON_THEIR_WAY)) && self.summary().players < 2
    }

    pub fn is_over(&self) -> bool {
        self.to.is_closed()
    }

    pub fn summary(&self) -> Summary {
        self.summary.lock().unwrap_or_else(|e| e.into_inner()).clone()
    }
}

/// Neither secret nor guessed on purpose: a code only avoids a menu.
fn random() -> u64 {
    use std::hash::{BuildHasher, Hasher};
    let mut h = std::hash::RandomState::new().build_hasher(); // seeded by the system
    h.write_u128(SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_nanos()));
    h.finish()
}

pub fn new_code() -> String {
    let n = random();
    (0..5).map(|i| LETTERS[(n >> (i * 8)) as usize % LETTERS.len()] as char).collect()
}

struct Person {
    /// what their browser shows to come back, and nobody else ever sees
    key: String,
    /// without a connection since that many ticks: the computer plays for them
    lost: Option<(u32, Option<Held>)>,
    name: String,
    campus: Option<(String, u32)>,
    account: Option<i64>,
    slot: Option<usize>, // none for those who watch
    out: mpsc::Sender<Message>,
    state: watch::Sender<Vec<u8>>,
    still: u32, // ticks since they touched something
    /// what was said to them at the end of the last game, and when: it may not have reached them
    ended: Option<(u32, Vec<Value>)>,
}

pub(crate) struct Live<G> {
    game: G,
    people: HashMap<u32, Person>,
    last_id: u32,
    ticks: u32,
    summary: Arc<Mutex<Summary>>,
    code: String,
    announce: Announce,
    keep: Keep,
    /// what was said at the end of the last game
    last: Option<Value>,
    dirty: bool, // who plays has changed
    seed: Option<u64>,
    /// for two people who are on their way: it is announced once both are there
    kept: bool,
}

impl<G: Game> Live<G> {
    const DOZE: u32 = G::DOZE * G::RATE;
    const WARN: u32 = (G::KICK - 30) * G::RATE;
    const KICK: u32 = G::KICK * G::RATE;
    const COME_BACK: u32 = rules::COME_BACK as u32 * G::RATE;
    /// ticks at once: a browser has to follow
    const MOST_BY_HAND: u64 = G::RATE as u64;

    fn new(summary: Arc<Mutex<Summary>>, announce: Announce, keep: Keep, seed: Option<u64>, kept: bool) -> Self {
        let code = summary.lock().unwrap_or_else(|e| e.into_inner()).code.clone();
        Live {
            game: G::new(seed.unwrap_or_else(random)),
            people: HashMap::new(),
            last_id: 0,
            ticks: 0,
            summary,
            announce,
            keep,
            code,
            last: None,
            dirty: true,
            seed,
            kept,
        }
    }

    /// wait: how many seconds for the first one.
    async fn run(mut self, mut inbox: mpsc::Receiver<ToRoom>, mut wait: u32) {
        let mut clock = tokio::time::interval(Duration::from_nanos(1_000_000_000 / G::RATE as u64));
        // after a hiccup, catch up a little and forget the rest
        clock.set_missed_tick_behavior(MissedTickBehavior::Burst);
        let mut empty = 0;
        loop {
            tokio::select! {
                biased;
                m = inbox.recv() => match m {
                    Some(m) => self.hear(m),
                    None => return,
                },
                late = clock.tick(), if self.seed.is_none() => {
                    if late.elapsed() > Duration::from_millis(250) {
                        clock.reset();
                    }
                    self.tick();
                    // nobody plays: the game ends, and those who watch go back to an empty place
                    (empty, wait) = if self.players() == 0 { (empty + 1, wait) } else { (0, LEFT) };
                    if empty > wait * G::RATE {
                        return;
                    }
                }
            }
        }
    }

    fn players(&self) -> usize {
        self.people.values().filter(|p| p.slot.is_some()).count()
    }

    fn hear(&mut self, m: ToRoom) {
        match m {
            ToRoom::Join(j) => self.join(j),
            ToRoom::Leave(id) => self.remove(id),
            ToRoom::Lose(id, held) => self.lose(id, held),
            ToRoom::Input { id, bytes, trip } => {
                if let Some(slot) = self.people.get(&id).and_then(|p| p.slot) {
                    self.game.hear(slot, &bytes, trip);
                }
            }
            ToRoom::Text { id, text } => {
                let Ok(v) = serde_json::from_str::<Value>(&text) else { return };
                match v["t"].as_str() {
                    Some("ping") => self.tell(id, json!({ "t": "pong", "c": v["c"] })),
                    Some("test") if self.seed.is_some() => {
                        for _ in 0..v["ticks"].as_u64().unwrap_or(0).min(Self::MOST_BY_HAND) {
                            self.tick();
                        }
                        self.tell(id, json!({ "t": "test", "state": self.state() }));
                    }
                    Some("input") => {
                        if let Some(p) = self.people.get_mut(&id) {
                            p.still = 0;
                        }
                    }
                    _ => {
                        if let Some(slot) = self.people.get(&id).and_then(|p| p.slot) {
                            self.game.asked(slot, &v);
                        }
                    }
                }
            }
        }
    }

    /// The same player, under another number: what the old connection still says is about nobody.
    fn come_back(&mut self, key: &str, j: Join) {
        let Some(id) = self.people.iter().find(|(_, p)| p.slot.is_some() && p.key == key).map(|(id, _)| *id) else { return };
        let Some(mut p) = self.people.remove(&id) else { return };
        let again = CloseFrame { code: CLOSE_AGAIN, reason: "again".into() };
        let _ = p.out.try_send(Message::Close(Some(again)));
        (p.out, p.state, p.lost, p.still) = (j.out, j.state, None, 0);
        self.last_id += 1;
        let id = self.last_id;
        let welcome = json!({ "t": "welcome", "slot": p.slot, "code": self.code, "key": p.key, "back": true });
        self.people.insert(id, p);
        if j.answer.send(id).is_err() {
            return self.lose(id, None);
        }
        self.tell(id, welcome);
        let ended = self.people[&id].ended.clone().filter(|(at, _)| self.ticks.wrapping_sub(*at) < Self::COME_BACK);
        for mut words in ended.into_iter().flat_map(|(_, all)| all) {
            words["again"] = json!(true);
            words["late"] = json!(!self.game.is_read()); // the next game is already on
            self.tell(id, words);
        }
        self.dirty = true;
    }

    fn lose(&mut self, id: u32, held: Option<Held>) {
        match self.people.get_mut(&id) {
            Some(p) if p.slot.is_some() => p.lost = Some((0, held)),
            _ => self.remove(id),
        }
    }

    fn join(&mut self, mut j: Join) {
        if let Some(key) = j.back.take() {
            return self.come_back(&key, j);
        }
        let guest = Guest { name: j.name, look: j.look, team: j.team };
        let mut fresh = false;
        let slot = if j.watch {
            if self.people.values().filter(|p| p.slot.is_none()).count() >= MAX_WATCHERS {
                return;
            }
            None
        } else {
            fresh = self.players() == 0;
            if fresh {
                self.game.open(self.seed.unwrap_or_else(random), j.level);
                self.last = None;
            }
            let Some(slot) = self.game.sit(&guest) else { return };
            Some(slot)
        };
        self.last_id += 1;
        let id = self.last_id;
        if fresh {
            let mut s = self.summary.lock().unwrap_or_else(|e| e.into_inner());
            (s.host, s.from) = (guest.name.clone(), j.campus.clone());
        }
        let key: String = rand::rng().random::<[u8; 16]>().iter().map(|b| format!("{b:02x}")).collect();
        let person = Person {
            key: key.clone(),
            lost: None,
            name: guest.name,
            campus: j.campus,
            account: j.account,
            slot,
            out: j.out,
            state: j.state,
            still: 0,
            ended: None,
        };
        self.people.insert(id, person);
        self.publish(); // before the answer reaches them: the next one to come must see the place taken
        if j.answer.send(id).is_err() {
            self.remove(id);
            return;
        }
        self.tell(id, json!({ "t": "welcome", "slot": slot, "code": self.code, "key": slot.map(|_| key) }));
        // they were not there, but the others wait for them
        if let Some(mut end) = self.last.clone().filter(|_| slot.is_some() && self.game.is_read()) {
            end["others"] = json!(true);
            self.tell(id, end.clone());
            if let Some(p) = self.people.get_mut(&id) {
                p.ended = Some((self.ticks, vec![end]));
            }
        }
        self.dirty = true;
        let due = if self.kept { self.players() == 2 } else { fresh };
        if due {
            self.kept = false;
            let news = self.summary.lock().unwrap_or_else(|e| e.into_inner()).clone();
            (self.announce)(&news);
        }
    }

    fn remove(&mut self, id: u32) {
        if let Some(slot) = self.people.remove(&id).and_then(|p| p.slot) {
            self.game.rise(slot);
        }
        self.publish();
        self.dirty = true;
    }

    fn tell(&self, id: u32, v: Value) {
        if let Some(p) = self.people.get(&id) {
            let _ = p.out.try_send(Message::Text(v.to_string().into()));
        }
    }

    fn tell_all(&self, v: &Value) {
        let text = Message::Text(v.to_string().into());
        for p in self.people.values() {
            let _ = p.out.try_send(text.clone());
        }
    }

    /// Told to all, and kept for whoever is cut off at that moment.
    fn end(&mut self, words: Value, outcomes: Vec<Outcome>) {
        self.tell_all(&words);
        self.last = Some(words.clone());
        let sides: Vec<_> = self.people.values().filter_map(|p| Some(self.game.side(p.slot?))).collect();
        let mut quests = Vec::new();
        for (&id, p) in &mut self.people {
            let mut told = vec![words.clone()];
            if let Some(&Outcome { slot, won, points }) = outcomes.iter().find(|o| p.slot == Some(o.slot)) {
                if let Some(account) = p.account {
                    let against = sides.iter().filter(|side| **side != self.game.side(slot)).count();
                    (self.keep)(Played { account, won, points, against });
                }
                if let Some(quest) = G::QUEST.filter(|_| won) {
                    let quest = json!({ "t": "quest", "q": quest });
                    quests.push((id, quest.clone()));
                    told.push(quest);
                }
            }
            p.ended = Some((self.ticks, told));
        }
        for (id, quest) in quests {
            self.tell(id, quest);
        }
    }

    fn state(&self) -> Value {
        let mut state = self.game.state();
        state["people"] = json!(self.people.len());
        state
    }

    /// What the others see of this game.
    fn publish(&self) {
        let mut s = self.summary.lock().unwrap_or_else(|e| e.into_inner());
        (s.players, s.score) = (self.players(), self.game.score());
    }

    fn tick(&mut self) {
        self.ticks = self.ticks.wrapping_add(1);
        let mut gone = Vec::new();
        let mut warned = Vec::new();
        for (&id, p) in &mut self.people {
            if p.out.is_closed() && p.lost.is_none() {
                gone.push(id);
                continue;
            }
            let Some(slot) = p.slot else { continue };
            if let Some((since, _)) = &mut p.lost {
                *since += 1;
                if *since > Self::COME_BACK {
                    gone.push(id);
                }
                self.game.hands(slot, true);
                self.game.away(slot, true);
                continue;
            }
            p.still = if self.game.hands(slot, false) { 0 } else { p.still + 1 };
            self.game.away(slot, p.still > Self::DOZE);
            if p.still == Self::WARN {
                warned.push(id);
            }
            if p.still > Self::KICK {
                gone.push(id);
            }
        }
        for id in warned {
            self.tell(id, json!({ "t": "idle", "s": 30 }));
        }
        for id in gone {
            self.remove(id);
        }

        for word in self.game.step() {
            match word {
                Word::ToAll(words) => self.tell_all(&words),
                Word::End(words, outcomes) => self.end(words, outcomes),
                Word::Roster => self.dirty = true,
            }
        }
        if self.dirty {
            self.dirty = false;
            let humans: Vec<_> = self
                .people
                .values()
                .filter_map(|p| {
                    Some(json!({ "slot": p.slot?, "name": p.name, "team": self.game.side(p.slot?), "campus": p.campus }))
                })
                .collect();
            let mut roster = self.game.roster();
            roster["t"] = json!("roster");
            roster["humans"] = json!(humans);
            roster["watching"] = json!(self.people.len() - self.players());
            self.tell_all(&roster);
        }
        self.publish();
        if self.game.is_due() {
            let mut state = vec![0; 4];
            self.game.write(&mut state);
            for p in self.people.values() {
                state[..4].copy_from_slice(&p.slot.map_or(0, |slot| self.game.used(slot)).to_le_bytes());
                p.state.send_replace(state.clone());
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A game that lasts a hundred ticks: side 0 wins, with two points each. A byte is a hand that moves. How it ended is read
    /// for ten ticks.
    struct Hundred {
        tick: u32,
        luck: u64,
        level: Option<u8>,
        sides: [Option<u8>; 4],
        touched: [bool; 4],
        away: [bool; 4],
        played: [u32; 4],
    }

    impl Game for Hundred {
        const PATH: &'static str = "/hundred";
        const SEATS: usize = 4;
        const RATE: u32 = 10;
        const DOZE: u32 = 5;
        const KICK: u32 = 60;
        const QUEST: Option<&'static str> = Some("hundred");

        fn new(luck: u64) -> Self {
            Hundred { tick: 0, luck, level: None, sides: [None; 4], touched: [false; 4], away: [false; 4], played: [0; 4] }
        }
        fn open(&mut self, luck: u64, level: Option<u8>) {
            *self = Hundred { level, ..Hundred::new(luck) };
        }
        fn sit(&mut self, guest: &Guest) -> Option<usize> {
            let slot = self.sides.iter().position(Option::is_none)?;
            self.sides[slot] = guest.team.or(Some(0));
            (self.touched[slot], self.away[slot], self.played[slot]) = (false, false, 0);
            Some(slot)
        }
        fn rise(&mut self, slot: usize) {
            self.sides[slot] = None;
        }
        fn hear(&mut self, slot: usize, _bytes: &[u8], _trip: Option<Duration>) {
            self.touched[slot] = true;
        }
        fn hands(&mut self, slot: usize, cut: bool) -> bool {
            std::mem::take(&mut self.touched[slot]) && !cut
        }
        fn away(&mut self, slot: usize, away: bool) {
            self.away[slot] = away;
            self.played[slot] += u32::from(!away);
        }
        fn step(&mut self) -> Vec<Word> {
            self.tick += 1;
            self.luck = self.luck.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
            if !self.tick.is_multiple_of(100) {
                return vec![];
            }
            let played = (0..4).filter(|&slot| self.sides[slot].is_some() && self.played[slot] > 50);
            let outcomes = played.map(|slot| Outcome { slot, won: self.sides[slot] == Some(0), points: 2 }).collect();
            self.played = [0; 4];
            vec![Word::ToAll(json!({ "t": "bell" })), Word::End(json!({ "t": "end", "n": self.tick }), outcomes)]
        }
        fn is_read(&self) -> bool {
            self.tick >= 100 && self.tick % 100 < 10
        }
        fn side(&self, slot: usize) -> u8 {
            self.sides[slot].unwrap_or(0)
        }
        fn score(&self) -> [u8; 2] {
            [2, 0]
        }
        fn used(&self, slot: usize) -> u32 {
            slot as u32 + 7
        }
        fn is_due(&self) -> bool {
            true
        }
        fn write(&self, out: &mut Vec<u8>) {
            out.push(self.tick as u8);
        }
        fn roster(&self) -> Value {
            json!({ "level": self.level })
        }
        fn state(&self) -> Value {
            json!({ "tick": self.tick, "luck": self.luck })
        }
    }

    struct Seat {
        id: u32,
        inbox: mpsc::Receiver<Message>,
        state: watch::Receiver<Vec<u8>>,
    }

    impl Seat {
        /// What was said to them since the last time.
        fn heard(&mut self) -> Vec<Value> {
            let all = std::iter::from_fn(|| self.inbox.try_recv().ok());
            let texts = all.filter_map(|m| if let Message::Text(t) = m { Some(t) } else { None });
            texts.map(|t| serde_json::from_str(&t).unwrap()).collect()
        }
        fn count(&mut self, kind: &str) -> usize {
            self.heard().iter().filter(|v| v["t"] == kind).count()
        }
    }

    fn live(seed: Option<u64>) -> (Live<Hundred>, Arc<Mutex<Vec<Played>>>) {
        let summary = Summary { code: "ABCDE".into(), host: String::new(), players: 0, max: 4, score: [0, 0], from: None };
        let kept = Arc::new(Mutex::new(vec![]));
        let book = kept.clone();
        let keep: Keep = Arc::new(move |p| book.lock().unwrap().push(p));
        (Live::new(Arc::new(Mutex::new(summary)), Arc::new(|_| {}), keep, seed, false), kept)
    }

    fn ask(live: &mut Live<Hundred>, team: Option<u8>, account: Option<i64>, back: Option<String>) -> Option<Seat> {
        let (out, inbox) = mpsc::channel(100_000);
        let (answer, mut id) = oneshot::channel();
        let (state, last) = watch::channel(vec![]);
        let (name, look, watch) = ("A".into(), String::new(), team.is_none());
        live.join(Join { watch, back, name, look, team, level: Some(2), campus: None, account, out, state, answer });
        Some(Seat { id: id.try_recv().ok()?, inbox, state: last })
    }

    fn enter(live: &mut Live<Hundred>, team: Option<u8>, account: Option<i64>) -> Seat {
        ask(live, team, account, None).unwrap()
    }

    fn play(live: &mut Live<Hundred>, ticks: u32, busy: &[u32]) {
        for _ in 0..ticks {
            for &id in busy {
                live.hear(ToRoom::Input { id, bytes: Bytes::from_static(&[1]), trip: None });
            }
            live.tick();
        }
    }

    #[test]
    fn the_end_is_kept_for_whoever_is_signed_in_and_played() {
        let (mut live, kept) = live(None);
        let (a, b) = (enter(&mut live, Some(0), Some(7)), enter(&mut live, Some(1), Some(8)));
        let (c, _asleep) = (enter(&mut live, Some(1), None), enter(&mut live, Some(0), Some(9)));
        play(&mut live, 100, &[a.id, b.id, c.id]);
        let mut kept = kept.lock().unwrap().clone();
        kept.sort_by_key(|p| p.account);
        let of = |account, won| Played { account, won, points: 2, against: 2 };
        assert_eq!(kept, [of(7, true), of(8, false)]);
    }

    #[test]
    fn the_quest_goes_to_the_winners_who_played() {
        let (mut live, _) = live(None);
        let (mut winner, mut loser) = (enter(&mut live, Some(0), None), enter(&mut live, Some(1), None));
        let (mut asleep, mut watching) = (enter(&mut live, Some(0), None), enter(&mut live, None, None));
        play(&mut live, 100, &[winner.id, loser.id]);
        let all = [&mut winner, &mut loser, &mut asleep, &mut watching];
        let got = all.map(|seat| {
            let heard = seat.heard();
            let count = |v: Value| heard.iter().filter(|w| **w == v).count();
            (count(json!({ "t": "end", "n": 100 })), count(json!({ "t": "quest", "q": "hundred" })), count(json!({ "t": "bell" })))
        });
        assert_eq!(got, [(1, 1, 1), (1, 0, 1), (1, 0, 1), (1, 0, 1)]);
    }

    #[test]
    fn a_game_that_ends_during_a_cut_is_told_to_whoever_comes_back() {
        let (mut live, _) = live(None);
        let (a, mut other) = (enter(&mut live, Some(0), None), enter(&mut live, Some(1), None));
        play(&mut live, 98, &[a.id, other.id]);
        let key = live.people[&a.id].key.clone();
        live.lose(a.id, None);
        play(&mut live, 2, &[other.id]);
        assert_eq!(other.count("end"), 1);
        let mut back = ask(&mut live, Some(0), None, Some(key.clone())).unwrap();
        let told = back.heard();
        assert_eq!(told[0]["t"], "welcome");
        assert_eq!((&told[0]["slot"], &told[0]["back"], &told[0]["key"]), (&json!(0), &json!(true), &json!(key)));
        assert_eq!(told[1], json!({ "t": "end", "n": 100, "again": true, "late": false }));
        assert_eq!(told[2..], [json!({ "t": "quest", "q": "hundred", "again": true, "late": false })]);
        // it is old news a minute later
        live.game.tick = 1; // none ends in the meantime
        live.lose(back.id, None);
        for _ in 0..7 {
            play(&mut live, 90, &[other.id]);
            live.game.tick = 1;
            if live.people.get(&back.id).is_some_and(|p| p.lost.as_ref().is_some_and(|l| l.0 > 500)) {
                back = ask(&mut live, Some(0), None, Some(key.clone())).unwrap();
            }
        }
        assert!(live.ticks > 100 + Live::<Hundred>::COME_BACK);
        let mut later = ask(&mut live, Some(0), None, Some(key)).unwrap();
        assert_eq!(later.count("end"), 0);
    }

    #[test]
    fn whoever_comes_while_the_end_is_read_reads_it_too() {
        let (mut live, _) = live(None);
        let mut a = enter(&mut live, Some(0), None);
        assert_eq!(enter(&mut live, Some(1), None).count("end"), 0);
        play(&mut live, 105, &[a.id]);
        assert_eq!(a.heard().iter().filter(|v| **v == json!({ "t": "end", "n": 100 })).count(), 1, "the others played it");
        let ends = |mut seat: Seat| seat.heard().into_iter().filter(|v| v["t"] == "end").collect::<Vec<_>>();
        assert_eq!(ends(enter(&mut live, None, None)), Vec::<Value>::new(), "nobody waits for those who watch");
        let late = enter(&mut live, Some(1), None);
        let key = live.people[&late.id].key.clone();
        let id = late.id;
        assert_eq!(ends(late), [json!({ "t": "end", "n": 100, "others": true })]);
        live.lose(id, None);
        play(&mut live, 10, &[a.id]);
        assert_eq!(ends(ask(&mut live, Some(1), None, Some(key)).unwrap())[0]["late"], true, "the next game is on");
        assert_eq!(ends(enter(&mut live, Some(0), None)), Vec::<Value>::new(), "and there is nothing left to read");
    }

    #[test]
    fn a_place_is_held_for_whoever_is_cut_off_then_goes_to_somebody_else() {
        let (mut live, _) = live(None);
        let mut seats: Vec<_> = (0..4).map(|k| enter(&mut live, Some(k % 2), None)).collect();
        assert!(ask(&mut live, Some(0), None, None).is_none(), "four places");
        let busy: Vec<_> = seats[1..].iter().map(|s| s.id).collect();
        let key = live.people[&seats[0].id].key.clone();
        live.lose(seats[0].id, None);
        play(&mut live, Live::<Hundred>::COME_BACK, &busy);
        assert!(live.game.away[0] && live.players() == 4);
        assert!(ask(&mut live, Some(0), None, None).is_none(), "still held");
        play(&mut live, 1, &busy);
        assert_eq!(live.players(), 3);
        assert!(ask(&mut live, Some(0), None, Some(key)).is_none(), "gone for good");
        seats.push(enter(&mut live, Some(1), None));
        assert_eq!(live.players(), 4);
    }

    #[test]
    fn who_touches_nothing_dozes_then_is_told_then_leaves() {
        let (mut live, _) = live(None);
        let (mut idle, busy) = (enter(&mut live, Some(0), None), enter(&mut live, Some(1), None));
        play(&mut live, 50, &[busy.id]);
        assert!(!live.game.away[0]);
        play(&mut live, 1, &[busy.id]);
        assert!(live.game.away[0]);
        play(&mut live, 248, &[busy.id]);
        assert_eq!(idle.count("idle"), 0);
        play(&mut live, 1, &[busy.id]);
        assert_eq!(idle.count("idle"), 1);
        // a word is enough to stay
        live.hear(ToRoom::Text { id: idle.id, text: json!({ "t": "input" }).to_string() });
        play(&mut live, 600, &[busy.id]);
        assert_eq!((live.players(), idle.count("idle")), (2, 1));
        play(&mut live, 1, &[busy.id]);
        assert_eq!(live.players(), 1);
    }

    #[test]
    fn everyone_receives_the_state_with_the_number_of_their_own_last_input() {
        let (mut live, _) = live(None);
        let seats = [Some(0), Some(1), None].map(|team| enter(&mut live, team, None));
        play(&mut live, 3, &[]);
        let got = seats.each_ref().map(|s| s.state.borrow().clone());
        assert_eq!(got, [vec![7, 0, 0, 0, 3], vec![8, 0, 0, 0, 3], vec![0, 0, 0, 0, 3]]);
        assert_eq!(live.game.level, Some(2), "that of whoever opened the room");
    }

    #[test]
    fn by_hand_the_game_waits_to_be_asked_and_is_the_same_each_time() {
        let test = |ticks: u32| json!({ "t": "test", "ticks": ticks }).to_string();
        let ends = [0, 1].map(|_| {
            let (mut live, _) = live(Some(7));
            let mut a = enter(&mut live, Some(0), None);
            live.hear(ToRoom::Text { id: a.id, text: test(4) });
            live.hear(ToRoom::Text { id: a.id, text: test(1000) });
            assert_eq!(live.game.tick, 14, "a second at most each time");
            assert_eq!(a.count("test"), 2);
            live.state()
        });
        assert_eq!(ends[0], ends[1]);

        let (mut real, _) = live(None);
        let a = enter(&mut real, Some(0), None);
        real.hear(ToRoom::Text { id: a.id, text: test(4) });
        assert_eq!(real.game.tick, 0, "only for the tests");
    }
}
