//! Exams, and who wins a match.
mod common;
use common::{Drive, Ear, join, room};
use serde_json::{Value, json};
use server::quests::{EXAM_QUESTIONS, POOLS, ROUNDS_TO_WIN};
use server::results::{Diary, Feat};
use server::room::{Phase, Room};
use sim::constants::{CT, T, Team, rules};
use std::collections::HashSet;

#[test]
fn every_subject_has_more_questions_than_an_exam_each_with_four_different_answers_and_an_explanation() {
    assert_eq!(POOLS.len(), 8);
    for (subject, pool) in POOLS.iter() {
        assert!(pool.len() > EXAM_QUESTIONS, "{subject}");
        assert_eq!(pool.iter().map(|row| &row[0]).collect::<HashSet<_>>().len(), pool.len(), "{subject}");
        for row in pool {
            assert!(row.iter().all(|text| !text.is_empty()), "{}", row[0]);
            assert_eq!(row[1..5].iter().collect::<HashSet<_>>().len(), 4, "{}", row[0]);
        }
    }
}

struct Candidate {
    room: Room,
    id: u32,
    ear: Ear,
}
impl Candidate {
    fn new() -> Self {
        let mut room = room("campus");
        let (id, ear) = join(&mut room, "Alice");
        room.put(id, [-700.0, -1700.0, 274.0]); // Amphi Ferrié
        Self { room, id, ear }
    }
    fn ask(&mut self, msg: Value) -> Option<Value> {
        self.ear.forget();
        self.room.say(self.id, msg);
        self.ear.messages().into_iter().find(|m| m["t"] == "exam" || m["t"] == "grade")
    }
    fn exam(&mut self, subject: &str) -> Value {
        self.ask(json!({ "t": "exam", "s": subject })).unwrap()
    }
}

/// The position of the right answers on a sheet.
fn key(subject: &str, sheet: &Value) -> Vec<usize> {
    let right = |q: &Value| {
        let row = POOLS[subject].iter().find(|row| q["q"] == row[0]).unwrap();
        q["c"].as_array().unwrap().iter().position(|c| *c == row[1]).unwrap()
    };
    sheet["q"].as_array().unwrap().iter().map(right).collect()
}

