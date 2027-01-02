//! The open campus: its people, its doors, the computer that starts Counter-Strike, and the fact that nobody is armed.
mod common;
use common::{Drive, Ear, GIF, LINES, PATHS, RENNES, join, room, seeded_room};
use serde_json::{Value, json};
use server::people::{Job, Person};
use server::room::Room;
use server::town::Lines;
use server::ways::Paths;
use sim::campus::{EAT_MS, LOOKS, PLACES, find_pc, find_pizza};
use sim::collision::PART;
use sim::constants::btn;
use sim::doors::{Swing, Walker};
use sim::math::{aim, hypot};
use std::collections::HashSet;
use std::sync::atomic::Ordering::Relaxed;

fn people(room: &mut Room) -> &mut Vec<Person> {
    &mut room.campus.as_mut().unwrap().people.all
}
fn find(room: &mut Room, wanted: impl Fn(&Person) -> bool) -> usize {
    people(room).iter().position(wanted).unwrap()
}
/// Feet on the floor at z.
fn place(room: &mut Room, id: u32, x: f64, y: f64, z: f64) {
    room.put(id, [x, y, z + 36.0]);
}
fn spoken(ear: &Ear, id: usize) -> Vec<String> {
    let of = ear.events("ev", "say").into_iter().filter(|e| e["n"] == id);
    of.map(|e| e["s"].as_str().unwrap().to_owned()).collect()
}

#[test]
fn the_ways_of_the_people_fit_the_map() {
    for (map, town) in [("campus", &GIF), ("rennes", &RENNES)] {
        ways_fit(&room(map), &town.paths);
    }
}
fn ways_fit(room: &Room, paths: &Paths) {
    let mut wrong = vec![];
    let mut look = |name: &str, way: &[[f64; 4]]| {
        for (i, [x, y, z, _]) in way.iter().enumerate() {
            let [px, py, pz, _] = way[i.saturating_sub(1)];
            let n = (hypot(&[x - px, y - py]) / 64.0).ceil().max(1.0);
            for k in 1..=n as i32 {
                let k = f64::from(k) / n;
                let q = [px + (x - px) * k, py + (y - py) * k, pz + (z - pz) * k + 36.0];
                // up to a step above or below the straight line between two points; lifted less under a low lintel
                let stands = [19.0, 9.0, 1.0].into_iter().any(|up| {
                    let t = room.world.player_trace([q[0], q[1], q[2] + up], [q[0], q[1], q[2] - 22.0], 0, &[]);
                    !t.startsolid && t.fraction < 1.0
                });
                if !stands {
                    wrong.push(format!("{name}: {q:?}"));
                }
            }
        }
    };
    for p in &paths.places {
        p.spots.iter().for_each(|w| look(&p.name, w));
    }
    paths.routes.iter().for_each(|(k, w)| look(k, w));
    assert!(wrong.is_empty(), "run node tools/map/paths.mjs: {:?}", &wrong[..wrong.len().min(10)]);
}

#[test]
fn everyone_is_somewhere_walks_smoothly_and_stays_out_of_the_walls() {
    let mut r = room("campus");
    join(&mut r, "Alice");
    let at = |r: &mut Room| people(r).iter().map(|p| [p.x, p.y]).collect::<Vec<_>>();
    let from = at(&mut r);
    assert!(from.len() >= 40);
    let far = |a: &[f64; 2], b: &[f64; 2]| hypot(&[a[0] - b[0], a[1] - b[1]]);
    let air = r.world.point_contents([30.0, -2150.0, 280.0]);
    let (mut inside, mut looked) = (0, 0);
    let mut before = from.clone();
    for i in 0..64 * 120 {
        r.step();
        let now = at(&mut r);
        assert!(now.iter().zip(&before).all(|(a, b)| far(a, b) < 16.0), "somebody jumps");
        before = now;
        if i % 32 == 0 {
            let standing: Vec<_> = people(&mut r).iter().filter(|p| !p.seated).map(|p| [p.x, p.y, p.z + 40.0]).collect();
            looked += standing.len();
            inside += standing.iter().filter(|q| r.world.point_contents(**q) != air).count();
        }
    }
    assert!((inside as f64) < 0.002 * looked as f64, "{inside} of {looked} positions are inside a wall");
    assert!(before.iter().zip(&from).filter(|(a, b)| far(a, b) > 300.0).count() > 15, "most went somewhere");
}

#[test]
fn whoever_walks_goes_round_somebody_who_stands_in_their_way() {
    let met: Vec<_> = (3..6).map(people_met).collect();
    assert!(met.iter().sum::<usize>() > 15 && met.iter().all(|n| *n > 2), "{met:?} have met them");
}

/// How many came close to somebody who stood in their way, among those of a campus.
fn people_met(seed: u64) -> usize {
    let mut r = seeded_room("campus", seed);
    join(&mut r, "Alice");
    r.seconds(5.0);
    let stands = find(&mut r, |p| p.posted.is_some()); // they stay where one puts them
    let mut met = 0;
    for i in 0..people(&mut r).len() {
        let all = people(&mut r);
        if !all[i].walking() || all[i].guide || all[i].queueing {
            continue;
        }
        let wide = (0..6).all(|k| all[i].room_at(f64::from(k) * 30.0) > 45.0);
        let ([x0, y0, ..], [x1, y1, ..]) = (all[i].further(0.0), all[i].further(180.0));
        // where the way turns back, one is beside them from the start
        if !wide || hypot(&[x1 - x0, y1 - y0]) < 160.0 {
            continue;
        }
        let [x, y, z, _] = all[i].further(110.0);
        (all[stands].x, all[stands].y, all[stands].z) = (x, y, z);
        let mut least = f64::INFINITY;
        for _ in 0..64 * 4 {
            r.step();
            let all = people(&mut r);
            least = least.min(hypot(&[all[i].x - x, all[i].y - y]));
        }
        met += usize::from(least < 60.0);
        assert!(least > 20.0, "{} goes through somebody: {least:.0} from the middle of them", people(&mut r)[i].name);
    }
    met
}

