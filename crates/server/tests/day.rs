//! A day of the campus: where its people are at each hour, and how they get there. crates/server/src/day.rs, people.rs.
mod common;
use common::{Drive, join, seeded_room};
use server::day::Hour;
use server::people::{PATHS, Person};
use server::room::Room;
use sim::math::hypot;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

const SOUTH: [&str; 2] = ["Parvis", "Entrée sud"];

/// One day of a campus, watched once a second by somebody who has just arrived and does not move.
struct Day {
    /// second by second: the hour, how long it still lasts (ms), and how many have arrived in each place
    places: Vec<(Hour, f64, HashMap<&'static str, usize>)>,
    /// how many can be seen from where one arrives
    south: Vec<usize>,
    /// how long each of the queue has waited in it, once served (s)
    waited: Vec<usize>,
    /// what should never happen, with the second and who
    wrong: Vec<String>,
    /// those who stand in somebody else, with the second and where
    inside: Vec<String>,
    /// how many times somebody walks, and how many of those on somebody else
    walked: usize,
    bumped: usize,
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
    let mut day = Day { places: vec![], south: vec![], waited: vec![], wrong: vec![], inside: vec![], walked: 0, bumped: 0 };
    let mut since: HashMap<usize, usize> = HashMap::new(); // in the queue, from which second
    let mut still: HashMap<usize, (f64, f64, usize)> = HashMap::new(); // where somebody who walks was last seen to move
    let mut close: HashMap<(usize, usize), usize> = HashMap::new(); // two who stand in each other, last seen at which second
    for s in 0..1350 {
        for _ in 0..4 {
            r.steps(16);
            let all = &people(&r).all;
            for (i, p) in all.iter().enumerate().filter(|(_, p)| p.walking()) {
                day.walked += 1;
                day.bumped += usize::from(all.iter().enumerate().any(|(j, q)| j != i && apart(p, q) < 14.0));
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
            if let Some(q) = standing[..k].iter().find(|q| apart(p, q) < 16.0)
                && close.insert((p.id, q.id), s).is_some_and(|before| before + 1 == s)
            {
                let [here, there] = [p, q].map(|p| &PATHS.places[p.place].name);
                day.inside.push(format!("{s}: {} of {here} in {} of {there}", p.name, q.name));
            }
        }
        let mut places = HashMap::new();
        for p in now.all.iter().filter(|p| !p.walking()) {
            *places.entry(PATHS.places[p.place].name.as_str()).or_default() += 1;
        }
        day.places.push((now.hour, now.hour_ends - now.time, places));
        let seen = |p: &&Person| {
            hypot(&[p.x - eye[0], p.y - eye[1]]) < 1300.0 && r.world.trace_line(eye, [p.x, p.y, p.z + 60.0]).fraction > 0.99
        };
        day.south.push(now.all.iter().filter(seen).count());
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
    fn at(&self, hour: Hour, places: &[&str]) -> f64 {
        let last: Vec<_> = self.places.iter().filter(|(h, left, _)| *h == hour && *left < 60_000.0).collect();
        assert!(last.len() >= 30, "{hour:?} lasts {} s", last.len());
        let there = |all: &HashMap<&str, usize>| places.iter().map(|p| all.get(p).copied().unwrap_or(0)).sum::<usize>();
        last.iter().map(|(_, _, all)| there(all)).sum::<usize>() as f64 / last.len() as f64
    }
}

#[test]
fn every_hour_has_its_places() {
    let class = Hour::Class(["Amphi Boucherot", "Amphi Ferrié"]);
    let clubs =
        ["Couloir des assos", "BDE", "Gymnase", "Salle de muscu", "J2S", "BDA", "BDS", "Court-Circuit", "Terrain de basket"];
    let home = ["Résidence A", "Résidence B", "Résidence C", "Résidence D", "Résidence I"];
    // one campus is not the other: what is usual is told from all of them, and none is without half of it
    let usual = |hour: Hour, places: &[&str]| DAYS.iter().map(|day| day.at(hour, places)).sum::<f64>() / DAYS.len() as f64;
    for (hour, places, least) in [
        (Hour::Break, &["Cafétéria", "Hall bleu", "Grand hall"][..], 25.0),
        (class, &["Amphi Boucherot", "Amphi Ferrié"], 28.0),
        (Hour::Class(["Amphi Blondel", "Amphi Mesny"]), &["Amphi Blondel", "Amphi Mesny"], 25.0),
        (class, &["La fosse"], 3.0),
        (Hour::Lunch, &["Restaurant U"], 10.0),
        (Hour::Clubs, &clubs, 24.0),
        (Hour::Evening, &home, 8.5),
        (Hour::Evening, &["La coopé", "La poly"], 4.0),
        (Hour::Morning, &["Cafétéria", "Parvis", "Entrée sud"], 13.0),
    ] {
        let there = usual(hour, places);
        assert!(there >= least, "{hour:?}: {there:.1} in {places:?}");
        for (n, day) in DAYS.iter().enumerate() {
            let there = day.at(hour, places);
            assert!(there >= least / 2.0, "day {n}, {hour:?}: {there:.1} in {places:?}");
        }
        let mut others = [Hour::Break, class, Hour::Lunch, Hour::Clubs, Hour::Evening].into_iter().filter(|h| *h != hour);
        if hour != Hour::Morning {
            assert!(others.any(|h| usual(h, places) < there * 0.6), "{places:?} are as full at any hour");
        }
    }
    for (n, day) in DAYS.iter().enumerate() {
        assert_eq!(day.at(class, &["Amphi Blondel", "Amphi Mesny", "Amphi Janet"]), 0.0, "nobody where there is no class");
        let party = day.at(Hour::Evening, &["La coopé", "La poly"]);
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
