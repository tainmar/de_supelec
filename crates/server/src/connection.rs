//! One browser connected by WebSocket.
use crate::hub::{Hub, Seat, lock};
use crate::link::Link;
use crate::telemetry;
use axum::extract::ws::{CloseFrame, Message, WebSocket};
use axum::http::HeaderMap;
use futures_util::stream::{SplitSink, SplitStream};
use futures_util::{SinkExt, StreamExt};
use opentelemetry::KeyValue;
use opentelemetry::trace::Span;
use play_server::{GONE, Held, Pace, Visitor};
use serde_json::{Value, json};
use sim::constants::CLOSE_AGAIN;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::sync::Notify;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};
use tokio::time::{sleep, timeout};

pub const MAX_MESSAGE: usize = 32 * 1024;
/// Bytes written for one browser and not gone yet. Past it, the answers to its own pings are no longer piled up.
pub const MAX_WRITTEN: usize = 1 << 20;
const PING_EVERY: Duration = Duration::from_secs(15);
const CLOSING: Duration = Duration::from_secs(5); // left to the browser to answer that it closes too
const BURST: f64 = 300.0; // messages, then 200/s sustained
const PER_SECOND: f64 = 200.0;
/// Bytes one browser may leave waiting, twice what already stops its snapshots. Past it, the connection ends: the memory is everyone's.
const TOO_MUCH: usize = 2 << 20;

/// Never waits: the game goes on whatever the network of one player does.
#[derive(Clone)]
struct Outbox {
    queue: UnboundedSender<Message>,
    waiting: Arc<Waiting>,
    overflow: Arc<Notify>,
}

/// What was sent to a browser and is still on its way.
#[derive(Default)]
struct Waiting {
    /// here, in the queue
    bytes: AtomicUsize,
    /// farther, in the network
    pace: Mutex<Pace>,
}

impl Outbox {
    fn push(&self, message: Message) {
        let size = size(&message);
        if self.waiting() + size > TOO_MUCH {
            return self.overflow.notify_one();
        }
        self.waiting.bytes.fetch_add(size, Relaxed);
        drop(self.queue.send(message)); // refused once the connection is over
    }
}

impl Link for Outbox {
    fn is_open(&self) -> bool {
        !self.queue.is_closed()
    }
    fn waiting(&self) -> usize {
        self.waiting.bytes.load(Relaxed)
    }
    fn is_late(&self) -> bool {
        lock(&self.waiting.pace).is_late()
    }
    fn send(&self, text: String) {
        self.push(Message::Text(text.into()));
        let ping = lock(&self.waiting.pace).mark();
        if let Some(ping) = ping {
            self.push(ping);
        }
    }
    fn close(&self, code: u16, reason: &'static str) {
        self.push(Message::Close(Some(CloseFrame { code, reason: reason.into() })));
    }
}

fn size(message: &Message) -> usize {
    if let Message::Text(text) = message { text.len() } else { 0 }
}

async fn write(mut to: SplitSink<WebSocket, Message>, mut queue: UnboundedReceiver<Message>, waiting: &Waiting) {
    while let Some(message) = queue.recv().await {
        let (size, last) = (size(&message), matches!(message, Message::Close(_)));
        if !matches!(timeout(GONE, to.send(message)).await, Ok(Ok(()))) {
            return;
        }
        waiting.bytes.fetch_sub(size, Relaxed);
        if last {
            return sleep(CLOSING).await;
        }
    }
}

/// Ends when the browser no longer reads.
async fn check_alive(outbox: &Outbox) {
    while !lock(&outbox.waiting.pace).is_gone() {
        let ping = lock(&outbox.waiting.pace).ping();
        outbox.push(ping);
        sleep(PING_EVERY).await;
    }
}

/// Tells the room when the connection is over, however it ends.
struct Player {
    seat: Option<Seat>,
    /// They said so themselves. Phones also lose their network, and come back.
    goodbye: bool,
    waiting: Arc<Waiting>,
    place: Option<Held>,
}
impl Drop for Player {
    fn drop(&mut self) {
        if let Some(seat) = &self.seat {
            // silent for so long, they had the time to come back
            let goodbye = self.goodbye || lock(&self.waiting.pace).is_gone();
            lock(&seat.room).part(seat.id, seat.visit, goodbye, self.place.take());
        }
    }
}

