//! The student who meets a newcomer and takes them to the gym: crates/server/src/guide.rs.
mod common;
use common::{Drive, Ear, LINES, PATHS, join, room, seeded_room};
use serde_json::{Value, json};
use server::guide::Stage;
use server::people::{Job, Person};
use server::random::{seeded, whole};
use server::room::Room;
use server::ways::Point;
use sim::campus::{SPEED, SPRINT, TALK_REACH, WALK};
use sim::collision::PART;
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

/// The same, for a moment.
fn follow_a_little(r: &mut Room, id: u32) {
    let p = person(r, id);
    let (x, y, z) = (p.x, p.y, p.z);
    r.steps(8);
    r.put(id, [x, y, z + 36.0]);
}

/// Somebody who runs in the steps of their guide, and sprints once asked to. Until this stage; returns the seconds it took.
fn follow(r: &mut Room, id: u32, until: Stage, answers: bool) -> f64 {
    let (from, mut trail) = (r.time, VecDeque::new());
    let air = r.world.point_contents([30.0, -2350.0, 150.0]);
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
    r.put(a, [30.0, -2350.0, 110.0]);
    r.steps(9);
    while stage(&r, a) == Some(Stage::Come) {
        let [x, y, z] = r.players[&a].sim.origin;
        r.put(a, [x, (y + SPEED / 64.0).min(-2230.0), z]);
        r.p(a).sim.velocity = [0.0, if y < -2230.0 { SPEED } else { 0.0 }, 0.0];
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

/// The two doors are side by side: whoever had come up to the first stopped there, because of the second, and held it open.
#[test]
fn nobody_stops_at_the_door_that_a_newcomer_is_about_to_open() {
    for from in (200..300).step_by(2) {
        let (off, mut r) = (f64::from(from), seeded_room("campus", from as u64));
        quiet(&mut r);
        let (a, ear) = newcomer(&mut r, "Alice");
        follow(&mut r, a, Stage::Lead, true);
        let (_, [x, y]) = door(&r, "aile_est_1");
        let z = person(&r, a).z;
        let people = &mut r.campus.as_mut().unwrap().people;
        let one = people.all.iter().position(|p| p.seated && p.job == Job::Student).unwrap();
        (people.all[one].seated, people.all[one].z) = (false, z);
        people.send(one, vec![[x, y - off, z, 16.0], [x, y + 3000.0, z, 16.0]]);
        follow(&mut r, a, Stage::Run, true);
        r.steps(9);
        let there = r.campus.as_ref().unwrap().people.all[one].y - y;
        assert!(there > 200.0 || there < -140.0, "from {off} before the door, now at {there}"); // through, or well before it
        assert_eq!(stages(&ear), ["come", "meet", "lead", "door", "run"], "from {off}");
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
fn whoever_was_cut_off_learns_what_the_guide_did_meanwhile() {
    let mut r = room("campus");
    let (a, _) = newcomer(&mut r, "Alice");
    let key = r.welcome(a)["key"].as_str().unwrap().to_owned();
    let who = person(&r, a).id;
    for (until, name) in [(Stage::Lead, "lead"), (Stage::Over, "over")] {
        // the network breaks, and the one who guides them goes on without a word
        let visit = r.p(a).visit;
        r.part(a, visit, false, None);
        while stage(&r, a) != Some(until) {
            r.seconds(1.0);
            assert!(r.p(a).away);
        }
        let ear = Ear::default();
        r.come_back(&key, &Value::Null, &mut Some(Box::new(ear.clone()))).unwrap();
        r.steps(4);
        let told = &ear.events("pev", "guide")[0];
        assert_eq!((told["s"].as_str(), told["n"].as_u64()), (Some(name), Some(who as u64)));
    }
}

#[test]
fn one_waits_for_somebody_who_lags_and_calls_them() {
    let mut r = seeded_room("campus", 1); // nobody comes their way: for one who does, a guide who waits steps aside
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

/// Where a door is, by its name, and which one it is.
fn door(r: &Room, name: &str) -> (usize, [f64; 2]) {
    let i = r.doors.all.iter().position(|d| d.name == name).unwrap();
    let o = r.doors.all[i].body().o;
    (i, [o[0], o[1]])
}
fn said(ear: &Ear, lines: &[String]) -> bool {
    ear.events("ev", "say").iter().any(|e| lines.iter().any(|l| e["s"] == l.as_str()))
}

#[test]
fn a_door_that_somebody_else_holds_open_makes_nobody_wait() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Lead, true);
    let (_, [x, y]) = door(&r, "aile_est_1");
    while hypot(&[person(&r, a).x - x, person(&r, a).y - y]) > 230.0 {
        follow_a_little(&mut r, a);
    }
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
        goes_on = ear.events("ev", "say").last().is_some_and(|e| e["n"] == number && !e["then"].is_null());
        if goes_on {
            break;
        }
        r.seconds(50.0);
    }
    assert!(goes_on, "nobody tells anything");
    ear.forget();
    let (a, _) = newcomer(&mut r, "Alice");
    assert_eq!(person(&r, a).id, number, "the only one who is free");
    r.seconds(40.0);
    let g = &LINES.guide;
    let theirs: Vec<_> = [&g.meet, &g.go, &g.remarks[0], &g.door, &g.wait, &g.lost].into_iter().flatten().collect();
    let said: Vec<_> = ear.events("ev", "say").into_iter().filter(|e| e["n"] == number).collect();
    assert!(!said.is_empty());
    for e in said {
        assert!(theirs.iter().any(|l| e["s"] == l.as_str()), "{e}");
        assert!(e["then"].is_null(), "and nothing of what they were telling: {e}");
    }
}

#[test]
fn each_newcomer_finds_the_door_shut_whoever_opened_it_before() {
    let mut r = room("campus");
    quiet(&mut r);
    let (_, _) = join(&mut r, "Zoé"); // the campus is never empty
    for name in ["Alice", "Bob", "Chloé"] {
        let (id, ear) = newcomer(&mut r, name);
        follow(&mut r, id, Stage::Run, true);
        r.steps(9);
        assert_eq!(stages(&ear), ["come", "meet", "lead", "door", "run"], "{name}");
        assert!(r.doors.all[door(&r, "aile_est_1").0].is_open());
        r.remove_player(id, "");
        r.seconds(3.0);
    }
}

#[test]
fn either_of_the_two_doors_will_do_and_the_guide_goes_through_the_one_that_was_opened() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Door, true);
    let (other, [x, y]) = door(&r, "aile_est_2");
    let z = person(&r, a).z + 36.0;
    r.put(a, [x, y - 60.0, z]);
    r.press(a, btn::USE, 0.0, 90.0);
    r.steps(8);
    assert!(r.doors.all[other].is_open());
    assert_eq!(stage(&r, a), Some(Stage::Run), "at once");
    r.put(a, [x, y + 100.0, z]); // out of the way
    while person(&r, a).y < y {
        r.step();
    }
    assert!((person(&r, a).x - x).abs() < 30.0, "{} instead of {x}", person(&r, a).x);
    assert!(!r.doors.all[door(&r, "aile_est_1").0].is_open());
    assert!(follow(&mut r, a, Stage::There, true) < 30.0);
    r.steps(9);
    assert!(said(&ear, &LINES.guide.thanks) && !said(&ear, &LINES.guide.push));
}

