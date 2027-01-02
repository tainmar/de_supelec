//! Real connections to a real server.
use axum::Extension;
use axum::serve::ListenerExt;
use football::{Match, Phase};
use football_server::Football;
use futures_util::{SinkExt, StreamExt};
use play_server::{Visitor, router};
use serde_json::{Value, json};
use std::sync::{Arc, Mutex};
use tokio::net::TcpStream;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async};

struct Client {
    ws: WebSocketStream<MaybeTlsStream<TcpStream>>,
    number: u32,
}

async fn server() -> (Football, String) {
    serve(Football::new(|_| {})).await
}
async fn serve(football: Football) -> (Football, String) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/foot", listener.local_addr().unwrap());
    let listener = listener.tap_io(|io| io.set_nodelay(true).unwrap()); // as the server does
    let app = router(football.clone());
    tokio::spawn(async move { axum::serve(listener, app).await });
    (football, url)
}

impl Client {
    async fn new(url: &str, hello: Value) -> Client {
        let (mut ws, _) = connect_async(url).await.unwrap();
        ws.send(Message::text(hello.to_string())).await.unwrap();
        Client { ws, number: 0 }
    }
    async fn text(&mut self, kind: &str) -> Value {
        loop {
            if let Message::Text(t) = self.ws.next().await.expect("closed").unwrap() {
                let v: Value = serde_json::from_str(&t).unwrap();
                if v["t"] == kind {
                    return v;
                }
            }
        }
    }
    async fn state(&mut self) -> (u32, Match) {
        loop {
            if let Message::Binary(b) = self.ws.next().await.expect("closed").unwrap() {
                return (u32::from_le_bytes(b[..4].try_into().unwrap()), Match::read(&b[4..]).expect("a match"));
            }
        }
    }
    async fn push(&mut self, x: i8, y: i8, buttons: u8) {
        self.number += 1;
        let mut b = self.number.to_le_bytes().to_vec();
        b.extend([x as u8, y as u8, buttons]);
        self.ws.send(Message::binary(b)).await.unwrap();
    }
}

#[tokio::test]
async fn two_people_meet_in_the_same_match() {
    let (football, url) = server().await;
    let mut a = Client::new(&url, json!({ "t": "play", "name": " Alice\u{7} ", "look": "prof2", "campus": ["ABCDE", 7] })).await;
    let hi = a.text("welcome").await;
    let mut b = Client::new(&url, json!({ "t": "play", "name": "Bob", "look": "nobody" })).await;
    assert_eq!(b.text("welcome").await["code"], hi["code"], "the second one joins the first");
    let who = b.text("roster").await;
    let teams: Vec<_> = who["humans"].as_array().unwrap().iter().map(|h| h["team"].as_u64().unwrap()).collect();
    assert!(teams.contains(&0) && teams.contains(&1), "one on each side: {who}");
    let alice = who["humans"].as_array().unwrap().iter().find(|h| h["name"] == "Alice").expect("cleaned name");
    assert_eq!(alice["campus"], json!(["ABCDE", 7]));
    assert!(who["looks"].as_array().unwrap().contains(&json!("prof2")));
    assert_eq!((football.matches(), football.players()), (1, 2));

    let mut w = Client::new(&url, json!({ "t": "watch" })).await;
    assert_eq!(w.text("welcome").await["slot"], Value::Null);
    assert_eq!(football.players(), 2, "those who watch do not count");

    // Alice runs, and both see it
    let slot = hi["slot"].as_u64().unwrap() as usize;
    let mut from = None;
    let far = loop {
        a.push(0, 127, 8).await;
        let (used, m) = a.state().await;
        assert!(used <= a.number);
        if matches!(m.phase, Phase::Play | Phase::Warmup) {
            let h = m.humans[slot];
            let at = m.players[h.player as usize].pos;
            let from = *from.get_or_insert(at);
            if used > 0 && h.input.dir.1 > 0.9 && at.1 - from.1 > 1.5 {
                break m.tick;
            }
        }
    };
    loop {
        let (_, m) = b.state().await;
        if m.tick >= far {
            assert_eq!(m.humans[slot].input.dir.1, 1.0);
            break;
        }
    }

    drop(a);
    let left = loop {
        let r = b.text("roster").await;
        if r["humans"].as_array().unwrap().len() == 1 {
            break r;
        }
    };
    assert_eq!(left["humans"][0]["name"], "Bob");
}

