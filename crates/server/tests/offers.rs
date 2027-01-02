//! Who is on the campus, and the games they propose to one another.
mod common;
use common::{Drive, Ear, join, room};
use serde_json::{Value, json};
use server::hub::{Hub, Seat, lock};
use server::offers::{ANSWER, PATIENCE, SETTLED};
use server::results::Diary;
use server::room::Room;
use std::path::Path;

fn campus() -> (Room, (u32, Ear), (u32, Ear)) {
    let mut room = room("campus");
    let (a, b) = (join(&mut room, "Alice"), join(&mut room, "Bob"));
    (room, a, b)
}
fn told(room: &mut Room, ear: &Ear, e: &str) -> Vec<Value> {
    room.steps(4);
    let events = ear.events("pev", e);
    ear.forget();
    events
}
/// What the one who proposes learns of it.
fn became(room: &mut Room, ear: &Ear) -> Vec<String> {
    told(room, ear, "offered").iter().map(|e| e["k"].as_str().unwrap().to_owned()).collect()
}

#[test]
fn a_game_is_proposed_to_one_person_who_says_yes() {
    let (mut room, (a, alice), (b, bob)) = campus();
    let (_, carl) = join(&mut room, "Carl");
    room.say(a, json!({ "t": "offer", "p": b, "g": "relais" }));
    room.steps(4);
    assert!(carl.events("pev", "offer").is_empty(), "nobody else hears of it");
    let offer = told(&mut room, &bob, "offer").pop().expect("an offer");
    assert_eq!((&offer["p"], &offer["n"], &offer["g"]), (&json!(a), &json!("Alice"), &json!("relais")));
    assert_eq!(became(&mut room, &alice), ["sent"]);
    room.say(b, json!({ "t": "answer", "p": a, "yes": true }));
    let agreed = room.agreed.pop().expect("they agree");
    assert_eq!((agreed.from, agreed.to, agreed.game.as_str()), (a, b, "relais"));
    room.say(b, json!({ "t": "answer", "p": a, "yes": true }));
    assert!(room.agreed.is_empty(), "once");

    room.tell_where(&agreed, Some("ABCDE"));
    for (ear, other) in [(&alice, "Bob"), (&bob, "Alice")] {
        let place = told(&mut room, ear, "match").pop().expect("where to go");
        assert_eq!((&place["g"], &place["code"], &place["n"]), (&json!("relais"), &json!("ABCDE"), &json!(other)));
    }
    room.say(a, json!({ "t": "offer", "p": b, "g": "relais" }));
    assert_eq!(became(&mut room, &alice), ["busy"], "a room is opened each time: not in a loop");
    room.seconds(SETTLED / 1000.0);
    room.say(a, json!({ "t": "offer", "p": b, "g": "relais" }));
    assert_eq!(became(&mut room, &alice), ["sent"], "whoever said yes may be asked again soon");
}

#[test]
fn nobody_is_pestered() {
    let (mut room, (a, alice), (b, bob)) = campus();
    room.say(a, json!({ "t": "offer", "p": b, "g": "cs" }));
    room.say(a, json!({ "t": "offer", "p": b, "g": "cs" }));
    assert_eq!(told(&mut room, &bob, "offer").len(), 1, "one at a time");
    room.say(b, json!({ "t": "answer", "p": a }));
    assert!(room.agreed.is_empty());
    assert_eq!(became(&mut room, &alice), ["sent", "no"]);
    room.say(a, json!({ "t": "offer", "p": b, "g": "football" }));
    assert_eq!(became(&mut room, &alice), ["soon"]);
    assert!(told(&mut room, &bob, "offer").is_empty());
    room.seconds(PATIENCE / 1000.0);
    room.say(a, json!({ "t": "offer", "p": b, "g": "football" }));
    assert_eq!(became(&mut room, &alice), ["sent"]);
}

#[test]
fn an_offer_ends_by_itself_or_with_either_of_them() {
    let (mut room, (a, alice), (b, bob)) = campus();
    room.say(a, json!({ "t": "offer", "p": b, "g": "cs" }));
    room.seconds(ANSWER / 1000.0 + 1.0);
    assert_eq!(became(&mut room, &alice), ["sent", "late"]);
    assert_eq!(told(&mut room, &bob, "unoffer").len(), 1);
    room.say(b, json!({ "t": "answer", "p": a, "yes": true }));
    assert!(room.agreed.is_empty(), "too late");

    room.say(b, json!({ "t": "offer", "p": a, "g": "cs" }));
    room.say(b, json!({ "t": "doing", "g": "tennis" }));
    assert_eq!(told(&mut room, &alice, "unoffer").len(), 1, "Bob plays something else meanwhile");
    assert_eq!(became(&mut room, &bob), ["sent", "over"], "and waits for no answer");

    let (c, carl) = join(&mut room, "Carl");
    room.say(a, json!({ "t": "offer", "p": c, "g": "cs" }));
    room.remove_player(a, "leave");
    assert_eq!(told(&mut room, &carl, "unoffer").len(), 1);
    room.say(c, json!({ "t": "answer", "p": a, "yes": true }));
    assert!(room.agreed.is_empty());
    bob.forget();
    room.say(b, json!({ "t": "doing" }));
    room.say(b, json!({ "t": "offer", "p": c, "g": "cs" }));
    room.remove_player(c, "leave");
    assert_eq!(became(&mut room, &bob), ["sent", "gone"]);
}