#[test]
fn an_answer_is_heard_however_fast_and_the_guide_knows_where_they_are() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Meet, true);
    let talk = |r: &mut Room| r.say(a, json!({ "t": "talk", "n": person(r, a).id }));
    talk(&mut r);
    r.steps(8);
    assert_eq!(stage(&r, a), Some(Stage::Lead));
    for (at, lines) in [(Stage::Door, &LINES.guide.door), (Stage::There, &LINES.guide.there)] {
        follow(&mut r, a, at, true);
        r.seconds(5.0);
        assert_eq!(stage(&r, a), Some(at));
        ear.forget();
        let (x, y, z) = (person(&r, a).x, person(&r, a).y, person(&r, a).z);
        r.put(a, [x, y - 50.0, z + 36.0]);
        talk(&mut r);
        r.steps(9);
        assert!(said(&ear, lines), "nothing of {lines:?}");
    }
}

#[test]
fn the_others_see_the_ball_and_get_an_answer_too() {
    let mut r = room("campus");
    quiet(&mut r);
    let (bob, ear) = join(&mut r, "Bob");
    let (a, _) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Lead, true);
    r.seconds(5.0);
    while r.time - person(&r, a).spoke < 1000.0 {
        r.step(); // they do not speak to two people at once
    }
    let (x, y, z, number) = (person(&r, a).x, person(&r, a).y, person(&r, a).z, person(&r, a).id);
    r.put(bob, [x + 40.0, y, z + 36.0]);
    r.say(bob, json!({ "t": "talk", "n": number }));
    r.steps(9);
    assert!(said(&ear, &LINES.guide.busy));
    assert_eq!(stage(&r, a), Some(Stage::Lead), "it is not theirs to answer");
    let ball = |r: &Room, o| {
        let people = &r.campus.as_ref().unwrap().people;
        people.around(o).as_array().unwrap().iter().find(|p| p[0] == number).unwrap()[7].clone()
    };
    assert_eq!(ball(&r, [x, y, z]), 1);
    r.say(a, json!({ "t": "guide", "no": true }));
    r.steps(8);
    assert_eq!(ball(&r, [x, y, z]), 1, "it does not vanish under the eyes of anybody");
    r.put(bob, [-2000.0, -3500.0, 237.0]);
    r.put(a, [-2000.0, -3500.0, 237.0]);
    r.steps(8);
    let there = [person(&r, a).x, person(&r, a).y, z];
    assert!(ball(&r, there).is_null());
}

