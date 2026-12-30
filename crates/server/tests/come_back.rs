//! A connection that breaks does not end the visit: the same player goes on with another one.
mod common;
use common::{Drive, Ear, Press, join, room};
use serde_json::{Value, json};
use server::hub::{Hub, Seat, lock};
use server::results::Diary;
use server::room::{Phase, Room};
use sim::constants::*;
use std::path::Path;

fn key(ear: &Ear) -> String {
    ear.of_type("welcome").pop().unwrap()["key"].as_str().unwrap().to_owned()
}
fn come_back(room: &mut Room, key: &str) -> Option<(u32, Ear)> {
    let ear = Ear::default();
    Some((room.come_back(key, &mut Some(Box::new(ear.clone())))?, ear))
}
fn welcomed(room: &mut Room, name: &str) -> (u32, Ear, String) {
    let (id, ear) = join(room, name);
    let key = room.welcome(id)["key"].as_str().unwrap().to_owned();
    (id, ear, key)
}

#[test]
fn on_the_campus_one_finds_oneself_where_one_was() {
    let mut room = room("campus");
    let (alice, _ear, key) = welcomed(&mut room, "Alice");
    let (_, bob) = join(&mut room, "Bob");
    room.put(alice, [-700.0, -600.0, 273.0]);
    room.steps(10);
    let at = room.p(alice).sim.origin;
    room.part(alice, 0, false, None);
    bob.forget();
    room.seconds(50.0);
    assert!(room.p(alice).away, "the others see that nobody is there");
    assert_eq!(bob.events("ev", "info").len(), 0, "nobody is told that they left");

    let (again, ear) = come_back(&mut room, &key).unwrap();
    assert_eq!(again, alice);
    room.steps(2);
    assert_eq!(room.p(alice).sim.origin, at);
    assert!(!room.p(alice).away);
    assert_eq!(room.players.len(), 2);
    let snapshot = &ear.of_type("s")[0];
    assert!(snapshot["ws"].is_object() && snapshot["np"].is_array(), "all that a new page needs");
    assert_eq!(ear.of_type("r").len(), 1);
    // a minute later, they are still there
    room.seconds(rules::COME_BACK + 5.0);
    assert!(room.players.contains_key(&alice));
}

#[test]
fn after_a_minute_the_place_is_free() {
    let mut room = room("campus");
    let (alice, _ear, key) = welcomed(&mut room, "Alice");
    let (_, bob) = join(&mut room, "Bob");
    room.part(alice, 0, false, None);
    room.seconds(rules::COME_BACK - 1.0);
    assert!(room.players.contains_key(&alice));
    room.seconds(2.0);
    assert!(!room.players.contains_key(&alice));
    assert!(bob.events("ev", "info").iter().any(|e| e["k"] == "leave" && e["n"] == "Alice"));
    assert!(come_back(&mut room, &key).is_none());
}

#[test]
fn whoever_says_goodbye_is_gone_at_once() {
    let mut room = room("campus");
    let (alice, _ear, key) = welcomed(&mut room, "Alice");
    room.part(alice, 0, true, None);
    assert!(room.players.is_empty());
    assert!(come_back(&mut room, &key).is_none());
}

#[test]
fn the_old_connection_has_no_say_any_more() {
    let mut room = room("campus");
    let (alice, old, key) = welcomed(&mut room, "Alice");
    // the network went silent: the server does not know yet that the first connection is dead
    come_back(&mut room, &key).unwrap();
    assert_eq!(*old.closed.lock().unwrap(), Some(CLOSE_AGAIN));
    assert!(!room.is_theirs(alice, 0) && room.is_theirs(alice, 1));
    for goodbye in [false, true] {
        room.part(alice, 0, goodbye, None);
        assert!(room.players.contains_key(&alice) && !room.p(alice).away);
    }
}

#[test]
fn a_dropped_phone_does_not_end_a_match_of_two() {
    let mut room = room("ecole");
    let (a, _ea, key) = welcomed(&mut room, "Alice");
    let (b, _eb) = join(&mut room, "Bob");
    room.set_team(a, Some("T"));
    room.set_team(b, Some("CT"));
    room.seconds(20.0);
    assert_eq!(room.phase, Phase::Live);
    room.score = [0, 3, 5];
    room.p(a).money = 4321;
    room.p(a).kills = 7;
    let round = room.round;
    room.part(a, 0, false, None);
    room.seconds(10.0);
    let (again, _) = come_back(&mut room, &key).unwrap();
    room.seconds(1.0);
    assert_eq!((again, room.p(a).team, room.p(a).money, room.p(a).kills), (a, T, 4321, 7));
    assert_eq!((room.score, room.round, room.phase), ([0, 3, 5], round, Phase::Live));
}

#[test]
fn coming_back_does_not_change_the_credit_of_commands() {
    let mut room = room("campus");
    let (alice, _ear, key) = welcomed(&mut room, "Alice");
    room.p(alice).credit = 3;
    come_back(&mut room, &key).unwrap();
    assert_eq!(room.p(alice).credit, 3);
    // as for everybody, it comes back with time
    room.steps(10);
    assert_eq!(room.p(alice).credit, 13);
}

