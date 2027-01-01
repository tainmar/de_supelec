use super::*;

/// A room around a table: it counts how long each stays still, and hands over the taps.
struct Room {
    table: Table,
    still: [u32; 2 * TEAM],
    number: u32,
    ends: Vec<(Value, Vec<(usize, bool)>)>,
    said: Vec<Value>,
}

impl Room {
    fn new(level: u8) -> Room {
        let mut table = Table::new(5);
        table.open(5, Some(level));
        Room { table, still: [0; 2 * TEAM], number: 0, ends: vec![], said: vec![] }
    }

    fn enter(&mut self, team: Option<u8>) -> usize {
        self.table.sit(&Guest { name: "A".into(), look: "eleve4".into(), team }).unwrap()
    }

    fn tap(&mut self, slot: usize, tick: u32, kind: u8, trip: Option<u64>) {
        self.number += 1;
        let mut bytes = self.number.to_le_bytes().to_vec();
        bytes.extend(tick.to_le_bytes());
        bytes.push(kind);
        self.table.hear(slot, &bytes, trip.map(Duration::from_millis));
    }

    /// Whoever is in `busy` drinks when it is up to them, `off` ticks after each beat, and holds the long gulps to their end.
    fn play(&mut self, busy: &[usize], off: u32, until: impl Fn(&Table) -> bool) {
        while !until(&self.table) {
            for side in 0..2 {
                let (team, tick) = (self.table.race.teams[side], self.table.race.tick);
                let Some(slot) = self.table.holder(side).filter(|s| busy.contains(s)) else { continue };
                if self.table.race.end.is_some() || tick < off {
                    continue;
                }
                if let Some(held) = team.held {
                    if tick == held.until + off {
                        self.tap(slot, tick, 1, Some(20));
                    }
                } else if team.beat_of(tick - off) == Some(tick - off) {
                    self.tap(slot, tick, 0, Some(20));
                }
            }
            self.tick();
        }
    }

    fn tick(&mut self) {
        for slot in 0..2 * TEAM {
            if self.table.people[slot].is_some() {
                self.still[slot] = if self.table.hands(slot, false) { 0 } else { self.still[slot] + 1 };
                self.table.away(slot, self.still[slot] > Table::DOZE * Table::RATE);
            }
        }
        for word in self.table.step() {
            match word {
                Word::End(words, outcomes) => self.ends.push((words, outcomes.iter().map(|o| (o.slot, o.won)).collect())),
                Word::ToAll(words) => self.said.push(words),
                Word::Roster => (),
            }
        }
    }
}

const OVER: fn(&Table) -> bool = |t| t.race.end.is_some();

#[test]
fn alone_one_drinks_for_three_and_beats_the_first_year_students() {
    let mut room = Room::new(0);
    let me = room.enter(None);
    assert_eq!(me, 0);
    room.play(&[me], 1, OVER);
    let (words, outcomes) = &room.ends[0];
    assert_eq!((words["won"].as_u64(), outcomes.as_slice()), (Some(0), &[(me, true)][..]));
    assert_eq!(words["perfect"][0], 42, "four glasses of nine sips and a long gulp, two in one gulp");

    // another one at once, harder
    room.table.asked(me, &json!({ "t": "again", "level": 2 }));
    room.tick();
    assert!(room.table.race.end.is_none() && room.table.level == 2 && room.table.race.teams[0].glass == 0);
}

#[test]
fn two_against_each_other_and_each_their_glasses_when_they_are_more() {
    let mut room = Room::new(0);
    let (a, b) = (room.enter(None), room.enter(None));
    assert_eq!((a / TEAM, b / TEAM), (0, 1), "a duel");
    let c = room.enter(Some(0));
    let turns = |room: &mut Room| -> Vec<Option<usize>> {
        (0..GLASSES).map(|glass| (room.table.race.teams[0].glass = glass, room.table.holder(0)).1).collect()
    };
    assert_eq!(turns(&mut room), [a, c, a, c, a, c].map(Some));
    let d = room.enter(Some(0));
    assert_eq!(turns(&mut room), [a, c, d, d, c, a].map(Some));
    assert_eq!(room.enter(Some(0)) / TEAM, 1, "no fourth on the same side");
}

#[test]
fn the_next_race_waits_for_whoever_still_reads_how_it_ended() {
    let mut room = Room::new(0);
    let (a, b) = (room.enter(None), room.enter(None));
    room.play(&[a, b], 1, OVER);
    (0..6 * RATE).for_each(|_| room.tick()); // longer than one may stay still during a race
    room.table.asked(a, &json!({ "t": "again" }));
    room.tick();
    assert!(room.table.race.end.is_some(), "the other one has not asked yet");
    (0..PATIENCE - 2).for_each(|_| room.tick());
    assert!(room.table.race.end.is_some());
    (0..2).for_each(|_| room.tick());
    assert!(room.table.race.end.is_none(), "and is not waited for longer than that");
}

#[test]
fn the_others_are_told_who_wants_another_race_and_when_it_starts() {
    let mut room = Room::new(0);
    let (a, b) = (room.enter(None), room.enter(None));
    room.play(&[a, b], 1, OVER);
    room.said.clear();
    room.table.asked(b, &json!({ "t": "again" }));
    (0..RATE).for_each(|_| room.tick());
    assert_eq!(room.said, [json!({ "t": "asked", "slot": b, "in": PATIENCE / RATE })], "once");
    room.table.asked(a, &json!({ "t": "again" }));
    room.tick();
    assert_eq!(room.said[1]["t"], "start", "both want it: nothing to wait for");
}

