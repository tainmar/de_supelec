//! One game room: authoritative simulation of players, rounds, bomb and economy.
use crate::bots::Crew;
use crate::campus::{Campus, PEOPLE_EVERY};
use crate::grenades::{Grenades, Target, shield_hit};
use crate::link::Link;
use crate::offers::{Agreed, Offer};
use crate::quests::{EXAM_BURST, Sheet};
use crate::random::{Random, key, shuffle, whole};
use crate::results::Diary;
use play_server::Held;
use serde_json::{Value, json};
use sim::cafeteria::{self, Cafeteria};
use sim::campus;
use sim::collision::{Map, PART, PlayerBox, World, player_box};
use sim::constants::*;
use sim::doors::{Door, Doors, Swing};
use sim::hitzones::ray_player;
use sim::math::{V3, along, cos, dist, hypot, pow, r2, round, rv2, sin};
use sim::player;
use sim::pmove::{Body, FLY};
use sim::sim::{Cmd, Ctx, Event, Item, Shot, Sim, num, nums, simulate_cmd};
use std::collections::{BTreeMap, VecDeque};
use std::sync::Arc;
use std::time::Instant;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Phase {
    Warmup,
    Freeze,
    Live,
    Over,
    MatchOver,
}

impl Phase {
    pub fn name(self) -> &'static str {
        match self {
            Self::Warmup => "warmup",
            Self::Freeze => "freeze",
            Self::Live => "live",
            Self::Over => "over",
            Self::MatchOver => "matchover",
        }
    }
}

const ITEM_PICKUP_RADIUS: f64 = 36.0;
const MAX_CREDIT: i32 = 48;
// "Me débloquer": puts a player back where they were walking a moment ago. Never anywhere they have not been,
// so that it does not go through walls, and not in the middle of a fight.
const TRAIL_STEP: f64 = 48.0;
const TRAIL_MAX: usize = 40;
const UNSTUCK_AWAY: f64 = 64.0;
const UNSTUCK_EVERY: f64 = 10000.0;
const UNSTUCK_AFTER_FIGHT: f64 = 5000.0;
const UNSTUCK_AGAIN: f64 = 60000.0;
/// Bytes waiting for a browser too slow to read them, above which snapshots are skipped.
const TOO_SLOW: usize = 1 << 20;
const MOST_EVENTS: usize = 500; // that wait for the next snapshot of one player
const WORDS_AT_ONCE: f64 = 5.0; // then one a second
const WORDS_WAITING: usize = 10; // for that second to pass, of each player: see WORDS in client/link.js
const WORDS_KEPT: usize = 30; // for whoever comes back after a cut
const TOLD_KEPT: usize = 100; // the same, of what one player alone was told

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Planted {
    pub pos: V3,
    pub explode_at: f64,
    /// 0: nobody
    pub defuser: u32,
    pub defuse_start: f64,
    pub defuse_end: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Bomb {
    None,
    Carried(u32),
    /// by: the player who threw it away on purpose, who does not pick it up again at once
    Dropped {
        pos: V3,
        by: u32,
        born: f64,
    },
    Planted(Planted),
    Defused(V3),
    Exploded(V3),
}

impl Bomb {
    fn json(&self) -> Value {
        let at = |state: &str, pos: &V3| json!({ "s": state, "p": nums(&rv2(*pos)) });
        match self {
            Self::None => json!({ "s": "none" }),
            Self::Carried(who) => json!({ "s": "carried", "c": who }),
            Self::Dropped { pos, .. } => at("dropped", pos),
            Self::Planted(b) => json!({
                "s": "planted", "p": nums(&rv2(b.pos)), "et": num(b.explode_at),
                "df": b.defuser, "ds": num(b.defuse_start), "de": num(b.defuse_end),
            }),
            Self::Defused(pos) => at("defused", pos),
            Self::Exploded(pos) => at("exploded", pos),
        }
    }
}

/// Where a player was at some time, to judge a shot by what the shooter saw.
#[derive(Clone, Copy)]
pub struct Past {
    t: f64,
    origin: V3,
    ducked: bool,
    guarded: bool,
    yaw: f64,
}

/// Somebody whose connection broke. Their body stays, and so does their place among those of their address.
struct Lost {
    since: f64,
    _place: Option<Held>,
}

/// What a player said, and who was there to hear it: a team changes, and its secrets stay with those who were in it.
struct Words {
    at: f64,
    what: Value,
    to: Vec<u32>,
}

/// What somebody who left had written and not said yet.
struct LastWords {
    id: u32,
    name: String,
    dead: bool,
    words: (String, Team, bool),
}

pub struct Player {
    pub id: u32,
    pub link: Box<dyn Link>,
    /// what their browser shows to come back, and nobody else ever sees
    key: String,
    /// how many times they came back: the connections of before have no say any more
    pub visit: u32,
    lost: Option<Lost>,
    pub name: String,
    pub team: Team,
    pub alive: bool,
    pub sim: Sim,
    pub health: i32,
    pub armor: i32,
    pub helmet: bool,
    pub defuser: bool,
    pub money: i32,
    pub kills: i32,
    /// how many of them were the computer: they are worth nothing in the leaderboards
    pub easy_kills: i32,
    pub deaths: i32,
    pub seed: u32,
    pub last_seq: i32,
    /// commands they may still send: no more than real time allows
    pub credit: i32,
    pub history: VecDeque<Past>,
    ping: f64,
    pub respawn_at: Option<f64>,
    pub pitch: f64,
    pub yaw: f64,
    pub events: Vec<Value>,
    /// what was sent to them alone lately, with its tick: a connection that breaks may have lost it
    told: VecDeque<(u64, Value)>,
    last_world_version: u64,
    /// ticks of their last snapshot, and of the last one with the people of the campus
    last_snapshot: u64,
    last_people: u64,
    roster_due: bool,
    last_chat: Option<f64>,
    chat_tokens: f64,
    /// what they wrote faster than one may speak, and is said as soon as they may: in which team, and whether only for it
    to_say: VecDeque<(String, Team, bool)>,
    /// number of the last message dealt with, among those that their page says again until it knows that it arrived
    heard: u64,
    /// sheets of an exam they may still ask for, and when that was counted
    pub exam_tokens: (f64, f64),
    /// last time a key, the mouse or the screen was touched, as told by the client. None: a page too old to tell it
    pub last_input: Option<f64>,
    pub away: bool,
    warned: i32,
    pub trail: Vec<V3>,
    unstuck_at: f64,
    pub fought_at: f64,
    /// their character on the campus
    pub look: Option<&'static str>,
    /// rounds played in this team against someone, see quests.rs
    pub rounds: u32,
    /// their last grade and when it was given: it may not have reached them
    pub grade: Option<(f64, String)>,
    /// the exam they are sitting
    pub sheet: Option<Sheet>,
    /// how many they were given
    pub sheets: u32,
    /// until when they are eating a slice of pizza
    pub full_until: f64,
    /// the game they propose to somebody, until it is answered
    pub offer: Option<Offer>,
    /// whom they have asked lately and when
    pub asked: Vec<(u32, f64)>,
    /// when they last agreed on a game with somebody
    pub agreed_at: f64,
    /// the mini-game they are in, or "exam"
    pub doing: Option<String>,
    /// none for someone who is not signed in
    pub account: Option<i64>,
    /// played by the computer, see bots.rs
    pub bot: bool,
    /// by a flash, for the computer: a browser draws it
    pub blind_until: f64,
}

impl Player {
    /// Something for them only, in the next snapshot.
    pub fn tell(&mut self, event: Value) {
        if self.events.len() < MOST_EVENTS && !self.bot {
            self.events.push(event);
        }
    }
    fn add_money(&mut self, amount: i32) {
        self.money = (self.money + amount).clamp(0, rules::MAX_MONEY);
    }
    /// Not when the last snapshots are still on their way to a slow browser: the next one replaces them.
    fn is_ready(&self) -> bool {
        self.link.is_open() && !self.link.is_late() && self.link.waiting() < TOO_SLOW
    }
    /// Where they were so many ticks ago.
    pub fn was(&self, ticks: usize) -> Option<V3> {
        self.history.iter().rev().nth(ticks).map(|past| past.origin)
    }
    fn undress(&mut self) {
        (self.armor, self.helmet, self.defuser) = (0, false, false);
    }

    pub fn flags(&self) -> u32 {
        let s = &self.sim;
        let silencer = s.current_item().is_some_and(Item::is_silenced);
        [
            (s.usehull == 1, 1),
            (!s.in_air(), 2),
            (s.reload_end != 0.0 || s.sil_end > s.time, 4), // reloading or screwing the silencer: same arm animation
            (s.plant_start != 0.0, 8),
            (s.defusing, 16),
            (s.zoom != 0, 32),
            (s.slots[5].is_some(), 64),
            (s.movetype == FLY, 128),
            (self.defuser, 256),
            (silencer, 512),
            (s.has_shield() && s.weapon != C4, equipment_flags::CARRY),
            (s.shield_up, equipment_flags::GUARD),
            (s.pin != 0.0, equipment_flags::PIN),
            (s.thrown != 0.0, equipment_flags::THROW),
        ]
        .into_iter()
        .filter(|(on, _)| *on)
        .fold(0, |all, (_, flag)| all | flag)
    }
}

/// A weapon on the ground.
pub struct Dropped {
    pub item: Item,
    pub pos: V3,
    born: f64,
}

pub struct Damage {
    pub amount: f64,
    pub weapon: &'static str,
    pub group: HitGroup,
    pub from: Option<V3>,
    /// share that goes through armor
    pub pen: f64,
}

pub struct Room {
    pub code: String,
    pub map_id: &'static str,
    /// private: joined by link or code only, never listed
    pub hidden: bool,
    pub world: World,
    pub cafe: Cafeteria,
    pub doors: Doors,
    /// by id, which is also the order they came in
    pub players: BTreeMap<u32, Player>,
    pub max_players: usize,
    next_id: u32,
    pub tick: u64,
    /// ms since the room opened
    pub time: f64,
    pub phase: Phase,
    pub phase_end: f64,
    /// how many rounds win the match
    pub win_rounds: u32,
    pub round: u32,
    /// by team
    pub score: [u32; 3],
    loss_streak: [i32; 3],
    pub buy_end: f64,
    pub bomb: Bomb,
    pub items: BTreeMap<u32, Dropped>,
    next_item_id: u32,
    pub grenades: Grenades,
    pub world_version: u64,
    pub events: Vec<Value>,
    /// those of the last snapshots, with their tick, for whoever skipped one
    past_events: Vec<(u64, Value)>,
    /// the last words of the players and when they were said, for whoever was cut off. How many were ever said: each has a number
    words: VecDeque<Words>,
    said: u64,
    /// a word a second for all those who left: to come, write and leave again and again is no way to write faster
    last_words: VecDeque<LastWords>,
    last_word_at: f64,
    pub roster_dirty: bool,
    last_roster_sent: f64,
    pub empty_since: Option<Instant>,
    round_teams: [usize; 3],
    commencing: bool,
    pub random: Random,
    /// the open campus, instead of a match: no rounds, the warmup never ends
    pub campus: Option<Campus>,
    /// games that two people have just agreed on, for the hub to open
    pub agreed: Vec<Agreed>,
    /// the players of the computer, where the match has any
    pub crew: Option<Crew>,
    pub diary: Diary,
}

/// Text from a player as JavaScript would cut it, in UTF-16 units, but never through the middle of a character.
fn cut(text: &str, most: usize) -> &str {
    let mut units = 0;
    let end = text.char_indices().find(|(_, c)| {
        units += c.len_utf16();
        units > most
    });
    end.map_or(text, |(i, _)| &text[..i])
}

fn clean(text: &str, unwanted: &[char]) -> String {
    let control = |c: char| c <= '\u{1f}' || c == '\u{7f}';
    let kept: String = text.chars().filter(|c| !control(*c) && !unwanted.contains(c)).collect();
    kept.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}').to_owned()
}

