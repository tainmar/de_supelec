//! The opponents played by the computer: who comes and goes, and what a match against them is like.
//! To see them play for longer: cargo test --release -p server --test bots -- --ignored --nocapture
mod common;
use common::{Drive, Ear, join, seeded_room};
use serde_json::{Value, json};
use server::bots::{Level, SIDE};
use server::room::{Bomb, Phase, Room};
use sim::constants::*;
use sim::math::dist;
use std::collections::{BTreeMap, BTreeSet};

const LEVELS: [Level; 3] = [Level::Easy, Level::Normal, Level::Hard];

fn match_on(map: &str, level: Level, seed: u64) -> (Room, u32, Ear) {
    let mut room = seeded_room(map, seed);
    room.invite_bots(level);
    let (me, ear) = join(&mut room, "Moi");
    room.say(me, json!({ "t": "team", "team": "CT" }));
    (room, me, ear)
}
fn until(room: &mut Room, phase: Phase) {
    for _ in 0..64 * 300 {
        if room.phase == phase {
            return;
        }
        room.step();
    }
    panic!("{phase:?} never comes");
}
/// How many of the computer are in each team, then how many players.
fn sides(room: &Room) -> [usize; 4] {
    let many = |team, bot| room.players.values().filter(|p| p.team == team && p.bot == bot).count();
    [many(T, true), many(CT, true), many(T, false), many(CT, false)]
}

#[test]
fn whoever_plays_alone_has_opponents_at_once_and_whoever_only_looks_has_none() {
    let mut room = seeded_room("ecole", 1);
    room.invite_bots(Level::Normal);
    let (me, ear) = join(&mut room, "Moi");
    room.seconds(5.0);
    assert_eq!((sides(&room), room.phase), ([0; 4], Phase::Warmup), "they wait for somebody to play with");
    room.say(me, json!({ "t": "team", "team": "CT" }));
    assert_eq!(sides(&room), [SIDE, SIDE - 1, 0, 1]);
    room.seconds(3.5);
    assert_eq!(room.phase, Phase::Freeze, "the match begins");
    assert!(room.players.values().all(|p| p.alive));
    assert!(ear.events("ev", "info").iter().all(|e| e["n"] == "Moi"), "nobody is told of each of them");
    let names: BTreeSet<_> = room.players.values().map(|p| &p.name).collect();
    assert_eq!(names.len(), 2 * SIDE, "each has a name of its own");
    assert_eq!((room.summary()["players"].clone(), room.summary()["host"].clone()), (json!(1), json!("Moi")));
    let roster: Value = serde_json::from_str(&room.roster_message(true)).unwrap();
    let pings = roster["l"].as_array().unwrap().iter().filter(|p| p[6] == -1).count();
    assert_eq!(pings, 2 * SIDE - 1, "the page knows who is the computer");
}

#[test]
fn the_place_of_one_of_them_goes_to_whoever_joins_and_they_come_back_after() {
    let (mut room, me, _) = match_on("ecole", Level::Normal, 2);
    until(&mut room, Phase::Live);
    let (friend, _) = join(&mut room, "Ami");
    room.say(friend, json!({ "t": "team", "team": "T" }));
    room.seconds(1.0);
    assert!(!room.p(friend).alive, "in the middle of a round, one waits for the next one");
    assert_eq!(sides(&room), [SIDE, SIDE - 1, 1, 1], "and nobody vanishes from it");
    let gone = room.players.values().find(|p| p.bot && p.team == T).unwrap().id;
    room.damage(
        gone,
        Some(me),
        server::room::Damage { amount: 500.0, weapon: "ak47", group: HitGroup::Chest, from: None, pen: 1.0 },
    );
    room.seconds(1.0);
    assert_eq!(sides(&room), [SIDE - 1, SIDE - 1, 1, 1], "a dead one goes at once");
    room.end_round(T, "elim");
    until(&mut room, Phase::Freeze);
    assert!(room.p(friend).alive);
    assert_eq!(sides(&room), [SIDE - 1, SIDE - 1, 1, 1]);
    let all: Vec<_> = (0..4).map(|i| join(&mut room, &format!("P{i}")).0).collect();
    for id in &all {
        room.say(*id, json!({ "t": "team", "team": "T" }));
    }
    assert_eq!(sides(&room), [0, SIDE - 1, SIDE, 1], "a whole team of friends against the computer");
    for id in all {
        room.remove_player(id, "leave");
    }
    room.seconds(1.0);
    assert_eq!(sides(&room), [SIDE - 1, SIDE - 1, 1, 1]);
}