#[test]
fn one_speaks_to_somebody_close_who_stops_turns_round_and_answers_not_to_somebody_far_away() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let i = find(&mut r, |p| p.job == Job::Student && p.walking());
    let (x, y, z, id) = {
        let p = &people(&mut r)[i];
        (p.x, p.y, p.z, p.id)
    };
    place(&mut r, a, x + 60.0, y, z);
    r.say(a, json!({ "t": "talk", "n": id }));
    r.steps(32);
    assert_eq!(spoken(&ear, id).len(), 1);
    assert_eq!(people(&mut r)[i].act, "talk");
    let (x, y) = (people(&mut r)[i].x, people(&mut r)[i].y);
    r.steps(64);
    let p = &people(&mut r)[i];
    assert!(hypot(&[p.x - x, p.y - y]) < 30.0, "they stay to answer");
    let (x, y, z) = (p.x, p.y, p.z);
    place(&mut r, a, x + 900.0, y, z);
    r.steps(64);
    for n in [json!(id), json!(0), json!(-1), json!(9999), json!("x"), Value::Null, json!(1e99)] {
        r.say(a, json!({ "t": "talk", "n": n }));
    }
    r.steps(4);
    assert_eq!(spoken(&ear, id).len(), 1);
}

#[test]
fn a_second_press_continues_the_same_public_conversation_until_the_last_line() {
    let mut r = room("campus");
    r.campus.as_mut().unwrap().people.curiosity = 0.0; // what they ask: tests/questions.rs
    let (a, alice) = join(&mut r, "Alice");
    let (b, bob) = join(&mut r, "Bob");
    let i = find(&mut r, |p| p.seated);
    let p = &people(&mut r)[i];
    let (x, y, z, id) = (p.x, p.y, p.z, p.id);
    place(&mut r, a, x + 60.0, y, z);
    place(&mut r, b, x - 60.0, y, z);
    let talk = json!({ "t": "talk", "n": id });
    r.say(a, talk.clone());
    r.say(a, talk.clone());
    r.steps(64);
    assert_eq!(spoken(&alice, id).len(), 1);
    let first = &alice.events("ev", "say").into_iter().find(|e| e["n"] == id).unwrap();
    assert!(first["more"].as_f64().unwrap_or_default() > r.time);
    let mut openings = LINES.student.iter().chain(LINES.places.values().flatten()).chain(LINES.hours.values().flatten());
    let story = openings.find(|s| s[0] == first["s"]).unwrap();
    for k in 1..story.len() {
        r.say(if k % 2 == 1 { b } else { a }, talk.clone());
        r.steps(64);
    }
    let lines = spoken(&alice, id);
    assert_eq!(lines, spoken(&bob, id));
    assert_eq!(&lines, story);
    let last = alice.events("ev", "say").into_iter().rev().find(|e| e["n"] == id).unwrap();
    assert!(last["more"].is_null());
}

#[test]
fn in_janet_the_audience_talks_about_the_welcome_and_the_stage() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let i = find(&mut r, |p| p.seated);
    let p = &mut people(&mut r)[i];
    (p.x, p.y, p.z) = (-1120.0, 5008.0, 77.0);
    let id = p.id;
    place(&mut r, a, -1180.0, 5008.0, 77.0);
    let local = &LINES.places["Amphi Janet"];
    for _ in 0..8 {
        r.say(a, json!({ "t": "talk", "n": id }));
        r.steps(64);
    }
    let lines = spoken(&ear, id);
    assert_eq!(lines.len(), 8);
    assert!(lines.iter().all(|line| local.iter().any(|story| story.contains(line))));
    assert!(lines.iter().any(|s| s.contains("accueil") || s.contains("scène")));
}

#[test]
fn a_teacher_speaks_as_one_even_in_janet() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let i = find(&mut r, |p| p.job == Job::Teacher && !p.seated);
    for _ in 0..8 {
        let p = &mut people(&mut r)[i];
        (p.x, p.y, p.z) = (-1120.0, 5008.0, 77.0);
        let id = p.id;
        place(&mut r, a, -1180.0, 5008.0, 77.0);
        r.say(a, json!({ "t": "talk", "n": id }));
        r.steps(64);
    }
    let id = people(&mut r)[i].id;
    let lines = spoken(&ear, id);
    assert!(lines.len() >= 6 && lines.iter().all(|line| LINES.teacher.iter().any(|story| story.contains(line))), "{lines:?}");
}

#[test]
fn students_take_turns_in_earshot_and_stop_when_addressed() {
    let mut r = room("campus");
    r.campus.as_mut().unwrap().people.curiosity = 0.0; // what they ask: tests/questions.rs
    let (a, ear) = join(&mut r, "Alice");
    let i = find(&mut r, |p| p.seated && p.x < -800.0 && p.y < 0.0);
    let p = &people(&mut r)[i];
    let (x, y, z, id) = (p.x, p.y, p.z, p.id);
    place(&mut r, a, x, y + 500.0, z);
    r.seconds(2.0);
    assert!(spoken(&ear, id).is_empty());
    place(&mut r, a, x, y + 60.0, z);
    // within a second, unless others are talking already: the table waits for its turn
    let waited = (0..60).position(|_| (r.seconds(1.0), !spoken(&ear, id).is_empty()).1).expect("those who sit there talk");
    let first = &spoken(&ear, id)[0];
    let heard = ear.events("ev", "say").into_iter().next().unwrap();
    assert!(waited == 0 || heard["n"] != id, "nobody else talked, and it took {waited} s");
    let chat = LINES.chatter.iter().chain(&LINES.between["Cafétéria"]).find(|lines| &lines[0] == first).unwrap();
    // the other one answers once the line has had time to be read: 5.2 s for the longest
    let read = 2.3 + first.chars().count() as f64 * 0.04;
    let answered = |_| (r.seconds(0.25), ear.events("ev", "say").into_iter().find(|e| e["s"] == chat[1])).1;
    let other =
        (0..(read * 4.0) as usize + 2).find_map(answered).unwrap_or_else(|| panic!("no answer to « {first} » in {read:.1} s"));
    assert_ne!(other["n"], id);
    r.say(a, json!({ "t": "talk", "n": id }));
    r.seconds(6.0);
    let lines = spoken(&ear, id);
    assert_eq!(lines.len(), 2);
    assert!(!chat.contains(&lines[1]));
    r.seconds(5.0);
    r.say(a, json!({ "t": "talk", "n": id }));
    r.steps(4);
    let last = &spoken(&ear, id)[2];
    assert_ne!(last, &lines[1]);
    let stories = LINES.student.iter().chain(LINES.places.values().flatten()).chain(LINES.hours.values().flatten());
    assert!(stories.into_iter().any(|s| &s[0] == last));
}

