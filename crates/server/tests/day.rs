//! A day of the campus: where its people are at each hour, and how they get there: places/gif/people.json, crates/server/src/people.rs.
mod common;
use common::{Drive, GIF, PATHS, join, seeded_room};
use serde_json::json;
use server::people::{Job, Person};
use server::room::Room;
use server::town::Hour;
use sim::math::{cos, hypot, sin};
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

const SOUTH: [&str; 2] = ["Parvis", "Entrée sud"];
/// Where one walks outdoors: the eyes of a visitor there.
const OUTDOORS: [(&str, [f64; 3]); 6] = [
    ("between the residences A and B", [-5350.0, 0.0, 124.0]),
    ("west of the residence A", [-6500.0, -1000.0, 124.0]),
    ("before the poly", [-5400.0, 1900.0, 124.0]),
    ("behind the residence C", [-5300.0, -2200.0, 124.0]),
    ("the road to the school", [-4050.0, -1600.0, 124.0]),
    ("the lawn of the south forecourt", [-1100.0, -3280.0, 134.0]),
];

/// One day of a campus, watched once a second by somebody who has just arrived and does not move.
struct Day {
    /// second by second: the hour, how long it still lasts (ms), and how many have arrived in each place, without the regulars who
    /// stand there all day
    places: Vec<(&'static Hour, f64, HashMap<&'static str, usize>)>,
    /// how many can be seen from where one arrives
    south: Vec<usize>,
    /// from each place of OUTDOORS
    outdoors: Vec<[usize; OUTDOORS.len()]>,
    /// how long each of the queue has waited in it, once served (s)
    waited: Vec<usize>,
    /// what should never happen, with the second and who
    wrong: Vec<String>,
    /// those who stand in somebody else, with the second and where
    inside: Vec<String>,
    /// how many times somebody walks, how many of those on somebody else, and right through them
    walked: usize,
    bumped: usize,
    through: usize,
    /// how many times somebody walks with a friend, and how many of those less than 90 units from them
    along: usize,
    near: usize,
}

fn people(r: &Room) -> &server::people::People {
    &r.campus.as_ref().unwrap().people
}
fn apart(p: &Person, q: &Person) -> f64 {
    if (p.z - q.z).abs() > 40.0 { f64::INFINITY } else { hypot(&[p.x - q.x, p.y - q.y]) }
}

