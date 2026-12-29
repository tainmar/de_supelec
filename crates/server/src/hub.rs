//! All the rooms, how one enters them, and the clock that runs them.
use crate::link::Link;
use crate::random::{self, Random, whole};
use crate::room::Room;
use serde_json::{Value, json};
use sim::collision::Map;
use sim::constants::TICK_MS;
use sim::mapdata::parse_map;
use sim::maps::{CAMPUS, MAPS, map_named};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

const MAX_ROOMS: usize = 300;
const MAX_LISTED: usize = 50; // rooms shown in the lobby
const ROOM_IDLE: Duration = Duration::from_secs(2 * 60);
const CODE_ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// One allowance of announcements for all creators: a script creating rooms in a loop cannot flood every screen.
const ANNOUNCE_BURST: f64 = 5.0;
const ANNOUNCE_EVERY: f64 = 5.0; // s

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

/// Lock the list before a room, never the other way round.
pub struct Hub {
    maps: Vec<Arc<Map>>,
    rooms: Mutex<Rooms>,
    random: Random,
}

/// Somebody in a room.
pub struct Seat {
    pub room: SharedRoom,
    pub id: u32,
    pub players: usize,
}

pub fn normalize_code(code: &str) -> String {
    code.to_uppercase().chars().filter(char::is_ascii_alphanumeric).take(8).collect()
}

impl Hub {
    pub fn new(root: &Path) -> Result<Self, String> {
        let load = |file: &str| {
            let path = root.join(format!("maps/{file}.dsm"));
            let bytes = std::fs::read(&path).map_err(|e| format!("{}: {e}", path.display()))?;
            Ok::<_, String>(Arc::new(Map::new(parse_map(&bytes)?)))
        };
        let maps = MAPS.iter().map(|m| load(m.file)).collect::<Result<_, _>>()?;
        let rooms = Rooms { all: vec![], announcements: ANNOUNCE_BURST, announced: Instant::now() };
        Ok(Self { maps, rooms: Mutex::new(rooms), random: random::secret() })
    }

    fn new_code(&self, rooms: &Rooms) -> Option<String> {
        (0..50)
            .map(|_| (0..5).map(|_| char::from(CODE_ALPHABET[whole(&self.random, CODE_ALPHABET.len())])).collect::<String>())
            .find(|code| rooms.all.iter().all(|r| lock(r).code != *code))
    }

    fn open(&self, rooms: &mut Rooms, map: usize, hidden: bool) -> Option<SharedRoom> {
        if rooms.all.len() >= MAX_ROOMS {
            return None;
        }
        let code = self.new_code(rooms)?;
        let info = &MAPS[map];
        let room = Room::new(code, self.maps[map].clone(), info.id, hidden, info.stroll, self.random.clone());
        let room = Arc::new(Mutex::new(room));
        rooms.all.push(room.clone());
        Some(room)
    }

    /// The first message of a connection says where it wants to go. Otherwise, why it cannot.
    pub fn enter(&self, msg: &Value, link: Box<dyn Link>) -> Result<Seat, &'static str> {
        let text = |key: &str| msg[key].as_str();
        let mut rooms = lock(&self.rooms);
        let room = match text("t") {
            Some("create") => {
                let map = text("map").and_then(map_named).unwrap_or(0);
                self.open(&mut rooms, map, msg["private"] == true).ok_or("full")?
            }
            // the open world: the same for everyone, another one when it is full
            Some("campus") => {
                let space = |r: &&SharedRoom| {
                    let r = lock(r);
                    r.campus.is_some() && !r.hidden && r.players.len() < r.max_players
                };
                let found = rooms.all.iter().find(space).cloned();
                found.or_else(|| self.open(&mut rooms, CAMPUS, false)).ok_or("full")?
            }
            _ => self.find_in(&rooms, text("code").unwrap_or("")).ok_or("notfound")?,
        };
        let mut r = lock(&room);
        let name = text("name");
        let id = if r.campus.is_some() { r.add_visitor(link, name, text("at"), text("look")) } else { r.add_player(link, name) };
        let id = id.ok_or("roomfull")?;
        let players = r.players.len();
        let welcome = r.welcome(id).to_string();
        let p = &r.players[&id];
        p.link.send(welcome);
        if text("t") == Some("create") && !r.hidden && r.campus.is_none() {
            let news = json!({ "t": "newgame", "code": r.code, "n": p.name, "map": r.map_id }).to_string();
            drop(r);
            Self::announce(&mut rooms, &room, &news);
        } else {
            drop(r);
        }
        Ok(Seat { room, id, players })
    }

    // Tells everyone connected, on the campus or in another match, that a game was just created.
    fn announce(rooms: &mut Rooms, room: &SharedRoom, news: &str) {
        let since = rooms.announced.elapsed().as_secs_f64();
        rooms.announced = Instant::now();
        rooms.announcements = (rooms.announcements + since / ANNOUNCE_EVERY).min(ANNOUNCE_BURST);
        if rooms.announcements < 1.0 {
            return;
        }
        rooms.announcements -= 1.0;
        for other in rooms.all.iter().filter(|r| !Arc::ptr_eq(r, room)) {
            for p in lock(other).players.values() {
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
            (!r.players.is_empty() && !r.hidden && r.campus.is_none()).then(|| r.summary())
        });
        open.take(MAX_LISTED).collect()
    }

    /// matches: what a deployment waits for (.github/workflows/wait-for-matches.yml). The campus walk does not count.
    pub fn health(&self) -> Value {
        let rooms = lock(&self.rooms);
        let (mut players, mut matches) = (0, 0);
        for r in &rooms.all {
            let r = lock(r);
            players += r.players.len();
            matches += usize::from(!r.players.is_empty() && r.campus.is_none());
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