/// A number as JavaScript's `v | 0` sees it.
pub fn int32(v: f64) -> i32 {
    if v.is_finite() { (v.trunc() % 4_294_967_296.0) as i64 as i32 } else { 0 }
}

/// For how many ticks. Words can come late, and so can a slice that one eats for ten seconds, but not the noise of a shot. Who won
/// is told to whoever comes back in time.
fn still_worth_telling(event: &Value) -> u64 {
    let seconds = match event["e"].as_str() {
        Some("msg") if event["k"] == "matchwin" => rules::COME_BACK,
        Some("pizza") => campus::EAT_MS / 1000.0,
        Some("bomb" | "info" | "kill" | "msg" | "say") => 5.0,
        _ => 0.5,
    };
    (seconds * TICK_RATE) as u64
}

/// Of what was told to one player alone, what still counts after a cut: not the pain of a shot.
fn counts_after_a_cut(event: &Value) -> bool {
    matches!(
        event["e"].as_str(),
        Some("quest" | "spawn" | "unstuck" | "info" | "ask" | "letgo" | "offer" | "unoffer" | "offered" | "match")
    )
}

/// The same event, with its tick: the page knows by it those that it has had.
fn dated(tick: u64, event: &Value) -> Value {
    let mut event = event.clone();
    event["tk"] = tick.into();
    event
}

fn heading(yaw: f64) -> [f64; 2] {
    let y = yaw * std::f64::consts::PI / 180.0;
    [cos(y), sin(y)]
}

impl Room {
    pub fn new(code: String, map: Arc<Map>, map_id: &'static str, hidden: bool, stroll: bool, random: Random) -> Self {
        let mut world = World::new(map);
        let mut room = Self {
            code,
            map_id,
            hidden,
            cafe: Cafeteria::new(&world),
            doors: Doors::new(&mut world),
            world,
            players: BTreeMap::new(),
            max_players: if stroll { campus::MAX_PLAYERS } else { rules::MAX_PLAYERS },
            next_id: 1,
            tick: 0,
            time: 0.0,
            phase: Phase::Warmup,
            phase_end: 0.0,
            win_rounds: rules::WIN_ROUNDS,
            round: 0,
            score: [0; 3],
            loss_streak: [0; 3],
            buy_end: 0.0,
            bomb: Bomb::None,
            items: BTreeMap::new(),
            next_item_id: 1,
            grenades: Grenades::default(),
            world_version: 1,
            events: vec![],
            past_events: vec![],
            words: VecDeque::new(),
            said: 0,
            last_words: VecDeque::new(),
            last_word_at: 0.0,
            roster_dirty: true,
            last_roster_sent: f64::NEG_INFINITY,
            empty_since: Some(Instant::now()),
            round_teams: [0; 3],
            commencing: false,
            random,
            campus: None,
            agreed: vec![],
            crew: None,
            diary: Diary::default(),
        };
        room.cafe.slide(&mut room.world, 0.0);
        room.restore_breakables();
        if stroll {
            room.campus = Some(Campus::new(&room));
        }
        room
    }

    // ---------------------------------------------------------------- players

    /// What the lobby shows of a game in progress. The host is whoever has been there the longest.
    pub fn summary(&self) -> Value {
        json!({
            "code": self.code, "map": self.map_id, "host": self.humans().next().map_or("", |p| &p.name),
            "players": self.humans().count(), "max": self.max_players, "phase": self.phase.name(), "round": self.round,
            "score": [self.score[CT], self.score[T]], "rounds": self.win_rounds,
        })
    }

    pub fn ids(&self) -> Vec<u32> {
        self.players.keys().copied().collect()
    }

    pub fn add_player(&mut self, link: Box<dyn Link>, name: Option<&str>) -> Option<u32> {
        if self.humans().count() >= self.max_players {
            return None;
        }
        let name = clean(name.unwrap_or(""), &['<', '>']);
        let name = if name.is_empty() { "Joueur" } else { cut(&name, 20) }.to_owned();
        let id = self.seat(link, name.clone(), false);
        self.empty_since = None;
        self.tell_all(json!({ "e": "info", "k": "join", "n": name }));
        Some(id)
    }

