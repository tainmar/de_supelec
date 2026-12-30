//! The student who meets a newcomer and takes them to the gym: crates/server/src/guide.rs.
mod common;
use common::{Drive, Ear, join, room};
use serde_json::{Value, json};
use server::guide::Stage;
use server::people::{LINES, Person};
use server::room::Room;
use sim::campus::{SPEED, SPRINT, TALK_REACH};
use sim::constants::btn;
use sim::doors::Swing;
use sim::math::hypot;
use std::collections::VecDeque;

fn person(r: &Room, id: u32) -> &Person {
    let people = &r.campus.as_ref().unwrap().people;
    &people.all[people.tours[&id].person]
}
fn stage(r: &Room, id: u32) -> Option<Stage> {
    r.campus.as_ref().unwrap().people.tours.get(&id).map(|t| t.stage)
}
fn stages(ear: &Ear) -> Vec<String> {
    ear.events("pev", "guide").iter().map(|e| e["s"].as_str().unwrap().to_owned()).collect()
}
fn guides(r: &Room) -> usize {
    r.campus.as_ref().unwrap().people.all.iter().filter(|p| p.guide).count()
}
/// Nobody else is there: a door is only opened by those of the test.
fn quiet(r: &mut Room) {
    let people = &mut r.campus.as_mut().unwrap().people.all;
    let one = people.iter().position(Person::is_free).unwrap();
    for (_, p) in people.iter_mut().enumerate().filter(|(i, _)| *i != one) {
        (p.seated, p.z) = (true, -5000.0);
    }
}
/// At the entrance of the campus, where everybody arrives.
fn newcomer(r: &mut Room, name: &str) -> (u32, Ear) {
    let (id, ear) = join(r, name);
    r.say(id, json!({ "t": "guide" }));
    (id, ear)
}

/// Somebody who runs in the steps of their guide, and sprints once asked to. Until this stage; returns the seconds it took.
fn follow(r: &mut Room, id: u32, until: Stage, answers: bool) -> f64 {
    let (from, mut trail) = (r.time, VecDeque::new());
    let air = r.world.point_contents([30.0, -2150.0, 280.0]);
    while stage(r, id) != Some(until) {
        assert!(r.time - from < 120_000.0, "still at {:?}, {:?}", stage(r, id), (person(r, id).x, person(r, id).y));
        let p = person(r, id);
        let (at, number) = ([p.x, p.y, p.z], p.id);
        assert_eq!(r.world.point_contents([at[0], at[1], at[2] + 40.0]), air, "in a wall at {at:?}");
        match stage(r, id).unwrap() {
            Stage::Come => {}
            Stage::Meet if answers => r.say(id, json!({ "t": "talk", "n": number })),
            Stage::Door if answers => {
                r.put(id, [at[0], at[1] + 60.0, at[2] + 36.0]); // in front of it
                r.press(id, btn::USE, 0.0, 90.0);
            }
            Stage::Lead | Stage::Run => {
                trail.push_back(at);
                let speed = if stage(r, id) == Some(Stage::Run) { SPRINT } else { SPEED };
                let mut o = r.p(id).sim.origin;
                let mut left = speed / 64.0;
                while left > 0.0 && hypot(&[at[0] - o[0], at[1] - o[1]]) > 70.0 {
                    let [x, y, z] = trail[0];
                    let d = hypot(&[x - o[0], y - o[1]]);
                    let k = if d <= left { 1.0 } else { left / d };
                    o = [o[0] + (x - o[0]) * k, o[1] + (y - o[1]) * k, z + 36.0];
                    left -= d;
                    if k == 1.0 {
                        trail.pop_front();
                    }
                }
                r.put(id, o);
                r.p(id).sim.velocity = [if left > 0.0 { 0.0 } else { speed }, 0.0, 0.0];
            }
            _ => {}
        }
        r.step();
    }
    (r.time - from) / 1000.0
}

