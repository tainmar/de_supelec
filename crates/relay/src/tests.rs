use super::*;

/// Somebody who taps `off` ticks from each beat, and swipes as they should or not.
fn drink(team: &mut Team, off: i32, swipes: bool) -> u32 {
    let mut beat = team.beat;
    while team.done.is_none() {
        let tap = if team.is_last() && swipes { Tap::Pass(WAYS[team.glass]) } else { Tap::Sip };
        let glass = team.glass;
        team.tap(beat.saturating_add_signed(off), tap).expect("a tap on a beat counts");
        beat = if team.glass == glass { beat + PACES[team.pace] } else { team.beat };
        assert!(beat < 3 * LONGEST);
    }
    team.done.unwrap()
}

#[test]
fn six_glasses_on_the_beat_take_forty_one_seconds_and_a_beginner_a_minute() {
    let mut team = Team::new(0);
    let done = drink(&mut team, 0, true);
    assert_eq!((team.perfect, team.kept, team.pace), (36, 6, 5));
    assert!((40.0..41.5).contains(&(done as f32 / RATE as f32)), "{done}");
    let slow = drink(&mut Team::new(0), 5, true);
    assert!((50.0..65.0).contains(&(slow as f32 / RATE as f32)), "{slow}");
}

#[test]
fn a_sip_is_worth_what_its_distance_to_the_beat_says() {
    let first = Team::new(100).beat;
    assert_eq!(first, 380);
    for (off, verdict, left) in [
        (0, Verdict::Perfect, 50),
        (-3, Verdict::Perfect, 50),
        (6, Verdict::Good, 53),
        (-12, Verdict::Poor, 55),
        (13, Verdict::Stray, 56),
        (-35, Verdict::Stray, 56),
    ] {
        let mut team = Team::new(100);
        let told = team.tap(first.saturating_add_signed(off), Tap::Sip).unwrap();
        assert_eq!((told.verdict, team.left), (verdict, left), "{off} ticks away");
    }
    assert_eq!(Team::new(100).tap(first - 36, Tap::Sip), None, "nobody drinks before the first beat");
}

#[test]
fn a_second_tap_on_the_same_beat_chokes_and_spoils_the_next_sip() {
    let mut team = Team::new(0);
    let beat = team.beat;
    team.tap(beat, Tap::Sip);
    assert_eq!(team.tap(beat + 9, Tap::Sip).unwrap().verdict, Verdict::Choked);
    assert_eq!(team.left, 50, "it empties nothing");
    assert_eq!(team.tap(beat + 70, Tap::Sip).unwrap().verdict, Verdict::Stray);
    assert_eq!(team.tap(beat + 140, Tap::Sip).unwrap().verdict, Verdict::Perfect, "and it is over");
}

#[test]
fn a_beat_let_go_costs_a_beat_and_a_tap_that_arrives_late_still_counts_for_its_own() {
    let mut team = Team::new(0);
    let beat = team.beat;
    team.tap(beat, Tap::Sip);
    assert_eq!(team.tap(beat + 3 * 70, Tap::Sip).unwrap().verdict, Verdict::Perfect);
    assert_eq!(team.left, 40);
    assert_eq!(team.tap(beat + 70, Tap::Sip), None, "nobody goes back in time");
}

#[test]
fn a_handover_on_the_beat_makes_them_faster_and_anything_else_starts_from_nothing() {
    for (tap, off, kept) in [
        (Tap::Pass(Way::Right), 6, true),
        (Tap::Pass(Way::Right), 7, false),
        (Tap::Pass(Way::Left), 0, false),
        (Tap::Sip, 0, false),
    ] {
        let mut team = Team { left: 10, pace: 2, ..Team::new(0) };
        let beat = team.beat;
        assert_eq!(team.tap(beat + off, tap).unwrap().passed, Some(kept), "{tap:?} {off}");
        assert_eq!((team.glass, team.left, team.pace), (1, GLASS, if kept { 3 } else { 0 }));
        assert_eq!(team.beat, beat + GAP * PACES[team.pace], "from the beat, not from the tap");
        assert_eq!(team.tap(beat + off + 10, Tap::Sip), None, "the glass is on its way");
    }
}

#[test]
fn hammering_the_screen_is_the_worst_way_to_play() {
    let mut masher = Team::new(0);
    let mut tick = masher.beat - 30;
    while masher.done.is_none() && tick < 3 * LONGEST {
        masher.tap(tick, Tap::Pass(WAYS[masher.glass]));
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
        (58.0..63.0).contains(&easy) && (47.0..50.5).contains(&middle) && (42.5..45.0).contains(&hard),
        "{easy} {middle} {hard}"
    );
    assert!(often > 0.8, "{often}");
}

#[test]
fn the_first_with_six_empty_glasses_wins_even_when_their_last_tap_arrives_second() {
    let mut race = Race::new(0, 1);
    for team in &mut race.teams {
        *team = Team { glass: 5, left: 10, beat: 600, ..Team::new(0) };
    }
    race.tick = 603;
    race.teams[1].tap(603, Tap::Pass(Way::Up));
    race.step([None, None]);
    assert_eq!(race.end, None);
    race.tick = 615;
    race.teams[0].tap(601, Tap::Pass(Way::Up)); // it took a while to come
    race.step([None, None]);
    assert_eq!(race.end, Some(Some(0)));
}

#[test]
fn a_race_ends_whatever_happens() {
    let mut race = Race::new(500, 1);
    race.teams[1].tap(780, Tap::Sip);
    while race.end.is_none() {
        race.step([None, None]);
        assert!(race.tick <= 500 + LONGEST);
    }
    assert_eq!(race.end, Some(Some(1)), "whoever drank the most");
    assert_eq!(Race { end: None, ..Race::new(0, 1) }.winner(), None, "and nobody when nobody did");
}