#[test]
fn the_match_goes_on_when_a_whole_team_of_friends_leaves() {
    let (mut room, _, _) = match_on("ecole", Level::Normal, 4);
    let all: Vec<_> = (0..SIDE).map(|i| join(&mut room, &format!("P{i}")).0).collect();
    for id in &all {
        room.say(*id, json!({ "t": "team", "team": "T" }));
    }
    until(&mut room, Phase::Live);
    assert_eq!(sides(&room), [0, SIDE - 1, SIDE, 1]);
    for id in all {
        room.remove_player(id, "leave");
    }
    room.seconds(1.0);
    assert_eq!(sides(&room), [SIDE, SIDE - 1, 0, 1]);
    until(&mut room, Phase::Live);
}

#[test]
fn none_of_them_has_the_name_of_somebody() {
    for seed in 0..6 {
        let mut room = seeded_room("ecole", seed);
        room.invite_bots(Level::Normal);
        for (name, team) in [("Ampère", "CT"), ("fourier", "T")] {
            let (id, _) = join(&mut room, name);
            room.say(id, json!({ "t": "team", "team": team }));
        }
        let names: BTreeSet<_> = room.players.values().map(|p| p.name.to_lowercase()).collect();
        assert_eq!(names.len(), 2 * SIDE, "{names:?}");
    }
}

#[test]
fn whoever_comes_never_takes_the_place_of_the_one_who_has_the_bomb() {
    for seed in 0..12 {
        let (mut room, _, _) = match_on("ecole", Level::Normal, seed);
        until(&mut room, Phase::Freeze);
        let (friend, _) = join(&mut room, "Ami");
        room.say(friend, json!({ "t": "team", "team": "T" }));
        room.steps(4);
        assert!(matches!(room.bomb, Bomb::Carried(_)), "{seed}: {:?}", room.bomb);
    }
}

/// How many rounds ended, and how many of them for lack of time, with somebody who never moves among the counter-terrorists.
fn by_time(map: &str, level: Level, seed: u64, seconds: usize) -> (usize, usize) {
    let (mut room, _, ear) = match_on(map, level, seed);
    let (mut rounds, mut late) = (0, 0);
    for _ in 0..seconds {
        room.seconds(1.0);
        for e in ear.events("ev", "msg") {
            rounds += usize::from(["elim", "bombed", "defused", "time"].iter().any(|k| e["k"] == *k));
            late += usize::from(e["k"] == "time");
        }
        ear.forget();
    }
    (rounds, late)
}

#[test]
fn an_attack_does_not_stop_for_somebody_seen_from_far_away() {
    let (rounds, late) = by_time("residences", Level::Easy, 1, 1200);
    assert!(rounds >= 8 && late * 3 <= rounds, "{late} of {rounds} rounds end for lack of time");
}

#[test]
fn without_anybody_left_they_go_too_and_the_room_closes() {
    let (mut room, me, _) = match_on("ecole", Level::Easy, 3);
    until(&mut room, Phase::Live);
    room.say(me, json!({ "t": "team", "team": "SPEC" }));
    room.seconds(1.0);
    assert_eq!(sides(&room)[..2], [SIDE, SIDE - 1], "they go on for whoever watches");
    room.remove_player(me, "leave");
    assert!(room.empty_since.is_some());
    room.seconds(1.0);
    assert!(room.players.is_empty());
    assert_eq!(room.phase, Phase::Warmup);
}