#[test]
fn interrupted_they_go_on_with_what_they_were_saying_once_left_alone() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let i = find(&mut r, |p| p.seated && p.x < -800.0 && p.y < 0.0);
    let p = &people(&mut r)[i];
    let (x, y, z, id) = (p.x, p.y, p.z, p.id);
    place(&mut r, a, x, y + 60.0, z);
    // two friends who pass by may be talking already: the table waits for them to be gone
    let begun = |r: &mut Room| (0..60).find_map(|_| (r.seconds(1.0), spoken(&ear, id).first().cloned()).1);
    let first = begun(&mut r).expect("those who sit there talk");
    let chat = LINES.chatter.iter().chain(&LINES.between["Cafétéria"]).find(|lines| lines[0] == first).unwrap();
    r.say(a, json!({ "t": "talk", "n": id }));
    r.seconds(2.0);
    let heard = |ear: &Ear| ear.events("ev", "say").iter().map(|e| e["s"].as_str().unwrap().to_owned()).collect::<Vec<_>>();
    assert!(!heard(&ear).contains(&chat[1]), "not while somebody is there");
    place(&mut r, a, x, y + 200.0, z); // still within earshot
    let mut rest = vec![];
    for _ in 0..60 {
        r.seconds(1.0);
        rest = heard(&ear).into_iter().filter(|l| chat[1..].contains(l)).collect();
        if rest.len() == chat.len() - 1 {
            break;
        }
    }
    assert_eq!(rest, chat[1..]);
}

#[test]
fn people_speak_of_the_place_they_are_in_and_groups_too() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let i = find(&mut r, |p| p.seated && p.x < -800.0 && p.y < 0.0);
    let p = &people(&mut r)[i];
    let (x, y, z) = (p.x, p.y, p.z);
    place(&mut r, a, x, y + 60.0, z);
    r.seconds(240.0);
    let lines: Vec<_> = ear.events("ev", "say").iter().map(|e| e["s"].as_str().unwrap().to_owned()).collect();
    let began = |stories: &[Vec<String>]| stories.iter().filter(|s| lines.contains(&s[0])).count();
    assert!(began(&LINES.between["Cafétéria"]) > 0);
    let elsewhere = LINES
        .between
        .iter()
        .filter(|(name, _)| *name != "Cafétéria" && !["Hall bleu", "Self du RU", "Restaurant U"].contains(&name.as_str()));
    assert_eq!(elsewhere.map(|(_, stories)| began(stories)).sum::<usize>(), 0, "{lines:?}");
}

#[test]
fn whoever_joins_somebody_finds_them_there_for_a_while() {
    let mut r = room("campus");
    join(&mut r, "Alice");
    let stands = |p: &Person| p.job == Job::Student && !p.walking() && !p.sits() && !p.guide && p.posted.is_none();
    let (mut before, mut pairs, mut joined) = (vec![], vec![], 0);
    // until the first bell, which sends everybody away
    for second in 0..119 {
        let time = f64::from(second);
        let all = people(&mut r);
        let now: Vec<bool> = all.iter().map(stands).collect();
        for i in (0..all.len()).filter(|&i| now[i] && before.get(i) == Some(&false)) {
            // beside them for the same talk: two spots may be a step apart, and those of one owe nothing to those of the other
            let near = |k: &usize| *k != i && now[*k] && all[i].is_with(&all[*k]);
            pairs.extend((0..all.len()).filter(near).map(|k| (i, k, time)));
        }
        for &(i, k, from) in pairs.iter().filter(|(_, _, from)| *from < 70.0 && time - from < 40.0) {
            assert!(now[i] && now[k], "one of {i} and {k} left {} s after they met", time - from);
            joined += usize::from(time - from == 39.0);
        }
        before = now;
        r.seconds(1.0);
    }
    assert!(joined >= 5, "{joined} have joined somebody");
}

#[test]
fn nobody_hears_two_conversations_at_once() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let i = find(&mut r, |p| p.seated && p.x < -800.0 && p.y < 0.0);
    let p = &people(&mut r)[i];
    let (x, y, z) = (p.x, p.y, p.z);
    place(&mut r, a, x, y + 60.0, z);
    r.seconds(240.0);
    let stories: Vec<_> = LINES.chatter.iter().chain(LINES.between.values().flatten()).collect();
    // without what those who run past throw at them
    let mut lines: Vec<_> = ear.events("ev", "say").iter().map(|e| e["s"].as_str().unwrap().to_owned()).collect();
    lines.retain(|l| stories.iter().any(|s| s.contains(l)));
    let mut told = 0;
    for (k, line) in lines.iter().enumerate() {
        let Some(story) = stories.iter().find(|s| s[0] == *line) else { continue };
        // the one that comes last may not be over, and they may have been called away
        let n = lines[k..].iter().zip(story.iter()).take_while(|(l, s)| l == s).count();
        let mixed = lines[k + n..].iter().take(4).any(|l| story[n..].contains(l));
        assert!(!mixed, "{story:?} is cut by {:?}", &lines[k..(k + 8).min(lines.len())]);
        told += usize::from(n == story.len());
    }
    assert!(told >= 5, "{told} conversations followed to their end");
}