async fn read(
    mut from: SplitStream<WebSocket>,
    mut player: Player,
    outbox: &Outbox,
    hub: &Hub,
    visitor: &Visitor,
    headers: &HeaderMap,
) {
    let (mut tokens, mut refilled) = (BURST, Instant::now());
    while let Some(Ok(message)) = from.next().await {
        let text = match message {
            Message::Text(text) => text,
            Message::Pong(ping) => {
                lock(&outbox.waiting.pace).answered(&ping);
                continue;
            }
            Message::Close(why) => {
                player.goodbye = why.is_none_or(|why| why.code != CLOSE_AGAIN);
                return;
            }
            _ => continue,
        };
        tokens = (tokens + refilled.elapsed().as_secs_f64() * PER_SECOND).min(BURST);
        refilled = Instant::now();
        if tokens < 1.0 && !hub.is_by_hand() {
            if let Some(number) = number_of(&text).filter(|_| outbox.waiting() < MAX_WRITTEN) {
                outbox.send(json!({ "t": "heard", "k": number, "no": 1 }).to_string()); // it will not be listened to
            }
            continue;
        }
        tokens -= 1.0;
        let Ok(msg) = serde_json::from_str::<Value>(&text) else { continue };
        if msg["t"] == "test"
            && let Some(answer) = hub.test(player.seat.as_ref(), &msg)
        {
            outbox.send(answer.to_string());
            continue;
        }
        // One player's message must never stop the server, which holds everyone's games.
        let handled = catch_unwind(AssertUnwindSafe(|| match &player.seat {
            Some(seat) => {
                let mut room = lock(&seat.room);
                if room.is_theirs(seat.id, seat.visit) {
                    room.on_message(seat.id, &msg);
                }
                let agreed = std::mem::take(&mut room.agreed);
                drop(room); // the hub locks its list first
                agreed.iter().for_each(|a| hub.bring_together(&seat.room, a));
            }
            None => player.seat = enter(msg, outbox, hub, visitor, headers),
        }));
        if handled.is_err() {
            eprintln!("message handler failed");
            player.goodbye = true;
            return;
        }
    }
}

/// Of a message which waits for an answer (client/link.js). They are short: a long one is not worth reading.
fn number_of(text: &str) -> Option<u64> {
    let msg = (text.len() < 1000 && text.contains("\"k\"")).then(|| serde_json::from_str::<Value>(text).ok())??;
    msg["k"].as_u64()
}

fn enter(mut msg: Value, outbox: &Outbox, hub: &Hub, visitor: &Visitor, headers: &HeaderMap) -> Option<Seat> {
    let kind = msg["t"].as_str().filter(|t| matches!(*t, "create" | "join" | "campus" | "back"))?.to_owned();
    // Continues the trace of the upgrade request. Nothing is traced after that, at up to 200 messages/s per player.
    let mut span = telemetry::span(format!("room {kind}"), headers);
    let mut enter = || {
        if kind != "back" {
            msg["name"] = visitor.name(msg["name"].as_str().unwrap_or(""))?.into();
        }
        hub.enter(&msg, visitor.account, Box::new(outbox.clone()))
    };
    let entered = enter();
    match entered {
        Ok(seat) => {
            span.set_attribute(KeyValue::new("game.players", seat.players as i64));
            Some(seat)
        }
        Err(why) => {
            span.set_attribute(KeyValue::new("game.refused", why));
            outbox.send(json!({ "t": "error", "k": why }).to_string());
            None
        }
    }
}

/// place: of this connection, among those of its address.
pub async fn serve(socket: WebSocket, hub: Arc<Hub>, visitor: Visitor, headers: HeaderMap, place: Held) {
    let (to, from) = socket.split();
    let (sender, queue) = unbounded_channel();
    let outbox = Outbox { queue: sender, waiting: Arc::default(), overflow: Arc::default() };
    let player = Player { seat: None, goodbye: false, waiting: outbox.waiting.clone(), place: Some(place.clone()) };
    tokio::select! {
        () = read(from, player, &outbox, &hub, &visitor, &headers) => {}
        () = write(to, queue, &outbox.waiting) => {}
        () = check_alive(&outbox) => {}
        () = outbox.overflow.notified() => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn what_waits_for_a_browser_which_does_not_read_is_bounded_and_ends_its_connection() {
        let (sender, mut queue) = unbounded_channel();
        let outbox = Outbox { queue: sender, waiting: Arc::default(), overflow: Arc::default() };
        for _ in 0..1000 {
            outbox.send("x".repeat(30_000));
        }
        assert!(outbox.waiting() <= TOO_MUCH);
        assert!(timeout(Duration::from_secs(1), outbox.overflow.notified()).await.is_ok());
        let mut kept = 0;
        while let Ok(message) = queue.try_recv() {
            kept += size(&message);
        }
        assert_eq!(kept, outbox.waiting());
    }
}
