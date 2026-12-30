//! The world of the tests of tools/check: its time only goes on when asked, and it is the same each time.
mod common;
use common::Ear;
use serde_json::{Value, json};
use server::hub::{Hub, Seat};
use server::results::Diary;
use std::path::Path;

const ROOT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");

fn visit(hub: &Hub) -> Seat {
    hub.enter(&json!({ "t": "campus", "name": "Alice" }), None, Box::new(Ear::default())).ok().unwrap()
}
fn after(hub: &Hub, seat: &Seat, ticks: u32) -> Value {
    hub.test(Some(seat), &json!({ "t": "test", "ticks": ticks })).unwrap()["state"].clone()
}

#[test]
fn the_same_seed_gives_the_same_campus() {
    let minute = |seed| {
        let hub = Hub::by_hand(Path::new(ROOT), seed, Diary::default()).unwrap();
        let seat = visit(&hub);
        after(&hub, &seat, 64 * 60)
    };
    let (once, again, other) = (minute(1), minute(1), minute(2));
    assert_eq!(once["tick"], 64 * 60);
    assert!(once["people"].as_array().unwrap().len() > 40);
    assert_eq!(once, again);
    assert_ne!(once["people"], other["people"]);
}

#[test]
fn one_is_set_down_where_asked_and_nothing_moves_in_between() {
    let hub = Hub::by_hand(Path::new(ROOT), 1, Diary::default()).unwrap();
    let seat = visit(&hub);
    let to = json!({ "t": "test", "to": [-700, -600, 237] });
    let state = hub.test(Some(&seat), &to).unwrap()["state"].clone();
    assert_eq!(state["me"]["at"], json!([-700, -600, 273]));
    assert_eq!(after(&hub, &seat, 0), state);
}

#[test]
fn the_real_game_has_none_of_it() {
    let hub = Hub::new(Path::new(ROOT), Diary::default()).unwrap();
    let seat = visit(&hub);
    assert_eq!(hub.test(Some(&seat), &json!({ "t": "test", "to": [0, 0, 0], "ticks": 64 })), None);
    assert_eq!(seat.room.lock().unwrap().tick, 0);
}
