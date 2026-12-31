//! The gates between the campuses of Gif and Rennes.
mod common;
use common::{Drive, Ear, room};
use serde_json::json;
use server::hub::{Hub, Seat};
use server::people::{Job, LINES, RENNES};
use server::results::Diary;
use sim::campus::{GATES, PLACES};
use sim::math::hypot;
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
    for gate in &GATES {
        let mut r = room(gate.map);
        let mut stood: Vec<[f64; 3]> = vec![];
        for n in 0..9 {
            let id = r.add_visitor(Box::new(Ear::default()), Some("Alice"), Some("gate"), None).unwrap();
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
#[test]
fn rennes_has_its_people_who_keep_to_its_hours_and_say_nothing_of_gif() {
    let mut r = room("rennes");
    let ear = Ear::default();
    let id = r.add_visitor(Box::new(ear.clone()), Some("Alice"), Some("gate"), None).unwrap();
    let town = &*RENNES;
    let air = r.world.point_contents(r.players[&id].sim.origin);
    let (mut walked, mut class, mut inside) = (0, 0, 0);
    for s in 0..1350 {
        r.steps(64);
        let all = &r.campus.as_ref().unwrap().people.all;
        assert!(all.len() >= 12);
        walked += all.iter().filter(|p| p.walking()).count();
        for p in all.iter().filter(|p| !p.sits()) {
            assert!(p.x < -20000.0 && p.z > -20.0, "{s}: {} at {} {} {}", p.name, p.x, p.y, p.z);
            inside += usize::from(r.world.point_contents([p.x, p.y, p.z + 36.0]) != air);
        }
        let seated = |name: &str| all.iter().filter(|p| p.sits() && town.paths.places[p.place].name == name).count();
        class = class.max(seated("Amphi"));
        assert_eq!(seated("Jardin") + seated("Parvis"), 0, "{s}: there is no seat there");
        // somebody to talk to, one after the other
        let who = all.iter().find(|p| p.job == Job::Student && !p.walking() && s % 40 == p.id % 40).map(|p| (p.id, p.x, p.y, p.z));
        if let Some((n, x, y, z)) = who {
            r.put(id, [x + 30.0, y, z + 36.0]);
            r.talk(id, n as i32);
        }
    }
    assert!(walked > 1350, "{walked}");
    assert!(class >= 6, "{class} seated in the lecture theatre");
    assert!(inside == 0, "{inside} times in a wall");
    let said: Vec<String> = ear.events("ev", "say").iter().map(|e| e["s"].as_str().unwrap().to_owned()).collect();
    assert!(said.len() > 3, "{said:?}");
    let l = &*LINES;
    let own = [&l.rennes.student, &l.rennes.chatter, &l.teacher];
    for line in &said {
        let known = own.iter().any(|stories| stories.iter().flatten().any(|s| s == line))
            || [&l.bump, &l.flee, &l.late, &l.again].iter().any(|s| s.contains(line));
        assert!(known, "{line}");
        let gif = PLACES.iter().find(|p| line.contains(p.name));
        assert!(gif.is_none() && !line.contains("RU"), "{line}");
    }
}