#[test]
fn nobody_sees_the_guide_appear() {
    let mut r = room("campus");
    quiet(&mut r);
    let (bob, _) = join(&mut r, "Bob");
    r.put(bob, [100.0, -1500.0, 273.0]); // in the south hall
    let (a, _) = newcomer(&mut r, "Alice");
    let (p, o) = (person(&r, a), r.players[&bob].sim.origin);
    assert!(hypot(&[p.x - o[0], p.y - o[1]]) > 600.0, "{:?}", (p.x, p.y));
    assert!(follow(&mut r, a, Stage::Meet, true) < 10.0, "and it takes no longer for the newcomer");
}

#[test]
fn once_on_the_forecourt_the_guide_comes_straight_to_the_newcomer() {
    for at in [[170.0, -3150.0], [100.0, -3150.0], [-110.0, -3150.0], [170.0, -2700.0]] {
        let mut r = room("campus");
        quiet(&mut r);
        let (bob, _) = join(&mut r, "Bob");
        r.put(bob, [100.0, -1500.0, 273.0]); // in the south hall: the guide comes from further
        let (a, _) = newcomer(&mut r, "Alice");
        r.put(a, [at[0], at[1], 109.0]);
        while stage(&r, a) == Some(Stage::Come) {
            let p = person(&r, a);
            let (d, left) = (hypot(&[p.x - at[0], p.y - at[1]]), p.length() - p.s);
            // from the foot of the steps, and after a second to look
            assert!(p.y > -2350.0 || left < d + 30.0, "{left:.0} to go at {:.0} {:.0}, {d:.0} from {at:?}", p.x, p.y);
            r.step();
        }
        assert_eq!(stage(&r, a), Some(Stage::Meet));
    }
}

#[test]
fn whoever_sprints_past_the_guide_may_still_come_back_to_them() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, _) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Meet, true);
    let [x, y, z] = r.players[&a].sim.origin;
    r.put(a, [x - 1300.0, y, z]);
    r.seconds(8.0);
    assert_eq!(stage(&r, a), Some(Stage::Meet));
    r.put(a, [x - 2600.0, y, z]);
    r.seconds(1.0);
    assert_eq!(stage(&r, a), Some(Stage::Over), "but not from the other end of the campus");
}

#[test]
fn the_sculpture_is_spoken_of_in_front_of_it() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Run, true);
    while !said(&ear, &LINES.guide.remarks[1]) {
        assert_eq!(stage(&r, a), Some(Stage::Run), "not a word of it");
        follow_a_little(&mut r, a);
    }
    assert!(person(&r, a).y > 2600.0 && person(&r, a).y < 3330.0, "{}", person(&r, a).y);
}

/// Looks at the guide while the others live, and at how they move.
#[derive(Default)]
struct Watch {
    /// for half a second: where they were, and whether they seemed to walk or run
    past: VecDeque<([f64; 3], bool)>,
}

impl Watch {
    fn step(&mut self, r: &mut Room, id: u32) {
        r.step();
        if !r.tick.is_multiple_of(4) || stage(r, id) == Some(Stage::Over) {
            return;
        }
        let (p, now) = (person(r, id), stage(r, id).unwrap());
        let at = [p.x, p.y, p.z];
        // from the shins to the head, and from one shoulder to the other. A leaf of a door makes way
        let shoulders = [[0.0, 0.0], [8.0, 0.0], [-8.0, 0.0], [0.0, 8.0], [0.0, -8.0]];
        for (up, [dx, dy]) in [30.0, 45.0, 60.0].into_iter().flat_map(|up| shoulders.map(|s| (up, s))) {
            let there = |q: [f64; 3]| [q[0] + dx, q[1] + dy, q[2] + up];
            let t = r.world.trace_line(there(self.past.back().map_or(at, |(q, _)| *q)), there(at));
            let leaf = t.ent >= PART && r.world.parts[(t.ent - PART) as usize].hinge.is_some();
            assert!(leaf || !t.startsolid && t.fraction == 1.0, "through a wall at {at:?}, {now:?}");
        }
        let under = |[dx, dy]: [f64; 2]| {
            let [x, y] = [p.x + dx * 1.75, p.y + dy * 1.75];
            r.world.trace_line([x, y, p.z + 30.0], [x, y, p.z - 60.0]).endpos[2]
        };
        let floor = shoulders.map(under).into_iter().fold(f64::NEG_INFINITY, f64::max);
        // less than a step
        assert!((-10.0..18.0).contains(&(p.z - floor)), "the floor is at {floor} under {at:?}, {now:?}");
        self.past.push_back((at, p.act == "walk" || p.act == "run"));
        if self.past.len() > 8 {
            self.past.pop_front();
            let legs = self.past.iter().zip(self.past.iter().skip(1));
            let gone: f64 = legs.map(|((a, _), (b, _))| hypot(&[b[0] - a[0], b[1] - a[1]])).sum();
            let walks = self.past.iter().all(|(_, walks)| *walks);
            assert!(gone > 5.0 || !walks, "a {} on the spot at {at:?}, {now:?}", p.act);
        }
    }

