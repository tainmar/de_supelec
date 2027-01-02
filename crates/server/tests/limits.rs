//! What one visitor can take from the others: nothing.
mod common;
use common::{Drive, Ear, join, room};
use serde_json::{Value, json};
use server::hub::{Hub, Seat, lock};
use server::results::Diary;
use std::path::Path;

fn hub() -> Hub {
    Hub::new(Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/../..")), Diary::new().0).unwrap()
}
fn enter(hub: &Hub, hello: Value) -> Result<Seat, &'static str> {
    hub.enter(&hello, None, Box::new(Ear::default()))
}
fn leave(seat: Seat) {
    lock(&seat.room).remove_player(seat.id, "leave");
}

#[test]
fn games_never_take_the_place_of_the_campus() {
    let hub = hub();
    let mut seats = vec![];
    while let Ok(seat) = enter(&hub, json!({ "t": "create", "name": "Alice", "private": true })) {
        seats.push(seat);
        assert!(seats.len() < 10_000, "no limit");
    }
    assert!(seats.len() >= 300, "{}", seats.len());
    let visitor = enter(&hub, json!({ "t": "campus", "name": "Bob" }));
    assert!(visitor.is_ok(), "the campus stays open");
    // nor through a private campus, which counts as a game
    assert_eq!(enter(&hub, json!({ "t": "create", "name": "Alice", "map": "campus", "private": true })).err(), Some("full"));
}

#[test]
fn a_game_left_empty_gives_its_place_to_a_new_one_starting_with_the_oldest() {
    let hub = hub();
    let mut codes = vec![];
    for i in 0..1000 {
        let seat = enter(&hub, json!({ "t": "create", "name": "Alice" }));
        let Ok(seat) = seat else { panic!("full after {i} games, all empty") };
        codes.push(lock(&seat.room).code.clone());
        leave(seat);
    }
    assert!(hub.health(0)["rooms"].as_u64().unwrap() <= 300);
    assert_eq!(hub.map_of(&codes[0]), None);
    assert!(hub.map_of(&codes[999]).is_some() && hub.map_of(&codes[990]).is_some(), "the last ones still wait for their player");
}

#[test]
fn a_ping_brings_back_its_time_and_nothing_else() {
    let mut room = room("campus");
    let (id, ear) = join(&mut room, "Alice");
    room.say(id, json!({ "t": "ping", "c": 12.5 }));
    assert_eq!(ear.of_type("pong").pop().unwrap()["c"], 12.5);
    for c in [json!("x".repeat(30_000)), json!([[1, 2], [3]]), json!({ "a": 1 })] {
        room.say(id, json!({ "t": "ping", "c": c }));
        assert_eq!(ear.of_type("pong").pop().unwrap().get("c"), None);
    }
}

#[test]
fn exams_are_handed_out_at_the_speed_of_somebody_who_reads() {
    let mut room = room("campus");
    let (id, ear) = join(&mut room, "Alice");
    room.put(id, [-700.0, -1700.0, 274.0]); // Amphi Ferrié
    let ask = |room: &mut server::room::Room, n: usize| {
        ear.forget();
        for _ in 0..n {
            room.say(id, json!({ "t": "exam", "s": "maths" }));
        }
        ear.of_type("exam").len()
    };
    let first = ask(&mut room, 500);
    assert!((5..=30).contains(&first), "{first}");
    room.seconds(10.0);
    assert!((1..=10).contains(&ask(&mut room, 500)), "some more later");
}

#[test]
fn a_match_is_what_was_chosen_in_the_menu_and_nothing_else() {
    let hub = hub();
    let open = |chosen: Value| {
        let mut hello = json!({ "t": "create", "name": "Alice", "private": true });
        hello.as_object_mut().unwrap().extend(chosen.as_object().unwrap().clone());
        let seat = enter(&hub, hello).unwrap();
        let mut room = lock(&seat.room);
        room.say(seat.id, json!({ "t": "team", "team": "CT" }));
        (room.win_rounds, room.players.len())
    };
    assert_eq!(open(json!({})), (16, 1), "as in CS 1.6");
    assert_eq!(open(json!({ "rounds": 5, "bots": "easy" })), (5, 10));
    for nonsense in
        [json!({ "rounds": 1, "bots": "none" }), json!({ "rounds": 0, "bots": 3 }), json!({ "rounds": "5", "bots": "Easy" })]
    {
        assert_eq!(open(nonsense), (16, 1));
    }
}
