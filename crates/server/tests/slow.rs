//! What a phone on a slow network gets, on a real socket. The clock is paused: it jumps ahead whenever everybody waits, so
//! that minutes take seconds.
#![cfg(target_os = "linux")]
mod common;
use axum::serve::ListenerExt;
use common::{Drive, Ear, join, room};
use football_server::Football;
use relay_server::Relay;
use serde_json::{Value, json};
use server::accounts::Accounts;
use server::files::Files;
use server::hub::{Hub, lock};
use server::link::Link;
use server::results::Diary;
use server::web::{Site, router};
use sim::constants::{TICK_MS, btn};
use std::io::ErrorKind;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::{Instant, interval, sleep};

const EVERY: Duration = Duration::from_millis(50); // between two looks at what has arrived

/// Those who are only there to fill the place.
struct Extra;
impl Link for Extra {
    fn is_open(&self) -> bool {
        true
    }
    fn waiting(&self) -> usize {
        0
    }
    fn send(&self, _: String) {}
    fn close(&self, _: u16, _: &'static str) {}
}

struct Place {
    at: SocketAddr,
    path: &'static str,
    hello: Value,
    hub: Arc<Hub>,
    football: Football,
}

impl Place {
    /// Phones there, those who fill the place apart.
    fn phones(&self) -> usize {
        self.football.players() + (self.hub.health(0)["players"].as_u64().unwrap() as usize).saturating_sub(EXTRAS)
    }
}

const EXTRAS: usize = 9;
const PLACES: [&str; 3] = ["the campus", "a match", "football"];

/// A server on which one goes to that place, where some people already are.
async fn open(place: &str) -> Place {
    let root = PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../.."));
    let hub = Arc::new(Hub::new(&root, Diary::new().0).unwrap());
    let football = Football::new(|_| {});
    let site = Site {
        hub: hub.clone(),
        football: football.clone(),
        relay: Relay::new(|_| {}),
        files: Arc::new(Files::new(root.clone())),
        root,
    };
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = listener.local_addr().unwrap();
    let listener = listener.tap_io(|io| io.set_nodelay(true).unwrap()); // as in main.rs
    let app = router(Arc::new(site), Accounts::from_env()).into_make_service_with_connect_info::<SocketAddr>();
    tokio::spawn(async move { axum::serve(listener, app).await });
    let here = |path, hello| Place { at, path, hello, hub: hub.clone(), football: football.clone() };
    if place == "football" {
        return here("/foot", json!({ "t": "play", "name": "Phone" }));
    }
    let mut hello = if place == "a match" { json!({ "t": "create", "map": "ecole" }) } else { json!({ "t": "campus" }) };
    let first = hub.enter(&hello, None, Box::new(Extra)).ok().unwrap();
    let room = first.room;
    if place == "a match" {
        hello = json!({ "t": "join", "code": lock(&room).code });
    }
    let mut ids = vec![first.id];
    ids.extend((1..EXTRAS).map(|_| hub.enter(&hello, None, Box::new(Extra)).ok().unwrap().id));
    for (n, id) in ids.iter().enumerate().filter(|_| place == "a match") {
        lock(&room).set_team(*id, Some(if n % 2 == 0 { "T" } else { "CT" }));
    }
    tokio::spawn(async move {
        let mut clock = interval(Duration::from_secs_f64(TICK_MS / 1000.0));
        for n in 0..i32::MAX {
            clock.tick().await;
            let mut room = lock(&room);
            // they walk in circles, and shoot when they have something to shoot with
            for id in ids.iter().filter(|_| n % 4 == 0) {
                room.press(*id, btn::FORWARD | if n % 32 < 16 { btn::ATTACK } else { 0 }, 0.0, f64::from(n % 360));
            }
            room.step();
        }
    });
    here("/ws", hello)
}

/// A phone that reads what it is told to, and answers the pings it has read as any browser does.
struct Phone {
    socket: TcpStream,
    bytes: Vec<u8>,
    read: usize,
    /// When the first news came and their time on the server, then the time of the last ones, in seconds.
    first: Option<(Instant, f64)>,
    last: f64,
    news: usize,
    welcome: Option<Value>,
}

impl Phone {
    async fn new(place: &Place) -> Phone {
        let mut socket = TcpStream::connect(place.at).await.unwrap();
        socket.set_nodelay(true).unwrap(); // the clock does not wait for the packets
        let ask = format!(
            "GET {} HTTP/1.1\r\nHost: a\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n",
            place.path
        );
        socket.write_all(ask.as_bytes()).await.unwrap();
        let mut answer = vec![];
        while !answer.ends_with(b"\r\n\r\n") {
            answer.push(socket.read_u8().await.unwrap());
        }
        assert!(answer.starts_with(b"HTTP/1.1 101"));
        let mut phone = Phone { socket, bytes: vec![], read: 0, first: None, last: 0.0, news: 0, welcome: None };
        assert!(phone.send(1, place.hello.to_string().as_bytes()).await);
        phone
    }