    /// The newcomer goes through these places, with the keys.
    fn walk(&mut self, r: &mut Room, id: u32, keys: i32, way: &[[f64; 2]]) {
        for [x, y] in way {
            let from = r.time;
            loop {
                let o = r.players[&id].sim.origin;
                if hypot(&[x - o[0], y - o[1]]) < 40.0 {
                    break;
                }
                assert!(r.time - from < 20_000.0, "stuck at {o:?} on the way to {x} {y}");
                r.press(id, btn::FORWARD | keys, 0.0, (y - o[1]).atan2(x - o[0]).to_degrees());
                self.step(r, id);
            }
        }
    }
}

const PAST_THE_DOORS: [[f64; 2]; 3] = [[49.0, -2000.0], [49.0, -1640.0], [130.0, -1450.0]];

#[test]
fn whoever_goes_past_without_a_word_is_followed_round_the_walls_and_joined() {
    let cafeteria = [&PAST_THE_DOORS[..], &[[330.0, -1290.0]]].concat();
    let east_wing = [&PAST_THE_DOORS[..], &[[500.0, -1264.0], [1000.0, -1100.0], [1115.0, -330.0]]].concat();
    let west = [&PAST_THE_DOORS[..], &[[-48.0, -1280.0], [-976.0, -1248.0]]].concat();
    let forecourt = vec![[60.0, -2700.0], [80.0, -3300.0]];
    for (seed, keys) in (1..=5).flat_map(|seed| [(seed, 0), (seed, btn::SPRINT)]) {
        for way in [&cafeteria, &east_wing, &west, &forecourt] {
            let mut r = seeded_room("campus", seed);
            let (a, _) = newcomer(&mut r, "Alice");
            let mut watch = Watch::default();
            watch.walk(&mut r, a, keys, way);
            r.press(a, 0, 0.0, 0.0);
            r.p(a).sim.velocity = [0.0; 3];
            let from = r.time;
            let o = r.players[&a].sim.origin;
            let apart = |r: &Room| hypot(&[person(r, a).x - o[0], person(r, a).y - o[1]]);
            while stage(&r, a) == Some(Stage::Come) || apart(&r) > TALK_REACH {
                watch.step(&mut r, a);
                assert!(r.time - from < 15_000.0, "{:?} at {:?}, not at {o:?}", stage(&r, a), (person(&r, a).x, person(&r, a).y));
            }
            r.say(a, json!({ "t": "talk", "n": person(&r, a).id }));
            for _ in 0..64 * 12 {
                watch.step(&mut r, a); // and away with them
            }
            assert!(!matches!(stage(&r, a), Some(Stage::Come | Stage::Meet)), "they heard the answer");
        }
    }
}

#[test]
fn wherever_a_newcomer_goes_the_guide_walks_like_anybody() {
    let parvis = PATHS.places.iter().position(|p| p.name == "Parvis").unwrap();
    for seed in 1..=30 {
        let (mut r, random) = (seeded_room("campus", seed), seeded(seed + 100));
        let (a, _) = newcomer(&mut r, "Alice");
        let mut way: VecDeque<Point> = VecDeque::new();
        let mut from = parvis;
        for _ in 0..4 {
            let to = whole(&random, PATHS.places.len());
            let spot = &PATHS.places[to].spots[whole(&random, PATHS.places[to].spots.len())];
            way.extend(PATHS.route(from, to).iter().chain(spot).chain(spot.iter().rev()));
            from = to;
        }
        let (speed, walks) = ([WALK, SPEED, SPRINT][whole(&random, 3)], random() * 40_000.0);
        let mut watch = Watch::default();
        while r.time < 60_000.0 {
            let mut left = if r.time < walks { speed / 64.0 } else { 0.0 };
            while let Some(q) = way.front().filter(|_| left > 0.0) {
                let o = r.players[&a].sim.origin;
                let to = [q[0] - o[0], q[1] - o[1], q[2] + 36.0 - o[2]];
                let d = hypot(&[to[0], to[1]]);
                let k = if d <= left { 1.0 } else { left / d };
                r.put(a, std::array::from_fn(|i| o[i] + to[i] * k));
                r.p(a).sim.velocity = [to[0] / d.max(1.0) * speed, to[1] / d.max(1.0) * speed, 0.0];
                left -= d;
                if k == 1.0 {
                    way.pop_front();
                }
            }
            if r.time >= walks {
                r.p(a).sim.velocity = [0.0; 3];
            }
            watch.step(&mut r, a);
        }
    }
}