#[test]
fn a_command_that_comes_too_late_to_count_is_known_to_have_arrived() {
    let mut room = room("campus");
    let (alice, ear) = join(&mut room, "Alice");
    let from = room.p(alice).last_seq;
    // ten seconds of commands at once, as after a network that held everything back
    for n in 0..10 {
        let list: Vec<Value> = (1..=64).map(|i| json!([from + n * 64 + i, 0, 0, 0, 0, 0])).collect();
        room.commands(alice, &json!(list));
    }
    ear.forget();
    room.steps(4);
    assert_eq!(ear.of_type("s").pop().unwrap()["ack"].as_i64(), Some(i64::from(from) + 640));
    assert!(room.p(alice).credit < 10, "and they do not count for more than real time allows");
}

#[test]
fn a_grade_given_during_a_cut_is_told_again() {
    let mut room = room("campus");
    let (alice, ear, key) = welcomed(&mut room, "Alice");
    room.put(alice, [-700.0, -1700.0, 274.0]); // Amphi Ferrié
    room.say(alice, json!({ "t": "exam", "s": "maths" }));
    room.say(alice, json!({ "t": "answers", "a": [0, 0, 0, 0] }));
    let grade = ear.of_type("grade").pop().unwrap();
    room.part(alice, 0, false, None);
    room.seconds(5.0);
    assert_eq!(come_back(&mut room, &key).unwrap().1.of_type("grade"), [grade]);
    // it is old news a minute later
    room.seconds(rules::COME_BACK);
    assert!(come_back(&mut room, &key).unwrap().1.of_type("grade").is_empty());
}

#[test]
fn time_goes_at_the_same_speed_for_whoever_is_cut_off() {
    let mut room = room("campus");
    let (alice, _ear, key) = welcomed(&mut room, "Alice");
    room.p(alice).credit = 0;
    room.part(alice, 0, false, None);
    room.steps(100);
    // a hundred steps have been played in their place: none is left to play again
    assert_eq!(room.p(alice).credit, 0);
    come_back(&mut room, &key).unwrap();
    room.steps(10);
    assert_eq!(room.p(alice).credit, 10);
}

#[test]
fn whoever_is_cut_off_in_the_air_falls_and_stops() {
    let mut room = room("campus");
    let (alice, _ear, key) = welcomed(&mut room, "Alice");
    room.put(alice, [-700.0, -600.0, 273.0]);
    for _ in 0..30 {
        room.cmd(alice, Press { buttons: btn::FORWARD | btn::SPRINT, ..Press::default() });
        room.steps(1);
    }
    room.cmd(alice, Press { buttons: btn::FORWARD | btn::SPRINT | btn::JUMP, ..Press::default() });
    room.steps(1);
    assert!(room.p(alice).sim.in_air());
    room.part(alice, 0, false, None);
    room.seconds(3.0);
    let p = room.p(alice);
    assert!(!p.sim.in_air() && p.sim.velocity == [0.0; 3], "{:?}", p.sim.velocity);
    // and their next key counts
    come_back(&mut room, &key).unwrap();
    let from = room.p(alice).sim.origin;
    room.cmd(alice, Press { buttons: btn::FORWARD, yaw: 180.0, ..Press::default() });
    room.steps(1);
    assert_ne!(room.p(alice).sim.origin, from);
}

// ---------------------------------------------------------------- through the front door

fn hub() -> Hub {
    Hub::new(Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/../..")), Diary::default()).unwrap()
}
fn enter(hub: &Hub, hello: Value) -> Result<(Seat, Ear), &'static str> {
    let ear = Ear::default();
    Ok((hub.enter(&hello, None, Box::new(ear.clone()))?, ear))
}

#[test]
fn nobody_comes_back_in_the_place_of_somebody_else() {
    let hub = hub();
    let (seat, ear) = enter(&hub, json!({ "t": "campus", "name": "Alice" })).unwrap();
    let (_, bob) = enter(&hub, json!({ "t": "campus", "name": "Bob" })).unwrap();
    let alice = key(&ear);
    assert!(alice.len() == 32 && alice != key(&bob));
    lock(&seat.room).steps(200);
    let told = bob.messages().iter().map(Value::to_string).collect::<String>();
    assert!(told.contains("Alice") && !told.contains(&alice), "the others never see it");
    let code = lock(&seat.room).code.clone();
    for wrong in [json!(null), json!(""), json!("0".repeat(32)), json!(1), json!(alice[..31])] {
        let hello = json!({ "t": "back", "key": wrong, "code": code, "name": "Alice", "id": seat.id });
        assert_eq!(enter(&hub, hello).err(), Some("gone"));
    }
    let (again, ear) = enter(&hub, json!({ "t": "back", "key": alice })).unwrap();
    assert_eq!((again.id, again.visit), (seat.id, 1));
    let welcome = ear.of_type("welcome").pop().unwrap();
    assert_eq!((&welcome["name"], &welcome["back"], &welcome["id"]), (&json!("Alice"), &json!(1), &json!(seat.id)));
}

#[test]
fn one_never_meets_the_body_one_left_behind() {
    let hub = hub();
    let (seat, ear) = enter(&hub, json!({ "t": "campus", "name": "Alice" })).unwrap();
    let was = key(&ear);
    // the same browser in two windows: both stay
    let (_, second) = enter(&hub, json!({ "t": "campus", "name": "Alice", "was": was })).unwrap();
    assert_eq!(lock(&seat.room).players.len(), 2);
    assert_ne!(key(&second), was);
    lock(&seat.room).part(seat.id, seat.visit, false, None);
    enter(&hub, json!({ "t": "campus", "name": "Alice", "was": was })).unwrap();
    let room = lock(&seat.room);
    assert!(room.players.len() == 2 && !room.players.contains_key(&seat.id));
}