    /// Masked with zeros. Whether it left.
    async fn send(&mut self, kind: u8, text: &[u8]) -> bool {
        self.socket.write_all(&[&[0x80 | kind, 0x80 | text.len() as u8, 0, 0, 0, 0][..], text].concat()).await.is_ok()
    }

    /// Takes that many bytes at most of what has arrived. Whether the connection is still there.
    async fn take(&mut self, most: usize) -> bool {
        let before = self.bytes.len();
        let mut some = vec![0; most];
        let mut n = 0;
        while n < most {
            match self.socket.try_read(&mut some[n..]) {
                Ok(0) => return false,
                Ok(more) => n += more,
                Err(e) if e.kind() == ErrorKind::WouldBlock => break,
                Err(_) => return false,
            }
        }
        self.bytes.extend(&some[..n]);
        self.read += self.bytes.len() - before;
        while let Some((kind, message)) = self.next() {
            match kind {
                8 => return false,
                9 if !self.send(10, &message).await => return false,
                _ => self.look(kind, &message),
            }
        }
        true
    }

    /// The first message, once it is whole.
    fn next(&mut self) -> Option<(u8, Vec<u8>)> {
        let b = &self.bytes;
        let (start, size) = match b.get(1)? {
            126 => (4, u16::from_be_bytes(b.get(2..4)?.try_into().unwrap()) as usize),
            127 => (10, u64::from_be_bytes(b.get(2..10)?.try_into().unwrap()) as usize),
            n => (2, *n as usize),
        };
        let message = b.get(start..start + size)?.to_vec();
        let kind = b[0] & 15;
        self.bytes.drain(..start + size);
        Some((kind, message))
    }

    /// The time of a snapshot, or of a state of the football.
    fn look(&mut self, kind: u8, message: &[u8]) {
        let time = match kind {
            1 => {
                let m = serde_json::from_slice::<Value>(message).unwrap();
                let time = m["tm"].as_f64().map(|ms| ms / 1000.0);
                if m["t"] == "welcome" {
                    self.welcome = Some(m);
                }
                time
            }
            2 => Some(f64::from(u32::from_le_bytes(message[4..8].try_into().unwrap())) / 60.0),
            _ => None,
        };
        let Some(time) = time else { return };
        assert!(time >= self.last, "never back in time");
        self.first.get_or_insert((Instant::now(), time));
        (self.last, self.news) = (time, self.news + 1);
    }

    /// How old the picture on the screen is, in seconds.
    fn late(&self) -> f64 {
        self.first.map_or(0.0, |(at, time)| at.elapsed().as_secs_f64() - (self.last - time))
    }