/// With the thumb held towards the guide, or in their steps: some paces behind them, and up to them when they stand and wait.
/// Those who never come closer see only that they wait, and follow the line on the floor when there is one.
/// The others follow it too, if they lose sight of the guide. Until the pitch; returns the seconds it took, and whether the line
/// showed.
#[derive(Clone, Copy, Debug, PartialEq)]
enum How {
    Straight,
    InTheirSteps,
    NeverCloser,
    /// the same, from a room beside the way, where they first walk against its wall for ten seconds
    FromARoom([f64; 2]),
}
fn walk_towards(seed: u64, apart: f64, how: How) -> (f64, bool) {
    let mut r = seeded_room("campus", seed);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Meet, true);
    let (mut line, mut away, mut lost) = (vec![], None, false);
    let (from, mut stood, mut was, mut steps, mut n) = (r.time, 0, [0.0; 2], VecDeque::new(), 0);
    while stage(&r, a) != Some(Stage::There) {
        let (now, o, p) = (stage(&r, a).unwrap(), r.players[&a].sim.origin, person(&r, a));
        let (at, number) = ([p.x, p.y], p.id);
        let what =
            format!("{now:?} at {o:?}, the guide at {:?}, seed {seed}, {apart} apart, {how:?}, shown: {line:?}", (p.x, p.y, p.z));
        assert!(r.time - from < 120_000.0 && now != Stage::Over, "{what}");
        stood = if hypot(&[at[0] - was[0], at[1] - was[1]]) < 0.1 { stood + 1 } else { 0 };
        (was, n) = (at, n + 1);
        let towards = |to: [f64; 2]| (to[1] - o[1]).atan2(to[0] - o[0]).to_degrees();
        let far = |to: [f64; 2]| hypot(&[to[0] - o[0], to[1] - o[1]]);
        match now {
            Stage::Meet => r.say(a, json!({ "t": "talk", "n": number })),
            Stage::Door => {
                let doors = r.doors.all.iter().map(|d| d.body().o).map(|d| [d[0], d[1]]);
                let door = doors
                    .min_by(|a, b| hypot(&[a[0] - at[0], a[1] - at[1]]).total_cmp(&hypot(&[b[0] - at[0], b[1] - at[1]])))
                    .unwrap();
                let keys = if far(door) > 90.0 {
                    btn::FORWARD
                } else if n % 20 == 0 {
                    btn::USE
                } else {
                    0
                };
                r.press(a, keys, 0.0, towards(door));
                steps.clear();
            }
            _ => {
                steps.push_back(at);
                while steps.len() > 1 && far(steps[0]) < 24.0 {
                    steps.pop_front();
                }
                let alone = matches!(how, How::NeverCloser | How::FromARoom(_));
                if let (How::FromARoom([x, y]), None) = (how, away)
                    && at[1] > y + 400.0
                {
                    away = Some(r.time);
                    r.put(a, [x, y, 274.0]);
                }
                if let Some(told) = ear.events("pev", "way").pop() {
                    line = told["p"].as_array().unwrap().iter().map(|q| [0, 1].map(|k| q[k].as_f64().unwrap())).collect::<Vec<_>>();
                    lost |= !line.is_empty();
                }
                ear.forget();
                while line.len() > 1 && far(line[0]) < 24.0 {
                    line.remove(0);
                }
                if away.is_some_and(|since| r.time - since < 10_000.0) {
                    line.clear();
                }
                let near = if stood > 64 && !alone { 45.0 } else { apart };
                let run = if now == Stage::Run { btn::SPRINT } else { 0 };
                let keys = if far(at) > near || !line.is_empty() { btn::FORWARD | run } else { 0 };
                r.press(
                    a,
                    keys,
                    0.0,
                    towards(line.first().copied().unwrap_or(if how == How::InTheirSteps { steps[0] } else { at })),
                );
            }
        }
        r.step();
    }
    ((r.time - from) / 1000.0, lost)
}

