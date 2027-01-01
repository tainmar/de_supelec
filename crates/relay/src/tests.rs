use super::*;

/// Somebody who taps `off` ticks from each beat, and keeps the finger down on the long gulps until it is due to leave, or not.
fn drink(team: &mut Team, off: i32, holds: bool) -> u32 {
    let mut beat = team.beat;
    while team.done.is_none() {
        let glass = team.glass;
        let down = beat.saturating_add_signed(off);
        team.tap(down, Tap::Down).expect("a tap on a beat counts");
        if let Some(held) = team.held {
            team.tap(if holds { held.until.saturating_add_signed(off) } else { down + 4 }, Tap::Up)
                .expect("a finger that is down can leave");
        }
        beat = if team.glass == glass { beat + PACES[team.pace] } else { team.beat };
        assert!(beat < 3 * LONGEST);
    }
    team.done.unwrap()
}

#[test]
fn six_glasses_on_the_beat_take_forty_seconds_and_a_beginner_under_a_minute() {
    let mut team = Team::new(0);
    let done = drink(&mut team, 0, true);
    // four glasses of nine sips and a long one, then two in one gulp each
    assert_eq!((team.perfect, team.kept, team.pace), (4 * 10 + 2, 6, 5));
    assert!((39.5..41.0).contains(&(done as f32 / RATE as f32)), "{done}");
    let slow = drink(&mut Team::new(0), 5, true);
    assert!((42.0..60.0).contains(&(slow as f32 / RATE as f32)), "{slow}");
    // who never keeps a handover stays at the first pace, and still ends within the minute
    let mut plain = Team::new(0);
    let never = drink(&mut plain, 0, false);
    assert_eq!((plain.kept, plain.pace), (0, 0));
    assert!((50.0..60.0).contains(&(never as f32 / RATE as f32)), "{never}");
}

#[test]
fn the_taps_come_faster_and_their_windows_never_touch() {
    assert!(PACES.windows(2).all(|p| p[1] < p[0]));
    let (first, last) = (f64::from(RATE) / f64::from(PACES[0]), f64::from(RATE) / f64::from(PACES[5]));
    assert!((1.25..1.5).contains(&first) && (2.2..2.6).contains(&last), "{first} then {last} taps a second");
    assert!(WINDOWS[2] < PACES[5] / 2, "a tap belongs to two beats");
    assert!(
        WINDOWS[0] >= 3 && WINDOWS[1] >= 6 && RELEASE >= WINDOWS[1],
        "a thumb needs a twentieth of a second, and a tenth to hand over"
    );
}

#[test]
fn a_sip_is_worth_what_its_distance_to_the_beat_says() {
    let first = Team::new(100).beat;
    assert_eq!(first, 100 + 3 * 46);
    for (off, verdict, left) in [
        (0, Verdict::Perfect, 90),
        (-3, Verdict::Perfect, 90),
        (6, Verdict::Good, 93),
        (-9, Verdict::Poor, 95),
        (10, Verdict::Stray, 96),
        (-22, Verdict::Stray, 96),
    ] {
        let mut team = Team::new(100);
        let told = team.tap(first.saturating_add_signed(off), Tap::Down).unwrap();
        assert_eq!((told.verdict, team.left, told.held), (verdict, left, false), "{off} ticks away");
    }
    assert_eq!(Team::new(100).tap(first - 24, Tap::Down), None, "nobody drinks before the first beat");
    assert_eq!(Team::new(100).tap(first, Tap::Up), None, "a finger that leaves a sip does nothing");
}

#[test]
fn a_second_tap_on_the_same_beat_chokes_and_spoils_the_next_sip() {
    let mut team = Team::new(0);
    let (beat, every) = (team.beat, PACES[0]);
    team.tap(beat, Tap::Down);
    assert_eq!(team.tap(beat + 9, Tap::Down).unwrap().verdict, Verdict::Choked);
    assert_eq!(team.left, 90, "it empties nothing");
    assert_eq!(team.tap(beat + every, Tap::Down).unwrap().verdict, Verdict::Stray);
    assert_eq!(team.tap(beat + 2 * every, Tap::Down).unwrap().verdict, Verdict::Perfect, "and it is over");
}