#[test]
fn a_newcomer_is_met_talks_opens_a_door_and_is_at_the_pitch_within_a_minute() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    let who = ear.clone();
    r.steps(9);
    assert_eq!(who.events("pev", "guide")[0]["n"], person(&r, a).id, "the browser knows whom to look for");
    assert!(follow(&mut r, a, Stage::Meet, true) < 8.0, "nobody waits for long");
    let p = person(&r, a);
    let o = r.players[&a].sim.origin;
    assert!(hypot(&[p.x - o[0], p.y - o[1]]) < 115.0, "they came to the newcomer");
    let took = follow(&mut r, a, Stage::There, true);
    assert!(took < 60.0, "{took} s");
    r.steps(9);
    assert_eq!(stages(&ear), ["come", "meet", "lead", "door", "run", "there"]);
    let said: Vec<Value> = ear.events("ev", "say").into_iter().filter(|e| e["n"] == person(&r, a).id).collect();
    for lines in [&LINES.guide.meet, &LINES.guide.go, &LINES.guide.door, &LINES.guide.thanks, &LINES.guide.there] {
        assert!(said.iter().any(|e| lines.iter().any(|l| e["s"] == l.as_str())), "nothing of {lines:?}");
    }
    let (x, y) = (person(&r, a).x, person(&r, a).y);
    assert!(x > -520.0 && x < 590.0 && y > 1152.0 && y < 3196.0, "on the pitch: {x} {y}");
    r.put(a, [x, y - 60.0, 52.0]);
    r.seconds(26.0);
    assert_eq!((stage(&r, a), guides(&r)), (Some(Stage::Over), 0), "and back to their own life");
    r.say(a, json!({ "t": "guide" }));
    r.steps(9);
    assert_eq!(guides(&r), 0, "nobody comes twice");
}

#[test]
fn the_guide_stops_in_front_of_a_newcomer_who_walks_up_to_them_within_reach_of_a_word() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, _) = newcomer(&mut r, "Alice");
    r.put(a, [30.0, -2150.0, 240.0]);
    r.steps(9);
    while stage(&r, a) == Some(Stage::Come) {
        let [x, y, z] = r.players[&a].sim.origin;
        r.put(a, [x, (y + SPEED / 64.0).min(-2030.0), z]);
        r.p(a).sim.velocity = [0.0, if y < -2030.0 { SPEED } else { 0.0 }, 0.0];
        r.step();
    }
    r.seconds(2.0);
    let (p, o) = (person(&r, a), r.players[&a].sim.origin);
    let d = hypot(&[p.x - o[0], p.y - o[1]]);
    assert!(p.y - o[1] > 30.0 && d > 40.0 && d < TALK_REACH - 5.0, "{d} away, at {:?}, the newcomer at {o:?}", (p.x, p.y));
}

#[test]
fn however_busy_the_aisle_the_newcomer_opens_the_door_themselves() {
    for _ in 0..12 {
        let mut r = room("campus");
        r.seconds(20.0);
        let (a, ear) = newcomer(&mut r, "Alice");
        follow(&mut r, a, Stage::Run, true);
        r.steps(9);
        assert_eq!(stages(&ear), ["come", "meet", "lead", "door", "run"]);
    }
}

#[test]
fn somebody_who_neither_answers_nor_opens_is_shown_the_way_all_the_same() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::There, false);
    r.steps(9);
    assert_eq!(stages(&ear), ["come", "meet", "lead", "door", "run", "there"]);
    assert!(ear.events("ev", "say").iter().any(|e| LINES.guide.push.iter().any(|l| e["s"] == l.as_str())));
}

#[test]
fn one_can_say_no_go_elsewhere_or_leave_and_the_guide_goes_back_to_their_life() {
    let mut r = room("campus");
    let (a, _) = newcomer(&mut r, "Alice");
    let (b, _) = newcomer(&mut r, "Bob");
    let (c, _) = newcomer(&mut r, "Chloé");
    r.steps(64);
    assert_eq!(guides(&r), 3, "each has their own");
    r.say(a, json!({ "t": "guide", "no": true }));
    assert_eq!((stage(&r, a), guides(&r)), (Some(Stage::Over), 2));
    follow(&mut r, b, Stage::Lead, true);
    r.put(b, [-2000.0, -3500.0, 237.0]);
    r.seconds(2.0);
    assert_eq!(stage(&r, b), Some(Stage::Over), "they went to see something else");
    r.remove_player(c, "");
    r.steps(8);
    assert_eq!((stage(&r, c), guides(&r)), (None, 0));
    r.seconds(60.0); // all walk on without a hitch
}

