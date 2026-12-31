//! One match and the people in it.
use crate::story::Story;
use crate::{Announce, Held, Keep, MAX_WATCHERS, Played, Summary};
use axum::extract::ws::{CloseFrame, Message};
use football::{Event, HALF_TIME, HUMANS, Input, Match, PLAYERS, Phase, TICK_RATE, V2, is_keeper};
use rand::RngExt;
use serde_json::{Value, json};
use sim::constants::{CLOSE_AGAIN, rules};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::{mpsc, oneshot, watch};
use tokio::time::MissedTickBehavior;

const SEND_EVERY: u32 = 2; // ticks between two states
const QUEUE: usize = 8; // inputs kept ahead: more would only be delay
const DOZE: u32 = 10 * TICK_RATE; // nothing touched: the computer plays for them until they come back
const WARN: u32 = (5 * 60 - 30) * TICK_RATE;
const KICK: u32 = 5 * 60 * TICK_RATE; // as IDLE_KICK in crates/sim
const COME_BACK: u32 = rules::COME_BACK as u32 * TICK_RATE;
const MOST_BY_HAND: u64 = TICK_RATE as u64; // ticks at once: a browser has to follow
const PLAYED_TO_WIN: u32 = HALF_TIME as u32 * TICK_RATE; // hands on the match for as long as a half: the win is theirs
const USUAL_LEVEL: u8 = 2; // of the computer, when nobody is alone to choose
const LETTERS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Same list as LOOKS in shared/campus.js: it dresses the computer's players, who are called by what they wear.
pub const LOOKS: [(&str, &str); 15] = [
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

pub struct Join {
    pub watch: bool,
    /// The key of a player who is already there and whose connection broke.
    pub back: Option<String>,
    pub name: String,
    pub look: String,
    pub team: Option<u8>,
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
        number: u32,
        x: i8,
        y: i8,
        buttons: u8,
    },
    Text {
        id: u32,
        text: String,
    },
}

/// The way to a match, held by every connection.
#[derive(Clone)]
pub struct Room {
    to: mpsc::Sender<ToRoom>,
    summary: Arc<Mutex<Summary>>,
}

impl Room {
    /// seed: for the tests, see Football::by_hand.
    pub fn open(code: String, announce: Announce, keep: Keep, seed: Option<u64>) -> Room {
        let (to, inbox) = mpsc::channel(1024);
        let summary = Summary { code, host: String::new(), players: 0, max: HUMANS, score: [0, 0], from: None };
        let summary = Arc::new(Mutex::new(summary));
        tokio::spawn(Live::new(summary.clone(), announce, keep, seed).run(inbox));
        Room { to, summary }
    }

    pub async fn send(&self, m: ToRoom) -> Result<(), ()> {
        self.to.send(m).await.map_err(|_| ())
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
    inputs: VecDeque<(u32, Input)>,
    used: u32,  // number of the last input
    still: u32, // ticks since they touched something
    goals: u32,
    played: u32, // ticks of this match with the ball in play and hands on it
    ready: bool, // for the kick-off, or for the next match
    /// the level they like the computer at, for the matches they start alone
    level: Option<u8>,
    /// what was said to them at the end of the last match, and when: it may not have reached them
    ended: Option<(u32, Vec<Value>)>,
}

struct Live {
    m: Match,
    story: Story,
    /// what was said at the end of the last match, for whoever comes in while it can still be read
    last: Option<Value>,
    /// the place of whoever chose the level of the computer: it leaves with them
    chose: Option<usize>,
    people: HashMap<u32, Person>,
    last_id: u32,
    looks: [usize; PLAYERS],
    summary: Arc<Mutex<Summary>>,
    code: String,
    announce: Announce,
    keep: Keep,
    dirty: bool, // who plays has changed
    seed: Option<u64>,
}

impl Live {
    fn new(summary: Arc<Mutex<Summary>>, announce: Announce, keep: Keep, by_hand: Option<u64>) -> Live {
        let seed = by_hand.unwrap_or_else(random);
        // everyone wears something else
        let mut looks: [usize; 15] = std::array::from_fn(|i| i);
        for i in (1..15).rev() {
            looks.swap(i, (seed >> (i * 3)) as usize % (i + 1));
        }
        let code = summary.lock().unwrap_or_else(|e| e.into_inner()).code.clone();
        Live {
            m: Match::new(seed as u32),
            story: Story::default(),
            last: None,
            chose: None,
            people: HashMap::new(),
            last_id: 0,
            looks: std::array::from_fn(|i| looks[i]),
            summary,
            announce,
            keep,
            code,
            dirty: true,
            seed: by_hand,
        }
    }

