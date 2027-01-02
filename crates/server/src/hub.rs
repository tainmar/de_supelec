//! All the rooms, how one enters them, and the clock that runs them.
use crate::bots::Level;
use crate::link::Link;
use crate::offers::Agreed;
use crate::random::{self, Random, whole};
use crate::results::Diary;
use crate::room::Room;
use serde_json::{Value, json};
use sim::collision::Map;
use sim::constants::{TICK_MS, rules};
use sim::mapdata::parse_map;
use sim::maps::{CAMPUS, MAPS, map_named};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

const MAX_ROOMS: usize = 300;
const MAX_CAMPUSES: usize = 50; // besides: the games never take the place of the campus
const MAX_LISTED: usize = 50; // rooms shown in the lobby
const ROOM_IDLE: Duration = Duration::from_secs(2 * 60);
const CODE_ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// One allowance of announcements for all creators: a script creating rooms in a loop cannot flood every screen.
const ANNOUNCE_BURST: f64 = 5.0;
const ANNOUNCE_EVERY: f64 = 5.0; // s
const MOST_BY_HAND: u64 = 64 * 600; // ticks at once

pub type SharedRoom = Arc<Mutex<Room>>;

/// A bug in one message or one step must not stop the others: what it was changing is used as it stands.
pub fn lock<V>(mutex: &Mutex<V>) -> MutexGuard<'_, V> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

struct Rooms {
    /// from the oldest
    all: Vec<SharedRoom>,
    announcements: f64,
    announced: Instant,
}

/// Opens a mini-game for those who are about to come, and gives its code.
type Reserve = dyn Fn(&str) -> Option<String> + Send + Sync;

/// Lock the list before a room, never the other way round.
pub struct Hub {
    maps: Vec<Arc<Map>>,
    rooms: Mutex<Rooms>,
    random: Random,
    diary: Diary,
    by_hand: bool,
    reserve: OnceLock<Box<Reserve>>,
}

/// Somebody in a room.
pub struct Seat {
    pub room: SharedRoom,
    pub id: u32,
    /// which of their connections
    pub visit: u32,
    pub players: usize,
}

pub fn normalize_code(code: &str) -> String {
    code.to_uppercase().chars().filter(char::is_ascii_alphanumeric).take(8).collect()
}

impl Hub {
    pub fn new(root: &Path, diary: Diary) -> Result<Self, String> {
        let load = |file: &str| {
            let path = root.join(format!("maps/{file}.dsm"));
            let bytes = std::fs::read(&path).map_err(|e| format!("{}: {e}", path.display()))?;
            Ok::<_, String>(Arc::new(Map::new(parse_map(&bytes)?)))
        };
        let maps = MAPS.iter().map(|m| load(m.file)).collect::<Result<_, _>>()?;
        let rooms = Rooms { all: vec![], announcements: ANNOUNCE_BURST, announced: Instant::now() };
        Ok(Self { maps, rooms: Mutex::new(rooms), random: random::secret(), diary, by_hand: false, reserve: OnceLock::new() })
    }

    /// For the tests of tools/check: nothing is left to chance, and time only goes on when `test` is told so.
    pub fn by_hand(root: &Path, seed: u64, diary: Diary) -> Result<Self, String> {
        Ok(Self { random: random::seeded(seed), by_hand: true, ..Self::new(root, diary)? })
    }

    pub fn is_by_hand(&self) -> bool {
        self.by_hand
    }

    /// { t: "test", to: [x, y, z] of the feet, ticks, brief }: moves whoever asks there, lets that much time pass, and unless
    /// brief tells how things stand.
    /// Nothing at all in the real game.
    pub fn test(&self, seat: Option<&Seat>, msg: &Value) -> Option<Value> {
        if !self.by_hand {
            return None;
        }
        let to: Vec<f64> = msg["to"].as_array().into_iter().flatten().filter_map(Value::as_f64).collect();
        if let (Some(seat), Some(&[x, y, z])) = (seat, to.first_chunk()) {
            lock(&seat.room).set_down(seat.id, [x, y, z]);
        }
        for _ in 0..msg["ticks"].as_u64().unwrap_or(0).min(MOST_BY_HAND) {
            self.step();
        }
        let told = seat.filter(|_| msg["brief"] != true);
        Some(json!({ "t": "test", "state": told.map(|s| lock(&s.room).state(s.id)) }))
    }

    fn new_code(&self, rooms: &Rooms) -> Option<String> {
        (0..50)
            .map(|_| (0..5).map(|_| char::from(CODE_ALPHABET[whole(&self.random, CODE_ALPHABET.len())])).collect::<String>())
            .find(|code| rooms.all.iter().all(|r| lock(r).code != *code))
    }

