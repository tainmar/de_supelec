//! The football matches seen from the rest of the game. The match itself is tested in crates/football and crates/football-server.
mod common;
use common::Ear;
use serde_json::{Value, json};
use server::hub::Hub;
use server::results::Diary;
use std::path::Path;

#[test]
fn a_football_match_is_announced_to_everybody_but_its_host() {
    let hub = Hub::new(Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/../..")), Diary::default()).unwrap();
    let enter = |hello: Value| {
        let ear = Ear::default();
        (hub.enter(&hello, None, Box::new(ear.clone())).ok().unwrap(), ear)
    };
    let (seat, host) = enter(json!({ "t": "campus", "name": "Host" }));
    let (_, walker) = enter(json!({ "t": "campus", "name": "Walker" }));
    let (_, fighter) = enter(json!({ "t": "create", "name": "Fighter", "private": true }));
    let campus = seat.room.lock().unwrap().code.clone();
    hub.announce_football("ABCDE", "Host", Some(&(campus, seat.id)));
    let news = [json!({ "t": "newfoot", "code": "ABCDE", "n": "Host" })];
    assert_eq!(walker.of_type("newfoot"), news);
    assert_eq!(fighter.of_type("newfoot"), news, "in a match of Counter-Strike too");
    assert!(host.of_type("newfoot").is_empty());

    // a deployment waits for football as for the other matches
    assert_eq!(hub.health(2)["matches"], 3);
}