#[test]
fn one_waits_for_somebody_who_lags_and_calls_them() {
    let mut r = room("campus");
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Lead, true);
    r.seconds(12.0);
    let (x, y) = (person(&r, a).x, person(&r, a).y);
    r.seconds(3.0);
    assert!(hypot(&[person(&r, a).x - x, person(&r, a).y - y]) < 5.0, "they wait");
    let o = r.players[&a].sim.origin;
    assert!(hypot(&[x - o[0], y - o[1]]) < 500.0, "within sight");
    assert!(ear.events("ev", "say").iter().any(|e| LINES.guide.wait.iter().any(|l| e["s"] == l.as_str())));
    r.seconds(45.0);
    assert_eq!(stage(&r, a), Some(Stage::Over), "not for ever");
}

#[test]
fn few_at_a_time_only_at_the_entrance_and_never_in_a_match() {
    let mut r = room("campus");
    let all: Vec<_> = (0..9).map(|i| newcomer(&mut r, &format!("N{i}")).0).collect();
    assert_eq!(guides(&r), 6);
    let (far, _) = join(&mut r, "Zoé");
    all.iter().for_each(|id| drop(r.remove_player(*id, "")));
    r.put(far, [0.0, 2200.0, 60.0]);
    r.steps(8);
    r.say(far, json!({ "t": "guide" }));
    assert_eq!(guides(&r), 0);
    let mut game = room("ecole");
    let (g, ear) = join(&mut game, "Hugo");
    game.say(g, json!({ "t": "guide" }));
    game.steps(9);
    assert!(stages(&ear).is_empty());
}

#[test]
fn a_door_that_somebody_else_holds_open_makes_nobody_wait() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Lead, true);
    let time = r.time;
    r.doors.all.iter_mut().for_each(|d| d.last = Some(Swing { open: true, at: time, held: None }));
    follow(&mut r, a, Stage::There, true);
    r.steps(9);
    assert_eq!(stages(&ear), ["come", "meet", "lead", "run", "there"]);
    assert!(ear.events("ev", "say").iter().any(|e| LINES.guide.run.iter().any(|l| e["s"] == l.as_str())));
}

#[test]
fn whatever_they_were_telling_the_guide_speaks_of_nothing_but_the_tour() {
    let mut r = room("campus");
    quiet(&mut r);
    let who = r.campus.as_ref().unwrap().people.all.iter().position(Person::is_free).unwrap();
    let (bob, ear) = join(&mut r, "Bob");
    let number = r.campus.as_ref().unwrap().people.all[who].id;
    let beside = |r: &mut Room| {
        let p = &r.campus.as_ref().unwrap().people.all[who];
        let at = [p.x + 40.0, p.y, p.z + 36.0];
        r.put(bob, at);
    };
    let mut goes_on = false;
    for _ in 0..40 {
        // until they begin a story of more than one line
        beside(&mut r);
        r.say(bob, json!({ "t": "talk", "n": number }));
        r.steps(3);
        goes_on = ear.events("ev", "say").last().is_some_and(|e| e["n"] == number && !e["more"].is_null());
        if goes_on {
            break;
        }
        r.seconds(11.0);
    }
    assert!(goes_on, "nobody tells anything");
    ear.forget();
    let (a, _) = newcomer(&mut r, "Alice");
    assert_eq!(person(&r, a).id, number, "the only one who is free");
    r.seconds(40.0);
    let g = &LINES.guide;
    let theirs: Vec<_> = [&g.meet, &g.go, &g.cafe, &g.door, &g.wait, &g.lost].into_iter().flatten().collect();
    let said: Vec<_> = ear.events("ev", "say").into_iter().filter(|e| e["n"] == number).collect();
    assert!(!said.is_empty());
    for e in said {
        assert!(theirs.iter().any(|l| e["s"] == l.as_str()), "{e}");
        assert!(e["more"].is_null(), "nothing to go on with: {e}");
    }
}