fn live(seed: u64) -> Day {
    let mut r = seeded_room("campus", seed);
    let (a, _) = join(&mut r, "Alice");
    let eye = r.players[&a].sim.origin;
    let mut day = Day {
        places: vec![],
        south: vec![],
        outdoors: vec![],
        waited: vec![],
        wrong: vec![],
        inside: vec![],
        walked: 0,
        bumped: 0,
        through: 0,
        along: 0,
        near: 0,
    };
    let mut since: HashMap<usize, usize> = HashMap::new(); // in the queue, from which second
    let mut still: HashMap<usize, (f64, f64, usize)> = HashMap::new(); // where somebody who walks was last seen to move
    let mut close: HashMap<(usize, usize), usize> = HashMap::new(); // two who stand in each other, last seen at which second
    for s in 0..1350 {
        for _ in 0..4 {
            r.steps(16);
            let all = &people(&r).all;
            for (i, p) in all.iter().enumerate().filter(|(_, p)| p.walking()) {
                day.walked += 1;
                let nearest =
                    all.iter().enumerate().filter(|(j, _)| *j != i).map(|(_, q)| apart(p, q)).fold(f64::INFINITY, f64::min);
                day.bumped += usize::from(nearest < 14.0);
                day.through += usize::from(nearest < 10.0);
                if let Some(f) = p.friend() {
                    day.along += 1;
                    day.near += usize::from(apart(p, &all[f]) < 90.0);
                }
            }
        }
        let now = people(&r);
        for (i, p) in now.all.iter().enumerate() {
            if !p.walking() || p.queueing {
                still.remove(&i);
                continue;
            }
            let at = still.entry(i).or_insert((p.x, p.y, s));
            if hypot(&[p.x - at.0, p.y - at.1]) > 60.0 {
                *at = (p.x, p.y, s);
            } else if s - at.2 == 30 {
                day.wrong.push(format!("{s}: {} has not moved for 30 s, on the way to {}", p.name, PATHS.places[p.place].name));
            }
        }
        // the queue: whoever is no longer in it has been served, and it is one after the other
        for i in since.keys().copied().collect::<Vec<_>>() {
            if !now.queue.contains(&i) {
                day.waited.push(s - since.remove(&i).unwrap());
            }
        }
        for (k, i) in now.queue.iter().enumerate() {
            since.entry(*i).or_insert(s);
            for j in &now.queue[..k] {
                if apart(&now.all[*i], &now.all[*j]) < 24.0 {
                    day.wrong.push(format!("{s}: two in the same place in the queue"));
                }
            }
        }
        let sitting: Vec<&Person> = now.all.iter().filter(|p| p.sits()).collect();
        for (k, p) in sitting.iter().enumerate() {
            if sitting[..k].iter().any(|q| apart(p, q) < 12.0) {
                day.wrong.push(format!("{s}: two on the same seat, {}", PATHS.places[p.place].name));
            }
        }
        // those who stand, the regulars too. One who arrives may pass by somebody: only those who stay there count
        let standing: Vec<&Person> = now.all.iter().filter(|p| !p.walking() && !p.sits()).collect();
        for (k, p) in standing.iter().enumerate() {
            // the regulars are not turned towards whoever stops there
            let room = |q: &Person| if p.posted.is_some() || q.posted.is_some() { 30.0 } else { 16.0 };
            if let Some(q) = standing[..k].iter().find(|q| apart(p, q) < room(q))
                && close.insert((p.id, q.id), s).is_some_and(|before| before + 1 == s)
            {
                let [here, there] = [p, q].map(|p| &PATHS.places[p.place].name);
                day.inside.push(format!("{s}: {} of {here} in {} of {there}", p.name, q.name));
            }
        }
        let mut places = HashMap::new();
        for p in now.all.iter().filter(|p| !p.walking() && p.posted.is_none()) {
            *places.entry(PATHS.places[p.place].name.as_str()).or_default() += 1;
        }
        day.places.push((now.hour, now.hour_ends - now.time, places));
        let seen = |eye: [f64; 3], far: f64| {
            let sees = |p: &&Person| {
                hypot(&[p.x - eye[0], p.y - eye[1]]) < far && r.world.trace_line(eye, [p.x, p.y, p.z + 60.0]).fraction > 0.99
            };
            now.all.iter().filter(sees).count()
        };
        day.south.push(seen(eye, 1300.0));
        day.outdoors.push(OUTDOORS.map(|(_, eye)| seen(eye, 1800.0)));
    }
    day
}

/// Sixteen of them, always the same.
static DAYS: LazyLock<Vec<Day>> = LazyLock::new(|| {
    let days: Vec<_> = std::array::from_fn::<_, 16, _>(|k| k as u64 + 1).map(|seed| std::thread::spawn(move || live(seed))).into();
    days.into_iter().map(|d| d.join().unwrap()).collect()
});

impl Day {
    /// How many people there are in some places, on average, over the last minute of an hour: the time to walk there.
    fn at(&self, hour: &Hour, places: &[&str]) -> f64 {
        let last: Vec<_> = self.places.iter().filter(|(h, left, _)| **h == *hour && *left < 60_000.0).collect();
        assert!(last.len() >= 30, "{} lasts {} s", hour.name, last.len());
        let there = |all: &HashMap<&str, usize>| places.iter().map(|p| all.get(p).copied().unwrap_or(0)).sum::<usize>();
        last.iter().map(|(_, _, all)| there(all)).sum::<usize>() as f64 / last.len() as f64
    }
}

