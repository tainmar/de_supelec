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
    Some((room.come_back(key, &Value::Null, &mut Some(Box::new(ear.clone())))?, ear))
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
fn the_grade_of_the_paper_before_is_not_told_for_the_one_handed_in_during_the_cut() {
    let mut room = room("campus");
    let (alice, ear, key) = welcomed(&mut room, "Alice");
    room.put(alice, [-700.0, -1700.0, 274.0]); // Amphi Ferrié
    for _ in 0..2 {
        room.say(alice, json!({ "t": "exam", "s": "maths" }));
        if ear.of_type("exam").len() == 1 {
            room.say(alice, json!({ "t": "answers", "a": [0, 0, 0, 0] }));
        }
    }
    let papers: Vec<_> = ear.of_type("exam").iter().map(|e| e["n"].clone()).collect();
    room.part(alice, 0, false, None);
    room.seconds(5.0);
    let (_, ear) = come_back(&mut room, &key).unwrap();
    assert!(ear.of_type("grade").is_empty());
    room.say(alice, json!({ "t": "answers", "a": [1, 1, 1, 1] }));
    assert_eq!(papers, [1, 2]);
    assert_eq!(ear.of_type("grade").pop().unwrap()["n"], 2);
}

fn words(ear: &Ear) -> Vec<String> {
    ear.of_type("chat").iter().map(|e| e["m"].as_str().unwrap().to_owned()).collect()
}

#[test]
fn what_the_page_says_again_is_heard_once() {
    let mut room = room("campus");
    let (alice, ear, key) = welcomed(&mut room, "Alice");
    let (_, bob) = join(&mut room, "Bob");
    let one = json!({ "t": "chat", "m": "one", "k": 1 });
    room.say(alice, one.clone());
    room.say(alice, one.clone());
    assert_eq!(ear.of_type("heard"), [json!({ "t": "heard", "k": 1 }), json!({ "t": "heard", "k": 1 })]);
    room.part(alice, 0, false, None);
    come_back(&mut room, &key).unwrap();
    assert_eq!(room.welcome(alice)["heard"], 1, "the new connection learns what it need not say");
    room.say(alice, one);
    room.say(alice, json!({ "t": "chat", "m": "two", "k": 4 })); // 2 and 3 were choices that they changed
    room.say(alice, json!({ "t": "chat", "m": "late", "k": 3 }));
    assert_eq!(words(&bob), ["one", "two"]);
}

#[test]
fn words_written_all_at_once_are_said_one_after_the_other_and_one_knows_which_will_not() {
    let mut room = room("campus");
    let (alice, ear) = join(&mut room, "Alice");
    let (_, bob) = join(&mut room, "Bob");
    for k in 1..=17 {
        room.say(alice, json!({ "t": "chat", "m": k.to_string(), "k": k }));
    }
    assert_eq!(words(&bob).len(), 5, "at once");
    let refused: Vec<_> = ear.of_type("heard").into_iter().filter(|h| h["no"] == 1).map(|h| h["k"].clone()).collect();
    assert_eq!(refused, [16, 17]);
    room.seconds(3.1);
    assert_eq!(words(&bob).len(), 8, "then one a second");
    room.seconds(20.0);
    assert_eq!(words(&bob), (1..=15).map(|k| k.to_string()).collect::<Vec<_>>());
}

#[test]
fn whoever_comes_back_learns_what_was_said_meanwhile() {
    let mut room = room("ecole");
    let (alice, _ear, key) = welcomed(&mut room, "Alice");
    let ((bob, _), (chloe, _)) = (join(&mut room, "Bob"), join(&mut room, "Chloé"));
    for (id, team) in [(alice, "T"), (bob, "T"), (chloe, "CT")] {
        room.set_team(id, Some(team));
    }
    room.say(bob, json!({ "t": "chat", "m": "old" }));
    room.seconds(rules::COME_BACK);
    room.part(alice, 0, false, None);
    room.say(bob, json!({ "t": "chat", "m": "rush", "team": 1 }));
    room.say(chloe, json!({ "t": "chat", "m": "to us", "team": 1 }));
    room.say(chloe, json!({ "t": "chat", "m": "hello" }));
    room.seconds(5.0);
    let (_, ear) = come_back(&mut room, &key).unwrap();
    assert_eq!(words(&ear), ["rush", "hello"]);
    let numbers: Vec<_> = ear.of_type("chat").iter().map(|e| (e["c"].clone(), e["old"].clone())).collect();
    assert_eq!(numbers, [(json!(2), json!(1)), (json!(4), json!(1))], "so that the page does not show them twice");
}