    async fn run(mut self, mut inbox: mpsc::Receiver<ToRoom>) {
        let mut clock = tokio::time::interval(Duration::from_nanos(1_000_000_000 / TICK_RATE as u64));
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
                    // nobody plays: the match ends, and those who watch go back to an empty pitch
                    empty = if self.players() == 0 { empty + 1 } else { 0 };
                    if empty > 5 * TICK_RATE {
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
            ToRoom::Input { id, number, x, y, buttons } => {
                let Some(p) = self.people.get_mut(&id).filter(|p| p.slot.is_some()) else { return };
                // in order, whatever happens
                if number <= p.inputs.back().map_or(p.used, |i| i.0) {
                    return;
                }
                if p.inputs.len() >= QUEUE {
                    p.inputs.pop_front();
                }
                p.inputs.push_back((number, Input { dir: V2(x as f32 / 127.0, y as f32 / 127.0), buttons }));
            }
            ToRoom::Text { id, text } => {
                let Ok(v) = serde_json::from_str::<Value>(&text) else { return };
                match v["t"].as_str() {
                    Some("ping") => self.tell(id, json!({ "t": "pong", "c": v["c"] })),
                    Some("test") if self.seed.is_some() => {
                        for _ in 0..v["ticks"].as_u64().unwrap_or(0).min(MOST_BY_HAND) {
                            self.tick();
                        }
                        self.tell(id, json!({ "t": "test", "state": self.state() }));
                    }
                    Some("level") => {
                        if let (Some(p), Some(n @ 1..=3)) = (self.people.get_mut(&id), v["n"].as_u64()) {
                            p.level = Some(n as u8);
                            self.own_level();
                        }
                    }
                    Some("ready") if self.waits() => {
                        if let Some(p) = self.people.get_mut(&id).filter(|p| p.slot.is_some() && !p.ready) {
                            (p.ready, p.still) = (true, 0);
                            self.dirty = true;
                        }
                    }
                    Some("input") => {
                        if let Some(p) = self.people.get_mut(&id) {
                            p.still = 0;
                        }
                    }
                    _ => {}
                }
            }
        }
    }

    /// Before the first kick-off, or between two matches.
    fn waits(&self) -> bool {
        matches!(self.m.phase, Phase::Warmup | Phase::End)
    }