#[test]
fn nobody_plays_for_the_computer_on_the_campus() {
    let mut room = seeded_room("campus", 1);
    room.invite_bots(Level::Normal);
    join(&mut room, "Moi");
    room.seconds(1.0);
    assert_eq!(room.players.len(), 1);
}

/// What happened in a match between them, which somebody only watches.
#[derive(Default, Debug)]
struct Told {
    events: BTreeMap<String, u32>,
    /// of the seconds of their lives: caught somewhere for two seconds or more
    caught: f64,
}

fn watch(map: &str, level: Level, seed: u64, seconds: usize) -> (Room, Told) {
    let (mut room, me, ear) = match_on(map, level, seed);
    until(&mut room, Phase::Freeze);
    room.say(me, json!({ "t": "team", "team": "SPEC" }));
    let (mut told, mut lived) = (Told::default(), 0.0);
    for _ in 0..seconds {
        room.seconds(1.0);
        for p in room.players.values().filter(|p| p.bot && p.alive && room.phase == Phase::Live) {
            assert!(!room.world.stuck(p.sim.origin, p.sim.usehull, &[]), "{} is in a wall at {:?}", p.name, p.sim.origin);
        }
        for mind in room.minds() {
            lived += 1.0;
            told.caught += f64::from(u8::from(!["stuck 0", "stuck 1", "stuck 2"].iter().any(|few| mind.contains(few))));
        }
        for e in ear.messages().iter().flat_map(|m| m["ev"].as_array().cloned().unwrap_or_default()) {
            let what = match e["e"].as_str() {
                Some("bomb") => format!("bomb {}", e["s"].as_str().unwrap()),
                Some("msg") => format!("{} {}", e["k"].as_str().unwrap(), e["w"]),
                Some("shot") => format!("shot {}", e["h"]),
                Some("kill") => format!("killed by {}", e["w"].as_str().unwrap()),
                _ => continue,
            };
            *told.events.entry(what).or_default() += 1;
        }
        ear.forget();
    }
    told.caught /= lived;
    (room, told)
}

#[test]
fn on_each_map_they_cross_it_plant_the_bomb_and_kill_each_other() {
    for map in ["ecole", "residences"] {
        let (room, told) = watch(map, Level::Normal, 1, 360);
        let many = |what: &str| told.events.iter().filter(|(k, _)| k.starts_with(what)).map(|(_, n)| *n).sum::<u32>();
        assert!(room.round >= 4, "{map}: rounds end: {told:?}");
        assert!(many("bomb planted") >= 1, "{map}: {told:?}");
        assert!(many("killed by") >= 15, "{map}: {told:?}");
        assert!(room.score[T] > 0 && room.score[CT] > 0, "{map}: each side wins: {:?}", room.score);
        assert!(told.caught < 0.01, "{map}: nothing holds them for long: {told:?}");
    }
}

/// Alone with a terrorist 12 m away in a long corridor, the others being dead. gun: what he has in his hands.
fn duel(level: Level, seed: u64, gun: WeaponId) -> (Room, u32, u32) {
    let (mut room, me, _) = match_on("ecole", level, seed);
    until(&mut room, Phase::Live);
    let him = room.players.values().find(|p| p.bot && p.team == T).unwrap().id;
    for p in room.players.values_mut().filter(|p| p.bot && p.id != him) {
        p.alive = false;
    }
    room.put(him, [1072.0, 1600.0, 273.1]);
    room.put(me, [1072.0, 1000.0, 273.1]);
    let p = room.p(him);
    (p.sim.slots[1], p.sim.slots[5], p.yaw) = (None, None, 310.0);
    common::give(p, gun);
    (room, me, him)
}