#[test]
fn a_beat_let_go_costs_a_beat_and_a_tap_that_arrives_late_still_counts_for_its_own() {
    let mut team = Team::new(0);
    let (beat, every) = (team.beat, PACES[0]);
    team.tap(beat, Tap::Down);
    assert_eq!(team.tap(beat + 3 * every, Tap::Down).unwrap().verdict, Verdict::Perfect);
    assert_eq!(team.left, 80);
    assert_eq!(team.tap(beat + every, Tap::Down), None, "nobody goes back in time");
}

#[test]
fn the_end_of_a_glass_is_a_finger_kept_down_and_the_glass_comes_down_when_it_leaves() {
    // down on the beat, ticks from the beat it is due to leave on, whether it is handed over on the beat
    for (down, up, kept) in
        [(0, 0, true), (6, 8, true), (-6, -8, true), (7, 0, false), (0, 9, false), (0, -9, false), (0, -30, false)]
    {
        let mut team = Team { left: 10, pace: 2, ..Team::new(0) };
        let (beat, every) = (team.beat, PACES[2]);
        let told = team.tap(beat.saturating_add_signed(down), Tap::Down).unwrap();
        assert_eq!(
            (told.held, told.passed, team.glass, team.left),
            (true, None, 0, 10),
            "the glass is at the mouth until the finger leaves"
        );
        assert_eq!(team.held.unwrap().until, beat + every);
        assert_eq!(team.tap(beat + 20, Tap::Down), None, "one finger is enough");
        let told = team.tap((beat + every).saturating_add_signed(up), Tap::Up).unwrap();
        assert_eq!((told.passed, told.held), (Some(kept), false), "{down} {up}");
        assert_eq!((team.glass, team.left, team.pace, team.held), (1, GLASS, if kept { 3 } else { 0 }, None));
        assert_eq!(
            team.beat,
            beat + every + GAP * PACES[team.pace],
            "from the beat, not from the finger: leaving early wins no time"
        );
        assert_eq!(team.tap(beat + every + 12, Tap::Down), None, "the glass is on its way");
    }
}

#[test]
fn a_finger_that_never_leaves_is_late_the_same_way_for_whoever_decides() {
    let mut team = Team { left: 10, pace: 1, ..Team::new(0) };
    let until = team.beat + PACES[1];
    team.tap(team.beat, Tap::Down);
    team.lapse(until + RELEASE + LATE);
    assert!(team.held.is_some(), "a tap on its way may still be in time");
    let mut late = team;
    let told = late.tap(until + RELEASE + 5, Tap::Up).unwrap();
    team.lapse(until + RELEASE + LATE + 1);
    assert_eq!(team.told.unwrap(), told, "put down for them, or let go too late: the same");
    assert_eq!((told.tick, told.passed, team.pace), (until + RELEASE + 1, Some(false), 0));
}

#[test]
fn at_full_speed_the_throat_is_blocked_and_a_glass_is_one_long_gulp() {
    let mut team = Team { glass: 4, pace: GLOTTE, ..Team::new(0) };
    let (beat, every) = (team.beat, PACES[GLOTTE]);
    assert_eq!(
        (team.long(), Team { pace: GLOTTE - 1, ..team }.long(), Team { left: 10, ..team }.long()),
        (Some(BLOCK), None, Some(1))
    );
    assert!(team.tap(beat, Tap::Down).unwrap().held);
    assert_eq!(team.tap(beat + BLOCK * every + 2, Tap::Up).unwrap().passed, Some(true));
    assert_eq!((team.glass, team.pace, team.beat), (5, 5, beat + BLOCK * every + PACES[5]));
    assert!(BLOCK + GAP < u32::from(GLASS / SIPS[0]) + 1 + GAP, "it is faster than sips");
    // let go too early, and the speed is lost: the next glass is sips again, and starts no sooner
    let mut team = Team { glass: 4, pace: GLOTTE, ..Team::new(0) };
    team.tap(beat, Tap::Down);
    assert_eq!(team.tap(beat + 30, Tap::Up).unwrap().passed, Some(false));
    assert_eq!((team.pace, team.long(), team.beat), (0, None, beat + BLOCK * every + PACES[0]));
    // a glass that was begun in sips is finished in sips
    let begun = Team { pace: GLOTTE, left: 90, ..Team::new(0) };
    assert_eq!(begun.long(), None);
}