#[test]
fn every_hour_has_its_places() {
    let hour = |name: &str| GIF.day.iter().find(|h| h.name == name).unwrap();
    let (class, evening, clubs_hour) = (hour("class"), hour("evening"), hour("clubs"));
    let in_theatres = |names: [&str; 2]| {
        let theatres = names.map(|name| PATHS.places.iter().position(|p| p.name == name).unwrap());
        GIF.day.iter().find(|h| theatres.iter().all(|t| h.class.contains(t))).unwrap()
    };
    assert_eq!(in_theatres(["Amphi Boucherot", "Amphi Ferrié"]), class);
    let clubs =
        ["Couloir des assos", "BDE", "Gymnase", "Salle de muscu", "J2S", "BDA", "BDS", "Court-Circuit", "Terrain de basket"];
    let home = ["Résidence A", "Résidence B", "Résidence C", "Résidence D", "Résidence I"];
    // one campus is not the other: what is usual is told from all of them, and none is without half of it
    let usual = |hour: &Hour, places: &[&str]| DAYS.iter().map(|day| day.at(hour, places)).sum::<f64>() / DAYS.len() as f64;
    for (at, places, least) in [
        (hour("break"), &["Cafétéria", "Hall bleu", "Grand hall"][..], 25.0),
        (class, &["Amphi Boucherot", "Amphi Ferrié"], 28.0),
        (in_theatres(["Amphi Blondel", "Amphi Mesny"]), &["Amphi Blondel", "Amphi Mesny"], 25.0),
        (class, &["La fosse"], 3.0),
        (hour("lunch"), &["Restaurant U"], 10.0),
        (clubs_hour, &clubs, 24.0),
        (evening, &home, 8.5),
        (evening, &["La coopé", "La poly"], 4.0),
        (hour("morning"), &["Cafétéria", "Parvis", "Entrée sud"], 13.0),
    ] {
        let there = usual(at, places);
        assert!(there >= least, "{}: {there:.1} in {places:?}", at.name);
        for (n, day) in DAYS.iter().enumerate() {
            let there = day.at(at, places);
            assert!(there >= least / 2.0, "day {n}, {}: {there:.1} in {places:?}", at.name);
        }
        let mut others = ["break", "class", "lunch", "clubs", "evening"].map(hour).into_iter().filter(|h| *h != at);
        if at.name != "morning" {
            assert!(others.any(|h| usual(h, places) < there * 0.6), "{places:?} are as full at any hour");
        }
    }
    for (n, day) in DAYS.iter().enumerate() {
        assert_eq!(day.at(class, &["Amphi Blondel", "Amphi Mesny", "Amphi Janet"]), 0.0, "nobody where there is no class");
        let party = day.at(evening, &["La coopé", "La poly"]);
        assert!(party >= 4.0, "day {n}: {party:.1} at the party, which never depends on luck");
    }
}

#[test]
fn there_is_always_somebody_where_one_arrives() {
    for (n, day) in DAYS.iter().enumerate() {
        let (least, second) = day.south.iter().zip(0..).min().unwrap();
        assert!(*least >= 5, "day {n}: {least} people in sight after {second} s");
        let few = day.south.iter().filter(|n| **n < 6).count() as f64 / day.south.len() as f64;
        assert!(few < 0.01, "day {n}: fewer than six for {:.1} % of the day", few * 100.0);
        assert!(day.places.iter().any(|(_, _, p)| SOUTH.iter().any(|s| p.contains_key(s))));
    }
}