#[test]
fn somebody_one_comes_back_to_remembers_it() {
    let mut r = room("campus");
    r.campus.as_mut().unwrap().people.curiosity = 0.0; // what they ask: tests/questions.rs
    let (a, ear) = join(&mut r, "Alice");
    let (b, _) = join(&mut r, "Bob");
    let i = find(&mut r, |p| p.seated && p.x < -800.0 && p.y < 0.0);
    let p = &people(&mut r)[i];
    let (x, y, z, id) = (p.x, p.y, p.z, p.id);
    let ask = |r: &mut Room, who: u32| {
        place(r, who, x, y + 60.0, z);
        r.say(who, json!({ "t": "talk", "n": id }));
        r.steps(4);
        let last = spoken(&ear, id).last().unwrap().clone();
        r.seconds(1.0);
        last
    };
    r.seconds(1.0);
    let first = ask(&mut r, a);
    assert!(!LINES.again.contains(&first), "they have never met");
    assert!(!LINES.again.contains(&ask(&mut r, a)), "and they are still speaking");
    r.seconds(60.0);
    assert!(LINES.again.contains(&ask(&mut r, a)));
    let story = ask(&mut r, a);
    let stories = LINES.student.iter().chain(LINES.places.values().flatten()).chain(LINES.hours.values().flatten());
    assert!(stories.into_iter().any(|s| s[0] == story), "then they tell something: {story}");
    r.seconds(60.0);
    assert!(!LINES.again.contains(&ask(&mut r, b)), "somebody else has never met them");
}

#[test]
fn a_character_tells_their_story_from_the_first_page_to_each_player() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let (b, _) = join(&mut r, "Bob");
    let i = find(&mut r, |p| p.name == "Dan l’éclair");
    let p = &people(&mut r)[i];
    let (x, y, z, id) = (p.x, p.y, p.z, p.id);
    let stories = &LINES.characters[p.name];
    for who in [a, b] {
        let before = spoken(&ear, id).len();
        for _ in stories.iter().flatten() {
            place(&mut r, who, x + 50.0, y, z);
            r.say(who, json!({ "t": "talk", "n": id }));
            r.seconds(1.0);
        }
        assert_eq!(spoken(&ear, id)[before..], stories.concat());
        r.seconds(15.0);
    }
}

#[test]
fn no_line_comes_back_before_five_others() {
    for job in [Job::Student, Job::Teacher, Job::Cook] {
        let mut r = room("campus");
        let (a, ear) = join(&mut r, "Alice");
        let i = find(&mut r, |p| p.job == job);
        for k in 0..80 {
            let p = &people(&mut r)[i];
            let (x, y, z, id) = (p.x, p.y, p.z, p.id);
            place(&mut r, a, x + 50.0, y, z);
            r.say(a, json!({ "t": "talk", "n": id }));
            r.seconds(if k % 20 == 19 { 60.0 } else { 1.0 });
        }
        let id = people(&mut r)[i].id;
        let lines = spoken(&ear, id);
        assert!(lines.len() >= 60, "{job:?}: {}", lines.len());
        for (k, line) in lines.iter().enumerate() {
            assert!(!lines[k.saturating_sub(5)..k].contains(line), "{job:?}: {line}");
        }
    }
}

#[test]
fn run_into_somebody_they_protest_then_run_away() {
    let mut r = room("campus");
    let (a, _) = join(&mut r, "Alice");
    let i = find(&mut r, |p| !p.walking() && !p.seated && p.job == Job::Student);
    people(&mut r)[i].until = 1e9;
    let charge = |r: &mut Room| {
        for _ in 0..8 {
            let (x, y, z) = {
                let p = &people(r)[i];
                (p.x, p.y, p.z)
            };
            place(r, a, x + 40.0, y, z);
            r.p(a).sim.velocity = [-280.0, 0.0, 0.0];
            r.step();
        }
        people(r)[i].said.last().unwrap().clone()
    };
    assert!(LINES.bump.contains(&charge(&mut r)));
    r.p(a).sim.origin[0] += 3000.0;
    r.seconds(3.0);
    assert!(LINES.flee.contains(&charge(&mut r)));
    r.p(a).sim.origin[0] += 3000.0;
    r.steps(64);
    assert_eq!(people(&mut r)[i].act, "run");
    r.seconds(9.0);
    assert_ne!(people(&mut r)[i].act, "run", "and calm down");
}

#[test]
fn they_open_the_doors_on_their_way_which_shut_again_a_door_opened_by_a_player_stays_open() {
    let mut r = room("campus");
    let (a, _) = join(&mut r, "Alice");
    place(&mut r, a, 30.0, -2500.0, 70.0);
    let (mut opened, mut shut) = (0, 0);
    let mut was = vec![false; r.doors.all.len()];
    for i in 0..64 * 240 {
        r.step();
        let walkers: Vec<_> = people(&mut r).iter().filter(|p| p.walking()).map(|p| [p.x, p.y, p.z]).collect();
        for (door, was) in r.doors.all.iter().zip(&mut was) {
            let hinge = r.world.parts[door.leaves[0]].hinge.as_ref().unwrap();
            let still = !hinge.moving && hinge.angle == 0.0;
            let across = |p: &[f64; 3]| {
                (0..2).all(|k| p[k] > door.min[k] - 4.0 && p[k] < door.max[k] + 4.0)
                    && p[2] + 60.0 > door.min[2]
                    && p[2] < door.max[2]
            };
            assert!(i <= 64 || !still || !walkers.iter().any(across), "somebody walks through {} while it is shut", door.name);
            opened += i32::from(door.is_open() && !*was);
            shut += i32::from(!door.is_open() && *was);
            *was = door.is_open();
        }
    }
    assert!(opened > 0 && shut > 0, "{opened} opened, {shut} shut");
    let time = r.time;
    r.doors.all.iter_mut().for_each(|d| d.last = None);
    r.doors.all.iter_mut().find(|d| d.name == "amphi_4").unwrap().last = Some(Swing { open: true, at: time, held: None });
    r.seconds(20.0);
    assert!(r.doors.all.iter().any(|d| d.name == "amphi_4" && d.is_open()));
}

struct Runner([f64; 3]);
impl Walker for Runner {
    fn feet(&self) -> Option<[f64; 3]> {
        Some(self.0)
    }
    fn pace(&self) -> f64 {
        200.0
    }
    fn ahead(&mut self, distance: f64) -> [f64; 2] {
        [self.0[0], self.0[1] - distance]
    }
}