#[tokio::test]
async fn full_and_unknown_matches_say_so() {
    let (football, url) = server().await;
    let mut all = Vec::new();
    let mut code = Value::Null;
    for i in 0..8 {
        let mut c = Client::new(&url, json!({ "t": "play", "name": format!("J{i}") })).await;
        code = c.text("welcome").await["code"].clone();
        all.push(c);
    }
    assert_eq!((football.matches(), football.players()), (1, 8));
    let mut late = Client::new(&url, json!({ "t": "play", "name": "late", "code": code })).await;
    assert_eq!(late.text("error").await["k"], "roomfull");
    let mut lost = Client::new(&url, json!({ "t": "play", "code": "ZZZZZ" })).await;
    assert_eq!(lost.text("error").await["k"], "notfound");
    let mut other = Client::new(&url, json!({ "t": "play" })).await;
    assert_ne!(other.text("welcome").await["code"], code, "the ninth starts another match");
    // nonsense does not disturb anybody
    let mut bad = Client::new(&url, json!({ "t": "play" })).await;
    bad.text("welcome").await;
    for m in [Message::binary(vec![1, 2]), Message::text("{"), Message::binary(vec![255; 7]), Message::text("[]")] {
        bad.ws.send(m).await.unwrap();
    }
    bad.state().await;
    all[0].state().await;
}

#[tokio::test(start_paused = true)]
async fn whoever_touches_nothing_is_played_by_the_computer_then_leaves() {
    // the paused clock jumps ahead whenever everybody waits
    let (football, url) = server().await;
    let mut a = Client::new(&url, json!({ "t": "play", "name": "A" })).await;
    a.text("welcome").await;
    let mut dozed = false;
    let closed = loop {
        match a.ws.next().await {
            Some(Ok(Message::Binary(b))) => dozed |= Match::read(&b[4..]).unwrap().humans[0].away,
            Some(Ok(Message::Close(c))) => break c,
            Some(Ok(_)) => {}
            other => panic!("{other:?}"),
        }
    };
    assert!(dozed);
    assert_eq!(u16::from(closed.unwrap().code), sim::constants::CLOSE_IDLE);
    assert_eq!(football.matches(), 0);
}

#[tokio::test]
async fn the_first_one_is_announced_and_only_them() {
    let told = Arc::new(Mutex::new(vec![]));
    let news = told.clone();
    let football = Football::new(move |s| news.lock().unwrap().push(s.clone()));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/foot", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, router(football)).await });
    let mut a = Client::new(&url, json!({ "t": "play", "name": "Alice", "campus": ["ABCDE", 7] })).await;
    let code = a.text("welcome").await["code"].clone();
    let (_, m) = a.state().await;
    assert_eq!(m.phase, Phase::Warmup, "time for the others to arrive");
    assert!(m.phase_t > 25.0);
    let mut b = Client::new(&url, json!({ "t": "play", "name": "Bob" })).await;
    b.text("welcome").await;
    b.state().await;
    let told = told.lock().unwrap();
    assert_eq!(told.len(), 1);
    assert_eq!((json!(told[0].code), &*told[0].host, told[0].from.clone()), (code, "Alice", Some(("ABCDE".into(), 7))));
}

#[tokio::test]
async fn a_reserved_nickname_does_not_get_on_the_pitch() {
    let rule = Visitor::new(None, |asked| if asked == "Zoé" { Err("nametaken") } else { Ok(format!("{asked}!")) });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/foot", listener.local_addr().unwrap());
    let app = router(Football::new(|_| {})).layer(Extension(rule));
    tokio::spawn(async move { axum::serve(listener, app).await });
    let mut thief = Client::new(&url, json!({ "t": "play", "name": "Zoé" })).await;
    assert_eq!(thief.text("error").await["k"], "nametaken");
    let mut max = Client::new(&url, json!({ "t": "play", "name": "Max" })).await;
    assert_eq!(max.text("roster").await["humans"][0]["name"], "Max!");
}

#[tokio::test]
async fn a_room_kept_for_two_people_waits_for_them_and_for_nobody_else() {
    let heard = Arc::new(Mutex::new(0));
    let told = heard.clone();
    let (football, url) = serve(Football::new(move |_| *told.lock().unwrap() += 1)).await;
    let code = football.reserve().expect("a room");
    assert_eq!(football.matches(), 0, "a deployment does not wait for it");
    tokio::time::sleep(std::time::Duration::from_secs(7)).await; // longer than a room that everybody has left
    let friend = |name| json!({ "t": "play", "name": name, "code": code });
    let mut alice = Client::new(&url, friend("Alice")).await;
    assert_eq!(alice.text("welcome").await["code"], code);
    assert_eq!(*heard.lock().unwrap(), 0, "nobody is invited to take the place of the other one");
    let mut passer = Client::new(&url, json!({ "t": "play", "name": "Carl" })).await;
    assert_ne!(passer.text("welcome").await["code"], code, "whoever passes by gets a room of their own");
    assert_eq!(*heard.lock().unwrap(), 1);
    let mut bob = Client::new(&url, friend("Bob")).await;
    bob.text("welcome").await;
    let who = bob.text("roster").await["humans"].clone();
    let teams: Vec<_> = who.as_array().unwrap().iter().map(|h| h["team"].as_u64().unwrap()).collect();
    assert!(teams.len() == 2 && teams[0] != teams[1], "one against the other: {who}");
    assert_eq!(*heard.lock().unwrap(), 2, "once both are there, the others may come");
}