#[test]
fn an_exam_ten_questions_drawn_from_the_subject_without_the_answers() {
    let m = Candidate::new().exam("signal");
    assert_eq!(m.as_object().unwrap().keys().collect::<Vec<_>>(), ["n", "q", "s", "t"]); // n: which sheet
    let q = m["q"].as_array().unwrap();
    assert_eq!(q.iter().map(|q| q["q"].as_str().unwrap()).collect::<HashSet<_>>().len(), EXAM_QUESTIONS);
    for q in q {
        assert_eq!(q.as_object().unwrap().keys().collect::<Vec<_>>(), ["c", "q"]);
        let row = POOLS["signal"].iter().find(|row| q["q"] == row[0]).unwrap();
        let choices: HashSet<&str> = q["c"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
        assert_eq!(choices, row[1..5].iter().map(|s| &**s).collect());
    }
}

#[test]
fn the_right_answer_is_not_always_in_the_same_position() {
    let mut c = Candidate::new();
    let seen: HashSet<usize> = (0..20).flat_map(|_| key("maths", &c.exam("maths"))).collect();
    assert_eq!(seen.len(), 4);
}

#[test]
fn an_exam_is_passed_above_ten_and_graded_once() {
    let mut c = Candidate::new();
    for (right, grade, ok) in [(10, 20, true), (6, 12, true), (5, 10, false), (0, 0, false)] {
        let key = key("automatique", &c.exam("automatique"));
        let wrong = |i: usize, k: usize| if i % 2 == 1 { json!(-1) } else { json!((k + 1) % 4) };
        let answers: Vec<Value> = key.iter().enumerate().map(|(i, k)| if i < right { json!(k) } else { wrong(i, *k) }).collect();
        let m = c.ask(json!({ "t": "answers", "a": answers })).unwrap();
        assert_eq!((&m["s"], &m["g"], &m["ok"], &m["r"]), (&json!("automatique"), &json!(grade), &json!(ok), &json!(key)));
        assert_eq!(m["w"].as_array().unwrap().len(), EXAM_QUESTIONS);
        // the correction is known now: the same sheet cannot be handed in again
        assert_eq!(c.ask(json!({ "t": "answers", "a": key })), None);
    }
}

#[test]
fn exams_are_sat_in_the_four_teaching_rooms_but_never_in_janet_or_on_the_lawn() {
    let mut c = Candidate::new();
    for o in [[-1392.0, -1088.0, 302.0], [-768.0, -1568.0, 302.0], [672.0, -1808.0, 302.0], [1696.0, -1536.0, 302.0]] {
        c.room.put(c.id, o);
        assert_eq!(c.exam("physique").get("no"), None, "{o:?}");
    }
    c.room.put(c.id, [-976.0, 5056.0, 129.0]); // Janet
    assert_eq!(c.exam("physique")["no"], "place");
    c.room.put(c.id, [1366.0, -1984.0, 271.0]); // the plan says Amphi Boucherot there
    assert_eq!(c.exam("physique")["no"], "place");
}

#[test]
fn nonsense_does_no_harm() {
    let mut c = Candidate::new();
    for s in [json!("poterie"), json!("__proto__"), Value::Null, json!(3), json!(["maths"])] {
        assert_eq!(c.ask(json!({ "t": "exam", "s": s })).unwrap()["no"], "unknown");
    }
    c.exam("maths");
    for a in [Value::Null, json!("abc"), json!({ "length": 10 })] {
        assert_eq!(c.ask(json!({ "t": "answers", "a": a })), None);
    }
    assert_eq!(c.ask(json!({ "t": "answers", "a": [null, "0", {}, 99, -5] })).unwrap()["g"], 0);
    c.room.put(c.id, [30.0, -2150.0, 280.0]);
    assert_eq!(c.exam("maths")["no"], "place");
}

// ---------------------------------------------------------------- winning a match

fn match_of(names: &[(&str, &str)]) -> (Room, Vec<(u32, Ear)>) {
    let mut room = room("ecole");
    let players = names.iter().map(|(name, team)| {
        let (id, ear) = join(&mut room, name);
        room.set_team(id, Some(team));
        (id, ear)
    });
    let players = players.collect();
    (room, players)
}
fn rounds(room: &mut Room, n: u32, winner: Team) {
    for _ in 0..n {
        for _ in 0..64 * 60 {
            if room.phase == Phase::Freeze {
                break;
            }
            room.step();
        }
        assert_eq!(room.phase, Phase::Freeze);
        room.end_round(winner, "elim");
    }
}
fn won(ear: &Ear) -> bool {
    ear.events("pev", "quest").iter().any(|e| e["q"] == "cs")
}

#[test]
fn the_winners_of_a_match_are_told_the_losers_and_the_spectators_are_not() {
    let (mut room, p) = match_of(&[("Alice", "T"), ("Bob", "CT"), ("Carl", "SPEC")]);
    rounds(&mut room, 3, CT);
    rounds(&mut room, rules::WIN_ROUNDS - 1, T);
    room.steps(4);
    assert!(!won(&p[0].1)); // one round is not a match
    rounds(&mut room, 1, T);
    room.steps(4);
    assert_eq!(room.phase, Phase::MatchOver);
    assert_eq!([won(&p[0].1), won(&p[1].1), won(&p[2].1)], [true, false, false]);
}

#[test]
fn joining_the_winners_at_the_end_is_not_winning() {
    let (mut room, p) = match_of(&[("Alice", "T"), ("Bob", "CT"), ("Carl", "CT")]);
    rounds(&mut room, rules::WIN_ROUNDS - ROUNDS_TO_WIN + 1, T);
    room.set_team(p[2].0, Some("T"));
    rounds(&mut room, ROUNDS_TO_WIN - 1, T);
    room.steps(4);
    assert_eq!(room.phase, Phase::MatchOver);
    assert_eq!([won(&p[0].1), won(&p[1].1), won(&p[2].1)], [true, false, false]);
}

#[test]
fn rounds_against_nobody_but_absent_players_do_not_count() {
    let (mut room, p) = match_of(&[("Alice", "T"), ("Bob", "CT")]);
    room.p(p[1].0).away = true;
    rounds(&mut room, rules::WIN_ROUNDS, T);
    room.steps(4);
    assert_eq!(room.phase, Phase::MatchOver);
    assert!(!won(&p[0].1));
}

#[test]
fn a_match_against_the_computer_counts_for_nothing() {
    let mut room = room("ecole");
    room.invite_bots(server::bots::Level::Easy);
    let (diary, mut feats) = Diary::new();
    room.diary = diary;
    let (alice, ear) = join(&mut room, "Alice");
    room.p(alice).account = Some(7);
    room.set_team(alice, Some("T"));
    rounds(&mut room, rules::WIN_ROUNDS, T);
    room.steps(4);
    assert_eq!((room.phase, room.score[T]), (Phase::MatchOver, rules::WIN_ROUNDS));
    assert!(!won(&ear));
    assert!(feats.try_recv().is_err());
}

#[test]
fn a_short_match_is_won_with_five_rounds_and_counts_for_whoever_played_three() {
    let (mut room, p) = match_of(&[("Alice", "T"), ("Bob", "CT"), ("Carl", "CT")]);
    room.win_rounds = rules::SHORT_MATCH;
    assert_eq!((room.summary()["rounds"].clone(), room.welcome(p[0].0)["rounds"].clone()), (json!(5), json!(5)));
    rounds(&mut room, 2, T);
    room.set_team(p[2].0, Some("T"));
    rounds(&mut room, 2, T);
    assert_eq!(room.phase, Phase::Over, "four rounds are not enough");
    rounds(&mut room, 1, T);
    assert_eq!(room.phase, Phase::MatchOver);
    room.steps(4);
    assert_eq!([won(&p[0].1), won(&p[1].1)], [true, false]);
    assert!(won(&p[2].1), "three of the five in that team");
}

#[test]
fn players_of_the_computer_are_worth_no_kill_in_the_leaderboards() {
    let mut room = room("ecole");
    room.invite_bots(server::bots::Level::Easy);
    let (diary, mut feats) = Diary::new();
    room.diary = diary;
    let [alice, bob] = ["Alice", "Bob"].map(|name| join(&mut room, name).0);
    room.p(alice).account = Some(7);
    room.set_team(alice, Some("T"));
    room.set_team(bob, Some("CT"));
    rounds(&mut room, rules::WIN_ROUNDS - 1, T);
    while room.phase != Phase::Live {
        room.step();
    }
    (room.p(alice).kills, room.p(alice).easy_kills) = (0, 0);
    let bot = room.players.values().find(|p| p.bot && p.team == CT).unwrap().id;
    for victim in [bob, bot] {
        let shot =
            server::room::Damage { amount: 500.0, weapon: "ak47", group: sim::constants::HitGroup::Chest, from: None, pen: 1.0 };
        room.damage(victim, Some(alice), shot);
    }
    assert_eq!(room.p(alice).kills, 2, "both show on the scoreboard");
    room.end_round(T, "elim");
    assert_eq!(feats.try_recv(), Ok((7, Feat::Match { game: "cs", won: true, points: 1, against: 1 })));
}

#[test]
fn matches_and_exams_are_written_down_for_those_who_are_signed_in() {
    let (mut room, p) = match_of(&[("Alice", "T"), ("Bob", "CT"), ("Carl", "T"), ("Dan", "CT")]);
    let (diary, mut feats) = Diary::new();
    room.diary = diary;
    for (i, account) in [(0, Some(7)), (1, Some(8)), (2, None)] {
        room.p(p[i].0).account = account;
    }
    rounds(&mut room, rules::WIN_ROUNDS - 2, T);
    room.p(p[0].0).kills = 5;
    room.set_team(p[3].0, Some("SPEC"));
    room.p(p[3].0).account = Some(9);
    rounds(&mut room, 2, T);
    let game = |won, points, against| Feat::Match { game: "cs", won, points, against };
    assert_eq!(feats.try_recv(), Ok((7, game(true, 5, 1))));
    assert_eq!(feats.try_recv(), Ok((8, game(false, 0, 2))));
    assert!(feats.try_recv().is_err());

    let mut c = Candidate::new();
    let (diary, mut feats) = Diary::new();
    c.room.diary = diary;
    c.room.p(c.id).account = Some(7);
    let answers = key("maths", &c.exam("maths"));
    c.ask(json!({ "t": "answers", "a": answers })).unwrap();
    assert_eq!(feats.try_recv(), Ok((7, Feat::Exam { subject: "maths".into(), grade: 20 })));
}