#[test]
fn whoever_walks_towards_the_guide_gets_round_every_corner_to_the_pitch() {
    let visits = |apart: f64| {
        (1..=10).flat_map(|seed| [How::Straight, How::InTheirSteps].map(|how| walk_towards(seed, apart, how))).collect::<Vec<_>>()
    };
    std::thread::scope(|s| {
        // how far behind, the longest it may take, and how many visits out of twenty need the line on the floor
        let all = [(60.0, 60.0, 0), (80.0, 75.0, 0), (95.0, 85.0, 0), (110.0, 85.0, 0), (130.0, 90.0, 4), (160.0, 95.0, 4)]
            .map(|(apart, limit, most)| (apart, limit, most, s.spawn(move || visits(apart))));
        for (apart, limit, most, visits) in all {
            let visits = visits.join().unwrap();
            let (longest, lost) = (visits.iter().map(|v| v.0).fold(0.0, f64::max), visits.iter().filter(|v| v.1).count());
            println!("{apart} behind: {longest} s, {lost} lost sight of the guide");
            assert!(longest < limit, "{longest} s rather than {limit}, {apart} behind");
            assert!(lost <= most, "{lost} of 20 lost sight of the guide, {apart} behind");
        }
    });
}

#[test]
fn whoever_stays_behind_a_railing_finds_the_way_shown_on_the_floor() {
    std::thread::scope(|s| {
        let all = [110.0, 130.0, 160.0, 190.0]
            .map(|apart| s.spawn(move || (1..=3).map(|seed| walk_towards(seed, apart, How::NeverCloser).0).fold(0.0, f64::max)));
        for longest in all.map(|t| t.join().unwrap()) {
            assert!(longest < 105.0, "{longest} s");
        }
    });
}

#[test]
fn from_the_wall_of_a_room_beside_the_way_the_line_goes_back_by_their_own_steps() {
    for room in [[1330.0, 1640.0], [1360.0, 3008.0]] {
        let (took, _) = walk_towards(1, 160.0, How::FromARoom(room));
        assert!(took < 120.0, "{took} s from {room:?}");
    }
}

#[test]
fn where_no_way_leads_it_is_not_looked_for_all_the_time() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Run, true);
    while person(&r, a).y < 2000.0 {
        follow_a_little(&mut r, a);
    }
    r.put(a, [1211.0, 1855.0, 274.0]); // against the wall of a class
    let (mut times, mut tour) = (vec![], f64::NEG_INFINITY);
    for _ in 0..64 * 20 {
        r.step();
        let looked = r.campus.as_ref().unwrap().people.tours[&a].looked;
        if looked != std::mem::replace(&mut tour, looked) {
            times.push(looked);
        }
    }
    assert!(ear.events("pev", "way").is_empty(), "no way from there");
    assert!((2..=6).contains(&times.len()), "looked for at {times:?}");
}

#[test]
fn when_no_way_leads_to_the_newcomer_the_guide_stands_and_calls_then_gives_up() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    r.put(a, [0.0, -1700.0, 507.0]); // on the roof of the entrance
    let mut watch = Watch::default();
    (0..64 * 15).for_each(|_| watch.step(&mut r, a));
    let (x, y) = (person(&r, a).x, person(&r, a).y);
    (0..64 * 10).for_each(|_| watch.step(&mut r, a));
    assert_eq!((person(&r, a).x, person(&r, a).y), (x, y), "they stay there");
    assert!(["wave", "talk"].contains(&person(&r, a).act), "{}", person(&r, a).act);
    r.steps(9);
    assert!(said(&ear, &LINES.guide.wait) && !said(&ear, &LINES.guide.lost));
    r.seconds(40.0);
    assert_eq!(stage(&r, a), Some(Stage::Over));
    assert!(said(&ear, &LINES.guide.lost));
}

#[test]
fn from_anywhere_one_can_go_round_to_the_forecourt() {
    let parvis = PATHS.places.iter().position(|p| p.name == "Parvis").unwrap();
    let way = &PATHS.routes["5-19"]; // from the gym to the cafeteria
    let q = way[way.len() / 2];
    let back = [[q[0] + 20.0, q[1], q[2], -1.0], q];
    let round = PATHS.round_to(&back, parvis);
    assert_eq!((&round[..2], round.last()), (&back[..], PATHS.route(5, parvis).last()));
    let known = |a: &Point, b: &Point| {
        let legs = PATHS.routes.values().flat_map(|w| w.windows(2)).chain([&back[..]]);
        a == b || legs.into_iter().any(|l| (l[0], l[1]) == (*a, *b) || (l[1], l[0]) == (*a, *b))
    };
    assert!(round.windows(2).all(|w| known(&w[0], &w[1])), "only by the ways of the campus");
}

