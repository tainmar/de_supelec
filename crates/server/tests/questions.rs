//! What the students ask, what is made of the answers, and what they know of whoever they talk to.
mod common;
use common::{BOOK, Drive, Ear, LINES, join, room};
use serde_json::{Value, json};
use server::people::Job;
use server::room::Room;
use sim::campus::PLACES;
use std::collections::HashSet;

/// Alice beside a student who sits in the cafeteria, and asks whenever they can.
struct Table {
    r: Room,
    alice: u32,
    ear: Ear,
    /// the number of the student
    n: usize,
}

impl Table {
    fn new() -> Self {
        let mut r = room("campus");
        let (alice, ear) = join(&mut r, "Alice");
        let people = &mut r.campus.as_mut().unwrap().people;
        people.curiosity = 100.0;
        let n = people.all.iter().find(|p| p.seated && p.x < -800.0 && p.y < 0.0).unwrap().id;
        let mut this = Self { r, alice, ear, n };
        this.beside(alice, n, 60.0);
        this
    }
    fn beside(&mut self, who: u32, n: usize, far: f64) {
        let p = &self.r.campus.as_ref().unwrap().people.all[n - 1];
        let o = [p.x, p.y + far, p.z + 36.0];
        self.r.put(who, o);
    }
    fn talk(&mut self, who: u32) {
        self.r.say(who, json!({ "t": "talk", "n": self.n }));
        self.r.steps(4);
    }
    /// The questions that Alice has to answer, so far.
    fn asked(&self) -> Vec<Value> {
        self.ear.events("pev", "ask")
    }
    fn answer(&mut self, who: u32, n: &Value, a: &Value) {
        self.r.say(who, json!({ "t": "reply", "n": n, "a": a }));
        self.r.steps(4);
    }
    fn said(&self) -> Vec<String> {
        let of = self.ear.events("ev", "say").into_iter().filter(|e| e["n"] == self.n);
        let lines = of.flat_map(|e| std::iter::once(e["s"].clone()).chain(e["then"].as_array().cloned().unwrap_or_default()));
        lines.map(|l| l.as_str().unwrap().to_owned()).collect()
    }
    fn waits(&self) -> bool {
        self.r.campus.as_ref().unwrap().people.question_to(self.alice).is_some()
    }
}

/// What they reply to each answer of this question.
fn replies(ask: &Value) -> Vec<&'static [String]> {
    let q = BOOK.questions.iter().find(|q| ask["s"] == q.ask.as_str()).unwrap();
    q.answers.iter().map(|a| &a.then[..]).collect()
}

#[test]
fn what_is_asked_and_answered_fits_and_is_asked_in_places_that_exist() {
    let places: HashSet<&str> = PLACES.iter().map(|p| p.name).collect();
    assert!(BOOK.questions.len() >= 6);
    let mut lines = vec![];
    for q in &BOOK.questions {
        assert!(q.at.iter().all(|at| places.contains(at.as_str())), "{:?}", q.at);
        assert!((2..=3).contains(&q.answers.len()), "{}", q.ask);
        lines.push(&q.ask);
        for a in &q.answers {
            assert!((1..=18).contains(&a.say.chars().count()), "{}: as wide as a thumb can read", a.say);
            assert!(!a.then.is_empty());
            lines.extend(a.then.iter().chain(&a.later));
        }
    }
    assert!(BOOK.questions.iter().any(|q| q.at.is_empty()));
    assert!(BOOK.silence.len() >= 2 && BOOK.deeds.values().flatten().count() >= 4);
    lines.extend(BOOK.silence.iter().chain(BOOK.deeds.values().flatten().flatten()));
    assert!(lines.iter().all(|l| !l.trim().is_empty() && l.chars().count() < 110));
    assert_eq!(lines.iter().collect::<HashSet<_>>().len(), lines.len(), "a line is said for one thing only");
    let quests = std::fs::read_to_string(format!("{}/../../shared/quests.js", env!("CARGO_MANIFEST_DIR"))).unwrap();
    for deed in BOOK.deeds.keys().filter(|d| *d != "pc") {
        assert!(quests.contains(&format!("id: '{deed}'")), "{deed} is no quest");
    }
}

