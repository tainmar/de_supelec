//! What the tests of the rooms share.
#![allow(dead_code)]
use serde_json::{Value, json};
use server::link::Link;
use server::questions::Book;
use server::random;
use server::room::{Phase, Player, Room};
use server::town::{Lines, Town, town};
use server::ways::Paths;
use sim::collision::Map;
use sim::constants::*;
use sim::mapdata::parse_map;
use sim::maps::{MAPS, map_named};
use sim::math::V3;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, LazyLock, Mutex};

static LOADED: LazyLock<Vec<Arc<Map>>> = LazyLock::new(|| {
    let read = |file: &str| std::fs::read(format!("{}/../../maps/{file}.dsm", env!("CARGO_MANIFEST_DIR"))).unwrap();
    MAPS.iter().map(|m| Arc::new(Map::new(parse_map(&read(m.file)).unwrap()))).collect()
});

/// Who lives at Gif, and in Rennes.
pub static GIF: LazyLock<&Town> = LazyLock::new(|| town("gif"));
pub static RENNES: LazyLock<&Town> = LazyLock::new(|| town("rennes"));
pub static LINES: LazyLock<&Lines> = LazyLock::new(|| &GIF.lines);
/// What is asked at Gif.
pub static BOOK: LazyLock<&Book> = LazyLock::new(|| &GIF.book);
pub static PATHS: LazyLock<&Paths> = LazyLock::new(|| &GIF.paths);

pub fn room(map: &str) -> Room {
    drawn(map, random::secret())
}
/// The same people at the same places each time.
pub fn seeded_room(map: &str, seed: u64) -> Room {
    drawn(map, random::seeded(seed))
}
fn drawn(map: &str, random: random::Random) -> Room {
    let i = map_named(map).unwrap();
    Room::new("TEST".into(), LOADED[i].clone(), MAPS[i].id, false, MAPS[i].stroll, random)
}

/// A browser that keeps all it receives.
#[derive(Clone, Default)]
pub struct Ear {
    got: Arc<Mutex<Vec<String>>>,
    pub closed: Arc<Mutex<Option<u16>>>,
    /// Their network has fallen behind.
    pub late: Arc<AtomicBool>,
}
impl Link for Ear {
    fn is_open(&self) -> bool {
        true
    }
    fn waiting(&self) -> usize {
        0
    }
    fn is_late(&self) -> bool {
        self.late.load(Relaxed)
    }
    fn send(&self, text: String) {
        self.got.lock().unwrap().push(text);
    }
    fn close(&self, code: u16, _: &'static str) {
        *self.closed.lock().unwrap() = Some(code);
    }
}
impl Ear {
    pub fn messages(&self) -> Vec<Value> {
        self.got.lock().unwrap().iter().map(|m| serde_json::from_str(m).unwrap()).collect()
    }
    pub fn of_type(&self, t: &str) -> Vec<Value> {
        self.messages().into_iter().filter(|m| m["t"] == t).collect()
    }
    /// What happened to everybody ("ev") or to this player only ("pev").
    pub fn events(&self, list: &str, e: &str) -> Vec<Value> {
        let all = self.messages().into_iter().flat_map(|m| m[list].as_array().cloned().unwrap_or_default());
        all.filter(|x| x["e"] == e).collect()
    }
    pub fn forget(&self) {
        self.got.lock().unwrap().clear();
    }
}

pub fn join(room: &mut Room, name: &str) -> (u32, Ear) {
    let ear = Ear::default();
    let link = Box::new(ear.clone());
    let id = if room.campus.is_some() { room.add_visitor(link, Some(name), None, None) } else { room.add_player(link, Some(name)) };
    (id.unwrap(), ear)
}

/// Extra ways to drive a room.
pub trait Drive {
    fn p(&mut self, id: u32) -> &mut Player;
    fn steps(&mut self, n: usize);
    fn seconds(&mut self, s: f64);
    fn press(&mut self, id: u32, buttons: i32, pitch: f64, yaw: f64);
    fn cmd(&mut self, id: u32, c: Press);
    fn put(&mut self, id: u32, o: V3);
    fn say(&mut self, id: u32, msg: Value);
    fn happened(&self, e: &str) -> Vec<Value>;
}

#[derive(Clone, Copy, Default)]
pub struct Press {
    pub buttons: i32,
    pub pitch: f64,
    pub yaw: f64,
    pub slot: i32,
    /// what the player saw. None: now
    pub rt: Option<f64>,
}

impl Drive for Room {
    fn p(&mut self, id: u32) -> &mut Player {
        self.players.get_mut(&id).unwrap()
    }
    fn steps(&mut self, n: usize) {
        for _ in 0..n {
            self.step();
        }
    }
    fn seconds(&mut self, s: f64) {
        self.steps((s * TICK_RATE).ceil() as usize);
    }
    fn press(&mut self, id: u32, buttons: i32, pitch: f64, yaw: f64) {
        self.cmd(id, Press { buttons, pitch, yaw, ..Press::default() });
    }
    fn cmd(&mut self, id: u32, c: Press) {
        let rt = c.rt.unwrap_or(self.time);
        let p = self.p(id);
        p.credit = 48;
        let seq = p.last_seq + 1;
        self.commands(id, &json!([[seq, c.pitch, c.yaw, c.buttons, c.slot, rt]]));
    }
    fn put(&mut self, id: u32, o: V3) {
        self.p(id).sim.origin = o;
        self.p(id).sim.velocity = [0.0; 3];
    }
    fn say(&mut self, id: u32, msg: Value) {
        self.on_message(id, &msg);
    }
    fn happened(&self, e: &str) -> Vec<Value> {
        self.events.iter().filter(|x| x["e"] == e).cloned().collect()
    }
}

/// A round in progress, with a terrorist and a counter-terrorist.
pub fn live_room() -> (Room, u32, u32) {
    let mut room = room("ecole");
    let ((a, _), (b, _)) = (join(&mut room, "Alice"), join(&mut room, "Bob"));
    room.set_team(a, Some("T"));
    room.set_team(b, Some("CT"));
    room.seconds(3.1); // commencing
    assert_eq!(room.phase, Phase::Freeze);
    room.seconds(rules::FREEZE_TIME + 0.05);
    assert_eq!(room.phase, Phase::Live);
    (room, a, b)
}

pub fn give(p: &mut Player, weapon: WeaponId) {
    p.sim.give_weapon(weapon);
    p.sim.deploy(weapon);
    p.sim.deploy_end = 0.0;
}