#[test]
fn a_door_does_not_shut_in_the_face_of_whoever_opened_it_because_another_newcomer_comes() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, _) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Run, true);
    r.say(a, json!({ "t": "guide", "no": true }));
    let (i, [x, y]) = door(&r, "aile_est_1");
    assert!(r.doors.all[i].is_open());
    let (b, _) = newcomer(&mut r, "Bob");
    assert_eq!(stage(&r, b), Some(Stage::Come));
    let z = r.players[&a].sim.origin[2];
    for away in [60.0, 300.0, 500.0] {
        r.put(a, [x, y - away, z]);
        r.seconds(5.0);
        assert!(r.doors.all[i].is_open(), "Alice is {away} away");
    }
    r.put(a, [x, y + 1500.0, z]);
    r.seconds(4.0);
    assert!(!r.doors.all[i].is_open(), "and Bob will have it to open");
}

#[test]
fn only_the_one_who_opened_the_door_is_thanked() {
    let mut r = room("campus");
    // each needs a student: whoever queues for lunch has no time for a newcomer
    let second = r.campus.as_ref().unwrap().people.all.iter().rposition(Person::is_free).unwrap();
    quiet(&mut r);
    r.campus.as_mut().unwrap().people.all[second].seated = false;
    let (a, ear_a) = newcomer(&mut r, "Alice");
    let (b, ear_b) = newcomer(&mut r, "Bob");
    follow(&mut r, a, Stage::Lead, true);
    follow(&mut r, b, Stage::Lead, true);
    while [a, b].iter().any(|id| stage(&r, *id) != Some(Stage::Door)) {
        assert!([a, b].iter().all(|id| matches!(stage(&r, *id), Some(Stage::Lead | Stage::Door))), "both wait at the door");
        [a, b].iter().for_each(|id| follow_a_little(&mut r, *id));
    }
    let (_, [x, y]) = door(&r, "aile_est_1");
    let z = r.players[&a].sim.origin[2];
    r.put(a, [x, y - 60.0, z]);
    r.press(a, btn::USE, 0.0, 90.0);
    r.steps(12);
    assert_eq!((stage(&r, a), stage(&r, b)), (Some(Stage::Run), Some(Stage::Run)));
    // everybody hears both of them
    let words = |ear: &Ear, id: u32| -> Vec<Value> {
        ear.events("ev", "say").into_iter().filter(|e| e["n"] == person(&r, id).id).map(|e| e["s"].clone()).collect()
    };
    let thanked = |words: Vec<Value>| words.iter().any(|w| LINES.guide.thanks.iter().any(|l| w == l.as_str()));
    assert!(thanked(words(&ear_a, a)) && !thanked(words(&ear_b, b)));
}

/// As `quiet`, with somebody for each of several newcomers.
fn quiet_but(r: &mut Room, n: usize) {
    let people = &mut r.campus.as_mut().unwrap().people.all;
    let free: Vec<usize> = (0..people.len()).filter(|i| people[*i].is_free()).take(n).collect();
    assert_eq!(free.len(), n);
    for (_, p) in people.iter_mut().enumerate().filter(|(i, _)| !free.contains(i)) {
        (p.seated, p.z) = (true, -5000.0);
    }
}
fn feet(r: &Room, id: u32) -> [f64; 3] {
    let p = person(r, id);
    [p.x, p.y, p.z]
}

#[test]
fn six_guides_who_wait_at_the_same_door_stand_beside_one_another() {
    let mut r = room("campus");
    quiet_but(&mut r, 6);
    let air = r.world.point_contents([30.0, -2350.0, 150.0]);
    let ids: Vec<u32> = ["Alice", "Bob", "Chloé", "David", "Emma", "Farid"].iter().map(|name| newcomer(&mut r, name).0).collect();
    let mut inside = 0; // one another
    for _ in 0..64 * 60 {
        for id in &ids {
            match stage(&r, *id) {
                Some(Stage::Meet) => {
                    let n = person(&r, *id).id;
                    r.say(*id, json!({ "t": "talk", "n": n }));
                }
                Some(Stage::Lead) => {
                    let [x, y, z] = feet(&r, *id);
                    r.put(*id, [x, y, z + 36.0]);
                }
                _ => {}
            }
        }
        r.step();
        let at: Vec<_> = ids.iter().map(|id| feet(&r, *id)).collect();
        inside += (0..6)
            .flat_map(|i| (0..i).map(move |j| (i, j)))
            .filter(|(i, j)| hypot(&[at[*i][0] - at[*j][0], at[*i][1] - at[*j][1]]) < 12.0)
            .count();
        if ids.iter().all(|id| stage(&r, *id) == Some(Stage::Door)) {
            break;
        }
    }
    assert!(
        ids.iter().all(|id| stage(&r, *id) == Some(Stage::Door)),
        "{:?}",
        ids.iter().map(|id| stage(&r, *id)).collect::<Vec<_>>()
    );
    println!("{inside} times inside one another on the way");
    r.steps(64);
    for (i, id) in ids.iter().enumerate() {
        let [x, y, z] = feet(&r, *id);
        assert_eq!(r.world.point_contents([x, y, z + 40.0]), air, "in a wall at {x} {y}");
        for (j, other) in ids[..i].iter().enumerate() {
            let [p, q, _] = feet(&r, *other);
            let apart = hypot(&[p - x, q - y]);
            assert!(apart > 36.0, "{i} and {j}: {apart}");
        }
    }
}