#[test]
fn a_student_asks_everybody_hears_it_and_only_one_answers() {
    let mut t = Table::new();
    let (bob, other) = join(&mut t.r, "Bob");
    t.beside(bob, t.n, 90.0);
    t.talk(t.alice);
    let ask = &t.asked()[0];
    assert_eq!(ask["n"], t.n);
    assert!(ask["until"].as_f64().unwrap() > t.r.time + 8000.0, "time to read and choose");
    assert_eq!(ask["a"].as_array().unwrap().len(), replies(ask).len());
    assert_eq!(t.said(), [ask["s"].as_str().unwrap()]);
    assert!(other.events("pev", "ask").is_empty());
    assert_eq!(other.events("ev", "say").iter().filter(|e| e["n"] == t.n).count(), 1, "he hears it");
    t.answer(bob, &ask["n"], &json!(0));
    assert_eq!(t.said().len(), 1, "it was not for him");
    t.answer(t.alice, &ask["n"], &json!(1));
    let then = replies(ask)[1];
    assert_eq!(t.said()[1..], *then);
    assert!(!t.waits());
    t.answer(t.alice, &ask["n"], &json!(0));
    assert_eq!(t.said().len(), 1 + then.len(), "one answer");
}

#[test]
fn every_answer_has_its_own_reply_up_to_the_last_line() {
    for k in 0..3 {
        let mut t = Table::new();
        t.talk(t.alice);
        let ask = &t.asked()[0];
        let all = replies(ask);
        let k = k % all.len();
        t.answer(t.alice, &ask["n"], &json!(k));
        assert_eq!(t.said()[1..], *all[k]);
        t.r.seconds(1.0);
        t.talk(t.alice);
        assert_eq!(t.said().len(), 1 + all[k].len(), "and nobody cuts it");
    }
}

#[test]
fn only_an_answer_that_was_offered_is_taken_and_from_close_enough() {
    let mut t = Table::new();
    t.answer(t.alice, &json!(t.n), &json!(0));
    assert!(t.said().is_empty(), "nothing was asked");
    t.talk(t.alice);
    let n = json!(t.n);
    for k in [json!(3), json!(-1), json!(0.5), json!(1e99), json!("0"), json!([0]), json!({}), Value::Null] {
        t.answer(t.alice, &n, &k);
    }
    for other in [json!(t.n + 1), json!(0), json!(-1), json!(1e99), json!("x"), Value::Null] {
        t.answer(t.alice, &other, &json!(0));
    }
    assert_eq!(t.said().len(), 1);
    assert!(t.waits(), "the question still stands");
    t.beside(t.alice, t.n, 900.0);
    t.r.say(t.alice, json!({ "t": "reply", "n": n, "a": 0 }));
    t.r.steps(8);
    assert_eq!(t.said().len(), 1, "from too far");
    assert!(!t.waits(), "one has walked away");
    t.beside(t.alice, t.n, 60.0);
    t.answer(t.alice, &n, &json!(0));
    assert_eq!(t.said().len(), 1, "and it is over");
}

#[test]
fn whoever_says_nothing_is_told_so_once() {
    let mut t = Table::new();
    t.talk(t.alice);
    let until = t.asked()[0]["until"].as_f64().unwrap();
    while t.r.time < until - 100.0 {
        t.r.step();
    }
    assert_eq!(t.said().len(), 1);
    assert!(t.waits());
    t.r.seconds(1.0);
    assert!(!t.waits());
    let said = t.said();
    assert!(said.len() == 2 && BOOK.silence.contains(&said[1]), "{said:?}");
    t.answer(t.alice, &json!(t.n), &json!(0));
    assert_eq!(t.said().len(), 2, "too late");
}

#[test]
fn nobody_is_asked_the_same_thing_twice() {
    let mut t = Table::new();
    let seats: Vec<usize> = {
        let all = &t.r.campus.as_ref().unwrap().people.all;
        all.iter().filter(|p| p.job == Job::Student && !p.guide && p.posted.is_none()).map(|p| p.id).collect()
    };
    for n in seats.into_iter().cycle().take(90) {
        t.n = n;
        t.beside(t.alice, n, 40.0);
        t.r.seconds(0.8);
        t.beside(t.alice, n, 40.0);
        t.talk(t.alice);
        if t.waits() {
            t.answer(t.alice, &json!(n), &json!(0));
        }
    }
    let asked = t.asked();
    let lines: HashSet<&str> = asked.iter().map(|a| a["s"].as_str().unwrap()).collect();
    assert_eq!(lines.len(), asked.len());
    assert!(asked.len() >= BOOK.questions.iter().filter(|q| q.at.is_empty()).count(), "{}", asked.len());
}