/// The lawns and the residences were empty all day long but in the morning.
#[test]
fn there_is_life_outdoors_at_every_hour() {
    for (k, (place, _)) in OUTDOORS.iter().enumerate() {
        for hour in &GIF.day {
            let here = |day: &Day| -> Vec<usize> {
                let all = day.places.iter().zip(&day.outdoors).filter(|((h, ..), _)| **h == *hour);
                all.map(|(_, seen)| seen[k]).collect()
            };
            let all: Vec<usize> = DAYS.iter().flat_map(here).collect();
            let nobody = all.iter().filter(|n| **n == 0).count() as f64 / all.len() as f64;
            assert!(nobody < 0.2, "{place}, {}: nobody in sight {:.0} % of the time", hour.name, nobody * 100.0);
        }
    }
}

#[test]
fn one_queues_for_lunch_and_everybody_is_served() {
    for (n, day) in DAYS.iter().enumerate() {
        assert!(day.waited.len() >= 20, "day {n}: only {} had lunch", day.waited.len());
        let longest = day.waited.iter().max().unwrap();
        assert!(*longest < 150, "day {n}: one waited {longest} s");
    }
}

#[test]
fn nobody_is_stuck_nor_sits_on_somebody() {
    for (n, day) in DAYS.iter().enumerate() {
        assert!(day.wrong.is_empty(), "day {n}, {} times: {:#?}", day.wrong.len(), &day.wrong[..day.wrong.len().min(8)]);
        let share = day.bumped as f64 / day.walked as f64;
        assert!(share < 0.012, "day {n}: {:.2} % of the time on somebody", share * 100.0);
    }
}

#[test]
fn whoever_walks_goes_round_the_others() {
    let [through, walked] = [|d: &Day| d.through, |d: &Day| d.walked].map(|f| DAYS.iter().map(f).sum::<usize>());
    let share = through as f64 / walked as f64 * 100.0;
    assert!(share < 0.2, "{share:.2} % of the time through somebody");
}

#[test]
fn nobody_stands_in_somebody_else() {
    for (n, day) in DAYS.iter().enumerate() {
        assert!(day.inside.is_empty(), "day {n}, {} times: {:#?}", day.inside.len(), &day.inside[..day.inside.len().min(12)]);
    }
}

#[test]
fn the_same_seed_gives_the_same_day() {
    let after = |seed| {
        let mut r = seeded_room("campus", seed);
        join(&mut r, "Alice");
        r.seconds(150.0);
        people(&r).all.iter().map(|p| (p.id, p.act, p.place, [p.x, p.y, p.z, p.yaw].map(f64::to_bits))).collect::<Vec<_>>()
    };
    let (a, b, other) = (after(5), after(5), after(6));
    assert_eq!(a, b);
    assert_ne!(a, other);
    assert_eq!(a.iter().map(|p| p.0).collect::<HashSet<_>>().len(), a.len(), "each their number");
}

// Over all the days: from one to another, this share goes from 92 to 98 %.
#[test]
fn friends_do_not_lose_each_other() {
    let [along, near] = [|d: &Day| d.along, |d: &Day| d.near].map(|f| DAYS.iter().map(f).sum::<usize>());
    println!("{near} of {along} are close to their friend");
    assert!(near as f64 / along as f64 > 0.95, "{near} of {along} are close to their friend");
}

