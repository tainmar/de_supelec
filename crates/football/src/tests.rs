use crate::*;

fn play(m: &mut Match, seconds: f32, mut each: impl FnMut(&Match)) {
    for _ in 0..(seconds * TICK_RATE as f32) as u32 {
        m.step();
        each(m);
    }
}

#[test]
fn bots_play_a_whole_match() {
    let (mut goals, mut saves, mut shots, mut passes, mut tackles) = (0, 0, 0, 0, 0);
    let mut wins = [0; 2];
    let games = 100;
    for seed in 0..games {
        let mut m = Match::new(seed * 7919 + 1);
        let mut score = [0, 0];
        play(&mut m, 325.0, |m| {
            for e in &m.events {
                match e {
                    Event::Goal { .. } => goals += 1,
                    Event::Save { .. } => saves += 1,
                    Event::Kick { .. } if m.ball.shot => shots += 1,
                    Event::Kick { .. } => passes += 1,
                    Event::Tackle { .. } => tackles += 1,
                    Event::End => score = m.score,
                    _ => {}
                }
            }
            let b = &m.ball;
            assert!(
                b.pos.0.abs() <= WALL_X && b.pos.1.abs() <= WALL_Y && b.z.is_finite() && b.z >= BALL_R - 1e-3,
                "ball out: {b:?}"
            );
            for p in &m.players {
                assert!(p.pos.0.abs() <= WALL_X && p.pos.1.abs() <= WALL_Y && p.vel.len() < 12.0, "player out: {p:?}");
            }
        });
        wins[(score[1] > score[0]) as usize] += (score[0] != score[1]) as u32;
    }
    let per = |n: i32| n as f32 / games as f32;
    println!(
        "per match: goals {:.1} shots {:.1} saves {:.1} passes {:.0} tackles {:.0}; wins {wins:?}",
        per(goals),
        per(shots),
        per(saves),
        per(passes),
        per(tackles)
    );
    assert!((2.0..12.0).contains(&per(goals)), "goals per match: {}", per(goals));
    assert!(per(passes) > 25.0, "passes per match: {}", per(passes));
}

#[test]
fn the_warm_up_lasts_half_a_minute_and_does_not_count() {
    let mut m = Match::new(9);
    m.join(None);
    m.ball = Ball { pos: V2(GOAL_X, 0.0), z: 1.0, vel: V2(20.0, 0.0), owner: None, touched: 1, ..m.ball };
    m.players[5].pos = V2(0.0, 8.0);
    let mut net = false;
    play(&mut m, 0.2, |m| net |= m.events.contains(&Event::Net));
    assert!(net, "the goal was seen");
    assert_eq!((m.phase, m.score), (Phase::Warmup, [0, 0]));
    let mut left = 0;
    while m.phase == Phase::Warmup {
        m.step();
        left += 1;
    }
    assert!((25 * TICK_RATE..=30 * TICK_RATE + 1).contains(&left), "{left} ticks");
    assert_eq!((m.phase, m.score, m.clock), (Phase::Kickoff, [0, 0], HALF_TIME));
    assert_eq!(m.ball.pos, V2::ZERO);

    // the eighth one was the last to wait for
    let mut m = Match::new(9);
    for _ in 0..8 {
        assert!(m.phase_t > 20.0);
        m.join(None).unwrap();
    }
    assert!(m.phase_t <= 3.0);
}

/// The ball never stays where nobody goes for it.
#[test]
fn the_ball_is_never_forgotten() {
    for seed in 0..30 {
        let mut m = Match::new(seed * 31 + 5);
        let mut idle = 0.0f32;
        play(&mut m, 280.0, |m| {
            idle = if m.phase == Phase::Play && m.ball.owner.is_none() && m.ball.vel.len() < 0.5 { idle + DT } else { 0.0 };
            assert!(idle < 4.0, "seed {seed}: ball left at {:?}", m.ball.pos);
        });
    }
}

#[test]
fn the_state_survives_the_network() {
    let mut m = Match::new(3);
    m.join(None);
    m.join(None);
    m.set_input(0, Input { dir: V2(0.7, 0.2), buttons: button::SPRINT });
    play(&mut m, 20.0, |_| {});
    let mut bytes = Vec::new();
    m.write(&mut bytes);
    println!("{} bytes", bytes.len());
    assert!(bytes.len() <= MAX_BYTES);
    let mut copy = Match::read(&bytes).unwrap();
    play(&mut m, 30.0, |_| {});
    play(&mut copy, 30.0, |_| {});
    let (mut a, mut b) = (Vec::new(), Vec::new());
    m.write(&mut a);
    copy.write(&mut b);
    assert_eq!(a, b, "the copy played another match");
    for cut in [0, 10, bytes.len() - 1] {
        assert!(Match::read(&bytes[..cut]).is_none());
    }
}

fn live(seed: u32) -> Match {
    let mut m = Match::new(seed);
    m.phase_t = 0.0; // no warm-up
    play(&mut m, 3.2, |_| {});
    assert_eq!(m.phase, Phase::Play);
    m
}