#[test]
fn a_doctoral_student_does_not_ask_what_a_pupil_would() {
    let (mut asked, mut doctors) = (HashSet::new(), 0);
    for _ in 0..12 {
        let mut t = Table::new();
        let all = &t.r.campus.as_ref().unwrap().people.all;
        let some: Vec<usize> = all.iter().filter(|p| p.name.contains("doctorant") && p.posted.is_none()).map(|p| p.id).collect();
        for n in some {
            t.n = n;
            t.beside(t.alice, n, 40.0);
            t.talk(t.alice);
            doctors += 1;
        }
        asked.extend(t.asked().iter().map(|a| a["s"].as_str().unwrap().to_owned()));
    }
    assert!(doctors > 12 && !asked.is_empty());
    let pupils: Vec<_> = BOOK.questions.iter().filter(|q| q.not_by.is_some()).collect();
    assert!(pupils.len() >= 4);
    assert!(pupils.iter().all(|q| !asked.contains(&q.ask)), "{asked:?}");
}

#[test]
fn they_remember_the_answer_when_one_comes_back() {
    let with = |later: bool| {
        // the question is drawn: until one has an answer of the kind wanted
        for _ in 0..200 {
            let mut t = Table::new();
            t.talk(t.alice);
            let ask = &t.asked()[0];
            let q = BOOK.questions.iter().find(|q| ask["s"] == q.ask.as_str()).unwrap();
            let Some(k) = q.answers.iter().position(|a| a.later.is_some() == later) else { continue };
            t.answer(t.alice, &json!(t.n), &json!(k));
            t.r.campus.as_mut().unwrap().people.curiosity = 0.0;
            t.r.seconds(60.0);
            t.beside(t.alice, t.n, 60.0);
            t.talk(t.alice);
            return (t, q.answers[k].later.as_ref());
        }
        panic!("no such answer");
    };
    let (mut t, later) = with(true);
    assert_eq!(t.said().last(), later);
    t.talk(t.alice);
    assert!(LINES.again.contains(t.said().last().unwrap()), "that is all, for now");
    t.r.seconds(60.0);
    let before = t.said();
    t.talk(t.alice);
    assert!(t.said().len() > before.len() && t.said()[before.len()..].iter().all(|l| !before.contains(l)), "once");
    let (t, _) = with(false);
    let laters: Vec<_> = BOOK.questions.iter().flat_map(|q| &q.answers).filter_map(|a| a.later.as_ref()).collect();
    assert!(t.said().iter().all(|l| !laters.contains(&l)));
}

#[test]
fn two_friends_speak_to_the_same_student_and_each_has_their_own_conversation() {
    let mut t = Table::new();
    let (bob, his) = join(&mut t.r, "Bob");
    t.beside(bob, t.n, 50.0);
    t.talk(t.alice);
    t.r.seconds(1.0);
    t.talk(bob);
    let asked = [t.asked()[0].clone(), his.events("pev", "ask")[0].clone()];
    assert!(t.ear.events("pev", "letgo").is_empty() && t.waits(), "her question waits for her");
    // each answers in turn, the one who was asked last first: both have all of the reply, and they alone
    let reply = |ear: &Ear, who: u32| {
        let to = ear.events("ev", "say").into_iter().filter(|e| e["to"] == who).skip(1);
        to.flat_map(|e| std::iter::once(e["s"].clone()).chain(e["then"].as_array().cloned().unwrap_or_default()))
            .collect::<Vec<_>>()
    };
    t.answer(bob, &asked[1]["n"], &json!(0));
    assert_eq!(reply(&his, bob), *replies(&asked[1])[0]);
    assert!(t.waits());
    t.answer(t.alice, &asked[0]["n"], &json!(1));
    assert_eq!(reply(&t.ear, t.alice), *replies(&asked[0])[1]);
    assert_eq!(reply(&his, bob), *replies(&asked[1])[0]);
}

#[test]
fn whoever_walks_away_does_not_take_them_away_from_a_friend() {
    let mut t = Table::new();
    let (bob, _) = join(&mut t.r, "Bob");
    t.beside(bob, t.n, 50.0);
    t.talk(bob);
    t.talk(t.alice);
    let stays = |t: &mut Table| {
        let now = t.r.time;
        t.r.campus.as_ref().unwrap().people.all[t.n - 1].stays(now)
    };
    let far = t.r.campus.as_ref().unwrap().people.all[t.n - 1].x + 900.0;
    t.r.put(bob, [far, 0.0, 273.0]);
    t.r.seconds(6.0);
    assert!(stays(&mut t) && t.waits(), "she has not answered yet");
    t.r.put(t.alice, [far, 0.0, 273.0]);
    t.r.seconds(1.0);
    assert!(!stays(&mut t) && !t.waits(), "nobody is there any more");
}