#[test]
fn whoever_is_taken_or_absent_is_not_asked_and_the_list_says_so() {
    let (mut room, (a, alice), (b, bob)) = campus();
    room.say(b, json!({ "t": "doing", "g": "football" }));
    room.steps(4);
    let list = alice.of_type("r").pop().unwrap()["l"].clone();
    let row = |id: u32| list.as_array().unwrap().iter().find(|r| r[0] == id).unwrap().clone();
    assert_eq!((&row(b)[10], row(a).get(10)), (&json!("football"), None));
    room.say(a, json!({ "t": "offer", "p": b, "g": "cs" }));
    room.say(b, json!({ "t": "doing" }));
    room.p(b).away = true;
    room.say(a, json!({ "t": "offer", "p": b, "g": "cs" }));
    assert_eq!(became(&mut room, &alice), ["busy", "away"]);
    room.p(b).away = false;
    for nonsense in [
        json!({ "t": "offer", "p": a, "g": "cs" }),
        json!({ "t": "offer", "p": -1, "g": "cs" }),
        json!({ "t": "offer", "p": b, "g": "<b>" }),
        json!({ "t": "offer", "p": b, "g": "a".repeat(13) }),
        json!({ "t": "offer", "p": b }),
        json!({ "t": "answer" }),
        json!({ "t": "answer", "p": b, "yes": true }),
    ] {
        room.say(a, nonsense);
    }
    assert!(told(&mut room, &bob, "offer").is_empty() && became(&mut room, &alice).is_empty() && room.agreed.is_empty());

    room.say(a, json!({ "t": "offer", "p": 99, "g": "cs" }));
    assert_eq!(became(&mut room, &alice), ["gone"], "they left a moment before: the page must not wait for them");

    let (c, carl) = join(&mut room, "Carl");
    room.say(a, json!({ "t": "offer", "p": b, "g": "cs" }));
    room.say(c, json!({ "t": "offer", "p": b, "g": "cs" }));
    assert_eq!(became(&mut room, &carl), ["busy"], "one offer at a time for them too");
}

#[test]
fn two_who_ask_each_other_at_the_same_moment_understand_one_another() {
    let (mut room, (a, alice), (b, _)) = campus();
    room.say(b, json!({ "t": "offer", "p": a, "g": "cs" }));
    room.say(a, json!({ "t": "offer", "p": b, "g": "relais" }));
    assert_eq!(became(&mut room, &alice), ["crossed"], "not the same game: one answers first");
    room.say(a, json!({ "t": "offer", "p": b, "g": "cs" }));
    let agreed = room.agreed.pop().expect("the same game is a yes");
    assert_eq!((agreed.from, agreed.to), (b, a));
}

#[test]
fn the_hub_opens_what_they_agreed_on() {
    let hub = Hub::new(Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/../..")), Diary::new().0).unwrap();
    hub.reserve_with(|game| (game == "relais").then(|| "ABCDE".to_owned()));
    let enter = |hello: Value| {
        let ear = Ear::default();
        (hub.enter(&hello, None, Box::new(ear.clone())).ok().unwrap(), ear)
    };
    let (a, alice) = enter(json!({ "t": "campus", "name": "Alice" }));
    let (b, bob) = enter(json!({ "t": "campus", "name": "Bob" }));
    let (_, carl) = enter(json!({ "t": "campus", "name": "Carl" }));
    let play = |from: &Seat, to: &Seat, game: &str| {
        let agreed = {
            let mut room = lock(&from.room);
            room.on_message(from.id, &json!({ "t": "offer", "p": to.id, "g": game }));
            room.on_message(to.id, &json!({ "t": "answer", "p": from.id, "yes": true }));
            room.agreed.pop().unwrap()
        };
        hub.bring_together(&from.room, &agreed);
        lock(&from.room).steps(4);
    };
    play(&a, &b, "relais");
    assert_eq!(bob.events("pev", "match").pop().unwrap()["code"], "ABCDE");

    lock(&a.room).seconds(SETTLED / 1000.0);
    play(&b, &a, "cs");
    let [code, same] = [&alice, &bob].map(|ear| ear.events("pev", "match").pop().unwrap()["code"].as_str().unwrap().to_owned());
    assert_eq!(code, same);
    assert_eq!(hub.map_of(&code), Some(sim::maps::MAPS[0].id));
    let (joined, _) = enter(json!({ "t": "join", "code": code, "name": "Alice" }));
    lock(&joined.room).on_message(joined.id, &json!({ "t": "team", "team": "CT" }));
    assert_eq!(lock(&joined.room).players.len(), 1, "nobody of the computer comes between the two");
    let news = carl.of_type("newgame").pop().expect("the others may join them");
    assert_eq!((&news["code"], &news["n"]), (&json!(code), &json!("Bob")));
    assert!(alice.of_type("newgame").is_empty() && bob.of_type("newgame").is_empty(), "they know already");

    lock(&a.room).seconds(SETTLED / 1000.0);
    play(&a, &b, "flechettes");
    assert_eq!(alice.events("pev", "offered").pop().unwrap()["k"], "full", "nobody knows how to open it");
}