/// Only the given players, the others far from the action.
fn scene(m: &mut Match, keep: &[(usize, V2)]) {
    for (p, pl) in m.players.iter_mut().enumerate() {
        pl.pos = V2(-12.0 * side(team_of(p)), 8.5 - (p % 5) as f32 * 0.7);
        pl.vel = V2::ZERO;
    }
    for &(p, at) in keep {
        m.players[p].pos = at;
    }
}

fn press(m: &mut Match, slot: usize, dir: V2, buttons: u8, seconds: f32) {
    m.set_input(slot, Input { dir, buttons });
    play(m, seconds, |_| {});
    m.set_input(slot, Input { dir, buttons: 0 });
    m.step();
}

#[test]
fn four_people_a_side_and_no_more() {
    let mut m = Match::new(1);
    let slots: Vec<_> = (0..9).map(|_| m.join(None)).collect();
    assert_eq!(slots.iter().flatten().count(), 8);
    assert_eq!(m.humans.iter().filter(|h| h.team == 0).count(), 4);
    let mut taken: Vec<_> = m.humans.iter().map(|h| h.player).collect();
    taken.sort();
    assert_eq!(taken, [1, 2, 3, 4, 6, 7, 8, 9], "the goalkeepers stay with the computer");
    m.leave(2);
    assert_eq!(m.join(Some(0)), Some(2));
}

#[test]
fn a_pass_goes_to_the_mate_the_stick_shows_and_the_control_follows() {
    let mut m = live(2);
    let me = m.join(Some(0)).unwrap();
    scene(&mut m, &[(4, V2(0.0, 0.0)), (2, V2(1.0, 6.0)), (3, V2(1.0, -6.0))]);
    m.humans[me].player = 4;
    m.humans[me].was = 0;
    m.ball.pos = V2(0.3, 0.0);
    m.take_ball(4);
    press(&mut m, me, V2(0.0, 1.0), button::PASS, 0.08);
    assert_eq!(m.ball.target, Some(2));
    assert_eq!(m.humans[me].player, 2);
    m.set_input(me, Input::default());
    play(&mut m, 1.5, |_| {});
    assert_eq!(m.ball.touched, 2, "received");
}

#[test]
fn a_shot_with_nobody_in_front_scores_most_of_the_time() {
    let (mut goals, mut saves) = (0, 0);
    for seed in 0..60 {
        let mut m = live(seed * 13 + 1);
        let me = m.join(Some(0)).unwrap();
        scene(&mut m, &[(4, V2(12.9, 1.5)), (5, V2(19.4, 0.2))]);
        m.humans[me].player = 4;
        m.humans[me].was = 0;
        m.ball.pos = V2(13.2, 1.5);
        m.take_ball(4);
        press(&mut m, me, V2(0.8, if seed % 2 == 0 { 0.6 } else { -0.6 }), button::SHOOT, 0.25);
        assert!(m.ball.shot);
        play(&mut m, 1.2, |m| saves += m.events.iter().any(|e| matches!(e, Event::Save { .. })) as u32);
        goals += m.score[0] as u32;
    }
    println!("{goals} goals and {saves} saves out of 60 from 7 metres, alone in front of the goalkeeper");
    assert!((15..52).contains(&goals), "{goals}");
}

#[test]
fn a_tackle_takes_the_ball_and_does_not_shoot_it_away() {
    let mut m = live(4);
    let me = m.join(Some(1)).unwrap();
    scene(&mut m, &[(4, V2(0.0, 0.0)), (9, V2(1.3, 0.0))]);
    m.humans[me].player = 9;
    m.humans[me].was = 0;
    m.players[4].face = 0.0;
    m.ball.pos = V2(0.4, 0.0);
    m.take_ball(4);
    m.humans[me].player = 9;
    // the thumb stays down a little, as thumbs do
    press(&mut m, me, V2(-1.0, 0.0), button::SHOOT, 0.35);
    assert_eq!(m.ball.owner, Some(9));
    play(&mut m, 0.1, |_| {});
    assert_eq!(m.ball.owner, Some(9), "the same press must not kick it away");
}

#[test]
fn with_a_friend_each_keeps_their_player() {
    let mut m = live(6);
    let a = m.join(Some(0)).unwrap();
    m.join(Some(0)).unwrap();
    let mine = m.humans[a].player;
    m.set_input(a, Input { dir: V2(0.3, 0.0), buttons: 0 });
    play(&mut m, 60.0, |m| assert_eq!(m.humans[a].player, mine));
}

#[test]
fn someone_away_is_played_by_the_computer() {
    let mut m = live(8);
    let me = m.join(Some(0)).unwrap();
    m.humans[me].away = true;
    let from = m.players[m.humans[me].player as usize].pos;
    let mut far = 0.0f32;
    play(&mut m, 10.0, |m| far = far.max(m.players[m.humans[me].player as usize].pos.dist(from)));
    assert!(far > 2.0);
}