#[test]
fn a_question_is_dropped_when_one_speaks_to_somebody_else() {
    let let_go = |t: &Table| t.ear.events("pev", "letgo").iter().map(|e| e["n"].as_u64().unwrap()).collect::<Vec<_>>();
    let mut t = Table::new();
    t.talk(t.alice);
    let first = t.n;
    let p = &t.r.campus.as_ref().unwrap().people.all[first - 1];
    let (x, y, z) = (p.x, p.y, p.z);
    let second = t.r.campus.as_ref().unwrap().people.all.iter().position(|q| q.seated && q.id != first).unwrap();
    let q = &mut t.r.campus.as_mut().unwrap().people.all[second];
    (q.x, q.y, q.z) = (x + 60.0, y + 60.0, z);
    t.n = second + 1;
    t.talk(t.alice);
    t.answer(t.alice, &json!(first), &json!(0));
    t.n = first;
    assert_eq!(t.said().len(), 1);
    assert_eq!(let_go(&t), [first as u64]);
    t.r.seconds(20.0);
    assert!(!t.said().iter().any(|l| BOOK.silence.contains(l)));
}

#[test]
fn the_same_question_is_sent_once_however_often_one_presses() {
    let mut t = Table::new();
    t.r.say(t.alice, json!({ "t": "talk", "n": t.n }));
    for _ in 0..5 {
        t.talk(t.alice);
    }
    assert_eq!(t.asked().len(), 1);
}

#[test]
fn what_one_has_achieved_earns_one_remark_from_one_student() {
    let mut t = Table::new();
    t.r.campus.as_mut().unwrap().people.curiosity = 1.0;
    t.r.say(t.alice, json!({ "t": "deeds", "d": ["foot", "foot", "nothing", 3, null, "cs"] }));
    t.r.say(t.alice, json!({ "t": "deeds", "d": "foot" }));
    t.talk(t.alice);
    let foot = t.said();
    assert!(BOOK.deeds["foot"].contains(&foot), "{foot:?}");
    let told = |t: &Table| t.ear.events("pev", "told").iter().map(|e| e["d"].as_str().unwrap().to_owned()).collect::<Vec<_>>();
    assert_eq!(told(&t), ["foot"], "the page need not say it on their next visit");
    t.r.seconds(60.0);
    t.talk(t.alice);
    assert!(BOOK.deeds["cs"].iter().any(|s| s[..] == t.said()[foot.len()..]), "{:?}", t.said());
    assert_eq!(told(&t), ["foot", "cs"]);
    t.r.say(t.alice, json!({ "t": "deeds", "d": ["foot", "cs"] }));
    for _ in 0..8 {
        t.r.seconds(50.0);
        t.talk(t.alice);
    }
    let all = |deed: &str| t.said().iter().filter(|l| BOOK.deeds[deed].iter().any(|s| s[0] == **l)).count();
    assert_eq!([all("foot"), all("cs")], [1, 1], "nobody goes on about it");
}

#[test]
fn nothing_is_asked_during_the_tour_of_a_newcomer_nor_at_rennes() {
    let mut t = Table::new();
    let (bob, ear) = join(&mut t.r, "Bob");
    t.r.say(bob, json!({ "t": "guide" }));
    assert!(t.r.campus.as_ref().unwrap().people.tours.contains_key(&bob));
    t.beside(bob, t.n, 60.0);
    t.talk(bob);
    assert!(!t.said().is_empty() && ear.events("pev", "ask").is_empty());

    let mut r = room("rennes");
    let (a, ear) = join(&mut r, "Alice");
    r.say(a, json!({ "t": "deeds", "d": ["foot", "cs", "pc"] }));
    for i in 0..r.campus.as_ref().unwrap().people.all.len() {
        let p = &r.campus.as_ref().unwrap().people.all[i];
        let (o, n) = ([p.x + 40.0, p.y, p.z + 36.0], p.id);
        r.put(a, o);
        r.say(a, json!({ "t": "talk", "n": n }));
        r.steps(4);
    }
    assert!(ear.events("pev", "ask").is_empty());
    let said = ear.events("ev", "say");
    assert!(said.len() > 20 && !said.iter().any(|e| BOOK.deeds.values().flatten().any(|s| e["s"] == s[0].as_str())));
}