#[test]
fn the_secrets_of_a_team_stay_with_those_who_were_in_it() {
    let mut room = room("ecole");
    let (alice, _ear, key) = welcomed(&mut room, "Alice");
    let ((bob, _), (chloe, _)) = (join(&mut room, "Bob"), join(&mut room, "Chloé"));
    for (id, team) in [(alice, "T"), (bob, "T"), (chloe, "CT")] {
        room.set_team(id, Some(team));
    }
    let to_team = |m: &str| json!({ "t": "chat", "m": m, "team": 1 });
    room.say(chloe, to_team("before she joined"));
    room.set_team(alice, Some("CT"));
    room.say(bob, to_team("after she left"));
    room.part(alice, 0, false, None);
    room.say(chloe, to_team("since"));
    room.say(bob, json!({ "t": "chat", "m": "to all" }));
    assert_eq!(words(&come_back(&mut room, &key).unwrap().1), ["since", "to all"]);

    // they chose the other side during the cut: the server hears of it once they are back
    for (wish, heard) in [
        (json!({ "team": "T", "k": 1 }), vec!["to all"]),
        (json!({ "team": null, "k": 1 }), vec!["to all"]),
        (json!({ "team": "CT", "k": 1 }), vec!["since", "to all"]),
        (json!({ "team": "T", "k": 0 }), vec!["since", "to all"]), // an old choice, heard before the one of now
    ] {
        let ear = Ear::default();
        room.come_back(&key, &wish, &mut Some(Box::new(ear.clone()))).unwrap();
        assert_eq!(words(&ear), heard, "{wish}");
    }
}

#[test]
fn what_one_wrote_is_said_even_if_one_leaves() {
    let mut room = room("campus");
    let (alice, _) = join(&mut room, "Alice");
    let (_, bob) = join(&mut room, "Bob");
    for k in 1..=8 {
        room.say(alice, json!({ "t": "chat", "m": k.to_string() }));
    }
    room.part(alice, 0, true, None);
    assert_eq!(words(&bob).len(), 5);
    room.seconds(1.1);
    assert_eq!(words(&bob).len(), 6, "still one a second");
    room.seconds(5.0);
    assert_eq!(words(&bob), ["1", "2", "3", "4", "5", "6", "7", "8"]);
    assert!(bob.of_type("chat").iter().all(|w| w["n"] == "Alice" && w["id"] == alice));
}

#[test]
fn to_leave_again_and_again_is_no_way_to_write_faster() {
    let mut room = room("campus");
    let (_, bob) = join(&mut room, "Bob");
    for _ in 0..20 {
        let (alice, _) = join(&mut room, "Alice");
        for k in 1..=15 {
            room.say(alice, json!({ "t": "chat", "m": k.to_string() }));
        }
        room.part(alice, 0, true, None);
    }
    let at_once = words(&bob).len();
    room.seconds(10.1);
    assert_eq!(words(&bob).len() - at_once, 10);
    room.seconds(60.0);
    assert!(words(&bob).len() - at_once <= 30, "and it ends");
}