#[test]
fn whoever_runs_to_a_door_finds_it_open_even_when_it_was_shutting() {
    for late in 0..60 {
        let mut r = room("campus");
        let i = r.doors.all.iter().position(|d| d.name == "amphi_3").unwrap();
        let (min, max) = (r.doors.all[i].min, r.doors.all[i].max);
        let mut runner = [Runner([(min[0] + max[0]) / 2.0, max[1] + 200.0, min[2]])];
        let started = f64::from(late) * 20.0 - 200.0; // it began to shut that long after they set off, or before
        for tick in 0..64 * 2 {
            let now = 10_000.0 + f64::from(tick) * 1000.0 / 64.0;
            if r.doors.all[i].last.is_none() && now - 10_000.0 >= started {
                r.doors.all[i].last = Some(Swing { open: false, at: 10_000.0 + started, held: None });
            }
            if tick % 8 == 0 {
                r.doors.serve(&mut runner, now, &[]);
            }
            r.doors.step(&mut r.world, now, &[]);
            let y = &mut runner[0].0[1];
            *y -= 200.0 / 64.0;
            let angle = r.world.parts[r.doors.all[i].leaves[0]].hinge.as_ref().unwrap().angle.abs();
            assert!(*y > max[1] + 4.0 || *y < min[1] - 4.0 || angle > 45.0, "{started} ms: open by {angle:.0} degrees");
        }
    }
}

#[test]
fn unarmed_no_weapon_no_shop_no_team_no_wound_walking_and_running() {
    let mut r = room("campus");
    let ((a, _), (b, _)) = (join(&mut r, "Alice"), join(&mut r, "Bob"));
    r.say(a, json!({ "t": "buy", "i": "ak47" }));
    r.say(a, json!({ "t": "team", "team": "CT" }));
    assert!(r.p(a).sim.slots[1].is_none() && r.p(a).sim.slots[2].is_none());
    assert_eq!(r.players[&a].team, r.players[&b].team);
    place(&mut r, b, 30.0, -2500.0, 70.0);
    place(&mut r, a, 30.0, -2460.0, 70.0);
    let go = |r: &mut Room, buttons: i32| {
        let y = r.p(a).sim.origin[1];
        for _ in 0..64 {
            r.press(a, buttons, 0.0, 270.0);
            r.step();
        }
        (r.p(a).sim.origin[1] - y).abs()
    };
    go(&mut r, btn::ATTACK);
    go(&mut r, btn::ATTACK2);
    assert_eq!(r.p(b).health, 100);
    assert!(r.happened("snd").is_empty());
    place(&mut r, b, 400.0, -2400.0, 70.0);
    let (walk, jog) = (go(&mut r, btn::FORWARD | btn::WALK), go(&mut r, btn::FORWARD));
    place(&mut r, a, 30.0, -2300.0, 70.0);
    let sprint = go(&mut r, btn::FORWARD | btn::SPRINT);
    assert!(walk > 45.0 && walk < 90.0 && jog > 150.0 && jog < 200.0 && sprint > 290.0, "{walk}, {jog} and {sprint} in a second");
}

#[test]
fn a_slice_of_pizza_at_the_stand_one_at_a_time_and_everybody_sees_it() {
    let mut r = room("campus");
    let ((a, _), (_, bob)) = (join(&mut r, "Alice"), join(&mut r, "Bob"));
    let slices = |bob: &Ear| bob.events("ev", "pizza").len();
    let ask = |r: &mut Room| {
        r.say(a, json!({ "t": "pizza" }));
        r.seconds(0.1);
    };
    ask(&mut r);
    assert_eq!(slices(&bob), 0, "too far away");
    let [x, y, _] = find_pizza(&r.world.map.data.entities).unwrap();
    let front = [x, y - 44.0, 274.0];
    assert!(!r.world.stuck(front, 0, &[]), "one can stand at the counter");
    r.put(a, [x, y - 44.0, 54.0]);
    ask(&mut r);
    assert_eq!(slices(&bob), 0, "not from the university restaurant, one floor below");
    r.put(a, front);
    ask(&mut r);
    ask(&mut r);
    assert_eq!(slices(&bob), 1, "not two at once");
    assert_eq!(bob.events("ev", "pizza")[0]["p"], a);
    r.seconds(EAT_MS / 1000.0);
    ask(&mut r);
    assert_eq!(slices(&bob), 2, "another one");
}

#[test]
fn a_slice_of_pizza_is_seen_by_whoever_was_late_when_it_was_taken() {
    let mut r = room("campus");
    let ((a, alice), (_, bob)) = (join(&mut r, "Alice"), join(&mut r, "Bob"));
    let [x, y, _] = find_pizza(&r.world.map.data.entities).unwrap();
    r.put(a, [x, y - 44.0, 274.0]);
    let set = |late| [&alice, &bob].map(|ear| ear.late.store(late, Relaxed));
    set(true);
    r.say(a, json!({ "t": "pizza" }));
    r.seconds(2.0);
    set(false);
    r.seconds(0.1);
    for ear in [&alice, &bob] {
        assert_eq!(ear.events("pev", "pizza").len(), 1, "the one who eats it too");
    }
}

#[test]
fn the_old_computer_is_within_reach_of_the_place_where_one_comes_back_from_a_game() {
    let mut r = room("campus");
    let pc = find_pc(&r.world.map.data.entities).unwrap();
    let mut back = |name| {
        let id = r.add_visitor(Box::new(Ear::default()), Some(name), Some("pc"), None).unwrap();
        r.p(id).sim.origin
    };
    assert_eq!(back("Alice"), pc.stand);
    let bob = back("Bob");
    assert!(hypot(&[bob[0] - pc.stand[0], bob[1] - pc.stand[1]]) > 32.0, "not inside one another");
    assert!(!r.world.stuck(pc.stand, 0, &[]));
    assert!(hypot(&[pc.at[0] - pc.stand[0], pc.at[1] - pc.stand[1]]) < 80.0);
}

#[test]
fn the_manager_of_the_halls_of_residence_stays_in_his_office_and_lectures_those_who_come_in() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let i = find(&mut r, |p| p.job == Job::Manager);
    let (x, y, z, id) = {
        let p = &people(&mut r)[i];
        (p.x, p.y, p.z, p.id)
    };
    let t = r.world.player_trace([x, y, z + 40.0], [x, y, z + 30.0], 0, &[]);
    assert!(!t.startsolid && t.fraction < 1.0, "he stands on the floor");
    r.steps(64);
    assert!(spoken(&ear, id).is_empty(), "silent when alone");
    place(&mut r, a, x - 90.0, y - 60.0, z);
    r.steps(64);
    assert!(LINES.welcome.contains(&spoken(&ear, id)[0]));
    let facing = (people(&mut r)[i].yaw - f64::atan2(-60.0, -90.0).to_degrees()).to_radians().cos();
    assert!(facing > 0.95, "he faces the visitor");
    r.seconds(13.0);
    assert!(LINES.manager.contains(&spoken(&ear, id)[1]));
    assert_eq!([people(&mut r)[i].x, people(&mut r)[i].y], [x, y]);
}