    /// What the server says of the visit, once it has.
    async fn welcome(&mut self) -> Value {
        for _ in 0..100 {
            sleep(EVERY).await;
            assert!(self.take(1 << 20).await);
            if let Some(welcome) = self.welcome.take() {
                return welcome;
            }
        }
        panic!("no welcome");
    }

    /// Reads at that many bytes a second for so long. How old the picture was at worst.
    async fn follow(&mut self, rate: f64, seconds: f64) -> f64 {
        let (start, before) = (Instant::now(), self.read);
        let (mut worst, mut touched) = (0.0_f64, Instant::now());
        while start.elapsed().as_secs_f64() < seconds {
            sleep(EVERY).await;
            let room = rate * EVERY.as_secs_f64();
            // what was not read a moment ago is lost: the network does not make up for it
            let owed = (rate * start.elapsed().as_secs_f64() - (self.read - before) as f64).min(2.0 * room);
            let after = start.elapsed().as_secs();
            assert!(self.take(owed.max(0.0) as usize).await, "cut off after {after} s");
            worst = worst.max(self.late());
            if touched.elapsed() > Duration::from_secs(5) {
                touched = Instant::now();
                assert!(self.send(1, br#"{"t":"input"}"#).await, "cut off after {after} s");
            }
        }
        worst
    }
}

const FAST: f64 = 1e7;

/// Five minutes at a third of what is sent.
async fn read_slowly(name: &str) {
    let place = open(name).await;
    let mut fast = Phone::new(&place).await;
    assert!(fast.follow(FAST, 10.0).await < 0.2);
    assert!(fast.news >= 290, "{}: nothing is skipped for who follows", fast.news);
    let rate = fast.read as f64 / 10.0 / 3.0;
    drop(fast);
    let mut phone = Phone::new(&place).await;
    let worst = phone.follow(rate, 300.0).await;
    println!("{name}: late by {worst:.2} s, {:.1} pictures a second", phone.news as f64 / 300.0);
    assert!(worst < 2.0, "late by {worst:.1} s");
    assert!(phone.read as f64 > rate * 300.0 * 0.8, "the network is put to use");
}

#[tokio::test(start_paused = true)]
async fn on_a_slow_network_one_stays_on_the_campus_and_sees_the_present() {
    read_slowly("the campus").await;
}

#[tokio::test(start_paused = true)]
async fn on_a_slow_network_one_stays_in_a_match_and_sees_the_present() {
    read_slowly("a match").await;
}

#[tokio::test(start_paused = true)]
async fn on_a_slow_network_one_stays_in_a_football_match_and_sees_the_present() {
    read_slowly("football").await;
}

#[tokio::test(start_paused = true)]
async fn a_phone_busy_for_40_seconds_is_still_there() {
    for name in PLACES {
        let place = open(name).await;
        let mut phone = Phone::new(&place).await;
        phone.follow(FAST, 5.0).await;
        for _ in 0..2 {
            sleep(Duration::from_secs(40)).await;
            phone.follow(FAST, 1.0).await;
            assert!(phone.late() < 0.2, "{name}: late by {:.1} s", phone.late());
            phone.follow(FAST, 10.0).await;
        }
        assert_eq!(place.phones(), 1, "{name}");
    }
}

#[tokio::test(start_paused = true)]
async fn whoever_never_reads_is_let_go() {
    for name in PLACES {
        let place = open(name).await;
        let mut phone = Phone::new(&place).await;
        for _ in 0..12 {
            sleep(Duration::from_secs(10)).await;
            phone.send(1, br#"{"t":"input"}"#).await; // it still talks
        }
        assert_eq!(place.phones(), 0, "{name}");
    }
}

#[tokio::test(start_paused = true)]
async fn a_broken_connection_leaves_a_minute_to_come_back_and_a_goodbye_none() {
    for name in PLACES {
        let mut place = open(name).await;
        let mut phone = Phone::new(&place).await;
        let before = phone.welcome().await;
        drop(phone); // the network is gone, not a word
        sleep(Duration::from_secs(50)).await;
        assert_eq!(place.phones(), 1, "{name}: the place is kept");

        place.hello = json!({ "t": "back", "code": before["code"], "key": before["key"] });
        let mut phone = Phone::new(&place).await;
        let after = phone.welcome().await;
        for what in ["id", "slot", "code", "name", "key"] {
            assert_eq!(after[what], before[what], "{name}: {what}");
        }
        phone.follow(FAST, 70.0).await;
        assert_eq!(place.phones(), 1, "{name}: and nobody else");

        // another connection takes over while the first still seems to work
        let mut next = Phone::new(&place).await;
        next.welcome().await;
        sleep(Duration::from_secs(1)).await;
        while phone.take(1 << 20).await {
            sleep(EVERY).await;
        }
        drop(phone);
        next.follow(FAST, 70.0).await;
        assert_eq!(place.phones(), 1, "{name}");

        next.send(8, &4002_u16.to_be_bytes()).await; // replaced by another one, that never came
        sleep(Duration::from_secs(50)).await;
        assert_eq!(place.phones(), 1, "{name}");
        sleep(Duration::from_secs(12)).await;
        assert_eq!(place.phones(), 0, "{name}: after a minute, nobody");

        let mut late = Phone::new(&place).await;
        sleep(Duration::from_secs(1)).await;
        late.take(1 << 20).await;
        assert!(late.welcome.is_none() && place.phones() == 0, "{name}");

        let place = open(name).await;
        let mut phone = Phone::new(&place).await;
        phone.welcome().await;
        phone.send(8, &1001_u16.to_be_bytes()).await; // the page is closed
        sleep(Duration::from_secs(1)).await;
        assert_eq!(place.phones(), 0, "{name}: gone at once");
    }
}

/// A browser that is late when it is told to be.
#[derive(Clone, Default)]
struct Late(Ear, Arc<AtomicBool>);
impl Link for Late {
    fn is_open(&self) -> bool {
        true
    }
    fn waiting(&self) -> usize {
        0
    }
    fn is_late(&self) -> bool {
        self.1.load(Relaxed)
    }
    fn send(&self, text: String) {
        self.0.send(text);
    }
    fn close(&self, _: u16, _: &'static str) {}
}

#[test]
fn what_changed_while_one_was_late_comes_with_the_next_snapshot() {
    let mut room = room("campus");
    let phone = Late::default();
    let id = room.add_visitor(Box::new(phone.clone()), Some("Alice"), None, None).unwrap();
    room.seconds(1.0);
    for (seconds, name, told) in [(1.5, "Bob", true), (30.0, "Charlie", false)] {
        phone.1.store(true, Relaxed);
        phone.0.forget();
        join(&mut room, name);
        room.p(id).tell(json!({ "e": "quest", "q": "cs" }));
        room.world_version += 1; // a door opens
        room.seconds(seconds);
        assert_eq!(phone.0.messages(), [Value::Null; 0], "nothing piles up");

        phone.1.store(false, Relaxed);
        room.steps(2);
        let [snapshot, roster] = &phone.0.messages()[..] else { panic!("one snapshot and who is there") };
        assert_eq!(snapshot["tm"], room.time);
        assert!(snapshot["ws"].is_object() && snapshot["np"].is_array());
        assert!(roster["l"].as_array().unwrap().iter().any(|row| row[1] == name));
        let events = snapshot["pev"].as_array().unwrap();
        assert_eq!(events.iter().any(|e| e["n"] == name), told, "{name} arrived {seconds} s ago");
        assert_eq!(events.iter().filter(|e| e["e"] == "quest").count(), 1, "what is for them only is never lost");

        phone.0.forget();
        room.steps(2);
        let next = phone.0.of_type("s").pop().unwrap();
        assert!(next.get("ws").is_none() && next.get("pev").is_none(), "said once");
    }
}