/// Those who leave together walk side by side, and stop together.
#[test]
fn friends_walk_together_and_stay_together_where_they_arrive() {
    let mut r = seeded_room("campus", 3);
    let (a, _) = join(&mut r, "Alice");
    let air = r.world.point_contents(r.players[&a].sim.origin);
    let mut with: HashMap<usize, usize> = HashMap::new(); // who has set off with whom
    let (mut walked, mut along, mut near, mut abreast, mut inside) = (0, 0, 0, 0, 0);
    let (mut arrived, mut together) = (0, 0);
    for _ in 0..900 {
        r.steps(64);
        let all = &people(&r).all;
        for (i, p) in all.iter().enumerate().filter(|(_, p)| p.walking()) {
            walked += 1;
            let Some(f) = p.friend() else { continue };
            with.insert(i, f);
            along += 1;
            let far = apart(p, &all[f]);
            near += usize::from(far < 90.0);
            abreast += usize::from((22.0..48.0).contains(&far));
            inside += usize::from(r.world.point_contents([p.x, p.y, p.z + 36.0]) != air);
        }
        with.retain(|&i, &mut f| {
            let (p, q) = (&all[i], &all[f]);
            if p.walking() || q.walking() {
                return p.place == q.place; // one of them has fled, or already goes elsewhere
            }
            arrived += 1;
            together += usize::from(p.is_with(q));
            false
        });
    }
    let share = |n: usize, of: usize| n as f64 / of as f64;
    println!("{along} of {walked} along, near {near}, abreast {abreast}, {together} of {arrived} together, {inside} in a wall");
    assert!(share(along, walked) > 0.2, "{along} of {walked} walk with somebody");
    assert!(share(abreast, along) > 0.6, "{abreast} of {along} are at their side, or right behind");
    assert!(arrived > 60 && share(together, arrived) > 0.9, "{together} of {arrived} stop together");
    assert_eq!(inside, 0, "times somebody walks in a wall");
}

/// Whoever speaks to one of them on their way is sometimes answered by both.
/// On eight campuses: on one, it depends on who meets whom.
#[test]
fn friends_answer_together_on_their_way_too() {
    let days: Vec<_> = (1..=8).map(|seed| std::thread::spawn(move || pairs_heard(seed))).collect();
    let heard: Vec<usize> = days.into_iter().map(|d| d.join().unwrap()).collect();
    assert!(heard.iter().sum::<usize>() >= 22, "{heard:?} pairs of 6 answer together");
}
fn pairs_heard(seed: u64) -> usize {
    let mut r = seeded_room("campus", seed);
    r.campus.as_mut().unwrap().people.curiosity = 0.0; // what they ask: tests/questions.rs
    let (a, ear) = join(&mut r, "Alice");
    let mut heard = 0;
    let mut met: HashSet<usize> = HashSet::new(); // whoever has just answered only says so
    for _ in 0..6 {
        // two who have just set off for somewhere far
        let two = |r: &Room| {
            let all = &people(r).all;
            let sets_off = |p: &Person| p.job == Job::Student && !p.is_telling(r.time) && p.length() - p.s > 2500.0;
            let new = |f: &usize, i| !met.contains(f) && !met.contains(&i);
            all.iter().enumerate().find_map(|(i, p)| p.friend().filter(|f| sets_off(p) && new(f, i)).map(|f| [i, f]))
        };
        let pair = (0..600).find_map(|_| {
            r.steps(64);
            two(&r)
        });
        let pair = pair.expect("somebody sets off with a friend");
        met.extend(pair);
        ear.forget();
        // once they are side by side
        for _ in 0..25 {
            let [p, q] = pair.map(|i| &people(&r).all[i]);
            if p.is_with(q) {
                break;
            }
            r.steps(64);
        }
        let all = &people(&r).all;
        let ids = pair.map(|i| all[i].id);
        let p = &all[pair[0]];
        let at = [p.x - cos(p.yaw.to_radians()) * 60.0, p.y - sin(p.yaw.to_radians()) * 60.0, p.z + 36.0];
        r.put(a, at);
        r.say(a, json!({ "t": "talk", "n": ids[0] }));
        r.steps(2);
        let both = ear.events("ev", "say").iter().any(|e| e["n"] == ids[0] && e["with"] == ids[1]);
        heard += usize::from(both);
        if both {
            // they stop for it, in a second even when one was running after the other
            r.steps(64);
            let pace = pair.map(|i| people(&r).all[i].pace_now());
            assert!(pace.iter().all(|p| *p < 8.0), "they stay to answer: {pace:?}");
        }
    }
    heard
}