#[test]
fn drinking_badly_is_worth_more_than_sleeping_and_a_team_does_not_pay_for_one_who_sleeps() {
    // glasses emptied by our side against the first-year students, on average; everybody taps `off` ticks after the beat
    let glasses = |people: usize, busy: &[usize], off: u32| -> f64 {
        let all: u64 = (0..60)
            .map(|seed| {
                let mut room = Room::new(0);
                (0..people).for_each(|_| assert!(room.enter(Some(0)) < TEAM));
                room.table.race = Race::new(0, seed);
                room.play(busy, off, OVER);
                room.ends[0].0["glasses"][0].as_u64().unwrap()
            })
            .sum();
        all as f64 / 60.0
    };
    let (asleep, badly, stray) = (glasses(1, &[], 0), glasses(1, &[0], 9), glasses(1, &[0], 20));
    assert!(asleep + 0.3 < badly && asleep < stray + 0.5, "asleep {asleep}, badly {badly}, beside the beat {stray}");
    let (both, one) = (glasses(2, &[0, 1], 5), glasses(2, &[0], 5));
    assert!(one > 4.4, "two awake {both}, one of them asleep {one}: a student of the level drinks for them");
}

#[test]
fn whoever_lets_go_is_replaced_until_they_touch_again_and_wins_nothing_asleep() {
    let mut room = Room::new(2);
    let me = room.enter(None);
    room.play(&[], 0, |t| t.people[me].as_ref().unwrap().away);
    let glass = room.table.race.teams[0].glass;
    room.play(&[], 0, |t| t.race.teams[0].glass > glass);
    room.tap(me, room.table.race.tick, 0, None);
    assert!(!room.table.people[me].as_ref().unwrap().away);
    room.play(&[], 0, OVER);
    assert_eq!(room.ends[0].1, []);
}

#[test]
fn a_tap_is_judged_when_it_was_meant_as_far_as_the_network_explains_it() {
    // milliseconds there and back, how many ticks ago it was, whether it is believed
    for (trip, ago, believed) in [(Some(100), 12, true), (Some(100), 13, false), (None, 30, true), (Some(5000), 61, false)] {
        let mut room = Room::new(0);
        let me = room.enter(None);
        let beat = room.table.race.teams[0].beat;
        room.play(&[], 0, |t| t.race.tick == beat + ago);
        room.tap(me, beat, 0, trip);
        let told = room.table.race.teams[0].told.unwrap();
        assert_eq!(told.tick == beat, believed, "{trip:?} {ago}");
        assert!(believed == (told.verdict == Verdict::Perfect));
    }
    let mut room = Room::new(0);
    let me = room.enter(None);
    let beat = room.table.race.teams[0].beat;
    room.play(&[], 0, |t| t.race.tick == beat - 20);
    room.tap(me, beat, 0, Some(1000));
    assert_eq!(room.table.race.teams[0].told.unwrap().tick, beat - 20, "nobody taps in the future");
}

#[test]
fn whoever_comes_early_starts_the_race_again_with_the_others_and_later_waits_for_the_next() {
    let mut room = Room::new(0);
    let a = room.enter(None);
    room.play(&[a], 0, |t| t.race.teams[0].left < GLASS);
    let b = room.enter(None);
    assert_eq!(room.table.race.teams[0].left, GLASS);
    assert_eq!(room.table.holder(1), Some(b));
    room.play(&[a, b], 0, |t| t.race.teams[0].glass == 2);
    let c = room.enter(Some(1));
    assert_eq!((room.table.race.teams[0].glass, room.table.roster()["waits"].clone()), (2, json!([c])));
    room.play(&[a, b], 0, OVER);
    assert!(room.ends[0].1.iter().all(|o| o.0 != c));
    room.play(&[], 0, |t| t.race.end.is_none());
    assert_eq!(room.table.on(1).collect::<Vec<_>>(), [b, c], "the next one starts by itself, with them");
}

#[test]
fn the_state_says_all_and_goes_out_at_once_after_a_tap() {
    let mut room = Room::new(1);
    let me = room.enter(None);
    let beat = room.table.race.teams[0].beat;
    room.play(&[], 0, |t| t.race.tick == beat + 1);
    let mut quiet = 0;
    while !room.table.is_due() || room.table.send {
        room.tick();
        quiet += 1;
        assert!(quiet < 20);
    }
    room.tick();
    assert!(!room.table.is_due());
    let tick = room.table.race.tick;
    room.tap(me, tick, 0, None);
    room.tick();
    assert!(room.table.is_due());
    let mut out = vec![];
    room.table.write(&mut out);
    assert_eq!(out.len(), 10 + 2 * 18);
    assert_eq!(out[..4], (tick + 1).to_le_bytes());
    assert_eq!((out[8], out[9], out[10]), (255, 1, 0));
    assert_eq!(out[20 + 1], me as u8, "who drinks");
    assert_eq!(out[22..26], tick.to_le_bytes(), "and their tap");
}

#[test]
fn six_bodies_never_wear_the_same_clothes_and_people_keep_theirs() {
    for seed in 0..40 {
        let mut table = Table::new(seed);
        table.open(seed, None);
        for look in ["eleve4", "eleve4", "prof1"] {
            table.sit(&Guest { name: String::new(), look: look.into(), team: None });
        }
        let mut looks = table.looks.to_vec();
        assert!(looks.contains(&"eleve4") && looks.contains(&"prof1"));
        assert_eq!(looks.iter().filter(|l| l.starts_with("prof")).count(), 1, "the computers are students: {:?}", table.looks);
        looks.sort();
        looks.dedup();
        assert_eq!(looks.len(), 6, "{:?}", table.looks);
    }
}