    /// Between two matches, whoever is alone against the computer has it at the level they like, whenever they said so: a friend
    /// may have been there, or the match may start as soon as the friend has left. It is not changed on the way.
    fn own_level(&mut self) {
        if self.waits() && self.players() == 1 {
            let alone = self.people.values().find(|p| p.slot.is_some());
            if let Some((level, slot)) = alone.and_then(|p| Some((p.level?, p.slot))) {
                (self.m.level, self.chose) = (level, slot);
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
            let mut here = self.people.values().filter(|p| p.slot.is_some() && p.lost.is_none()).peekable();
            if here.peek().is_some() && here.all(|p| p.ready) {
                self.m.hurry();
            }
        } else {
            for p in self.people.values_mut().filter(|p| p.ready) {
                p.ready = false; // and their page is told, or it would still wait for the others at the end
                self.dirty = true;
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
        let ended = self.people[&id].ended.clone().filter(|(at, _)| self.m.tick.wrapping_sub(*at) < COME_BACK);
        for mut words in ended.into_iter().flat_map(|(_, all)| all) {
            words["again"] = json!(true);
            words["late"] = json!(self.m.phase != Phase::End); // the next match is already on
            self.tell(id, words);
        }
        self.dirty = true;
    }

    fn lose(&mut self, id: u32, held: Option<Held>) {
        match self.people.get_mut(&id) {
            Some(p) if p.slot.is_some() => {
                p.lost = Some((0, held));
                p.inputs.clear();
            }
            _ => self.remove(id),
        }
    }

    fn join(&mut self, mut j: Join) {
        if let Some(key) = j.back.take() {
            return self.come_back(&key, j);
        }
        let mut fresh = false;
        let slot = if j.watch {
            if self.people.values().filter(|p| p.slot.is_none()).count() >= MAX_WATCHERS {
                return;
            }
            None
        } else {
            fresh = self.players() == 0;
            if fresh {
                self.m = Match::new(self.seed.unwrap_or_else(random) as u32);
                self.story = Story::default();
                (self.last, self.chose) = (None, None);
            }
            let Some(slot) = self.m.join(j.team) else { return };
            // they keep the clothes they wear on the campus; whoever wore them takes theirs
            let player = self.m.humans[slot].player as usize;
            if let Some(look) = LOOKS.iter().position(|l| l.0 == j.look) {
                if let Some(other) = self.looks.iter().position(|&l| l == look) {
                    self.looks[other] = self.looks[player];
                }
                self.looks[player] = look;
            }
            Some(slot)
        };
        self.last_id += 1;
        let id = self.last_id;
        if fresh {
            let mut s = self.summary.lock().unwrap_or_else(|e| e.into_inner());
            (s.host, s.from) = (j.name.clone(), j.campus.clone());
        }
        let key: String = rand::rng().random::<[u8; 16]>().iter().map(|b| format!("{b:02x}")).collect();
        let person = Person {
            key: key.clone(),
            lost: None,
            name: j.name,
            campus: j.campus,
            account: j.account,
            slot,
            out: j.out,
            state: j.state,
            inputs: VecDeque::new(),
            used: 0,
            still: 0,
            goals: 0,
            played: 0,
            ready: false,
            level: None,
            ended: None,
        };
        self.people.insert(id, person);
        self.publish(); // before the answer reaches them: the next one to come must see the place taken
        if j.answer.send(id).is_err() {
            self.remove(id);
            return;
        }
        self.tell(id, json!({ "t": "welcome", "slot": slot, "code": self.code, "key": slot.map(|_| key) }));
        // they were not there, but the others wait for them to be ready
        if let Some(mut end) = self.last.clone().filter(|_| slot.is_some() && self.m.phase == Phase::End) {
            end["others"] = json!(true);
            self.tell(id, end.clone());
            if let Some(p) = self.people.get_mut(&id) {
                p.ended = Some((self.m.tick, vec![end]));
            }
        }
        self.dirty = true;
        if fresh {
            let news = self.summary.lock().unwrap_or_else(|e| e.into_inner()).clone();
            (self.announce)(&news);
        }
    }

    fn remove(&mut self, id: u32) {
        if let Some(slot) = self.people.remove(&id).and_then(|p| p.slot) {
            self.m.leave(slot);
            if self.chose == Some(slot) {
                self.usual_level();
            }
        }
        self.publish();
        self.dirty = true;
    }

    fn tell(&self, id: u32, v: Value) {
        if let Some(p) = self.people.get(&id) {
            let _ = p.out.try_send(Message::Text(v.to_string().into()));
        }
    }

    fn tell_all(&self, v: Value) {
        let text = Message::Text(v.to_string().into());
        for p in self.people.values() {
            let _ = p.out.try_send(text.clone());
        }
    }

    fn name_of(&self, player: usize) -> &str {
        let slot = self.m.human_of(player);
        match self.people.values().find(|p| slot.is_some() && p.slot == slot) {
            Some(p) => &p.name,
            None => LOOKS[self.looks[player]].1,
        }
    }

    /// The quest of shared/quests.js. Beating the computer counts: that is what someone alone plays against.
    fn reward_winners(&mut self) {
        let [a, b] = self.m.score;
        let mut won = Vec::new();
        let side = |p: &Person| p.slot.map(|slot| self.m.humans[slot].team);
        for (&id, p) in &self.people {
            let Some(slot) = p.slot.filter(|_| p.played >= PLAYED_TO_WIN) else { continue };
            let (ours, theirs) = if self.m.humans[slot].team == 0 { (a, b) } else { (b, a) };
            if let Some(account) = p.account {
                let against = self.people.values().filter(|q| side(q).is_some() && side(q) != side(p)).count();
                (self.keep)(Played { account, won: ours > theirs, goals: p.goals, against });
            }
            if ours > theirs {
                won.push(id);
            }
        }
        let quest = json!({ "t": "quest", "q": "foot" });
        for id in won {
            self.tell(id, quest.clone());
            if let Some((_, words)) = self.people.get_mut(&id).and_then(|p| p.ended.as_mut()) {
                words.push(quest.clone());
            }
        }
    }

    /// How things stand, for the tests.
    fn state(&self) -> Value {
        let m = &self.m;
        let players: Vec<_> = m.players.iter().map(|p| [p.pos.0, p.pos.1]).collect();
        json!({ "tick": m.tick, "phase": format!("{:?}", m.phase), "left": m.phase_t, "clock": m.clock, "half": m.half, "score": m.score, "players": players, "ball": [m.ball.pos.0, m.ball.pos.1, m.ball.z], "people": self.people.len() })
    }

    /// What the others see of this match.
    fn publish(&self) {
        let mut s = self.summary.lock().unwrap_or_else(|e| e.into_inner());
        (s.players, s.score) = (self.players(), self.m.score);
    }

    fn tick(&mut self) {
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
                if *since > COME_BACK {
                    gone.push(id);
                }
                self.m.set_input(slot, Input::default());
                self.m.humans[slot].away = true;
                continue;
            }
            let before = self.m.humans[slot].input;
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
            p.still = if self.m.humans[slot].input == before { p.still + 1 } else { 0 };
            self.m.humans[slot].away = p.still > DOZE;
            p.played += u32::from(self.m.phase == Phase::Play && !self.m.humans[slot].away);
            if p.still == WARN {
                warned.push(id);
            }
            if p.still > KICK {
                gone.push(id);
            }
        }
        for id in warned {
            self.tell(id, json!({ "t": "idle", "s": 30 }));
        }
        for id in gone {
            self.remove(id);
        }

        self.own_level();
        self.start_if_ready();
        let waited = self.waits();
        self.m.step();
        if waited && !self.waits() && self.players() > 1 {
            self.usual_level();
        }
        let mut story = std::mem::take(&mut self.story);
        for e in self.m.events.clone() {
            story.hear(&e, &self.m, &|p| (self.name_of(p as usize).to_string(), self.m.human_of(p as usize).is_some()));
            match e {
                Event::Goal { team, scorer, assist, own } => {
                    let by = self.m.human_of(scorer as usize);
                    if let Some(p) = self.people.values_mut().find(|p| by.is_some() && p.slot == by && !own) {
                        p.goals += 1;
                    }
                    let assist = assist.filter(|&a| a != scorer && !is_keeper(a as usize)).map(|a| self.name_of(a as usize));
                    self.tell_all(json!({ "t": "goal", "team": team, "who": self.name_of(scorer as usize), "assist": assist, "own": own, "score": self.m.score }));
                }
                Event::End => {
                    let (scorers, best) = std::mem::take(&mut story).end();
                    let end = json!({ "t": "end", "n": self.m.tick, "score": self.m.score, "scorers": scorers, "best": best });
                    self.tell_all(end.clone());
                    self.last = Some(end.clone());
                    self.people.values_mut().for_each(|p| p.ended = Some((self.m.tick, vec![end.clone()])));
                    self.reward_winners();
                    self.people.values_mut().for_each(|p| (p.goals, p.played) = (0, 0));
                }
                _ => {}
            }
        }
        self.story = story;
        if self.dirty {
            self.dirty = false;
            let humans: Vec<_> = self
                .people
                .values()
                .filter_map(|p| {
                    Some(json!({ "slot": p.slot?, "name": p.name, "team": self.m.humans[p.slot?].team, "campus": p.campus, "ready": p.ready }))
                })
                .collect();
            let looks: Vec<_> = self.looks.iter().map(|&l| LOOKS[l].0).collect();
            let names: Vec<_> = self.looks.iter().map(|&l| LOOKS[l].1).collect();
            self.tell_all(json!({ "t": "roster", "humans": humans, "looks": looks, "names": names, "watching": self.people.len() - self.players() }));
        }
        self.publish();
        if self.m.tick.is_multiple_of(SEND_EVERY) || self.m.phase == Phase::Kickoff && self.m.phase_t > 2.95 {
            let mut state = vec![0; 4];
            self.m.write(&mut state);
            for p in self.people.values() {
                state[..4].copy_from_slice(&p.used.to_le_bytes());
                p.state.send_replace(state.clone());
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn enter(live: &mut Live, team: Option<u8>) -> (u32, mpsc::Receiver<Message>) {
        enter_as(live, team, None)
    }
    fn enter_as(live: &mut Live, team: Option<u8>, account: Option<i64>) -> (u32, mpsc::Receiver<Message>) {
        enter_with(live, team, account, None)
    }
    fn enter_with(live: &mut Live, team: Option<u8>, account: Option<i64>, back: Option<String>) -> (u32, mpsc::Receiver<Message>) {
        let (out, inbox) = mpsc::channel(100_000);
        let (answer, mut id) = oneshot::channel();
        let state = watch::channel(vec![]).0;
        live.join(Join {
            watch: team.is_none(),
            back,
            name: "A".into(),
            look: String::new(),
            team,
            campus: None,
            account,
            out,
            state,
            answer,
        });
        (id.try_recv().unwrap(), inbox)
    }

    /// Up to the end of the match, whatever happens on the pitch. busy: those who touch their keys.
    /// The others doze but stay: a match lasts about as long as it takes to be sent away, a little more or less with the goals.
    fn play(live: &mut Live, score: [u8; 2], busy: &[u32], until: impl Fn(&Match) -> bool) {
        for n in 1.. {
            live.m.score = score;
            for &id in busy {
                let number = live.people[&id].used + 1;
                live.hear(ToRoom::Input { id, number, x: if n / 60 % 2 == 0 { 100 } else { -100 }, y: 0, buttons: 0 });
            }
            for p in live.people.values_mut() {
                p.still = p.still.min(WARN - 1);
            }
            live.tick();
            if until(&live.m) {
                return;
            }
        }
    }

    fn quests(inbox: &mut mpsc::Receiver<Message>) -> usize {
        std::iter::from_fn(|| inbox.try_recv().ok())
            .filter(|m| matches!(m, Message::Text(t) if t.as_str() == r#"{"q":"foot","t":"quest"}"#))
            .count()
    }

    fn live() -> Live {
        let summary = Summary { code: "ABCDE".into(), host: String::new(), players: 0, max: HUMANS, score: [0, 0], from: None };
        Live::new(Arc::new(Mutex::new(summary)), Arc::new(|_| {}), Arc::new(|_| {}), None)
    }

    #[tokio::test]
    async fn the_end_of_a_match_is_kept_for_whoever_is_signed_in_and_played() {
        let kept = Arc::new(Mutex::new(vec![]));
        let (mut live, book) = (live(), kept.clone());
        live.keep = Arc::new(move |p| book.lock().unwrap().push(p));
        let (a, _a) = enter_as(&mut live, Some(0), Some(7));
        let (b, _b) = enter_as(&mut live, Some(1), Some(8));
        let (c, _c) = enter_as(&mut live, Some(1), None);
        let (_, _asleep) = enter_as(&mut live, Some(0), Some(9));
        play(&mut live, [2, 1], &[a, b, c], |m| m.half == 1 && m.clock < 1.0);
        live.people.get_mut(&a).unwrap().goals = 2;
        play(&mut live, [2, 1], &[a, b, c], |m| m.phase == Phase::End);
        let mut kept = kept.lock().unwrap().clone();
        kept.sort_by_key(|p| p.account);
        let goals = kept[1].goals;
        assert_eq!(
            kept,
            [Played { account: 7, won: true, goals: 2, against: 2 }, Played { account: 8, won: false, goals, against: 2 }]
        );
    }

    #[tokio::test]
    async fn the_quest_goes_to_the_winners_who_played_at_least_a_half() {
        let over = |m: &Match| m.phase == Phase::End;
        let mut live = live();
        let (a, mut winner) = enter(&mut live, Some(0));
        let (b, mut loser) = enter(&mut live, Some(1));
        let (_, mut asleep) = enter(&mut live, Some(0));
        let (_, mut watching) = enter(&mut live, None);
        play(&mut live, [2, 1], &[a, b], |m| m.half == 1 && m.clock < 100.0);
        let (c, mut late) = enter(&mut live, Some(0));
        play(&mut live, [2, 1], &[a, b, c], over);
        let got = [&mut winner, &mut loser, &mut asleep, &mut watching, &mut late].map(quests);
        assert_eq!(got, [1, 0, 0, 0, 0]);

        // the next one starts from nothing, and a draw is not a win
        play(&mut live, [0, 0], &[a, b, c], |m| m.phase == Phase::Play);
        play(&mut live, [1, 1], &[a, b, c], over);
        assert_eq!([&mut winner, &mut loser, &mut late].map(quests), [0, 0, 0]);
        // the other team this time, and whoever came late has now played a whole match
        play(&mut live, [0, 0], &[a, b, c], |m| m.phase == Phase::Play);
        play(&mut live, [0, 3], &[a, b, c], over);
        assert_eq!([&mut winner, &mut loser, &mut late].map(quests), [0, 1, 0]);
    }

    #[tokio::test]
    async fn a_match_that_ends_during_a_cut_is_told_to_whoever_comes_back() {
        let heard = |inbox: &mut mpsc::Receiver<Message>| -> Vec<Value> {
            let texts =
                std::iter::from_fn(|| inbox.try_recv().ok()).filter_map(|m| if let Message::Text(t) = m { Some(t) } else { None });
            texts.map(|t| serde_json::from_str(&t).unwrap()).filter(|v: &Value| v["t"] == "end" || v["t"] == "quest").collect()
        };
        let mut live = live();
        let (a, _cut) = enter(&mut live, Some(0));
        let (b, mut other) = enter(&mut live, Some(1));
        play(&mut live, [2, 1], &[a, b], |m| m.half == 1 && m.clock < 1.0);
        let key = live.people[&a].key.clone();
        live.lose(a, None);
        play(&mut live, [2, 1], &[b], |m| m.phase == Phase::End);
        let said = heard(&mut other);
        assert_eq!((said.len(), &said[0]["score"]), (1, &json!([2, 1])));
        let (_, mut back) = enter_with(&mut live, Some(0), None, Some(key.clone()));
        let told = heard(&mut back);
        assert_eq!(told.iter().map(|v| v["t"].as_str().unwrap()).collect::<Vec<_>>(), ["end", "quest"]);
        assert_eq!((&told[0]["n"], &told[0]["score"], &told[0]["again"]), (&said[0]["n"], &json!([2, 1]), &json!(true)));
        assert_eq!(told[0]["late"], json!(false), "the result can still be read");
        // it is old news a minute later
        let at = live.m.tick;
        play(&mut live, [0, 0], &[b], |m| m.tick > at + COME_BACK);
        let (_, mut later) = enter_with(&mut live, Some(0), None, Some(key));
        assert!(heard(&mut later).is_empty());
    }

    #[tokio::test]
    async fn by_hand_the_match_waits_to_be_asked_and_is_the_same_each_time() {
        let mut ends = vec![];
        for _ in 0..2 {
            let mut live = live();
            live.seed = Some(7);
            let (id, mut inbox) = enter(&mut live, Some(0));
            let ask = |live: &mut Live| live.hear(ToRoom::Text { id, text: json!({ "t": "test", "ticks": 60 }).to_string() });
            while live.m.phase != Phase::End {
                // A match can last over five minutes. Answer the idle warning so we stay for every reply.
                if live.people[&id].still >= WARN {
                    live.hear(ToRoom::Text { id, text: json!({ "t": "input" }).to_string() });
                }
                ask(&mut live);
            }
            let answers =
                std::iter::from_fn(|| inbox.try_recv().ok()).filter(|m| matches!(m, Message::Text(t) if t.contains("\"test\"")));
            assert_eq!(answers.count() as u32, live.m.tick / 60);
            ends.push(live.state());
        }
        assert_eq!(ends[0], ends[1]);

        let mut real = live();
        let (id, _inbox) = enter(&mut real, Some(0));
        real.hear(ToRoom::Text { id, text: json!({ "t": "test", "ticks": 60 }).to_string() });
        assert_eq!(real.m.tick, 0, "only for the tests");
    }

    fn say(live: &mut Live, id: u32, what: Value) {
        live.hear(ToRoom::Text { id, text: what.to_string() });
    }
    /// Seconds until the ball is in play, 40 at most.
    fn wait(live: &mut Live) -> f32 {
        (0..40 * TICK_RATE).take_while(|_| (live.tick(), live.m.phase != Phase::Play).1).count() as f32 / TICK_RATE as f32
    }

    #[tokio::test]
    async fn alone_one_plays_at_once_and_again_at_once() {
        let mut live = live();
        let (a, mut told) = enter(&mut live, Some(0));
        live.tick();
        say(&mut live, a, json!({ "t": "ready" }));
        assert!(wait(&mut live) < 5.0);
        let rosters = std::iter::from_fn(|| told.try_recv().ok()).filter_map(|m| match m {
            Message::Text(t) => serde_json::from_str::<Value>(&t).ok().filter(|v| v["t"] == "roster"),
            _ => None,
        });
        let ready: Vec<_> = rosters.map(|r| r["humans"][0]["ready"].clone()).collect();
        assert_eq!(ready, [false, true, false]);
        play(&mut live, [1, 0], &[a], |m| m.phase == Phase::End);
        assert!(!live.people[&a].ready, "said for the first one, not for the next");
        say(&mut live, a, json!({ "t": "ready" }));
        assert!(wait(&mut live) < 5.0);
        assert_eq!((live.m.score, live.m.half), ([0, 0], 0));
    }

    #[tokio::test]
    async fn together_everybody_has_to_be_ready() {
        let mut live = live();
        let (a, _a) = enter(&mut live, Some(0));
        let (b, _b) = enter(&mut live, Some(1));
        let (w, _w) = enter(&mut live, None);
        let ready = json!({ "t": "ready" });
        say(&mut live, a, ready.clone());
        say(&mut live, w, ready.clone());
        assert!(wait(&mut live) > 25.0, "the other one is still warming up");
        live.remove(b);
        for leaves in [false, true] {
            live.m = Match::new(5);
            let (b, _b) = enter(&mut live, Some(1));
            say(&mut live, a, ready.clone());
            live.tick();
            assert_eq!(live.m.phase, Phase::Warmup);
            // it does not hang on somebody who left, or whose connection broke
            if leaves {
                live.remove(b)
            } else {
                live.lose(b, None)
            }
            assert!(wait(&mut live) < 5.0);
            live.remove(b);
        }
        live.m = Match::new(5);
        let (c, _c) = enter(&mut live, Some(1));
        say(&mut live, a, ready.clone());
        say(&mut live, c, ready);
        assert!(wait(&mut live) < 5.0);
    }

    #[tokio::test]
    async fn the_level_is_chosen_by_someone_alone_between_two_matches() {
        let mut live = live();
        let level = |live: &mut Live, id: u32, n: Value| {
            say(live, id, json!({ "t": "level", "n": n }));
            live.m.level
        };
        let (a, _a) = enter(&mut live, Some(0));
        let (w, _w) = enter(&mut live, None);
        assert_eq!(level(&mut live, a, json!(1)), 1);
        assert_eq!(level(&mut live, a, json!(3)), 3);
        for wrong in [json!(0), json!(4), json!(257), json!(-1), json!("2"), json!(1.5), Value::Null] {
            assert_eq!(level(&mut live, a, wrong), 3);
        }
        assert_eq!(level(&mut live, w, json!(1)), 3, "not by those who watch");
        play(&mut live, [0, 0], &[a], |m| m.phase == Phase::Play);
        assert_eq!(level(&mut live, a, json!(1)), 3, "not to win at the last minute");
        play(&mut live, [0, 1], &[a], |m| m.phase == Phase::End);
        assert_eq!(level(&mut live, a, json!(1)), 1);
        let (b, _b) = enter(&mut live, Some(1));
        assert_eq!(level(&mut live, b, json!(2)), 1, "with two there is nobody to choose for");
    }

    #[tokio::test]
    async fn nobody_plays_at_the_level_that_somebody_else_chose() {
        let three = json!({ "t": "level", "n": 3 });
        let mut live = live();
        let (a, _a) = enter(&mut live, Some(0));
        say(&mut live, a, three.clone());
        play(&mut live, [0, 0], &[a], |m| m.phase == Phase::Play);
        // somebody comes in the middle of the match, then the one who chose leaves
        let (b, _b) = enter(&mut live, Some(0));
        live.tick();
        assert_eq!(live.m.level, 3, "it does not change as long as whoever chose it is there");
        live.remove(a);
        assert_eq!(live.m.level, USUAL_LEVEL);
        // alone, they choose for the next one; a match that starts with a friend is at the usual level
        play(&mut live, [0, 1], &[b], |m| m.phase == Phase::End);
        say(&mut live, b, three);
        assert_eq!(live.m.level, 3);
        let (c, _c) = enter(&mut live, Some(0));
        play(&mut live, [0, 0], &[b, c], |m| m.phase == Phase::Play);
        assert_eq!(live.m.level, USUAL_LEVEL);
    }

    #[tokio::test]
    async fn once_the_friend_has_left_one_has_ones_own_level_back() {
        let one = json!({ "t": "level", "n": 1 });
        let mut live = live();
        let (a, _a) = enter(&mut live, Some(0));
        let (b, _b) = enter(&mut live, Some(1));
        say(&mut live, a, one); // as soon as they come in: the friend is there
        play(&mut live, [0, 0], &[a, b], |m| m.phase == Phase::Play);
        assert_eq!(live.m.level, USUAL_LEVEL);
        play(&mut live, [0, 1], &[a, b], |m| m.phase == Phase::End);
        say(&mut live, a, json!({ "t": "ready" }));
        live.remove(b);
        play(&mut live, [0, 0], &[a], |m| m.phase == Phase::Play); // at once
        assert_eq!(live.m.level, 1);
    }

    #[tokio::test]
    async fn whoever_comes_during_the_end_can_read_it_and_be_ready() {
        let ends = |inbox: &mut mpsc::Receiver<Message>| -> Vec<Value> {
            let texts =
                std::iter::from_fn(|| inbox.try_recv().ok()).filter_map(|m| if let Message::Text(t) = m { Some(t) } else { None });
            texts.map(|t| serde_json::from_str(&t).unwrap()).filter(|v: &Value| v["t"] == "end").collect()
        };
        let mut live = live();
        let (a, mut there) = enter(&mut live, Some(0));
        play(&mut live, [2, 1], &[a], |m| m.phase == Phase::End);
        live.tick();
        let said = ends(&mut there).remove(0);
        let (b, mut late) = enter(&mut live, Some(1));
        let told = ends(&mut late);
        assert_eq!(told.len(), 1);
        assert_eq!((&told[0]["n"], &told[0]["score"], &told[0]["others"]), (&said["n"], &said["score"], &json!(true)));
        assert_eq!(said["others"], Value::Null, "the others played it");
        for id in [a, b] {
            say(&mut live, id, json!({ "t": "ready" }));
        }
        assert!(wait(&mut live) < 5.0);
        let (_, mut later) = enter(&mut live, Some(0));
        assert!(ends(&mut later).is_empty(), "the next match is on");
    }

    #[test]
    fn everyone_can_play_in_their_own_clothes() {
        let mut ours = super::LOOKS.map(|l| l.0);
        let mut campus = sim::campus::LOOKS;
        ours.sort();
        campus.sort();
        assert_eq!(ours, campus);
    }
}