    /// Somebody new, or the computer, who is in no team yet.
    pub fn seat(&mut self, link: Box<dyn Link>, name: String, bot: bool) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        let p = Player {
            id,
            link,
            key: key(),
            visit: 0,
            lost: None,
            name,
            team: SPEC,
            alive: false,
            sim: Sim::default(),
            health: 100,
            armor: 0,
            helmet: false,
            defuser: false,
            money: if self.phase == Phase::Warmup { rules::WARMUP_MONEY } else { rules::START_MONEY },
            kills: 0,
            easy_kills: 0,
            deaths: 0,
            seed: whole(&self.random, 1 << 31) as u32,
            last_seq: 0,
            credit: MAX_CREDIT,
            history: VecDeque::new(),
            ping: 0.0,
            respawn_at: None,
            pitch: 0.0,
            yaw: 0.0,
            events: vec![],
            told: VecDeque::new(),
            last_world_version: 0,
            last_snapshot: self.tick,
            last_people: 0,
            roster_due: true,
            last_chat: None,
            chat_tokens: WORDS_AT_ONCE,
            to_say: VecDeque::new(),
            heard: 0,
            exam_tokens: (EXAM_BURST, self.time),
            grade: None,
            last_input: None,
            away: false,
            warned: 0,
            trail: vec![],
            unstuck_at: f64::NEG_INFINITY,
            fought_at: f64::NEG_INFINITY,
            look: None,
            rounds: 0,
            sheet: None,
            sheets: 0,
            offer: None,
            asked: vec![],
            agreed_at: f64::NEG_INFINITY,
            doing: None,
            account: None,
            full_until: 0.0,
            bot,
            blind_until: 0.0,
        };
        self.players.insert(id, p);
        self.roster_dirty = true;
        id
    }

    /// why: "leave", or "idle" when the room decided it. Nobody is told of a bot who gives up its place.
    pub fn remove_player(&mut self, id: u32, why: &str) -> Option<Player> {
        if self.players.get(&id)?.alive {
            self.drop_on_death(id);
        }
        self.abort_defuse_of(id);
        self.drop_offers(id, "gone");
        let p = self.players.remove(&id)?;
        self.roster_dirty = true;
        if !p.to_say.is_empty() && self.last_words.is_empty() {
            self.last_word_at = self.time;
        }
        let room = WORDS_KEPT.saturating_sub(self.last_words.len());
        let last = p.to_say.iter().take(room);
        self.last_words.extend(last.map(|words| LastWords { id, name: p.name.clone(), dead: !p.alive, words: words.clone() }));
        if !p.bot {
            self.tell_all(json!({ "e": "info", "k": why, "n": p.name }));
        }
        if self.humans().next().is_none() {
            self.empty_since = Some(Instant::now());
            self.last_words.clear();
        }
        self.check_teams_for_warmup();
        Some(p)
    }

    /// Is this connection the one they play with?
    pub fn is_theirs(&self, id: u32, visit: u32) -> bool {
        self.players.get(&id).is_some_and(|p| p.visit == visit)
    }

    /// The connection of somebody is over. goodbye: they meant to leave. Otherwise they may come back, as nothing says that they
    /// know. place: of the connection, among those of their address.
    pub fn part(&mut self, id: u32, visit: u32, goodbye: bool, place: Option<Held>) {
        let since = self.time;
        let Some(p) = self.players.get_mut(&id).filter(|p| p.visit == visit) else { return };
        if goodbye {
            self.remove_player(id, "leave");
            return;
        }
        p.lost = Some(Lost { since, _place: place });
        p.away = true;
        self.roster_dirty = true;
    }

    /// Who has this key plays on, with this connection. None: nobody has it, or not any more. wish: the team they chose during the
    /// cut, a message that they will send again once they are back.
    pub fn come_back(&mut self, key: &str, wish: &Value, link: &mut Option<Box<dyn Link>>) -> Option<u32> {
        let p = self.players.values_mut().find(|p| p.key == key)?;
        let before = std::mem::replace(&mut p.link, link.take()?);
        before.close(CLOSE_AGAIN, "again");
        p.visit += 1;
        (p.lost, p.away) = (None, false);
        // whatever was on its way to them may never have arrived
        (p.last_world_version, p.last_people, p.last_snapshot, p.roster_due) = (0, 0, 0, true);
        let recent = |tick: u64| self.tick - tick < (rules::COME_BACK * TICK_RATE) as u64;
        let told = p.told.drain(..).filter(|(tick, _)| recent(*tick)).map(|(tick, event)| dated(tick, &event));
        p.events.splice(..0, told);
        // the one who shows them around went on meanwhile, or gave up
        if let Some(campus) = &mut self.campus
            && let Some(tour) = campus.people.tours.get_mut(&p.id)
        {
            p.tell(json!({ "e": "guide", "s": tour.stage.name(), "n": campus.people.all[tour.person].id }));
            tour.show_again();
        }
        let lately = |at: f64| self.time - at < rules::COME_BACK * 1000.0;
        if let Some((_, grade)) = p.grade.as_ref().filter(|(at, _)| lately(*at)) {
            p.link.send(grade.clone());
        }
        let leaves = wish["k"].as_u64().is_some_and(|k| k > p.heard) && wish["team"] != ["SPEC", "T", "CT"][p.team];
        let theirs =
            |w: &&Words| lately(w.at) && w.to.contains(&p.id) && may_hear(p.team, &w.what) && !(leaves && w.what["to"] == 1);
        for words in self.words.iter().filter(theirs) {
            let mut again = words.what.clone();
            again["old"] = json!(1);
            p.link.send(again.to_string()); // the page knows by their number those that it has shown
        }
        self.roster_dirty = true;
        Some(p.id)
    }

    /// Whoever comes in anew does not meet the body they left behind when their connection broke.
    pub fn forget(&mut self, key: &str) {
        let absent = |p: &&Player| p.key == key && (p.lost.is_some() || !p.link.is_open() || p.link.is_late());
        if let Some(id) = self.players.values().find(absent).map(|p| p.id) {
            self.remove_player(id, "leave");
        }
    }

    // Those who lost their connection press nothing: they fall if they were in the air, and stop.
    fn wait_for_lost(&mut self) {
        for id in self.ids() {
            let Some(p) = self.players.get_mut(&id) else { continue };
            let Some(lost) = &p.lost else { continue };
            if self.time - lost.since > rules::COME_BACK * 1000.0 {
                self.remove_player(id, "leave");
            } else if p.alive && p.credit > 0 {
                p.credit -= 1; // a command like any other
                let still = Cmd { seq: p.last_seq, pitch: p.pitch, yaw: p.yaw, buttons: 0, slot: 0 };
                self.run(id, &still, self.time);
            }
        }
    }

    // Commands arrive all the time, even with nobody at the keyboard: only what the client reports as input counts.
    fn check_idle(&mut self) {
        for id in self.ids() {
            let Some(p) = self.players.get_mut(&id) else { continue };
            let Some(last) = p.last_input else { continue };
            let idle = (self.time - last) / 1000.0;
            let left = rules::IDLE_KICK - idle;
            if left <= 0.0 {
                if let Some(p) = self.remove_player(id, "idle") {
                    p.link.close(CLOSE_IDLE, "idle");
                }
                continue;
            }
            let away = idle >= rules::AWAY_AFTER || p.lost.is_some();
            if away != p.away {
                p.away = away;
                self.roster_dirty = true;
            }
            let warned = if left <= rules::IDLE_WARNING { (left / 10.0).ceil() as i32 } else { 0 }; // again every 10 s
            if warned != p.warned {
                p.warned = warned;
                if warned != 0 {
                    p.tell(json!({ "e": "idle", "s": warned * 10 }));
                }
            }
        }
    }

    pub fn team_count(&self, team: Team) -> usize {
        self.players.values().filter(|p| p.team == team).count()
    }

    fn alive_count(&self, team: Team) -> usize {
        self.players.values().filter(|p| p.team == team && p.alive).count()
    }

    pub fn set_team(&mut self, id: u32, want: Option<&str>) {
        if self.campus.is_some() {
            return;
        }
        let Some(current) = self.players.get(&id).map(|p| p.team) else { return };
        let team = match want {
            Some("T") => T,
            Some("CT") => CT,
            Some("SPEC") => SPEC,
            _ => {
                let others = |team| self.humans().filter(|p| p.id != id && p.team == team).count();
                match others(T).cmp(&others(CT)) {
                    std::cmp::Ordering::Less => T,
                    std::cmp::Ordering::Greater => CT,
                    _ if (self.random)() < 0.5 => T,
                    _ => CT,
                }
            }
        };
        if team == current {
            return;
        }
        let full = team != SPEC && self.humans().filter(|p| p.team == team).count() >= rules::MAX_PER_TEAM;
        let Some(p) = self.players.get_mut(&id) else { return };
        if full {
            return p.tell(json!({ "e": "info", "k": "teamfull" }));
        }
        if p.alive {
            self.drop_on_death(id);
            self.tell_all(json!({ "e": "kill", "k": 0, "v": id, "w": "world", "hs": 0 }));
        }
        let Some(p) = self.players.get_mut(&id) else { return };
        if p.alive {
            p.alive = false;
            p.deaths += i32::from(team != SPEC);
        }
        p.team = team;
        p.rounds = 0;
        p.sim = Sim::default();
        p.undress();
        let name = p.name.clone();
        if self.phase == Phase::Warmup && team != SPEC {
            p.respawn_at = Some(self.time + 500.0);
        }
        self.roster_dirty = true;
        self.tell_all(json!({ "e": "info", "k": "team", "n": name, "t": team }));
        if self.phase == Phase::Freeze && team != SPEC {
            self.spawn_player(id, true, None);
        }
        self.fill_places();
        self.check_teams_for_warmup();
    }

    // ---------------------------------------------------------------- spawning

    /// A free spawn point of the team, or a free place around one.
    pub fn find_spawn(&self, team: Team, taken: &[V3]) -> (V3, f64) {
        let spots = self.world.spawns(team);
        let mut order: Vec<usize> = (0..spots.len()).collect();
        shuffle(&self.random, &mut order);
        let free = |o: V3| {
            let near = |q: &V3| (q[0] - o[0]).abs() < 33.0 && (q[1] - o[1]).abs() < 33.0 && (q[2] - o[2]).abs() < 73.0;
            !self.world.stuck(o, 0, &[]) && !taken.iter().any(near)
        };
        let above = |o: V3| [o[0], o[1], o[2] + 1.0];
        for &i in &order {
            let o = above(spots[i].origin);
            if free(o) {
                return (o, spots[i].yaw);
            }
        }
        for &i in &order {
            for r in [48.0, 96.0] {
                for a in 0..8 {
                    let angle = f64::from(a) / 8.0 * std::f64::consts::PI * 2.0;
                    let base = above(spots[i].origin);
                    let o = [base[0] + cos(angle) * r, base[1] + sin(angle) * r, base[2]];
                    // with a clear path from the spawn point
                    if free(o) && self.world.player_trace(base, o, 0, &[]).fraction == 1.0 {
                        return (o, spots[i].yaw);
                    }
                }
            }
        }
        order.first().map_or(([0.0; 3], 0.0), |&i| (above(spots[i].origin), spots[i].yaw))
    }

    fn origins_of_others(&self, id: u32) -> Vec<V3> {
        self.players.values().filter(|q| q.id != id && q.alive).map(|q| q.sim.origin).collect()
    }

    pub fn spawn_player(&mut self, id: u32, keep_weapons: bool, taken: Option<&mut Vec<V3>>) {
        let Some(team) = self.players.get(&id).map(|p| p.team).filter(|t| *t != SPEC) else { return };
        let mut others = vec![];
        let taken = match taken {
            Some(taken) => taken,
            None => {
                others = self.origins_of_others(id);
                &mut others
            }
        };
        let (origin, yaw) = self.find_spawn(team, taken);
        taken.push(origin);
        let Some(p) = self.players.get_mut(&id) else { return };
        let kept = keep_weapons && p.alive;
        let mut s = Sim::default();
        if kept {
            s.slots = p.sim.slots.clone();
            s.slots[5] = None;
            for item in s.slots.iter_mut().flatten() {
                item.cooldown = None; // the clock restarts from 0
            }
        } else {
            p.undress();
        }
        if s.slots[2].is_none() {
            s.give_weapon(if team == T { GLOCK } else { USP });
        }
        s.origin = origin;
        s.deploy(s.best_weapon()); // also resets the accuracy
        s.last_weapon = s.slots[2].as_ref().map_or(KNIFE, |i| i.id);
        s.deploy_end = 0.0; // ready at once
        p.sim = s;
        p.trail.clear();
        p.alive = true;
        p.health = 100;
        p.history.clear();
        if self.phase == Phase::Warmup {
            p.money = rules::WARMUP_MONEY;
        }
        p.respawn_at = None;
        p.tell(json!({ "e": "spawn", "yaw": num(yaw) }));
        self.roster_dirty = true;
    }

    // ---------------------------------------------------------------- stuck players

    // Remembers where the player walks, one point every few steps.
    fn leave_trail(p: &mut Player) {
        let o = p.sim.origin;
        let close = p.trail.last().is_some_and(|last| dist(o, *last) < TRAIL_STEP);
        if p.sim.in_air() || p.sim.usehull != 0 || close {
            return;
        }
        p.trail.push(o);
        if p.trail.len() > TRAIL_MAX {
            p.trail.remove(0);
        }
    }

    // Back to the last free point of the trail that is far enough away, or to a spawn point when there is none, or
    // when the player asks again soon after: the trail may be inside the same trap.
    pub fn unstuck(&mut self, id: u32) {
        let boxes = self.boxes_for(id);
        let Some(p) = self.players.get_mut(&id).filter(|p| p.alive) else { return };
        let ready = (p.unstuck_at + UNSTUCK_EVERY).max(p.fought_at + UNSTUCK_AFTER_FIGHT);
        if self.time < ready {
            return p.tell(json!({ "e": "unstuck", "ok": 0, "s": num(((ready - self.time) / 1000.0).ceil()) }));
        }
        let mut to = None;
        if self.time - p.unstuck_at > UNSTUCK_AGAIN {
            while let (None, Some(o)) = (to, p.trail.pop()) {
                if dist(o, p.sim.origin) >= UNSTUCK_AWAY && !self.world.stuck(o, 0, &boxes) {
                    to = Some(o);
                }
            }
        }
        let team = p.team;
        let spawn = to.is_none().then(|| self.find_spawn(team, &self.origins_of_others(id)).0);
        let Some(p) = self.players.get_mut(&id) else { return };
        if spawn.is_some() {
            p.trail.clear();
        }
        let origin = to.or(spawn).unwrap_or(p.sim.origin);
        p.sim.body = Body { origin, ..Body::default() }; // standing, at rest
        p.sim.plant_start = 0.0;
        p.sim.defusing = false;
        p.history.clear();
        p.unstuck_at = self.time;
        p.tell(json!({ "e": "unstuck", "ok": 1 }));
        self.abort_defuse_of(id);
    }

    // ---------------------------------------------------------------- rounds

    pub fn check_teams_for_warmup(&mut self) {
        if self.campus.is_some() {
            return;
        }
        let both = self.team_count(T) > 0 && self.team_count(CT) > 0;
        if self.phase != Phase::Warmup {
            if !both {
                self.start_warmup();
            }
        } else if !both {
            self.commencing = false;
        } else if !self.commencing {
            self.commencing = true;
            self.phase_end = self.time + 3000.0;
            self.tell_all(json!({ "e": "msg", "k": "commencing" }));
        }
    }

    fn start_warmup(&mut self) {
        self.phase = Phase::Warmup;
        self.commencing = false;
        self.phase_end = 0.0;
        self.bomb = Bomb::None;
        self.restore_breakables();
        self.clear_items();
        for p in self.players.values_mut() {
            p.money = rules::WARMUP_MONEY;
            if p.team != SPEC && !p.alive {
                p.respawn_at = Some(self.time + 1000.0);
            }
        }
        self.tell_all(json!({ "e": "msg", "k": "warmup" }));
    }

    fn restore_breakables(&mut self) {
        for b in self.world.parts.iter_mut().filter(|b| b.breakable) {
            b.broken = false;
            b.hp = b.health;
        }
        self.world_version += 1;
    }

    fn clear_items(&mut self) {
        self.grenades.active.clear();
        self.items.clear();
        self.world_version += 1;
    }

    fn reset_match(&mut self) {
        self.score = [0; 3];
        self.loss_streak = [0; 3];
        self.round = 0;
        for p in self.players.values_mut() {
            p.money = rules::START_MONEY;
            (p.kills, p.easy_kills, p.deaths, p.rounds, p.alive) = (0, 0, 0, 0, false);
            p.undress();
            p.sim = Sim::default();
        }
        self.roster_dirty = true;
    }

    pub fn start_round(&mut self) {
        self.round += 1;
        self.phase = Phase::Freeze;
        self.fill_places();
        self.cafe.state = cafeteria::State::default();
        self.cafe.slide(&mut self.world, self.time);
        self.restore_breakables();
        self.clear_items();
        self.bomb = Bomb::None;
        let mut taken = vec![];
        for id in self.ids() {
            self.spawn_player(id, true, Some(&mut taken));
        }
        self.round_teams = [0, self.team_count(T), self.team_count(CT)];
        // Hand the bomb to a random terrorist.
        let ts: Vec<u32> = self.players.values().filter(|p| p.team == T).map(|p| p.id).collect();
        if !ts.is_empty() {
            let id = ts[whole(&self.random, ts.len())];
            if let Some(p) = self.players.get_mut(&id) {
                p.sim.give_weapon(C4);
            }
            self.bomb = Bomb::Carried(id);
        }
        self.phase_end = self.time + rules::FREEZE_TIME * 1000.0;
        self.buy_end = self.time + rules::BUY_TIME * 1000.0;
        self.tell_all(json!({ "e": "round", "n": self.round }));
        self.roster_dirty = true;
    }

    pub fn end_round(&mut self, winner: Team, reason: &str) {
        if !matches!(self.phase, Phase::Live | Phase::Freeze) {
            return;
        }
        self.phase = Phase::Over;
        self.phase_end = self.time + rules::ROUND_END_TIME * 1000.0;
        self.score[winner] += 1;
        let loser = if winner == T { CT } else { T };
        let win = match reason {
            "bombed" | "defused" => rules::WIN_BOMB,
            "time" => rules::WIN_TIME,
            _ => rules::WIN_ELIM,
        };
        let mut loss = (rules::LOSS_BASE + rules::LOSS_STEP * self.loss_streak[loser]).min(rules::LOSS_MAX);
        if loser == T && matches!(self.bomb, Bomb::Planted(_) | Bomb::Defused(_) | Bomb::Exploded(_)) {
            loss += rules::PLANT_BONUS;
        }
        self.loss_streak[loser] += 1;
        self.loss_streak[winner] = 0;
        for p in self.players.values_mut().filter(|p| p.team != SPEC) {
            p.add_money(if p.team == winner { win } else { loss });
        }
        self.tell_all(json!({ "e": "msg", "k": reason, "w": winner }));
        self.roster_dirty = true;
        self.count_round();
        if self.score[winner] >= self.win_rounds {
            self.phase = Phase::MatchOver;
            self.phase_end = self.time + 10000.0;
            self.tell_all(json!({ "e": "msg", "k": "matchwin", "w": winner }));
            self.reward_winners(winner);
        }
    }

    // ---------------------------------------------------------------- damage & death

    pub fn damage(&mut self, victim: u32, attacker: Option<u32>, d: Damage) {
        if self.campus.is_some() {
            return; // nobody gets hurt
        }
        let by = attacker.and_then(|a| self.players.get(&a)).map(|a| (a.id, a.team));
        let Some(p) = self.players.get_mut(&victim).filter(|p| p.alive) else { return };
        if by.is_some_and(|(id, team)| id != victim && team == p.team) {
            return; // no friendly fire
        }
        let head = d.group == HitGroup::Head;
        let armored = p.armor > 0 && d.group != HitGroup::Legs && (!head || p.helmet);
        let mut health = d.amount;
        if armored && d.weapon != "fall" {
            let armor = f64::from(p.armor);
            health = d.amount * d.pen;
            let taken = (d.amount - health) * 0.5;
            if taken > armor {
                health = d.amount - armor * 2.0;
                p.armor = 0;
            } else {
                p.armor = round(armor - taken).max(0.0) as i32;
            }
        }
        let dealt = health.floor().max(1.0) as i32;
        p.health = (p.health - dealt).max(0);
        if by.is_some() {
            p.fought_at = self.time;
        }
        p.tell(json!({ "e": "hurt", "d": dealt, "f": d.from.map(|f| nums(&rv2(f))) }));
        let (team, dead) = (p.team, p.health == 0);
        if let Some((id, _)) = by.filter(|(_, t)| *t != team)
            && let Some(a) = self.players.get_mut(&id)
        {
            a.tell(json!({ "e": "dealt", "v": victim, "d": dealt, "hs": i32::from(head), "k": i32::from(dead) }));
        }
        if dead {
            self.kill(victim, by.map(|(id, _)| id), d.weapon, head);
        }
    }

    fn kill(&mut self, victim: u32, attacker: Option<u32>, weapon: &str, headshot: bool) {
        let Some(p) = self.players.get_mut(&victim) else { return };
        let bot = p.bot;
        p.alive = false;
        p.deaths += 1;
        if self.phase == Phase::Warmup {
            p.respawn_at = Some(self.time + rules::WARMUP_RESPAWN * 1000.0);
        }
        // Only an enemy can kill: there is no friendly fire.
        if let Some(a) = attacker.filter(|a| *a != victim).and_then(|a| self.players.get_mut(&a)) {
            a.kills += 1;
            a.easy_kills += i32::from(bot);
            a.add_money(rules::KILL_REWARD);
        }
        self.drop_on_death(victim);
        self.abort_defuse_of(victim);
        self.tell_all(json!({ "e": "kill", "k": attacker.unwrap_or(0), "v": victim, "w": weapon, "hs": i32::from(headshot) }));
        self.roster_dirty = true;
    }

    fn drop_on_death(&mut self, id: u32) {
        let Some(p) = self.players.get_mut(&id) else { return };
        let pos = p.sim.origin;
        p.sim.holster();
        let bomb = p.sim.slots[5].take();
        let (primary, pistol) = (p.sim.slots[1].take(), p.sim.slots[2].take());
        if bomb.is_some() {
            self.drop_bomb(pos, [0.0; 2], 0);
        }
        if let Some(gun) = primary.or(pistol).filter(|_| self.phase != Phase::Warmup) {
            self.spawn_item(gun, pos, [0.0; 2]);
        }
    }

    fn drop_bomb(&mut self, pos: V3, off: [f64; 2], by: u32) {
        let pos = self.landing_spot(pos, off);
        self.bomb = Bomb::Dropped { pos, by, born: self.time };
        self.tell_all(json!({ "e": "bomb", "s": "dropped", "p": nums(&pos) }));
    }

    fn drop_to_floor(&self, pos: V3) -> V3 {
        let tr = self.world.trace_line(pos, [pos[0], pos[1], pos[2] - 512.0]);
        [pos[0], pos[1], tr.endpos[2] + 2.0]
    }

    /// Where something thrown from pos over the distance off comes to rest: in front of a wall, never inside.
    pub fn landing_spot(&self, pos: V3, off: [f64; 2]) -> V3 {
        let end = [pos[0] + off[0], pos[1] + off[1], pos[2]];
        let tr = self.world.trace_line(pos, end);
        let e = tr.endpos;
        self.drop_to_floor(if tr.fraction < 1.0 { [e[0] - off[0] * 0.04, e[1] - off[1] * 0.04, e[2]] } else { end })
    }

    pub fn spawn_item(&mut self, mut item: Item, pos: V3, speed: [f64; 2]) -> u32 {
        let pos = self.landing_spot(pos, speed.map(|v| v * 0.25));
        item.cooldown = None; // on the clock of the player who dropped it
        let id = self.next_item_id;
        self.next_item_id += 1;
        self.items.insert(id, Dropped { item, pos, born: self.time });
        self.world_version += 1;
        id
    }

    fn abort_defuse_of(&mut self, id: u32) {
        if let Bomb::Planted(b) = &mut self.bomb
            && b.defuser == id
        {
            (b.defuser, b.defuse_start, b.defuse_end) = (0, 0.0, 0.0);
        }
    }

    // ---------------------------------------------------------------- commands

    pub fn commands(&mut self, id: u32, list: &Value) {
        for c in list.as_array().into_iter().flatten().take(64) {
            let Some(c) = c.as_array().and_then(|c| c.iter().map(Value::as_f64).collect::<Option<Vec<f64>>>()) else { continue };
            let &[seq, pitch, yaw, buttons, slot, rt, ..] = c.as_slice() else { continue };
            let Some(p) = self.players.get_mut(&id) else { return };
            let seq = int32(seq);
            if seq <= p.last_seq {
                continue;
            }
            p.last_seq = seq; // even if it is dropped: the page must know that it has arrived, with all that was said before it
            // more commands than real time allows: drop
            if p.credit < 1 {
                continue;
            }
            p.credit -= 1;
            let slot = usize::try_from(int32(slot)).ok().filter(|s| *s <= 5).unwrap_or(0);
            let cmd = Cmd {
                seq,
                pitch: pitch.clamp(-89.0, 89.0),
                yaw: ((yaw % 360.0) + 360.0) % 360.0,
                buttons: int32(buttons) & 0xffff,
                slot,
            };
            (p.pitch, p.yaw) = (cmd.pitch, cmd.yaw);
            if p.alive {
                self.run(id, &cmd, rt);
            }
        }
    }

    /// The other players close enough to be bumped into.
    fn boxes_for(&self, id: u32) -> Vec<PlayerBox> {
        let Some(o) = self.players.get(&id).map(|p| p.sim.origin) else { return vec![] };
        let near = |q: &&Player| q.id != id && q.alive && (0..3).all(|k| (q.sim.origin[k] - o[k]).abs() <= 200.0);
        self.players.values().filter(near).map(|q| player_box(q.id, q.sim.origin, q.sim.usehull == 1)).collect()
    }

    pub fn player_bodies(&self) -> Vec<player::Body> {
        let alive = self.players.values().filter(|p| p.alive);
        alive.map(|p| player::Body { o: p.sim.origin, ext: PLAYER_MAXS[p.sim.usehull] }).collect()
    }

    pub fn run(&mut self, id: u32, cmd: &Cmd, rt: f64) {
        let boxes = self.boxes_for(id);
        let live = self.phase == Phase::Live;
        let Some(p) = self.players.get_mut(&id) else { return };
        let ctx = Ctx {
            world: &self.world,
            boxes: &boxes,
            frozen: matches!(self.phase, Phase::Freeze | Phase::MatchOver),
            unarmed: self.campus.is_some(),
            seed: p.seed,
            can_plant: p.team == T && live,
            bomb: match &self.bomb {
                Bomb::Planted(b) if p.team == CT && live => Some(b.pos),
                _ => None,
            },
        };
        let use_pressed = cmd.buttons & !p.sim.prev_buttons & btn::USE != 0;
        let events = simulate_cmd(&mut p.sim, cmd, &ctx);
        Self::leave_trail(p);
        let hands_free = !p.sim.defusing && p.sim.plant_start == 0.0;
        if use_pressed && hands_free && (live || self.phase == Phase::Warmup) {
            let eye = p.sim.eye();
            self.use_ahead(id, eye, cmd);
        }
        for event in events {
            self.happened(id, event, cmd, rt);
        }
        // Defuse bookkeeping
        let Some(p) = self.players.get(&id) else { return };
        if !(p.sim.defusing && p.team == CT) {
            return self.abort_defuse_of(id);
        }
        if let Bomb::Planted(b) = &mut self.bomb
            && b.defuser == 0
        {
            b.defuser = id;
            b.defuse_start = self.time;
            b.defuse_end = self.time + if p.defuser { rules::DEFUSE_TIME_KIT } else { rules::DEFUSE_TIME } * 1000.0;
            self.sound(id, "defuse");
        }
    }

    // The coffee machines or the door in front of the eyes.
    fn use_ahead(&mut self, id: u32, eye: V3, cmd: &Cmd) {
        let done = match self.cafe.action(&self.world, eye, cmd.pitch, cmd.yaw, self.time) {
            Some(action) => {
                let bodies = self.player_bodies();
                self.cafe.activate(action, self.time, &bodies)
            }
            None => {
                let bodies = self.bodies();
                let moved = self.doors.activate(&mut self.world, eye, cmd.pitch, cmd.yaw, self.time, &bodies);
                let now = |d: &Door| d.last == Some(Swing { open: true, at: self.time, held: None });
                if let (true, Some(door), Some(campus)) = (moved, self.doors.all.iter().position(now), &mut self.campus) {
                    campus.people.opened(id, door);
                }
                moved
            }
        };
        if done {
            self.world_version += 1;
        }
    }

    fn sound(&mut self, id: u32, name: &str) {
        self.tell_all(json!({ "e": "snd", "p": id, "s": name }));
    }

    fn happened(&mut self, id: u32, event: Event, cmd: &Cmd, rt: f64) {
        match event {
            Event::Throw { weapon, eye } => self.launch(id, weapon, eye, cmd.pitch, cmd.yaw),
            Event::Pin => self.sound(id, "pin"),
            Event::Shield => self.sound(id, "shield"),
            Event::Fire(shot) => {
                self.fought(id);
                self.fire(id, &shot, rt);
            }
            Event::Knife { stab, eye, dir } => {
                self.fought(id);
                self.knife(id, stab, eye, dir, rt);
            }
            Event::Land { vel } => {
                if vel > 500.0 {
                    let amount = (vel - 500.0) * (100.0 / 600.0) * 1.25;
                    self.damage(id, None, Damage { amount, weapon: "fall", group: HitGroup::Generic, from: None, pen: 0.5 });
                }
                if vel > 300.0 {
                    self.sound(id, "land");
                }
            }
            Event::Drop { item } => {
                let Some(o) = self.players.get(&id).map(|p| p.sim.origin) else { return };
                let (pos, ahead) = ([o[0], o[1], o[2] + 16.0], heading(cmd.yaw));
                if item.id == C4 {
                    self.drop_bomb(pos, ahead.map(|v| v * 48.0), id);
                } else {
                    self.spawn_item(item, pos, ahead.map(|v| v * 300.0));
                }
            }
            Event::Plant { origin } => self.plant(id, origin),
            Event::Reload { weapon } => {
                self.tell_all(json!({ "e": "snd", "p": id, "s": "reload", "w": WEAPONS[weapon].id }));
            }
            Event::Dry => self.sound(id, "dry"),
            Event::Silencer => self.sound(id, "silencer"),
            Event::PlantStart => self.sound(id, "plant"),
        }
    }

    fn fought(&mut self, id: u32) {
        if let Some(p) = self.players.get_mut(&id) {
            p.fought_at = self.time;
        }
    }

    /// The other players as they were at time `rt`, when the shooter saw them (lag compensation).
    pub fn rewind(&self, shooter: u32, rt: f64) -> Vec<Target> {
        let now = self.time;
        let t = if rt == 0.0 { now } else { rt.min(now).max(now - MAX_UNLAG_MS) };
        let others = self.players.values().filter(|q| q.id != shooter && q.alive);
        others
            .map(|q| {
                let mut target = Target {
                    id: q.id,
                    origin: q.sim.origin,
                    ducked: q.sim.usehull == 1,
                    yaw: q.yaw,
                    guarded: q.sim.shield_active(),
                };
                let h = &q.history;
                if t >= now || h.is_empty() {
                    return target;
                }
                // history is ordered by time; find the bracketing samples
                let i = h.iter().rposition(|past| past.t <= t).unwrap_or(0);
                let (a, b) = (h[i], h[(i + 1).min(h.len() - 1)]);
                let pose = if t - a.t <= b.t - t { a } else { b };
                (target.yaw, target.guarded) = (pose.yaw, pose.guarded);
                (target.origin, target.ducked) = (a.origin, a.ducked);
                if a.t <= t && t <= b.t && b.t > a.t {
                    let f = (t - a.t) / (b.t - a.t);
                    target.origin = [0, 1, 2].map(|k| a.origin[k] + (b.origin[k] - a.origin[k]) * f);
                    target.ducked = if f < 0.5 { a.ducked } else { b.ducked };
                }
                target
            })
            .collect()
    }

    /// All pellets use the same lag-compensated poses and consume one shell.
    pub fn fire(&mut self, id: u32, shot: &Shot, rt: f64) {
        let targets = self.rewind(id, rt);
        self.trace_shot(id, shot, &targets, shot.dir, false);
        for dir in &shot.pellets {
            self.trace_shot(id, shot, &targets, *dir, true);
        }
    }

    fn trace_shot(&mut self, id: u32, shot: &Shot, targets: &[Target], dir: V3, pellet: bool) {
        const FAR: f64 = 8192.0;
        let def = &WEAPONS[shot.weapon];
        let mut start = shot.eye;
        let mut travelled = 0.0;
        let mut skip = vec![];
        let (mut endpoint, mut kind) = (None, 0);
        for _ in 0..6 {
            let remain = FAR - travelled;
            let end = along(start, dir, remain);
            let tr = self.world.trace_shot(start, end, &skip);
            let wall = tr.fraction * remain;
            // the nearest: how far, who, and the part of the body, or none for the shield
            let mut best: Option<(f64, u32, Option<HitGroup>)> = None;
            for target in targets {
                if !self.players.get(&target.id).is_some_and(|p| p.alive) {
                    continue;
                }
                let hit = shield_hit(start, dir, target, wall).map(|t| (t, target.id, None)).or_else(|| {
                    ray_player(start, dir, target.origin, target.ducked, wall).map(|h| (h.t, target.id, Some(h.group)))
                });
                if hit.is_some_and(|h| best.is_none_or(|b| h.0 < b.0)) {
                    best = hit;
                }
            }
            if let Some((t, victim, group)) = best {
                let pos = along(start, dir, t);
                let at = nums(&rv2(pos));
                endpoint = Some(pos);
                let Some(group) = group else {
                    kind = 3;
                    self.tell_all(json!({ "e": "block", "at": at, "p": victim, "quiet": pellet }));
                    break;
                };
                kind = 2;
                self.tell_all(json!({ "e": "blood", "p": at, "d": nums(&rv2(dir)), "v": victim, "a": id, "q": shot.seq }));
                let amount = shot.dmg * pow(shot.range, (travelled + t) / 500.0) * group.multiplier();
                self.damage(victim, Some(id), Damage { amount, weapon: def.id, group, from: Some(shot.eye), pen: def.pen });
                break;
            }
            let part = usize::try_from(tr.ent - PART).ok().and_then(|i| self.world.parts.get_mut(i));
            if let Some(b) = part.filter(|b| b.breakable && !b.broken) {
                b.hp -= shot.dmg;
                if b.hp <= 0.0 {
                    b.broken = true;
                    let index = b.index;
                    self.world_version += 1;
                    self.tell_all(json!({ "e": "glass", "i": index, "p": nums(&rv2(tr.endpos)) }));
                    skip.push(index);
                    travelled += wall;
                    start = along(tr.endpos, dir, 1.0);
                    continue;
                }
            }
            if tr.fraction < 1.0 {
                endpoint = Some(tr.endpos);
                kind = if tr.sky { 4 } else { 1 };
            } else {
                endpoint = Some(end);
            }
            break;
        }
        let endpoint = endpoint.unwrap_or_else(|| along(start, dir, 64.0));
        let mut event = json!({
            "e": "shot", "p": id, "w": def.id, "s": nums(&rv2(shot.eye)), "d": nums(&rv2(endpoint)), "h": kind, "q": shot.seq,
        });
        if shot.silenced {
            event["sl"] = 1.into();
        }
        if pellet {
            event["pellet"] = 1.into();
        }
        self.tell_all(event);
    }

    fn knife(&mut self, id: u32, stab: bool, eye: V3, dir: V3, rt: f64) {
        let (range, mut amount) = if stab { (32.0, 65.0) } else { (48.0, 15.0) };
        let tr = self.world.trace_line(eye, along(eye, dir, range));
        let wall = tr.fraction * range;
        // the nearest: how far, who, and whether it is the shield
        let mut best: Option<(f64, u32, bool)> = None;
        for target in self.rewind(id, rt) {
            let o = target.origin;
            // ray first, then a fat test (CS falls back to a hull trace when the line misses)
            let fat = || {
                let half = if target.ducked { 18.0 } else { 36.0 };
                (1..=4).map(|k| range * f64::from(k) / 4.0).take_while(|d| *d <= wall + 8.0).find(|d| {
                    let [x, y, z] = along(eye, dir, *d);
                    hypot(&[x - o[0], y - o[1]]) < 22.0 && z > o[2] - half - 8.0 && z < o[2] + half + 8.0
                })
            };
            let hit = shield_hit(eye, dir, &target, wall)
                .map(|t| (t, target.id, true))
                .or_else(|| ray_player(eye, dir, o, target.ducked, wall).map(|h| (h.t, target.id, false)))
                .or_else(|| fat().map(|t| (t, target.id, false)));
            if hit.is_some_and(|h| best.is_none_or(|b| h.0 < b.0)) {
                best = hit;
            }
        }
        let Some((t, victim, shield)) = best else {
            return self.sound(id, if tr.fraction < 1.0 && !tr.sky { "knifewall" } else { "knife" });
        };
        let at = nums(&rv2(along(eye, dir, t)));
        if shield {
            return self.tell_all(json!({ "e": "block", "at": at, "p": victim }));
        }
        if stab && let Some(v) = self.players.get(&victim) {
            let facing = heading(v.yaw);
            let flat = hypot(&[dir[0], dir[1]]);
            let flat = if flat == 0.0 { 1.0 } else { flat };
            if (facing[0] * dir[0] + facing[1] * dir[1]) / flat > 0.6 {
                amount *= 3.0; // in the back
            }
        }
        self.tell_all(json!({ "e": "blood", "p": at, "d": nums(&rv2(dir)), "v": victim }));
        self.sound(id, "knifehit");
        self.damage(victim, Some(id), Damage { amount, weapon: "knife", group: HitGroup::Generic, from: Some(eye), pen: 0.85 });
    }

    pub fn plant(&mut self, id: u32, origin: V3) {
        if self.phase != Phase::Live || self.bomb != Bomb::Carried(id) {
            return;
        }
        let pos = self.drop_to_floor(origin);
        let Some(p) = self.players.get_mut(&id).filter(|p| p.team == T) else { return };
        p.add_money(300);
        let explode_at = self.time + rules::BOMB_TIMER * 1000.0;
        self.bomb = Bomb::Planted(Planted { pos, explode_at, defuser: 0, defuse_start: 0.0, defuse_end: 0.0 });
        self.tell_all(json!({ "e": "bomb", "s": "planted", "p": nums(&rv2(pos)) }));
        self.tell_all(json!({ "e": "msg", "k": "planted" }));
        self.roster_dirty = true;
    }

    // ---------------------------------------------------------------- buying

    fn can_buy(&self, p: &Player) -> Result<(), &'static str> {
        if !p.alive || p.team == SPEC {
            Err("dead")
        } else if self.phase == Phase::Warmup {
            Ok(())
        } else if !matches!(self.phase, Phase::Freeze | Phase::Live) || self.time > self.buy_end {
            Err("time")
        } else if self.world.in_buy_zone(p.team, p.sim.origin) {
            Ok(())
        } else {
            Err("zone")
        }
    }

    pub fn buy(&mut self, id: u32, what: &str) {
        let Some(p) = self.players.get(&id).filter(|_| self.campus.is_none()) else { return };
        let done = self.can_buy(p).and_then(|()| match weapon_id(what).filter(|w| WEAPONS[*w].price > 0) {
            Some(weapon) => self.buy_weapon(id, weapon),
            None => self.buy_equipment(id, what),
        });
        let Some(p) = self.players.get_mut(&id) else { return };
        p.tell(match done {
            Ok(()) => json!({ "e": "buy", "ok": 1, "i": what }),
            Err(why) => json!({ "e": "buy", "ok": 0, "r": why }),
        });
    }

    fn buy_weapon(&mut self, id: u32, weapon: WeaponId) -> Result<(), &'static str> {
        let def = &WEAPONS[weapon];
        let warmup = self.phase == Phase::Warmup;
        let Some(p) = self.players.get_mut(&id) else { return Err("dead") };
        if def.team != 0 && def.team != p.team {
            return Err("team");
        }
        if p.money < def.price {
            return Err("money");
        }
        let s = &mut p.sim;
        if s.busy() {
            return Err("busy");
        }
        let mut left_behind = None;
        if def.slot == 4 {
            if s.slots[4].as_ref().is_some_and(|bag| bag.count(weapon) >= def.limit) {
                return Err("owned");
            }
            s.give_weapon(weapon);
        } else if weapon == SHIELD {
            if s.has_shield() {
                return Err("owned");
            }
            if s.slots[1].is_some() || s.holds(2, ELITE) {
                return Err("incompatible");
            }
            s.give_weapon(weapon);
            s.deploy(s.best_weapon());
        } else if s.has_shield() && (def.slot == 1 || weapon == ELITE) {
            return Err("incompatible");
        } else if let Some(owned) = s.slots[def.slot].as_mut().filter(|i| i.id == weapon) {
            // already owned: refill ammo
            if owned.reserve >= def.reserve {
                return Err("owned");
            }
            owned.reserve = def.reserve;
        } else {
            if s.slots[def.slot].is_some() && !warmup {
                s.holster();
                left_behind = s.slots[def.slot].take();
            }
            s.give_weapon(weapon);
            s.deploy(weapon);
        }
        p.money -= def.price;
        let (o, ahead) = (p.sim.origin, heading(p.yaw));
        if let Some(gun) = left_behind {
            self.spawn_item(gun, [o[0], o[1], o[2] + 16.0], ahead.map(|v| v * 200.0));
        }
        Ok(())
    }

    fn buy_equipment(&mut self, id: u32, what: &str) -> Result<(), &'static str> {
        let Some(p) = self.players.get_mut(&id) else { return Err("dead") };
        let (owned, price) = match what {
            "vest" => (p.armor >= 100, VEST_PRICE),
            "vesthelm" => (p.armor >= 100 && p.helmet, vesthelm_price(p.armor)),
            "defuser" if p.team != CT => return Err("team"),
            "defuser" => (p.defuser, DEFUSER_PRICE),
            _ => return Err("unknown"),
        };
        if owned {
            return Err("owned");
        }
        if p.money < price {
            return Err("money");
        }
        p.money -= price;
        match what {
            "defuser" => p.defuser = true,
            _ => {
                p.armor = 100;
                p.helmet |= what == "vesthelm";
            }
        }
        Ok(())
    }

    // ---------------------------------------------------------------- tick

    pub fn step(&mut self) {
        self.step_people();
        self.tick += 1;
        self.time = self.tick as f64 * TICK_MS;
        for p in self.players.values_mut() {
            p.credit = (p.credit + 1).min(MAX_CREDIT);
            if p.alive {
                p.history.push_back(Past {
                    t: self.time,
                    origin: p.sim.origin,
                    ducked: p.sim.usehull == 1,
                    guarded: p.sim.shield_active(),
                    yaw: p.yaw,
                });
                if p.history.len() > 40 {
                    p.history.pop_front();
                }
            }
        }
        self.check_idle();
        self.end_offers();
        self.wait_for_lost();
        self.step_bots();
        self.ids().into_iter().for_each(|id| self.speak(id));
        self.say_last_words();
        let bodies = self.player_bodies();
        let reopened = self.cafe.step(&mut self.world, self.time, &bodies);
        let bodies = self.bodies();
        let swung = self.doors.step(&mut self.world, self.time, &bodies);
        self.world_version += u64::from(reopened) + u64::from(swung);
        self.step_grenades();
        self.update_phase();
        self.update_items();
        if self.tick.is_multiple_of(SNAPSHOT_EVERY) {
            self.send_snapshots();
        }
    }

    fn update_phase(&mut self) {
        let now = self.time;
        match self.phase {
            Phase::Warmup => {
                for id in self.ids() {
                    let due = |p: &Player| !p.alive && p.team != SPEC && p.respawn_at.is_some_and(|t| now >= t);
                    if self.players.get(&id).is_some_and(due) {
                        self.spawn_player(id, false, None);
                    }
                }
                if self.commencing && now >= self.phase_end {
                    self.commencing = false;
                    self.reset_match();
                    self.start_round();
                }
            }
            Phase::Freeze => {
                if now >= self.phase_end {
                    self.phase = Phase::Live;
                    self.phase_end = now + rules::ROUND_TIME * 1000.0;
                    self.tell_all(json!({ "e": "msg", "k": "go" }));
                }
            }
            Phase::Live => self.update_live(now),
            Phase::Over => {
                self.explode_if_due(now);
                if now >= self.phase_end {
                    self.start_round();
                }
            }
            Phase::MatchOver => {
                if now >= self.phase_end {
                    self.reset_match();
                    self.start_round();
                }
            }
        }
    }

    fn update_live(&mut self, now: f64) {
        let wiped_out = |team: Team| self.alive_count(team) == 0 && self.round_teams[team] > 0;
        let (no_t, no_ct) = (wiped_out(T), wiped_out(CT));
        if let Bomb::Planted(b) = self.bomb {
            if b.defuser != 0 {
                if !self.players.get(&b.defuser).is_some_and(|p| p.alive) {
                    self.abort_defuse_of(b.defuser);
                } else if now >= b.defuse_end {
                    self.bomb = Bomb::Defused(b.pos);
                    self.tell_all(json!({ "e": "bomb", "s": "defused", "p": nums(&rv2(b.pos)) }));
                    return self.end_round(CT, "defused");
                }
            }
            if self.explode_if_due(now) {
                self.end_round(T, "bombed");
            } else if no_ct {
                self.end_round(T, "elim");
            }
        } else if no_ct {
            self.end_round(T, "elim");
        } else if no_t {
            self.end_round(CT, "elim");
        } else if now >= self.phase_end {
            self.end_round(CT, "time");
        }
    }

    fn explode_if_due(&mut self, now: f64) -> bool {
        let Bomb::Planted(Planted { pos, explode_at, .. }) = self.bomb else { return false };
        if now < explode_at {
            return false;
        }
        self.bomb = Bomb::Exploded(pos);
        self.tell_all(json!({ "e": "bomb", "s": "exploded", "p": nums(&rv2(pos)) }));
        for id in self.ids() {
            let Some(p) = self.players.get(&id).filter(|p| p.alive) else { continue };
            let d = dist(p.sim.origin, pos);
            if d < rules::BOMB_RADIUS {
                let amount = rules::BOMB_DAMAGE * (1.0 - d / rules::BOMB_RADIUS);
                self.damage(id, None, Damage { amount, weapon: "bomb", group: HitGroup::Chest, from: Some(pos), pen: 0.5 });
            }
        }
        // the blast shatters every window
        for i in 0..self.world.parts.len() {
            let b = &mut self.world.parts[i];
            let centre = b.centre();
            if b.breakable && !b.broken && dist(centre, pos) < rules::BOMB_RADIUS * 0.6 {
                b.broken = true;
                self.tell_all(json!({ "e": "glass", "i": i, "p": nums(&rv2(centre)) }));
            }
        }
        self.world_version += 1;
        true
    }

    pub fn update_items(&mut self) {
        for id in self.ids() {
            let Some(p) = self.players.get_mut(&id).filter(|p| p.alive) else { continue };
            let o = p.sim.origin;
            let near = |pos: V3| {
                hypot(&[pos[0] - o[0], pos[1] - o[1]]) < ITEM_PICKUP_RADIUS && pos[2] > o[2] - 60.0 && pos[2] < o[2] + 40.0
            };
            if let Bomb::Dropped { pos, by, born } = self.bomb
                && p.team == T
                && near(pos)
                && !(by == id && self.time - born < 500.0)
            {
                p.sim.give_weapon(C4);
                p.tell(json!({ "e": "pickup", "i": "c4" }));
                self.bomb = Bomb::Carried(id);
                self.events.push(json!({ "e": "bomb", "s": "pickup" }));
                self.roster_dirty = true;
            }
            let time = self.time;
            let before = self.items.len();
            self.items.retain(|_, dropped| {
                let def = dropped.item.def();
                let clash =
                    (dropped.item.id == SHIELD && p.sim.holds(2, ELITE)) || (dropped.item.id == ELITE && p.sim.has_shield());
                let ready = time - dropped.born >= 500.0 && near(dropped.pos);
                if !ready || p.sim.slots[def.slot].is_some() || p.sim.busy() || clash {
                    return true;
                }
                p.sim.slots[def.slot] = Some(dropped.item.clone());
                if p.sim.weapon == KNIFE || (def.slot == 1 && p.sim.def().slot == 2) {
                    p.sim.deploy(dropped.item.id);
                }
                p.tell(json!({ "e": "pickup", "i": def.id }));
                false
            });
            self.world_version += (before - self.items.len()) as u64;
        }
        // safety net: the carrier vanished without going through drop_on_death
        if let Bomb::Carried(id) = self.bomb
            && !self.players.get(&id).is_some_and(|p| p.alive && p.sim.slots[5].is_some())
        {
            self.bomb = Bomb::None;
        }
    }

    // ---------------------------------------------------------------- networking

    /// Something for everyone, in the next snapshot.
    pub fn tell_all(&mut self, event: Value) {
        self.events.push(event);
    }

    /// Who carries the bomb is a secret of the terrorists.
    pub fn roster_message(&self, show_bomb: bool) -> String {
        let list: Value = self
            .players
            .values()
            .map(|p| {
                let bomb = show_bomb && p.team == T && p.sim.slots[5].is_some();
                let ping = if p.bot { json!(-1) } else { num(round(p.ping)) }; // shown as « Ordi »
                let mut row =
                    json!([p.id, p.name, p.team, p.kills, p.deaths, i32::from(p.alive), ping, i32::from(bomb), i32::from(p.away)]);
                if let (Some(look), Some(row)) = (p.look, row.as_array_mut()) {
                    row.push(look.into());
                    row.extend(p.doing.as_deref().map(Value::from));
                }
                row
            })
            .collect();
        json!({ "t": "r", "l": list }).to_string()
    }

    fn body(p: &Player) -> Value {
        let s = &p.sim;
        let ([x, y, z], [vx, vy, vz]) = (s.origin.map(|v| num(r2(v))), s.velocity.map(|v| num(round(v))));
        json!([p.id, x, y, z, num(r2(p.yaw)), num(r2(p.pitch)), p.flags(), s.weapon, vx, vy, vz, num(r2(s.view_ofs))])
    }

    fn send_snapshots(&mut self) {
        let bodies: Value = self.players.values().filter(|p| p.alive).map(Self::body).collect();
        let game = json!({
            "ph": self.phase.name(), "pe": num(self.phase_end), "rn": self.round, "sc": [self.score[T], self.score[CT]],
            "be": num(self.buy_end), "b": self.bomb.json(), "wv": self.world_version,
        });
        let events = std::mem::take(&mut self.events);
        let shared = json!({
            "t": "s", "tk": self.tick, "tm": num(self.time), "pl": bodies, "gr": self.grenades.snapshot(), "g": game,
            "ev": events,
        })
        .to_string();
        let shared = &shared[..shared.len() - 1];

        if self.roster_dirty || self.time - self.last_roster_sent > 1000.0 {
            self.roster_dirty = false;
            self.last_roster_sent = self.time;
            self.players.values_mut().for_each(|p| p.roster_due = true);
        }
        let roster_due = self.players.values().any(|p| p.roster_due && p.is_ready());
        let roster = roster_due.then(|| (self.roster_message(true), self.roster_message(false)));
        let changed = |p: &Player| p.last_world_version != self.world_version;
        let world = self.players.values().any(|p| changed(p) && p.is_ready()).then(|| self.world_state());
        // somebody who is up again is not shown lying on the floor to who hears late of their death
        let up: Vec<u32> = self.players.values().filter(|p| p.alive).map(|p| p.id).collect();
        let outdated = |event: &Value| event["e"] == "kill" && up.iter().any(|id| event["v"] == *id);
        for p in self.players.values_mut().filter(|p| p.is_ready()) {
            let mut own = json!({
                "ack": p.last_seq, "hp": p.health, "ar": p.armor, "hm": i32::from(p.helmet), "mn": p.money,
                "kit": i32::from(p.defuser), "al": i32::from(p.alive), "tm2": p.team,
            });
            if p.alive {
                own["me"] = p.sim.pack();
            }
            if let Some(campus) = self.campus.as_ref().filter(|_| self.tick - p.last_people >= PEOPLE_EVERY) {
                own["np"] = campus.people.around(p.sim.origin);
                p.last_people = self.tick;
            }
            let skipped = self
                .past_events
                .iter()
                .filter(|(tick, event)| *tick > p.last_snapshot && !outdated(event))
                .map(|(tick, event)| dated(*tick, event));
            let own_events = std::mem::take(&mut p.events);
            for event in own_events.iter().filter(|event| counts_after_a_cut(event)) {
                let at = event["tk"].as_u64().unwrap_or(self.tick); // told again already, and maybe lost again
                p.told.push_back((at, event.clone()));
            }
            p.told.drain(..p.told.len().saturating_sub(TOLD_KEPT));
            let events: Vec<_> = skipped.chain(own_events).collect();
            if !events.is_empty() {
                own["pev"] = events.into();
            }
            if let Some(world) = world.as_ref().filter(|_| changed(p)) {
                own["ws"] = world.clone();
                p.last_world_version = self.world_version;
            }
            p.last_snapshot = self.tick;
            p.link.send(format!("{shared},{}", &own.to_string()[1..]));
            if let Some((full, ct)) = roster.as_ref().filter(|_| p.roster_due) {
                p.link.send(if p.team == CT { ct.clone() } else { full.clone() });
                p.roster_due = false;
            }
        }
        self.past_events.extend(events.into_iter().map(|event| (self.tick, event)));
        self.past_events.retain(|(tick, event)| self.tick - tick < still_worth_telling(event));
    }

    /// What does not change often: broken windows, weapons on the ground, doors.
    fn world_state(&self) -> Value {
        let broken: Value = self.world.parts.iter().filter(|b| b.broken).map(|b| b.index).collect();
        let items = self.items.iter().map(|(id, it)| {
            let [x, y, z] = it.pos.map(|v| num(r2(v)));
            json!([id, it.item.def().id, x, y, z, i32::from(it.item.is_silenced())])
        });
        json!({ "broken": broken, "items": items.collect::<Value>(), "cafe": self.cafe.state.json(), "doors": self.doors.json() })
    }

    // ---------------------------------------------------------------- messages

    pub fn on_message(&mut self, id: u32, msg: &Value) {
        let time = self.time;
        let Some(p) = self.players.get_mut(&id) else { return }; // removed, but the connection is not closed yet
        // the page says it again when a cut leaves it in doubt (client/link.js): once is enough
        if let Some(number) = msg["k"].as_u64() {
            let known = number <= p.heard;
            p.heard = p.heard.max(number);
            let mut answer = json!({ "t": "heard", "k": number });
            if !known && msg["t"] == "chat" && p.to_say.len() >= WORDS_WAITING {
                answer["no"] = json!(1); // it will not be said
            }
            p.link.send(answer.to_string());
            if known {
                return;
            }
        }
        let text = |key: &str| msg[key].as_str();
        match text("t").unwrap_or("") {
            "c" => self.commands(id, &msg["c"]),
            "input" => p.last_input = Some(time),
            "team" => self.set_team(id, text("team")),
            "buy" => {
                if let Some(what) = text("i") {
                    self.buy(id, what);
                }
            }
            "chat" => self.chat(id, text("m").unwrap_or(""), truthy(&msg["team"])),
            "unstuck" => self.unstuck(id),
            "exam" => self.start_exam(id, text("s")),
            "answers" => self.grade_exam(id, &msg["a"]),
            "guide" => self.guide(id, truthy(&msg["no"])),
            "talk" => self.talk(id, msg["n"].as_f64().map_or(0, int32)),
            "reply" => self.reply(id, &msg["n"], &msg["a"]),
            "deeds" => self.hear_of(id, &msg["d"]),
            "remind" => self.remind(id, &msg["facts"]),
            "bye" => self.leave_scene(id),
            "pizza" => self.take_slice(id),
            "offer" => self.make_offer(id, &msg["p"], text("g")),
            "answer" => self.answer_offer(id, &msg["p"], truthy(&msg["yes"])),
            "doing" => self.now_doing(id, text("g")),
            "ping" => {
                if let Some(rtt) = msg["rtt"].as_f64() {
                    p.ping = rtt.clamp(0.0, 9999.0);
                }
                let mut pong = json!({ "t": "pong", "tm": num(time) });
                if let Some(c) = msg.get("c").filter(|c| c.is_number()) {
                    pong["c"] = c.clone();
                }
                p.link.send(pong.to_string());
            }
            _ => {}
        }
    }

    fn chat(&mut self, id: u32, text: &str, team_only: bool) {
        let Some(p) = self.players.get_mut(&id) else { return };
        let text = clean(text, &[]);
        if !text.is_empty() && p.to_say.len() < WORDS_WAITING {
            p.to_say.push_back((cut(&text, 120).to_owned(), p.team, team_only));
            self.speak(id);
        }
    }

    // Says what they wrote, five words at once and then one a second.
    fn speak(&mut self, id: u32) {
        let Some(p) = self.players.get_mut(&id).filter(|p| !p.to_say.is_empty()) else { return };
        let since = p.last_chat.map_or(0.0, |t| self.time - t);
        p.last_chat = Some(self.time);
        p.chat_tokens = (p.chat_tokens + since / 1000.0).min(WORDS_AT_ONCE);
        if p.chat_tokens < 1.0 {
            return;
        }
        let Some((text, team, team_only)) = p.to_say.pop_front() else { return };
        p.chat_tokens -= 1.0;
        let (name, dead) = (p.name.clone(), !p.alive);
        self.say(id, &name, dead, &text, team, team_only);
    }

    fn say_last_words(&mut self) {
        if self.time - self.last_word_at < 1000.0 {
            return;
        }
        if let Some(LastWords { id, name, dead, words: (text, team, team_only) }) = self.last_words.pop_front() {
            self.last_word_at = self.time;
            self.say(id, &name, dead, &text, team, team_only);
        }
    }

    fn say(&mut self, id: u32, name: &str, dead: bool, text: &str, team: Team, team_only: bool) {
        self.said += 1;
        let what = json!({
            "t": "chat", "c": self.said, "id": id, "n": name, "tm": team, "m": text, "to": i32::from(team_only), "d": i32::from(dead),
        });
        let out = what.to_string();
        let mut to = vec![];
        for q in self.players.values().filter(|q| may_hear(q.team, &what)) {
            q.link.send(out.clone());
            to.push(q.id);
        }
        self.words.push_back(Words { at: self.time, what, to });
        if self.words.len() > WORDS_KEPT {
            self.words.pop_front();
        }
    }

    /// Feet there, at rest. For the tests.
    pub fn set_down(&mut self, id: u32, feet: V3) {
        if let Some(p) = self.players.get_mut(&id) {
            p.sim.origin = [feet[0], feet[1], feet[2] + 36.0];
            p.sim.velocity = [0.0; 3];
            p.trail.clear();
        }
    }

    /// How things stand, for the tests.
    pub fn state(&self, id: u32) -> Value {
        let around = |v: V3| json!(v.map(|v| num(r2(v))));
        let people = self.campus.iter().flat_map(|c| &c.people.all);
        let people: Value = people.map(|p| json!({ "name": p.name, "at": around([p.x, p.y, p.z]), "act": p.act })).collect();
        let me = self.players.get(&id).map(|p| {
            json!({
                "alive": p.alive, "team": p.team, "at": around(p.sim.origin), "velocity": around(p.sim.velocity),
                "health": p.health, "money": p.money,
            })
        });
        json!({
            "tick": self.tick, "time": num(self.time), "map": self.map_id, "phase": self.phase.name(), "round": self.round,
            "score": [self.score[CT], self.score[T]], "players": self.players.len(), "me": me, "people": people,
        })
    }

    pub fn welcome(&self, id: u32) -> Value {
        let Some(p) = self.players.get(&id) else { return Value::Null };
        let mut out = json!({
            "t": "welcome", "id": id, "code": self.code, "seed": p.seed, "tm": num(self.time), "tk": self.tick,
            "name": p.name, "map": self.map_id, "stroll": i32::from(self.campus.is_some()), "key": p.key, "back": i32::from(p.visit > 0),
            "heard": p.heard, "c": self.said, "rounds": self.win_rounds,
        });
        if let Some(campus) = &self.campus {
            out["people"] = campus.people.roster();
        }
        out
    }
}

/// Some words are for a team only.
fn may_hear(team: Team, words: &Value) -> bool {
    words["to"] == 0 || words["tm"] == team
}

/// Is it true for JavaScript?
fn truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.0),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}
