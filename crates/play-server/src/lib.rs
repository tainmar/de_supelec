//! What every mini-game played apart from the rooms of the campus has in common: its rooms, their codes, who comes, leaves or
//! is cut off, and their WebSocket. The rules are a `Game`, which knows nothing of all that: football in crates/football-server.
//! `router` can be merged into any axum server: it holds no global state and opens no port.
//!
//! A room lives in its own task, which steps its game and is alone to touch it. Connections only send it messages. What travels:
//!   to the server    first a JSON `Hello`; then what the hands do, in binary, as the game reads it
//!   to the browser   JSON for what is rare (who plays, goals); binary states, fewer when it reads slowly:
//!                    [number of the last input used u32, the game as it writes itself]

mod pace;
mod room;

pub use room::{Game, Guest, Outcome, Word};

use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Extension, State};
use axum::response::Response;
use axum::routing::get;
use axum::{Json, Router};
pub use pace::{GONE, Pace};
use room::{Join, Room, ToRoom};
use serde::{Deserialize, Serialize};
use sim::constants::{CLOSE_AGAIN, CLOSE_IDLE};
use std::any::Any;
use std::collections::HashMap;
use std::marker::PhantomData;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::{mpsc, oneshot, watch};

const MAX_ROOMS: usize = 100;
const MAX_WATCHERS: usize = 40; // per room
const MAX_MESSAGE: usize = 4096;
const MAX_INPUT: usize = 16; // bytes: what the hands do is short
const MAX_WRITTEN: usize = 1 << 20; // bytes, for one browser and not gone yet
const BURST: f64 = 300.0; // messages, then 200/s sustained: a player sends 60
const PER_SECOND: f64 = 200.0;
const CLOSING: Duration = Duration::from_secs(5); // left to the browser to answer that it closes too

type Announce = Arc<dyn Fn(&Summary) + Send + Sync>;
type Keep = Arc<dyn Fn(Played) + Send + Sync>;

/// Somebody signed in or not, and under which name they play when they ask for one, or why they cannot. Whoever knows the
/// accounts puts it in the extensions of the request; without it, every name goes.
#[derive(Clone)]
pub struct Visitor {
    pub account: Option<i64>,
    rule: Arc<NameRule>,
}
type NameRule = dyn Fn(&str) -> Result<String, &'static str> + Send + Sync;

impl Visitor {
    pub fn new(account: Option<i64>, rule: impl Fn(&str) -> Result<String, &'static str> + Send + Sync + 'static) -> Self {
        Self { account, rule: Arc::new(rule) }
    }
    pub fn name(&self, asked: &str) -> Result<String, &'static str> {
        (self.rule)(asked)
    }
}

/// The end of a game for somebody signed in who really played it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Played {
    pub account: i64,
    pub won: bool,
    pub points: u32,
    /// people on the other side, computers apart
    pub against: usize,
}

/// What the server puts in the extensions of a request to know when its connection is over: it is dropped then.
pub type Held = Arc<dyn Any + Send + Sync>;

/// All the rooms of a game. Cloning it shares them.
pub struct Rooms<G> {
    rooms: Arc<Mutex<HashMap<String, Room>>>,
    announce: Announce,
    keep: Keep,
    seed: Option<u64>,
    game: PhantomData<fn() -> G>,
}

impl<G> Clone for Rooms<G> {
    fn clone(&self) -> Self {
        let (rooms, announce, keep) = (self.rooms.clone(), self.announce.clone(), self.keep.clone());
        Self { rooms, announce, keep, seed: self.seed, game: PhantomData }
    }
}

/// A room as the campus shows it.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Summary {
    pub code: String,
    pub host: String,
    pub players: usize,
    pub max: usize,
    pub score: [u8; 2],
    /// Who the host is on the campus: they need no announcement.
    #[serde(skip)]
    pub from: Option<(String, u32)>,
}

impl<G: Game> Rooms<G> {
    /// announce: called when somebody starts a game: they are alone in it.
    pub fn new(announce: impl Fn(&Summary) + Send + Sync + 'static) -> Self {
        Self { rooms: Arc::default(), announce: Arc::new(announce), keep: Arc::new(|_| {}), seed: None, game: PhantomData }
    }

    /// keep: called at the end of a game for each player who is signed in.
    pub fn keeping(self, keep: impl Fn(Played) + Send + Sync + 'static) -> Self {
        Self { keep: Arc::new(keep), ..self }
    }

    /// For the tests of tools/check: the same game each time, which only goes on when a player sends { t: "test", ticks }.
    pub fn by_hand(self, seed: u64) -> Self {
        Self { seed: Some(seed), ..self }
    }

    /// Rooms with at least one person in them: what a deployment waits for.
    pub fn matches(&self) -> usize {
        self.summaries().len()
    }

