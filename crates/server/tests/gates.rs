//! The gates between the campuses.
mod common;
use common::{Drive, Ear, RENNES, room, seeded_room};
use serde_json::json;
use server::hub::{Hub, Seat};
use server::people::Job;
use server::results::Diary;
use server::room::Room;
use sim::campus::{GATES, PLACES};
use sim::math::hypot;
use std::collections::HashMap;
use std::path::Path;

fn enter(hub: &Hub, map: Option<&str>) -> Seat {
    let hello = json!({ "t": "campus", "name": "Alice", "at": "gate", "map": map });
    hub.enter(&hello, None, Box::new(Ear::default())).ok().unwrap()
}
fn code_of(seat: &Seat) -> String {
    seat.room.lock().unwrap().code.clone()
}
fn map_of(seat: &Seat) -> &'static str {
    seat.room.lock().unwrap().map_id
}

#[test]
fn each_campus_has_its_visitors_and_a_match_is_not_one() {
    let hub = Hub::new(Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/../..")), Diary::default()).unwrap();
    let (gif, rennes) = (enter(&hub, None), enter(&hub, Some("rennes")));
    assert_eq!((map_of(&gif), map_of(&rennes)), ("campus", "rennes"));
    assert_eq!(code_of(&rennes), code_of(&enter(&hub, Some("rennes"))));
    assert_eq!(code_of(&gif), code_of(&enter(&hub, Some("campus"))));
    for other in ["ecole", "nowhere"] {
        assert_eq!(map_of(&enter(&hub, Some(other))), "campus");
    }
}

#[test]
fn a_whole_group_comes_out_of_a_gate_on_free_ground() {
    for gate in GATES.iter() {
        let mut r = room(gate.map);
        let mut stood: Vec<[f64; 3]> = vec![];
        for n in 0..9 {
            let from = format!("gate:{}", gate.to);
            let id = r.add_visitor(Box::new(Ear::default()), Some("Alice"), Some(&from), None).unwrap();
            let [x, y, z] = r.players[&id].sim.origin;
            assert!(hypot(&[x - gate.at[0], y - gate.at[1]]) < 200.0, "{}: visitor {n} at {x} {y}", gate.map);
            assert!(stood.iter().all(|o| hypot(&[o[0] - x, o[1] - y]) > 33.0), "{}: visitor {n} in another", gate.map);
            let down = r.world.player_trace([x, y, z], [x, y, z - 40.0], 0, &[]);
            assert!(
                !down.startsolid && down.fraction < 1.0 && (down.endpos[2] - 36.0 - gate.at[2]).abs() < 19.0,
                "{}: visitor {n}, {:?}",
                gate.map,
                down.endpos
            );
            stood.push([x, y, z]);
        }
        // and from there one can go through it again
        let first = gate.arrivals().next().unwrap();
        assert!(hypot(&[first[0] - gate.at[0], first[1] - gate.at[1]]) < 90.0);
    }
}

/// A whole day, seen by somebody who stands at the gate.
// A whole day beside the students of a campus, one of whom is spoken to every five seconds: what was heard, and when.
fn a_day(map: &str, seed: u64, mut each_second: impl FnMut(usize, &Room)) -> Vec<(usize, String)> {
    let mut r = seeded_room(map, seed);
    let ear = Ear::default();
    let id = r.add_visitor(Box::new(ear.clone()), Some("Alice"), (map == "rennes").then_some("gate"), None).unwrap();
    let mut heard = vec![];
    for s in 0..1350 {
        r.steps(64);
        each_second(s, &r);
        for e in ear.events("ev", "say") {
            let then = e["then"].as_array().cloned().unwrap_or_default();
            heard.extend(std::iter::once(&e["s"]).chain(&then).map(|l| (s, l.as_str().unwrap().to_owned())));
        }
        ear.forget();
        let all = &r.campus.as_ref().unwrap().people.all;
        let who = all
            .iter()
            .find(|p| p.job == Job::Student && !p.walking() && s % 5 == 0 && s / 5 % 9 == p.id % 9)
            .map(|p| (p.id, p.x, p.y, p.z));
        if let Some((n, x, y, z)) = who {
            r.put(id, [x + 30.0, y, z + 36.0]);
            r.talk(id, n as i32);
        }
    }
    heard
}

// The shortest time between twice the same line, and that line.
fn soonest_again(heard: &[(usize, String)]) -> (usize, &str) {
    let again = |i: usize| heard[..i].iter().rev().find(|h| h.1 == heard[i].1).map(|h| (heard[i].0 - h.0, heard[i].1.as_str()));
    (0..heard.len()).filter_map(again).min().unwrap_or((usize::MAX, ""))
}

// Days on which two students with nothing new to say used to repeat what another had just said.
#[test]
fn no_line_is_said_again_within_twenty_seconds_on_either_campus() {
    for (map, seed) in [("campus", 20), ("campus", 22), ("rennes", 2), ("rennes", 62), ("rennes", 138)] {
        let heard = a_day(map, seed, |_, _| {});
        let (after, line) = soonest_again(&heard);
        assert!(heard.len() > 20 && after >= 20, "{map}, seed {seed}: again after {after} s: {line}");
    }
}

#[test]
fn rennes_has_its_people_who_keep_to_its_hours_and_say_nothing_of_gif() {
    let (mut walked, mut class, mut inside) = (0, 0, 0);
    // for how long each has stood in the doorway beside classroom 221, and the longest of all
    let (mut there, mut longest, mut air) = (HashMap::new(), 0, None);
    let heard = a_day("rennes", 1, |s, r| {
        let air = *air.get_or_insert_with(|| r.world.point_contents(r.players.values().next().unwrap().sim.origin));
        let all = &r.campus.as_ref().unwrap().people.all;
        assert!(all.len() >= 12);
        walked += all.iter().filter(|p| p.walking()).count();
        for p in all.iter().filter(|p| !p.sits()) {
            assert!(p.x < -20000.0 && p.z > -20.0, "{s}: {} at {} {} {}", p.name, p.x, p.y, p.z);
            inside += usize::from(r.world.point_contents([p.x, p.y, p.z + 36.0]) != air);
            let stands = !p.walking() && p.z > 150.0 && hypot(&[p.x + 28917.0, p.y + 434.0]) < 45.0;
            let seconds = there.entry(p.id).or_insert(0);
            *seconds = if stands { *seconds + 1 } else { 0 };
            longest = longest.max(*seconds);
        }
        let seated = |name: &str| all.iter().filter(|p| p.sits() && RENNES.paths.places[p.place].name == name).count();
        class = class.max(seated("Amphi"));
        assert_eq!(seated("Jardin") + seated("Parvis"), 0, "{s}: there is no seat there");
    });
    assert!(longest < 15, "somebody stood in the doorway beside 221 for {longest} s");
    assert!(walked > 1350, "{walked}");
    assert!(class >= 6, "{class} seated in the lecture theatre");
    assert!(inside == 0, "{inside} times in a wall");
    assert!(heard.len() > 20, "{heard:?}");
    let l = &RENNES.lines;
    let hours: Vec<_> = l.hours.values().flatten().cloned().collect();
    assert!(l.student.len() >= 11 && l.chatter.len() >= 5);
    assert!(heard.iter().any(|(_, line)| hours.iter().any(|s| s.contains(line))), "nothing about the hour: {heard:?}");
    let own = [&l.student, &l.chatter, &l.teacher, &hours];
    for (_, line) in &heard {
        let known = own.iter().any(|stories| stories.iter().flatten().any(|s| s == line))
            || [&l.bump, &l.flee, &l.again].iter().any(|s| s.contains(line));
        assert!(known, "{line}");
        let gif = PLACES.iter().find(|p| line.contains(p.name));
        assert!(gif.is_none() && !line.contains("RU"), "{line}");
    }
}