#[test]
fn a_guide_who_runs_beside_a_newcomer_does_not_open_the_door_for_them() {
    let mut r = room("campus");
    quiet(&mut r);
    let (a, ear) = newcomer(&mut r, "Alice");
    follow(&mut r, a, Stage::Lead, true);
    while stage(&r, a) == Some(Stage::Lead) {
        let [x, y, z] = feet(&r, a);
        r.put(a, [x, y, z + 36.0]);
        r.p(a).sim.velocity = [0.0, SPRINT, 0.0];
        r.step();
    }
    r.steps(64);
    assert_eq!(stage(&r, a), Some(Stage::Door));
    assert!(!r.doors.all[door(&r, "aile_est_1").0].is_open());
    r.steps(9);
    assert_eq!(stages(&ear), ["come", "meet", "lead", "door"]);
}

#[test]
fn whoever_is_tired_of_waiting_does_not_open_the_door_in_front_of_another_newcomer() {
    let mut r = room("campus");
    quiet_but(&mut r, 2);
    let (a, _) = newcomer(&mut r, "Alice");
    let (b, _) = newcomer(&mut r, "Bob");
    follow(&mut r, a, Stage::Lead, true);
    follow(&mut r, b, Stage::Lead, true);
    let [x, y] = door(&r, "aile_est_1").1;
    while hypot(&[person(&r, b).x - x, person(&r, b).y - y]) > 600.0 {
        [a, b].iter().for_each(|id| follow_a_little(&mut r, *id));
    }
    follow(&mut r, a, Stage::Door, true);
    r.seconds(8.0);
    while stage(&r, b) != Some(Stage::Door) {
        follow_a_little(&mut r, b);
        assert_eq!(stage(&r, a), Some(Stage::Door));
    }
    let i = door(&r, "aile_est_1").0;
    r.seconds(9.0);
    assert_eq!((stage(&r, a), stage(&r, b)), (Some(Stage::Door), Some(Stage::Door)), "Bob has just come");
    assert!(!r.doors.all[i].is_open());
    r.seconds(6.0);
    assert!(r.doors.all[i].is_open(), "one of them pushes it in the end");
}

#[test]
fn a_single_way_is_looked_for_at_a_time_however_many_newcomers_move() {
    let mut r = room("campus");
    quiet_but(&mut r, 6);
    let ids: Vec<u32> = ["Alice", "Bob", "Chloé", "David", "Emma", "Farid"].iter().map(|name| newcomer(&mut r, name).0).collect();
    let start: Vec<_> = ids.iter().map(|id| r.players[id].sim.origin).collect();
    let (mut looks, mut slowest) = (vec![vec![]; 6], 0.0f64);
    for s in 0..64 * 20 {
        for (k, id) in ids.iter().enumerate() {
            let a = f64::from(s) / 40.0 + k as f64;
            r.put(*id, [start[k][0] + 150.0 * a.cos(), start[k][1] + 150.0 * a.sin(), start[k][2]]);
        }
        let from = std::time::Instant::now();
        r.step();
        slowest = slowest.max(from.elapsed().as_secs_f64() * 1000.0);
        let tours = &r.campus.as_ref().unwrap().people.tours;
        let now: Vec<usize> = (0..6).filter(|k| tours[&ids[*k]].looked == r.campus.as_ref().unwrap().people.time).collect();
        assert!(now.len() < 2, "{now:?} at the same time");
        now.iter().for_each(|k| looks[*k].push(r.time));
    }
    println!("slowest tick {slowest:.1} ms, {:?} ways", looks.iter().map(Vec::len).collect::<Vec<_>>());
    for (k, looks) in looks.iter().enumerate() {
        let longest = looks.windows(2).map(|w| w[1] - w[0]).fold(0.0, f64::max);
        assert!(looks.len() > 4 && longest < 2500.0, "newcomer {k}: {} ways, {longest} ms without one", looks.len());
    }
}

#[test]
fn what_a_guide_says_fits_in_a_bubble_and_fits_everybody() {
    let g = &LINES.guide;
    let all =
        [&g.meet, &g.go, &g.busy, &g.remarks[0], &g.door, &g.thanks, &g.push, &g.run, &g.remarks[1], &g.wait, &g.there, &g.lost];
    for line in all.into_iter().flatten() {
        assert!(!line.trim().is_empty() && line.chars().count() < 110, "{line}");
        assert!(!line.contains("un nouveau") && !line.contains("une nouvelle"), "{line}");
    }
}