    pub fn players(&self) -> usize {
        self.summaries().iter().map(|s| s.players).sum()
    }

    pub fn summaries(&self) -> Vec<Summary> {
        self.rooms().values().map(|r| r.summary()).filter(|s| s.players > 0).collect()
    }

    fn rooms(&self) -> std::sync::MutexGuard<'_, HashMap<String, Room>> {
        self.rooms.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// The room to enter: the one of the code; else the fullest one with a place left; else a new one.
    fn find(&self, hello: &Hello) -> Result<Room, &'static str> {
        let mut rooms = self.rooms();
        rooms.retain(|_, r| !r.is_over());
        if let Some(code) = hello.code.as_deref().map(str::to_uppercase) {
            return rooms.get(&code).cloned().ok_or(if hello.t == Kind::Back { "gone" } else { "notfound" });
        }
        if hello.t == Kind::Back {
            return Err("gone");
        }
        if hello.t == Kind::Watch {
            return rooms
                .values()
                .filter(|r| r.summary().players > 0)
                .max_by_key(|r| r.summary().players)
                .cloned()
                .ok_or("notfound");
        }
        // one that is kept for two who agreed on it opens to the others once both are there, or a minute later
        let open = rooms.values().filter(|r| !r.is_kept() && r.summary().players < G::SEATS).max_by_key(|r| r.summary().players);
        if let Some(room) = open {
            return Ok(room.clone());
        }
        self.open(&mut rooms, false).ok_or("full")
    }

    /// kept: for people who are on their way.
    fn open(&self, rooms: &mut HashMap<String, Room>, kept: bool) -> Option<Room> {
        if rooms.len() >= MAX_ROOMS {
            return None;
        }
        let code = (0..50).map(|_| room::new_code()).find(|c| !rooms.contains_key(c))?;
        let room = Room::open::<G>(code.clone(), self.announce.clone(), self.keep.clone(), self.seed, kept);
        rooms.insert(code, room.clone());
        Some(room)
    }

    /// A room for two people who have agreed to play together, and its code: it waits a minute for them, and the others hear
    /// of it once both are there. Called from within a tokio runtime, as the room is a task.
    pub fn reserve(&self) -> Option<String> {
        let mut rooms = self.rooms();
        rooms.retain(|_, r| !r.is_over());
        self.open(&mut rooms, true).map(|r| r.summary().code)
    }
}

#[derive(Deserialize, PartialEq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Play,
    Watch,
    /// The connection of a player broke: this one takes over, with the code of the room and their key.
    Back,
}

#[derive(Deserialize)]
struct Hello {
    t: Kind,
    #[serde(default)]
    name: String,
    #[serde(default)]
    look: String,
    code: Option<String>,
    team: Option<u8>,
    /// How good the computers are: only heeded from whoever starts a game.
    level: Option<u8>,
    key: Option<String>,
    /// Who they are on the campus: [room code, player id]. The others hide that body while its owner plays.
    campus: Option<(String, u32)>,
}

/// The WebSocket of a game at its path, and at `matches` below it the list of its rooms.
pub fn router<G: Game>(rooms: Rooms<G>) -> Router {
    let list = async |State(rooms): State<Rooms<G>>| Json(rooms.summaries());
    Router::new().route(G::PATH, get(connect::<G>)).route(&format!("{}/matches", G::PATH), get(list)).with_state(rooms)
}

async fn connect<G: Game>(
    State(rooms): State<Rooms<G>>,
    visitor: Option<Extension<Visitor>>,
    held: Option<Extension<Held>>,
    ws: WebSocketUpgrade,
) -> Response {
    ws.max_message_size(MAX_MESSAGE).max_frame_size(MAX_MESSAGE).max_write_buffer_size(MAX_WRITTEN).on_upgrade(
        async move |socket| {
            serve(socket, rooms, visitor.map(|v| v.0), held.map(|h| h.0)).await;
        },
    )
}

fn clean(text: &str, max: usize) -> String {
    text.chars().filter(|c| !c.is_control()).take(max).collect::<String>().trim().to_string()
}