/// On the lawns most sit in the grass: in a ring, with room for their legs, and nobody gets up to answer.
#[test]
fn on_the_lawns_one_sits_in_the_grass() {
    let mut r = seeded_room("campus", 5);
    r.campus.as_mut().unwrap().people.curiosity = 0.0;
    let (a, ear) = join(&mut r, "Alice");
    let on_lawn = |p: &Person| !p.walking() && GIF.paths.places[p.place].name.starts_with("Pelouse");
    let (mut lawn, mut seated, mut told) = (0, 0, 0);
    for minute in 0..12 {
        r.steps(64 * 60);
        let all: Vec<&Person> = people(&r).all.iter().filter(|p| on_lawn(p)).collect();
        lawn += all.len();
        for p in all.iter().filter(|p| p.on_ground()) {
            seated += 1;
            let does = if p.holds(r.time) { ["idle", "idle"] } else { ["ground", "tells"] };
            assert!(does.contains(&p.act), "minute {minute}: {} does « {} » in the grass", p.name, p.act);
            for q in all.iter().filter(|q| q.id != p.id && p.is_with(q)) {
                assert!(
                    q.on_ground() && apart(p, q) > 45.0,
                    "minute {minute}: {} and {}, {:.0} apart",
                    p.name,
                    q.name,
                    apart(p, q)
                );
            }
        }
        // one goes to one of them, from behind
        let Some((n, yaw, at)) = all
            .iter()
            .find(|p| p.on_ground() && p.until - r.time > 20_000.0)
            .map(|p| (p.id, p.yaw, [p.x - cos(p.yaw.to_radians()) * 60.0, p.y - sin(p.yaw.to_radians()) * 60.0, p.z + 36.0]))
        else {
            continue;
        };
        ear.forget();
        r.put(a, at);
        r.say(a, json!({ "t": "talk", "n": n }));
        r.steps(32);
        let p = people(&r).all.iter().find(|p| p.id == n).unwrap();
        if ear.events("ev", "say").iter().any(|e| e["n"] == n) {
            told += 1;
            assert_eq!((p.yaw, p.act), (yaw, "tells"), "{} gets up to answer", p.name);
        }
    }
    assert!(seated * 2 > lawn && seated > 20 && told > 4, "{seated} of {lawn} sit, {told} answer");
}

/// Nobody slides while they are still half on the ground: they turn, sit down, and only walk once they stand.
#[test]
fn one_gets_up_from_the_grass_before_one_walks() {
    let mut r = seeded_room("campus", 6);
    join(&mut r, "Alice");
    r.steps(64);
    type Was = (&'static str, [f64; 2], f64, f64); // what they did, where, towards where, and since when
    let mut was: Vec<Was> = people(&r).all.iter().map(|p| (p.act, [p.x, p.y], p.yaw, 0.0)).collect();
    let (mut up, mut down) = (0, 0);
    for _ in 0..64 * 60 * 12 / 4 {
        r.steps(4);
        for (p, was) in people(&r).all.iter().zip(&mut was) {
            let [low, before] = [p.act, was.0].map(|act| ["ground", "tells"].contains(&act));
            let moved = (p.x - was.1[0]).hypot(p.y - was.1[1]);
            if low && !before {
                down += 1;
                assert!(
                    was.0 == "idle" && (p.yaw - was.2).abs() < 1e-6 && r.time - was.3 > 400.0,
                    "{} sits down while « {} » for {:.0} ms, {} {} at {}",
                    p.name,
                    was.0,
                    r.time - was.3,
                    p.yaw,
                    was.2,
                    r.time
                );
            }
            if before && !low {
                up += 1;
                assert!(p.act == "idle" && p.holds(r.time + 1500.0), "{} leaves the grass with « {} »", p.name, p.act);
            }
            assert!(!(p.walking() && p.holds(r.time)) || moved < 1.0, "{} slides by {moved:.1} while getting up", p.name);
            let since = if p.act == was.0 { was.3 } else { r.time };
            *was = (p.act, [p.x, p.y], p.yaw, since);
        }
    }
    assert!(up > 20 && down > 20, "{down} sit down, {up} get up");
}