#[test]
fn what_a_slow_browser_skipped_is_told_as_it_was() {
    let mut room = room("ecole");
    let ((_, fast), (_, slow)) = (join(&mut room, "Fast"), join(&mut room, "Slow"));
    slow.late.store(true, std::sync::atomic::Ordering::Relaxed);
    let place = json!([10, 20, 30]); // a grenade: the page must find its place, not the tick
    room.tell_all(json!({ "e": "detonation", "w": "he", "at": place }));
    room.steps(4);
    slow.late.store(false, std::sync::atomic::Ordering::Relaxed);
    room.steps(4);
    let (seen, late) = (fast.events("ev", "detonation"), slow.events("pev", "detonation"));
    assert_eq!((&seen[0]["at"], &late[0]["at"]), (&place, &place));
    assert!(seen[0]["tk"].is_null() && late[0]["tk"].is_u64());
}

#[test]
fn nobody_is_told_of_the_death_of_somebody_who_is_up_again() {
    for up in [false, true] {
        let mut room = room("ecole");
        let ((_, _a, key), (bob, _)) = (welcomed(&mut room, "Alice"), join(&mut room, "Bob"));
        room.tell_all(json!({ "e": "kill", "k": 0, "v": bob }));
        room.steps(4);
        room.p(bob).alive = up;
        let (_, ear) = come_back(&mut room, &key).unwrap();
        room.steps(4);
        assert_eq!(ear.events("pev", "kill").len(), usize::from(!up));
    }
}

#[test]
fn whoever_comes_back_in_time_learns_who_won() {
    for (away, told) in [(3.0, 1), (30.0, 1), (58.0, 1)] {
        let mut room = room("ecole");
        let ((alice, _a, one), (bob, _b, two)) = (welcomed(&mut room, "Alice"), welcomed(&mut room, "Bob"));
        room.set_team(alice, Some("T"));
        room.set_team(bob, Some("CT"));
        room.seconds(20.0);
        room.score[T] = rules::WIN_ROUNDS - 1;
        room.part(alice, 0, false, None);
        room.part(bob, 0, false, None);
        room.seconds(1.0);
        room.end_round(T, "elim");
        let at = room.tick + 1;
        room.seconds(away);
        for key in [&one, &two] {
            let (_, ear) = come_back(&mut room, key).unwrap();
            room.seconds(0.1);
            let won: Vec<_> = ear.events("pev", "msg").into_iter().filter(|e| e["k"] == "matchwin").collect();
            assert_eq!(won.len(), told, "{away} s");
            assert!(won[0]["w"] == T && won[0]["tk"].as_u64().unwrap().abs_diff(at) < 4, "{won:?}");
            assert!(ear.of_type("s").iter().skip(1).all(|s| s["pev"].is_null()), "once");
        }
    }
}

#[test]
fn what_was_on_its_way_when_the_connection_broke_is_told_again() {
    let mut room = room("ecole");
    let (alice, ear, key) = welcomed(&mut room, "Alice");
    let (_, bob) = join(&mut room, "Bob");
    room.p(alice).tell(json!({ "e": "quest", "q": "cs" }));
    room.p(alice).tell(json!({ "e": "hurt", "d": 5 }));
    room.tell_all(json!({ "e": "kill", "k": 0, "v": alice }));
    room.steps(4);
    // the server has sent them; nothing says that they have arrived
    let sent = ear.of_type("s").into_iter().find(|s| s["pev"].is_array()).unwrap();
    for _ in 0..2 {
        room.part(alice, 0, false, None);
        room.seconds(2.0);
        let (_, ear) = come_back(&mut room, &key).unwrap();
        room.steps(4);
        for (what, count) in [("quest", 1), ("kill", 1), ("hurt", 0)] {
            let again = ear.events("pev", what);
            assert_eq!(again.len(), count, "{what}");
            assert!(again.iter().all(|e| e["tk"] == sent["tk"]), "the page knows by it those that it has had");
        }
    }
    assert!(bob.events("pev", "kill").is_empty(), "nothing is told twice to who was there");
    room.seconds(rules::COME_BACK);
    let (_, ear) = come_back(&mut room, &key).unwrap();
    room.steps(4);
    assert!(ear.events("pev", "quest").is_empty(), "old news");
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