    /// most: how many rooms there may already be, this one included.
    fn open(&self, rooms: &mut Rooms, map: usize, hidden: bool, most: usize) -> Option<SharedRoom> {
        if rooms.all.len() >= most {
            // the one left empty for longest gives its place
            let empty = rooms.all.iter().enumerate().filter_map(|(i, r)| Some((lock(r).empty_since?, i)));
            let (_, oldest) = empty.min()?;
            rooms.all.remove(oldest);
        }
        let code = self.new_code(rooms)?;
        let info = &MAPS[map];
        let mut room = Room::new(code, self.maps[map].clone(), info.id, hidden, info.stroll, self.random.clone());
        room.diary = self.diary.clone();
        let room = Arc::new(Mutex::new(room));
        rooms.all.push(room.clone());
        Some(room)
    }

    /// The first message of a connection says where it wants to go. Otherwise, why it cannot.
    /// account: whose results are kept
    pub fn enter(&self, msg: &Value, account: Option<i64>, link: Box<dyn Link>) -> Result<Seat, &'static str> {
        let text = |key: &str| msg[key].as_str();
        let mut rooms = lock(&self.rooms);
        if text("t") == Some("back") {
            return Self::come_back(&rooms, text("key").unwrap_or(""), &msg["team"], link).ok_or("gone");
        }
        // their last visit, when it ended without a goodbye
        if let Some(key) = text("was") {
            rooms.all.iter().for_each(|room| lock(room).forget(key));
        }
        let room = match text("t") {
            Some("create") => {
                let map = text("map").and_then(map_named).unwrap_or(0);
                let room = self.open(&mut rooms, map, msg["private"] == true, MAX_ROOMS).ok_or("full")?;
                if let Some(level) = text("bots").and_then(Level::named) {
                    lock(&room).invite_bots(level);
                }
                if msg["rounds"] == rules::SHORT_MATCH {
                    lock(&room).win_rounds = rules::SHORT_MATCH;
                }
                room
            }
            // the open world: the same for everyone, another one when it is full. map: Gif unless another campus is asked for
            Some("campus") => {
                let map = text("map").and_then(map_named).filter(|m| MAPS[*m].stroll).unwrap_or(*CAMPUS);
                let space = |r: &&SharedRoom| {
                    let r = lock(r);
                    r.map_id == MAPS[map].id && !r.hidden && r.humans().count() < r.max_players
                };
                let found = rooms.all.iter().find(space).cloned();
                found.or_else(|| self.open(&mut rooms, map, false, MAX_ROOMS + MAX_CAMPUSES)).ok_or("full")?
            }
            _ => self.find_in(&rooms, text("code").unwrap_or("")).ok_or("notfound")?,
        };
        let mut r = lock(&room);
        let name = text("name");
        let id = if r.campus.is_some() { r.add_visitor(link, name, text("at"), text("look")) } else { r.add_player(link, name) };
        let id = id.ok_or("roomfull")?;
        if let Some(p) = r.players.get_mut(&id) {
            p.account = account;
        }
        let players = r.humans().count();
        let welcome = r.welcome(id).to_string();
        let p = &r.players[&id];
        p.link.send(welcome);
        if text("t") == Some("create") && !r.hidden && r.campus.is_none() {
            let news = json!({ "t": "newgame", "code": r.code, "n": p.name, "map": r.map_id }).to_string();
            drop(r);
            let code = lock(&room).code.clone();
            Self::announce(&mut rooms, &news, |other, _| other == code);
        } else {
            drop(r);
        }
        Ok(Seat { room, id, visit: 0, players })
    }

    /// Their connection broke: the same player goes on with this one, where they were.
    fn come_back(rooms: &Rooms, key: &str, wish: &Value, link: Box<dyn Link>) -> Option<Seat> {
        let mut link = Some(link);
        rooms.all.iter().find_map(|room| {
            let mut r = lock(room);
            let id = r.come_back(key, wish, &mut link)?;
            let p = &r.players[&id];
            p.link.send(r.welcome(id).to_string());
            Some(Seat { room: room.clone(), id, visit: p.visit, players: r.humans().count() })
        })
    }

    /// The mini-games have their rooms elsewhere: how to open one of them, by its name.
    pub fn reserve_with(&self, reserve: impl Fn(&str) -> Option<String> + Send + Sync + 'static) {
        drop(self.reserve.set(Box::new(reserve)));
    }

    /// Two people of this room have agreed on a game: opens it, and tells both where.
    pub fn bring_together(&self, room: &SharedRoom, agreed: &Agreed) {
        let code = if agreed.game == "cs" {
            self.open_match(room, agreed)
        } else {
            self.reserve.get().and_then(|reserve| reserve(&agreed.game))
        };
        lock(room).tell_where(agreed, code.as_deref());
    }

    // On the first map, and open to the others, who are told as for any other match.
    fn open_match(&self, room: &SharedRoom, agreed: &Agreed) -> Option<String> {
        let mut rooms = lock(&self.rooms);
        let opened = self.open(&mut rooms, 0, false, MAX_ROOMS)?;
        let code = lock(&opened).code.clone();
        let (campus, host) = {
            let r = lock(room);
            (r.code.clone(), r.players.get(&agreed.from)?.name.clone())
        };
        let news = json!({ "t": "newgame", "code": code, "n": host, "map": MAPS[0].id }).to_string();
        Self::announce(&mut rooms, &news, |other, id| other == campus && (id == agreed.from || id == agreed.to));
        Some(code)
    }

    /// Somebody starts a mini-game of the campus (g: its name in client/games/index.js), which begins soon. from: the room
    /// and the number of who starts it.
    pub fn announce_play(&self, game: &str, code: &str, name: &str, from: Option<&(String, u32)>) {
        let news = json!({ "t": "newplay", "g": game, "code": code, "n": name }).to_string();
        let host = |room: &str, id: u32| from.is_some_and(|f| f.0 == room && f.1 == id);
        Self::announce(&mut lock(&self.rooms), &news, host);
    }

    // Tells everyone connected, on the campus or in a match, that a game was just created. but: except those, by room and number.
    fn announce(rooms: &mut Rooms, news: &str, but: impl Fn(&str, u32) -> bool) {
        let since = rooms.announced.elapsed().as_secs_f64();
        rooms.announced = Instant::now();
        rooms.announcements = (rooms.announcements + since / ANNOUNCE_EVERY).min(ANNOUNCE_BURST);
        if rooms.announcements < 1.0 {
            return;
        }
        rooms.announcements -= 1.0;
        for room in &rooms.all {
            let room = lock(room);
            for (_, p) in room.players.iter().filter(|(id, _)| !but(&room.code, **id)) {
                p.link.send(news.to_owned());
            }
        }
    }

    fn find_in(&self, rooms: &Rooms, code: &str) -> Option<SharedRoom> {
        let code = normalize_code(code);
        rooms.all.iter().find(|r| lock(r).code == code).cloned()
    }

    /// Which map to load before joining.
    pub fn map_of(&self, code: &str) -> Option<&'static str> {
        let room = self.find_in(&lock(&self.rooms), code)?;
        Some(lock(&room).map_id)
    }

    /// Games one can join from the lobby.
    pub fn listed(&self) -> Value {
        let rooms = lock(&self.rooms);
        let open = rooms.all.iter().filter_map(|r| {
            let r = lock(r);
            (r.humans().next().is_some() && !r.hidden && r.campus.is_none()).then(|| r.summary())
        });
        open.take(MAX_LISTED).collect()
    }

    /// matches: what a deployment waits for (.github/workflows/wait-for-matches.yml). The campus walk does not count.
    /// apart: the games that do not run in the rooms, football and the relay.
    pub fn health(&self, apart: usize) -> Value {
        let rooms = lock(&self.rooms);
        let (mut players, mut matches) = (0, apart);
        for r in &rooms.all {
            let r = lock(r);
            let here = r.humans().count();
            players += here;
            matches += usize::from(here > 0 && r.campus.is_none());
        }
        json!({ "ok": true, "rooms": rooms.all.len(), "players": players, "matches": matches })
    }

    fn step(&self) {
        let rooms = lock(&self.rooms).all.clone();
        for room in rooms {
            let mut room = lock(&room);
            if catch_unwind(AssertUnwindSafe(|| room.step())).is_err() {
                eprintln!("room {} step failed", room.code);
            }
        }
    }

    fn close_empty(&self) {
        lock(&self.rooms).all.retain(|r| lock(r).empty_since.is_none_or(|t| t.elapsed() < ROOM_IDLE));
    }

    /// Fixed-rate simulation of all the rooms, for ever.
    pub fn run(&self) {
        let tick = Duration::from_nanos((TICK_MS * 1e6) as u64);
        let (mut due, mut cleaned) = (Instant::now(), Instant::now());
        loop {
            thread::sleep(due.saturating_duration_since(Instant::now()));
            self.step();
            due += tick;
            if due.elapsed() > tick * 8 {
                due = Instant::now(); // server hiccup: do not try to catch up forever
            }
            if cleaned.elapsed() > Duration::from_secs(10) {
                cleaned = Instant::now();
                self.close_empty();
            }
        }
    }
}
