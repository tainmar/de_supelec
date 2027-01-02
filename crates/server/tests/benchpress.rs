//! The bench press of the weight room: who may lie down, and a count nobody can make up.
mod common;
use common::{Drive, Ear, join, room};
use serde_json::{Value, json};
use server::room::Room;
use sim::benchpress::find_benches;
use sim::constants::btn;

/// What one who lies down, pushes, lets go or gets up says.
fn says(r: &mut Room, id: u32, mut what: Value) {
    what["t"] = json!("play");
    what["g"] = json!("muscu");
    r.say(id, what);
}
/// Who lies where, as everybody sees it.
fn lifts(ear: &Ear) -> Value {
    ear.of_type("s").last().unwrap()["play"]["muscu"].clone()
}
/// What the server answered to somebody.
fn told(ear: &Ear) -> Vec<Value> {
    ear.events("pev", "play").into_iter().map(|e| json!([e["b"], e["ok"], e["reps"]])).collect()
}
fn results(ear: &Ear) -> Vec<Value> {
    told(ear).into_iter().filter(|e| e[2].is_number()).collect()
}
/// A steady rhythm, as sent by the browser: the bar leaves its rack, goes down for 62 ticks, up for 82.
fn rhythm(r: &mut Room, id: u32, times: u64) {
    says(r, id, json!({ "at": 0, "on": 1 }));
    r.steps(2);
    for i in 0..times {
        says(r, id, json!({ "at": i * 144 + 2, "on": 0 }));
        r.steps(62);
        says(r, id, json!({ "at": i * 144 + 64, "on": 1 }));
        r.steps(82);
    }
}

#[test]
fn the_server_counts_the_repetitions_and_everybody_sees_them() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let (_, bob) = join(&mut r, "Bob");
    says(&mut r, a, json!({ "b": 0 }));
    rhythm(&mut r, a, 3);
    r.steps(66);
    assert_eq!(told(&ear)[0], json!([0, 1, null]));
    let heights: Vec<f64> = bob.of_type("s").iter().filter_map(|m| m["play"]["muscu"][0][2].as_f64()).collect();
    assert!(heights.windows(2).all(|h| (h[0] - h[1]).abs() < 0.06), "the bar moves without a jump");
    let seen = lifts(&bob);
    assert_eq!((&seen[0][0], &seen[0][1], &seen[0][3]), (&json!(a), &json!(0), &json!(3)));
    r.seconds(60.0); // at arm's length all along: the energy runs out
    assert_eq!(results(&ear), [json!([null, null, 3])]);
    says(&mut r, a, json!({ "b": 0 }));
    r.steps(4);
    assert_eq!(lifts(&bob)[0][3], 0, "a new set");
    says(&mut r, a, json!({ "up": 1 }));
    r.steps(4);
    assert_eq!(lifts(&bob), Value::Null);
}

#[test]
fn a_push_that_travels_for_half_a_second_counts_when_it_was_made() {
    let mut r = room("campus");
    let (a, _) = join(&mut r, "Alice");
    let (_, bob) = join(&mut r, "Bob");
    says(&mut r, a, json!({ "b": 0 }));
    r.steps(32); // everything the browser says from here is half a second old
    rhythm(&mut r, a, 4);
    r.steps(40);
    assert_eq!(lifts(&bob)[0][3], 4);
    assert!(lifts(&bob)[0][4].as_f64().unwrap() > 80.0, "the bar never fell on the chest");
}

#[test]
fn nobody_lifts_faster_than_time_goes() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    says(&mut r, a, json!({ "b": 0 }));
    says(&mut r, a, json!({ "at": 0, "on": 1 }));
    for i in 0..20 {
        says(&mut r, a, json!({ "at": i * 144, "on": 0 }));
        says(&mut r, a, json!({ "at": i * 144 + 58, "on": 1 }));
    }
    for k in [json!(-1), json!(1e30), json!("x"), Value::Null, json!(u64::MAX)] {
        says(&mut r, a, json!({ "at": k, "on": 1 }));
        says(&mut r, a, json!({ "b": k }));
    }
    r.steps(4);
    assert_eq!(lifts(&ear)[0][3], 0);
}

#[test]
fn one_person_per_bench_and_only_on_a_campus_that_has_some() {
    let mut r = room("campus");
    assert_eq!(r.campus.as_ref().unwrap().benches, 2);
    let (a, _) = join(&mut r, "Alice");
    let (b, bob) = join(&mut r, "Bob");
    says(&mut r, a, json!({ "b": 0 }));
    says(&mut r, b, json!({ "b": 0 }));
    says(&mut r, b, json!({ "b": 2 })); // there is none
    r.steps(4);
    assert_eq!(told(&bob), [json!([0, 0, null])]);
    assert_eq!(lifts(&bob).as_array().unwrap().len(), 1);
    r.remove_player(a, "leave");
    says(&mut r, b, json!({ "b": 0 }));
    r.steps(4);
    assert_eq!(lifts(&bob)[0][0], b);

    for elsewhere in ["ecole", "rennes"] {
        let mut r = room(elsewhere);
        let (c, ear) = join(&mut r, "Carl");
        says(&mut r, c, json!({ "b": 0 }));
        r.steps(4);
        assert!(told(&ear).is_empty());
    }
}

#[test]
fn whoever_lies_on_a_bench_does_not_block_the_way_where_they_stood() {
    let mut r = room("campus");
    let (a, _) = join(&mut r, "Alice");
    let (b, _) = join(&mut r, "Bob");
    let bench = find_benches(&r.world.map.data.entities)[0];
    let [x, y, z] = [bench[0] - 50.0, bench[1], bench[2] + 36.1];
    r.put(a, [x, y, z]);
    let walk = |r: &mut Room| {
        r.put(b, [x, y - 60.0, z]);
        for _ in 0..64 {
            r.press(b, btn::FORWARD, 0.0, 90.0);
            r.step();
        }
        r.p(b).sim.origin[1] - y
    };
    assert!(walk(&mut r) < 0.0, "Alice stands in the way");
    says(&mut r, a, json!({ "b": 0 }));
    assert!(walk(&mut r) > 40.0, "Alice lies on the bench");
}