/// held: the place of this connection, given back with it, or with the player if they may still come back.
async fn serve<G: Game>(mut ws: WebSocket, rooms: Rooms<G>, visitor: Option<Visitor>, held: Option<Held>) {
    let hello = tokio::time::timeout(Duration::from_secs(10), ws.recv()).await;
    let Ok(Some(Ok(Message::Text(text)))) = hello else { return };
    let Ok(mut hello) = serde_json::from_str::<Hello>(&text) else { return };
    if let Some(visitor) = visitor.as_ref().filter(|_| hello.t == Kind::Play) {
        match visitor.name(&hello.name) {
            Ok(name) => hello.name = name,
            Err(why) => {
                let _ = ws.send(Message::Text(serde_json::json!({ "t": "error", "k": why }).to_string().into())).await;
                return;
            }
        }
    }
    // the room may end, or its last place go, between the moment it is chosen and the moment it answers
    let mut entered = Err("full");
    for _ in 0..3 {
        let room = match rooms.find(&hello) {
            Ok(room) => room,
            Err(why) => {
                entered = Err(why);
                break;
            }
        };
        let (out, inbox) = mpsc::channel(120);
        let (state, last) = watch::channel(vec![]);
        let (answer, accepted) = oneshot::channel();
        let join = Join {
            watch: hello.t == Kind::Watch,
            back: hello.key.clone().filter(|_| hello.t == Kind::Back),
            name: Some(clean(&hello.name, 20)).filter(|n| !n.is_empty()).unwrap_or("Joueur".into()),
            look: clean(&hello.look, 20),
            team: hello.team,
            level: hello.level,
            campus: hello.campus.as_ref().map(|(room, id)| (clean(room, 8), *id)),
            account: visitor.as_ref().and_then(|v| v.account),
            out,
            state,
            answer,
        };
        if room.send(ToRoom::Join(join)).await.is_ok()
            && let Ok(id) = accepted.await
        {
            entered = Ok((room, id, inbox, last));
            break;
        }
        if hello.code.is_some() {
            entered = Err(if hello.t == Kind::Back { "gone" } else { "roomfull" });
            break;
        }
    }
    let (room, id, mut inbox, mut last) = match entered {
        Ok(all) => all,
        Err(why) => {
            let _ = ws.send(Message::Text(serde_json::json!({ "t": "error", "k": why }).to_string().into())).await;
            return;
        }
    };
    let mut ping = tokio::time::interval(Duration::from_secs(10));
    let mut pace = Pace::default();
    let mut heard = tokio::time::Instant::now();
    let mut tokens = BURST;
    let mut goodbye = false; // they said it themselves
    loop {
        tokio::select! {
            biased; // what is rare goes first, and what they answer before one more state
            out = inbox.recv() => {
                let Some(out) = out else {
                    // the room let go of them: they touched nothing for too long
                    let _ = ws.send(Message::Close(Some(CloseFrame { code: CLOSE_IDLE, reason: "idle".into() }))).await;
                    // they may still be answering a ping: without waiting for their own goodbye, they would miss ours
                    let _ = tokio::time::timeout(CLOSING, async { while let Some(Ok(_)) = ws.recv().await {} }).await;
                    break;
                };
                if !send(&mut ws, out).await {
                    break;
                }
            }
            _ = ping.tick() => {
                if pace.is_gone() || !send(&mut ws, pace.ping()).await {
                    break;
                }
            }
            message = ws.recv() => {
                tokens = (tokens + heard.elapsed().as_secs_f64() * PER_SECOND).min(BURST);
                heard = tokio::time::Instant::now();
                let heeded = tokens >= 1.0 || rooms.seed.is_some();
                if heeded {
                    tokens -= 1.0;
                }
                let sent = match message {
                    Some(Ok(Message::Binary(_) | Message::Text(_))) if !heeded => Ok(()),
                    Some(Ok(Message::Binary(bytes))) if bytes.len() <= MAX_INPUT => {
                        room.send(ToRoom::Input { id, bytes, trip: pace.trip() }).await
                    }
                    Some(Ok(Message::Text(t))) if t.len() < 200 => room.send(ToRoom::Text { id, text: t.to_string() }).await,
                    Some(Ok(Message::Pong(ping))) => {
                        pace.answered(&ping);
                        Ok(())
                    }
                    Some(Ok(Message::Close(why))) => {
                        goodbye = why.is_none_or(|why| why.code != CLOSE_AGAIN);
                        break;
                    }
                    None | Some(Err(_)) => break,
                    _ => Ok(()),
                };
                if sent.is_err() {
                    break;
                }
            }
            // only the last state: those they were too slow to read are of no use any more
            Ok(()) = last.changed(), if !pace.is_late() => {
                let state = last.borrow_and_update().clone();
                if !send(&mut ws, Message::Binary(state.into())).await {
                    break;
                }
                if let Some(ping) = pace.mark() && !send(&mut ws, ping).await {
                    break;
                }
            }
        }
    }
    // silent for so long, they had the time to come back
    let gone = goodbye || pace.is_gone();
    let _ = room.send(if gone { ToRoom::Leave(id) } else { ToRoom::Lose(id, held) }).await;
}

/// Whether it left. A phone that fell off the network must not hold the task for ever.
async fn send(ws: &mut WebSocket, message: Message) -> bool {
    matches!(tokio::time::timeout(GONE, ws.send(message)).await, Ok(Ok(())))
}