#[test]
fn the_last_glass_is_not_finished_sooner_by_letting_go_early() {
    let mut team = Team { glass: 5, left: 10, ..Team::new(0) };
    let until = team.beat + PACES[0];
    team.tap(team.beat, Tap::Down);
    team.tap(team.beat + 5, Tap::Up);
    assert_eq!(team.done, Some(until));
}

#[test]
fn hammering_the_screen_is_the_worst_way_to_play() {
    let mut masher = Team::new(0);
    let mut tick = masher.beat - 20;
    while masher.done.is_none() && tick < 3 * LONGEST {
        masher.tap(tick, Tap::Down);
        masher.tap(tick + 3, Tap::Up);
        tick += 7;
    }
    assert!(masher.done.is_none_or(|t| t > LONGEST), "{:?}", masher.done);
}

/// How long the computers take, on average, and who wins between two levels.
fn races(levels: [usize; 2], n: u32) -> ([f64; 2], f64) {
    let (mut time, mut wins) = ([0.0; 2], 0.0);
    for seed in 0..n {
        let mut race = Race::new(1000, seed * 7919);
        while race.end.is_none() {
            race.step(levels.map(|level| Some(SPREAD[level])));
        }
        wins += f64::from(u8::from(race.end == Some(Some(0))));
        // the loser too, up to the end of its glasses
        while race.teams.iter().any(|t| t.done.is_none()) {
            race.end = None;
            race.step(levels.map(|level| Some(SPREAD[level])));
        }
        for (t, team) in race.teams.iter().enumerate() {
            time[t] += f64::from(team.done.unwrap() - 1000) / f64::from(RATE) / f64::from(n);
        }
    }
    (time, wins / f64::from(n))
}

#[test]
fn three_levels_of_computers_a_beginner_beats_the_first_and_nobody_the_last_without_work() {
    let ([easy, middle], _) = races([0, 1], 300);
    let ([hard, _], often) = races([2, 1], 300);
    assert!(
        (52.0..58.0).contains(&easy) && (45.0..49.0).contains(&middle) && (41.0..44.0).contains(&hard),
        "{easy} {middle} {hard}"
    );
    assert!(often > 0.8, "{often}");
}

#[test]
fn the_first_with_six_empty_glasses_wins_even_when_their_last_tap_arrives_second() {
    let mut race = Race::new(0, 1);
    for team in &mut race.teams {
        *team = Team { glass: 5, left: 10, beat: 600, ..Team::new(0) };
        team.tap(600, Tap::Down);
    }
    let until = 600 + PACES[0];
    race.tick = until + 3;
    race.teams[1].tap(until + 3, Tap::Up);
    race.step([None, None]);
    assert_eq!(race.end, None);
    race.tick = until + 15;
    race.teams[0].tap(until + 1, Tap::Up); // it took a while to come
    race.step([None, None]);
    assert_eq!(race.end, Some(Some(0)));
}

#[test]
fn a_race_ends_whatever_happens() {
    let mut race = Race::new(500, 1);
    let beat = race.teams[1].beat;
    race.teams[1].tap(beat, Tap::Down);
    while race.end.is_none() {
        race.step([None, None]);
        assert!(race.tick <= 500 + LONGEST);
    }
    assert_eq!(race.end, Some(Some(1)), "whoever drank the most");
    assert_eq!(Race { end: None, ..Race::new(0, 1) }.winner(), None, "and nobody when nobody did");
}