#[test]
fn each_regular_has_one_place_a_role_and_their_own_conversations() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    let roster = r.campus.as_ref().unwrap().people.roster();
    let cast = roster.as_array().unwrap().iter().filter(|row| row[3].is_string()).collect::<Vec<_>>();
    assert_eq!(cast.len(), 15);
    let names = cast.iter().map(|row| row[2].as_str().unwrap()).collect::<HashSet<_>>();
    assert_eq!(names.len(), cast.len());
    assert_eq!(names, LINES.characters.keys().map(String::as_str).collect());
    for row in cast {
        let name = row[2].as_str().unwrap();
        assert!(!row[3].as_str().unwrap().is_empty());
        match name {
            "John" => {
                assert_eq!(row[4], "pint");
                assert_eq!(row[5], "knight");
            }
            "Gui père de l’eau" => assert_eq!(row[4], "keys"),
            "Celui de la dernière" => assert_eq!(row[4], "pint"),
            _ => {}
        }
        let id = row[0].as_u64().unwrap() as usize;
        let p = &people(&mut r)[id - 1];
        let (x, y, z) = (p.x, p.y, p.z);
        if matches!(name, "Gui père de l’eau" | "Le pote d’une autre école") {
            assert!((-5600.0..-4800.0).contains(&x) && (2400.0..2650.0).contains(&y), "{name} outside the poly");
        } else {
            assert_eq!(sim::campus::place_at(x, y, z), Some(PATHS.places[p.place].name.as_str()), "{name}");
        }
        assert!(p.posted.is_some() && !p.is_free(), "{name}");
        let t = r.world.player_trace([x, y, z + 40.0], [x, y, z + 30.0], 0, &[]);
        assert!(!t.startsolid && t.fraction < 1.0, "{name} stands on the floor");
        place(&mut r, a, x, y, z);
        let talk = json!({ "t": "talk", "n": id });
        r.say(a, talk.clone());
        r.steps(64);
        let first = &spoken(&ear, id)[0];
        let story = LINES.characters[name].iter().find(|s| &s[0] == first).unwrap();
        r.say(a, talk);
        r.steps(64);
        let lines = spoken(&ear, id);
        assert_eq!(lines, story[..2], "{name}");
    }
}

/// Who serves is behind the counter and looks at the customers; one speaks to them across it, from the floor where customers stand.
#[test]
fn one_orders_across_the_counter_from_those_who_serve() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    for (name, customer) in [("La barmaid", [-5758.0, 3152.0]), ("La dame de la cafèt’", [92.0, -518.0])] {
        let i = find(&mut r, |p| p.name == name);
        let p = &people(&mut r)[i];
        let (x, y, z, yaw) = (p.x, p.y, p.z, p.yaw);
        let [cx, cy] = customer;
        let floor = r.world.player_trace([cx, cy, z + 40.0], [cx, cy, z + 30.0], 0, &[]);
        assert!(!floor.startsolid && floor.fraction < 1.0, "{name}: a customer can stand there");
        let across = r.world.player_trace([cx, cy, z + 37.0], [x, y, z + 37.0], 0, &[]);
        assert!(across.fraction < 1.0, "{name}: the counter is between them");
        assert!((f64::atan2(cy - y, cx - x) - yaw.to_radians()).cos() > 0.95, "{name} looks at the customers");
        place(&mut r, a, cx, cy, z);
        r.say(a, json!({ "t": "talk", "n": i + 1 }));
        r.seconds(1.0);
        let lines = spoken(&ear, i + 1);
        assert_eq!(lines.len(), 1, "{name} is within reach");
        assert_eq!(lines[0], LINES.characters[name][0][0]);
    }
    // the two at the bar of the coopé are on the side of the customers, and hear her
    let barmaid = find(&mut r, |p| p.name == "La barmaid");
    for name in ["Le rouleur", "Celui de la dernière"] {
        let i = find(&mut r, |p| p.name == name);
        let all = people(&mut r);
        let (p, q) = (&all[i], &all[barmaid]);
        assert!(p.y > q.y + 60.0 && (p.x - q.x).abs() < 100.0, "{name}");
        let (from, to) = ([p.x, p.y, p.z + 37.0], [q.x, q.y, q.z + 37.0]);
        assert!(r.world.player_trace(from, to, 0, &[]).fraction < 1.0, "{name}: the bar is between them");
    }
}

#[test]
fn the_knight_of_the_reserve_stands_on_his_own_and_speaks_when_asked() {
    let mut r = room("campus");
    let (a, ear) = join(&mut r, "Alice");
    assert!(LINES.pairs.is_empty(), "nobody has a partner any more");
    let john = find(&mut r, |p| p.name == "John");
    let p = &people(&mut r)[john];
    let (x, y, z, name) = (p.x, p.y, p.z, p.name);
    assert_eq!(sim::campus::place_at(x, y, z), Some("La coopé"));
    place(&mut r, a, x - 45.0, y + 4.0, z);
    r.seconds(20.0);
    assert!(spoken(&ear, john + 1).is_empty(), "he does not talk to himself");
    let p = &people(&mut r)[john];
    assert_eq!([p.x, p.y], [x, y]);
    r.say(a, json!({ "t": "talk", "n": john + 1 }));
    r.seconds(1.0);
    let lines = spoken(&ear, john + 1);
    assert_eq!(lines.len(), 1);
    assert!(LINES.characters[name].iter().any(|s| s[0] == lines[0]));
}