#[test]
fn a_better_one_kills_sooner_and_none_of_them_at_once() {
    let wait = |level| {
        let mut all: Vec<_> = (0..15)
            .map(|seed| {
                let (mut room, me, _) = duel(level, seed, AK47);
                let from = room.time;
                while room.p(me).alive && room.time - from < 20000.0 {
                    room.step();
                }
                (room.time - from) / 1000.0
            })
            .collect();
        all.sort_by(f64::total_cmp);
        println!("{level:?}: {all:?}");
        (all[0], all[all.len() / 2])
    };
    let [easy, normal, hard] = LEVELS.map(wait);
    assert!(easy.1 > normal.1 && normal.1 > hard.1, "{easy:?} {normal:?} {hard:?}");
    assert!(hard.0 > 0.35 && hard.1 > 0.7, "one has the time to see them: {hard:?}");
}

#[test]
fn they_do_not_see_through_walls_behind_them_nor_through_smoke() {
    // behind him, and silent
    let (mut room, me, him) = duel(Level::Hard, 1, AK47);
    room.p(him).yaw = 90.0;
    room.steps(20);
    assert_eq!(room.p(me).health, 100);
    assert!(room.minds().iter().all(|m| m.contains("foe None")), "{:?}", room.minds());
    // in front of him, in the middle of a cloud
    let (mut room, me, him) = duel(Level::Hard, 1, AK47);
    room.launch(me, SMOKEGRENADE, [1072.0, 1300.0, 290.0], 80.0, 90.0);
    let far = [-64.0, 2208.0, 52.1];
    room.put(me, far);
    for _ in 0..64 * 8 {
        room.step();
        room.put(him, [1072.0, 1600.0, 273.1]);
        room.p(him).yaw = 270.0;
    }
    room.put(me, [1072.0, 1000.0, 273.1]);
    room.steps(30);
    assert!(room.minds().iter().all(|m| m.contains("foe None")), "{:?}", room.minds());
    assert_eq!(room.p(me).health, 100);
}

#[test]
fn one_of_them_defuses_a_bomb_that_nobody_guards() {
    let (mut room, me, _) = match_on("ecole", Level::Normal, 1);
    until(&mut room, Phase::Live);
    let site = room.world.map.bomb_targets[0];
    let middle = room.world.parts[site].centre();
    let Bomb::Carried(carrier) = room.bomb else { panic!("{:?}", room.bomb) };
    for p in room.players.values_mut().filter(|p| p.bot && p.team == T && p.id != carrier) {
        p.alive = false;
    }
    room.plant(carrier, [middle[0], middle[1], middle[2] + 40.0]);
    room.p(carrier).alive = false;
    let before = room.p(me).sim.origin;
    until(&mut room, Phase::Over);
    assert!(matches!(room.bomb, Bomb::Defused(_)), "{:?} {:?}", room.bomb, room.minds());
    assert!(dist(room.p(me).sim.origin, before) < 100.0, "without any help");
}

#[test]
#[ignore = "a measure"]
fn how_many_rounds_end_for_lack_of_time() {
    for map in ["ecole", "residences"] {
        for level in LEVELS {
            println!("{map}, {level:?}: {:?}", [1, 2, 3].map(|seed| by_time(map, level, seed, 1200)));
        }
    }
}

#[test]
#[ignore = "a measure"]
fn who_wins_between_them() {
    for map in ["ecole", "residences"] {
        for level in LEVELS {
            let won = [1, 2, 3, 4].map(|seed| {
                let (mut room, me, ear) = match_on(map, level, seed);
                until(&mut room, Phase::Freeze);
                room.say(me, json!({ "t": "team", "team": "SPEC" }));
                room.seconds(900.0);
                let won = |team| ear.events("ev", "msg").iter().filter(|e| e["w"] == team && e["k"] != "matchwin").count();
                [won(T), won(CT)]
            });
            println!("{map}, {level:?}: {won:?}");
        }
    }
}

#[test]
#[ignore = "a measure"]
fn what_a_long_match_looks_like() {
    for map in ["ecole", "residences"] {
        for level in LEVELS {
            let from = std::time::Instant::now();
            let (room, told) = watch(map, level, 1, 2400);
            let cost = from.elapsed().as_secs_f64() * 1000.0 / 2400.0;
            println!("{map}, {level:?}: round {}, {:?}, {cost:.1} ms of work a second\n  {told:?}", room.round, room.score);
        }
    }
}