#[test]
fn what_is_said_fits_in_a_bubble_and_is_said_in_places_that_exist() {
    for name in LINES.places.keys().chain(LINES.between.keys()) {
        assert!(PLACES.iter().any(|p| p.name == name), "{name}");
    }
    for town in [&GIF, &RENNES] {
        let l = &town.lines;
        let hours: HashSet<&str> = town.day.iter().map(|h| h.name.as_str()).collect();
        assert_eq!(hours, l.hours.keys().map(String::as_str).collect());
        assert!(stories(l).all(|s| s.len() >= 2), "a story goes on when one asks for more");
        let all: Vec<&String> = lists(l).chain(stories(l).flatten()).collect();
        assert!(all.iter().all(|t| !t.trim().is_empty() && t.chars().count() < 110));
        assert_eq!(all.iter().collect::<HashSet<_>>().len(), all.len());
    }
    assert!([&LINES.places, &LINES.hours, &LINES.between, &LINES.characters].iter().all(|all| all.values().all(|s| !s.is_empty())));
}
fn lists(l: &Lines) -> impl Iterator<Item = &String> {
    [&l.cook, &l.welcome, &l.manager, &l.bump, &l.flee, &l.late, &l.again].into_iter().flatten()
}
fn stories(l: &Lines) -> impl Iterator<Item = &Vec<String>> {
    let by_name = [&l.places, &l.hours, &l.between, &l.characters, &l.pairs].into_iter().flat_map(|all| all.values());
    [&l.student, &l.teacher, &l.chatter].into_iter().chain(by_name).flatten()
}

/// The lists of one year are on their board in the corridor: nobody retells their campaign, which only that year can follow.
#[test]
fn nobody_tells_the_campaign_of_one_year() {
    for line in [&GIF, &RENNES].into_iter().flat_map(|t| lists(&t.lines).chain(stories(&t.lines).flatten())) {
        let low = line.to_lowercase();
        assert!(!["dix’it", "dixit", "insomnia"].iter().any(|list| low.contains(list)), "{line}");
        let words: Vec<&str> = low.split([' ', '.', ',', '?', '\u{a0}']).collect();
        assert!(
            !words.windows(2).any(|w| w[1] == "voix" && (w[0].parse::<u32>().is_ok() || ["sept", "huit", "neuf"].contains(&w[0]))),
            "{line}"
        );
    }
}

#[test]
fn no_two_students_of_a_campus_have_the_same_name() {
    for (map, least) in [("campus", 80), ("rennes", 30)] {
        let mut r = room(map);
        let students = people(&mut r).iter().filter(|p| p.job == Job::Student);
        let names: Vec<_> = students.map(|p| p.name.split_once(", ").expect("a first name, then the year").0).collect();
        assert!(names.len() >= least, "{map}: {}", names.len());
        assert_eq!(names.iter().collect::<HashSet<_>>().len(), names.len(), "{map}: {names:?}");
    }
}

#[test]
fn each_body_of_the_cast_has_its_files() {
    let r = room("campus");
    for row in r.campus.as_ref().unwrap().people.roster().as_array().unwrap() {
        for end in [".glb", ".webp", "_n.webp"] {
            let file = format!("../../client/assets/models/players/{}{end}", row[1].as_str().unwrap());
            assert!(std::fs::exists(&file).unwrap(), "{file}");
        }
    }
}

#[test]
fn one_is_the_character_one_chose_for_everyone_and_a_wrong_name_gives_one_of_the_list() {
    let mut r = room("campus");
    let ear = Ear::default();
    let enter = |r: &mut Room, ear: &Ear, name, at, look| r.add_visitor(Box::new(ear.clone()), Some(name), at, look).unwrap();
    enter(&mut r, &ear, "Alice", None, Some(LOOKS[7]));
    let b = enter(&mut r, &Ear::default(), "Bob", None, Some(LOOKS[3]));
    r.remove_player(b, "leave");
    enter(&mut r, &Ear::default(), "Bob", Some("pc"), Some(LOOKS[3])); // another number, the same character
    enter(&mut r, &Ear::default(), "Eve", None, Some("police1"));
    enter(&mut r, &Ear::default(), "Old", None, None);
    r.steps(4);
    let list = ear.of_type("r").pop().unwrap()["l"].clone();
    let look = |name: &str| list.as_array().unwrap().iter().find(|p| p[1] == name).unwrap()[9].as_str().unwrap().to_owned();
    assert_eq!([look("Alice"), look("Bob")], [LOOKS[7], LOOKS[3]]);
    assert!(LOOKS.contains(&&*look("Eve")) && LOOKS.contains(&&*look("Old")));
}

// ---------------------------------------------------------------- doors

/// Two players on the campus, and nobody else to open doors.
fn alone() -> (Room, u32, u32) {
    let mut r = room("campus");
    people(&mut r).clear();
    let ((a, _), (b, _)) = (join(&mut r, "Alice"), join(&mut r, "Bob"));
    (r, a, b)
}
const AWAY: [f64; 3] = [0.0, 0.0, 5000.0];

fn use_door(r: &mut Room, id: u32, pitch: f64, yaw: f64) {
    r.press(id, 0, 0.0, 0.0);
    r.press(id, btn::USE, pitch, yaw);
}

/// The middle of a door at its foot, then two directions: through it, and along it from its first hinge to the other. Most
/// stand along an axis, some of those of the poly at an angle.
fn set(r: &Room, i: usize) -> ([f64; 2], [f64; 2], [f64; 2], f64) {
    let d = &r.doors.all[i];
    let hinges: Vec<_> = d.leaves.iter().map(|&l| r.world.parts[l].hinge.as_ref().unwrap().pivot).collect();
    let mid = [0, 1].map(|k| (d.min[k] + d.max[k]) / 2.0);
    let (x, y) = (hinges[hinges.len() - 1][0] - hinges[0][0], hinges[hinges.len() - 1][1] - hinges[0][1]);
    if x.abs() > 1.0 && y.abs() > 1.0 {
        let long = x.hypot(y);
        return (mid, [-y / long, x / long], [x / long, y / long], long);
    }
    let thin = usize::from(d.max[0] - d.min[0] >= d.max[1] - d.min[1]);
    let axis = |k: usize| std::array::from_fn(|i| f64::from(u8::from(i == k)));
    (mid, axis(thin), axis(1 - thin), d.max[1 - thin] - d.min[1 - thin])
}

#[test]
fn a_match_has_no_door_its_routes_do_not_depend_on_one() {
    assert!(room("ecole").doors.all.is_empty());
}

#[test]
fn every_door_starts_shut_opens_from_both_sides_and_shuts_again() {
    let (mut r, a, b) = alone();
    assert_eq!(r.doors.all.len(), 32);
    r.put(b, AWAY);
    for i in 0..r.doors.all.len() {
        let (mid, through, along, wide) = set(&r, i);
        let foot = r.doors.all[i].min[2];
        // facing the middle of a leaf, on each side
        let spot = |d: f64, aside: f64| {
            [mid[0] + through[0] * d + along[0] * aside, mid[1] + through[1] * d + along[1] * aside, foot + 37.0]
        };
        let body = 16.0 * (along[0].abs() + along[1].abs());
        let (leaf, middle) = (8.0 + body - wide / 2.0, 1.0);
        let crossed = |r: &Room| r.world.player_trace(spot(-45.0, leaf), spot(45.0, leaf), 0, &[]).fraction == 1.0;
        let seen = |r: &Room| r.world.trace_line(spot(-45.0, middle), spot(45.0, middle)).fraction == 1.0;
        for d in [-45.0, 45.0] {
            let yaw = through[1].atan2(through[0]).to_degrees() + if d > 0.0 { 180.0 } else { 0.0 };
            r.put(a, spot(d, leaf));
            assert!(!crossed(&r) && !seen(&r), "{i} is shut");
            use_door(&mut r, a, 0.0, yaw + 180.0);
            r.steps(40);
            assert!(!crossed(&r), "{i}: looking away");
            use_door(&mut r, a, 0.0, yaw);
            r.steps(40);
            assert!(crossed(&r) && seen(&r), "{i} opens from {d}");
            r.doors.all.iter_mut().for_each(|d| d.last = None);
            r.steps(1);
        }
    }
}

/// There is daylight between two leaves: a look went through, and the key did nothing.
#[test]
fn a_door_opens_from_right_in_its_middle_too() {
    let (mut r, a, b) = alone();
    r.put(b, AWAY);
    for i in 0..r.doors.all.len() {
        let (mid, through, along, _) = set(&r, i);
        let yaw = through[1].atan2(through[0]).to_degrees();
        for aside in [-0.4, 0.0, 0.4] {
            let at = |k: usize| mid[k] - through[k] * 40.0 + along[k] * aside;
            r.put(a, [at(0), at(1), r.doors.all[i].min[2] + 37.0]);
            use_door(&mut r, a, 6.0, yaw - 0.4);
            assert!(r.doors.all[i].is_open(), "{}, {aside} aside", r.doors.all[i].name);
            r.doors.all.iter_mut().for_each(|d| d.last = None);
            r.steps(1);
        }
    }
}

/// The box around a door at an angle takes all that is within arm's reach of it.
#[test]
fn a_door_at_an_angle_shuts_in_front_of_whoever_stands_by_it_not_on_somebody() {
    let (mut r, a, b) = alone();
    let slanted: Vec<_> = (0..r.doors.all.len()).filter(|&i| set(&r, i).1.iter().all(|v| v.abs() > 0.1)).collect();
    assert_eq!(slanted.len(), 6);
    for i in slanted {
        let (mid, through, _, _) = set(&r, i);
        let name = r.doors.all[i].name.clone();
        let spot = |d: f64| [mid[0] + through[0] * d, mid[1] + through[1] * d, r.doors.all[i].min[2] + 37.0];
        let (sides, inside) = ([spot(-45.0), spot(45.0)], spot(0.0));
        for side in sides {
            r.put(b, AWAY);
            r.put(a, side);
            let yaw = (mid[1] - side[1]).atan2(mid[0] - side[0]).to_degrees();
            use_door(&mut r, a, 0.0, yaw);
            r.steps(40);
            assert!(r.doors.all[i].is_open(), "{name} opens");
            // the leaf that one can reach: it stands open on this side, or beyond the doorway
            let leaf = r.world.parts[r.doors.all[i].leaves[0]].centre();
            let (pitch, yaw) = aim([side[0], side[1], side[2] + 17.0], leaf);
            r.put(b, inside);
            use_door(&mut r, a, pitch, yaw);
            r.steps(40);
            assert!(r.doors.all[i].is_open(), "{name}: somebody stands in the doorway");
            r.put(b, AWAY);
            use_door(&mut r, a, pitch, yaw);
            r.steps(40);
            assert!(!r.doors.all[i].is_open(), "{name} shuts");
        }
    }
}

#[test]
fn the_open_leaf_shuts_the_door_not_on_somebody_and_bullets_stop_on_it() {
    let (mut r, a, b) = alone();
    let leaf = PART + r.doors.all.iter().find(|d| d.name == "amphi_4").unwrap().leaves[0] as i64;
    let (south, north, inside) = ([-455.0, -1420.0, 274.0], [-455.0, -1330.0, 274.0], [-455.0, -1370.0, 274.0]);
    let blocked = |r: &Room| r.world.player_trace(south, north, 0, &[]).fraction < 1.0;
    r.put(a, south);
    r.put(b, AWAY);
    assert_eq!(r.world.trace_line(south, north).ent, leaf);
    use_door(&mut r, a, 0.0, 90.0);
    use_door(&mut r, a, 0.0, 90.0); // pressed again while it swings
    r.steps(40);
    assert!(!blocked(&r));
    assert_eq!(r.world.trace_line([-440.0, -1340.0, 290.0], [-420.0, -1340.0, 290.0]).ent, leaf, "the leaf stands along the wall");
    r.put(a, north);
    let (pitch, yaw) = aim([north[0], north[1], north[2] + 17.0], [-429.0, -1345.0, 290.0]);
    r.put(b, inside);
    use_door(&mut r, a, pitch, yaw);
    r.steps(40);
    assert!(!blocked(&r), "somebody stands in the doorway");
    r.put(b, AWAY);
    use_door(&mut r, a, pitch, yaw);
    r.steps(10);
    r.put(b, inside); // steps in while it shuts
    r.steps(40);
    assert!(!blocked(&r), "it opened again");
    r.put(b, AWAY);
    use_door(&mut r, a, pitch, yaw);
    r.steps(40);
    assert!(blocked(&r));
    assert_eq!(r.world.player_trace(inside, north, 0, &[]).fraction, 1.0, "whoever is in the leaf walks out");
}
