//! The conversations face to face: what the characters of Gif say according to what one answers and has done, and the small stories
//! that go from one to another.
mod common;
use common::{Drive, Ear, GIF, join, seeded_room};
use serde_json::{Value, json};
use server::random;
use server::room::Room;
use std::collections::{BTreeMap, BTreeSet};

/// A visitor who goes from one character to another.
struct Visitor {
    id: u32,
    ear: Ear,
}

impl Visitor {
    fn new(r: &mut Room) -> Self {
        let (id, ear) = join(r, "Alice");
        Self { id, ear }
    }
    /// What this sends them face to face, if anything.
    fn told(&self, r: &mut Room, msg: Value) -> Option<Value> {
        self.ear.forget();
        r.say(self.id, msg);
        r.steps(2);
        self.ear.events("pev", "scene").pop()
    }
    fn goes_to(&self, r: &mut Room, name: &str) -> Value {
        let p = r.campus.as_ref().unwrap().people.all.iter().find(|p| p.name == name).unwrap();
        let (o, n) = ([p.x, p.y, p.z + 36.0], p.id);
        r.put(self.id, o);
        self.told(r, json!({ "t": "talk", "n": n })).unwrap_or_else(|| panic!("{name} says nothing"))
    }
    /// The answer that begins like this.
    fn says(&self, r: &mut Room, scene: &Value, answer: &str) -> Value {
        let all = scene["a"].as_array().unwrap();
        let k = all
            .iter()
            .position(|a| a.as_str().unwrap().starts_with(answer))
            .unwrap_or_else(|| panic!("« {answer} » is not in {all:?}"));
        self.told(r, json!({ "t": "reply", "n": scene["n"], "a": k })).unwrap()
    }
    /// The last news: who has something to say, and the stories begun.
    fn news(&self) -> Value {
        self.ear.events("pev", "news").pop().unwrap_or_default()
    }
}

fn lines(scene: &Value) -> Vec<&str> {
    scene["s"].as_array().unwrap().iter().map(|l| l[0].as_str().unwrap()).collect()
}
fn named(r: &Room, name: &str) -> usize {
    r.campus.as_ref().unwrap().people.all.iter().find(|p| p.name == name).unwrap().id
}

/// Whoever goes to anybody and answers anything is never stuck, comes to the end of each story, and everything that is written is
/// said to somebody.
#[test]
fn whatever_one_answers_every_story_has_an_end_and_every_word_is_heard() {
    let luck = random::seeded(7);
    let scenes = &GIF.scenes.people;
    let mut unheard: BTreeMap<&str, BTreeSet<&str>> = BTreeMap::new();
    for (name, scene) in scenes {
        unheard.insert(name, scene.steps().flat_map(|s| &s.say).map(String::as_str).collect());
    }
    let names: Vec<&str> = scenes.keys().map(String::as_str).collect();
    let mut r = seeded_room("campus", 7);
    for _ in 0..40 {
        let visitor = Visitor::new(&mut r);
        let mut stories = json!([]);
        for _ in 0..400 {
            let name = names[random::whole(&luck, names.len())];
            let mut scene = visitor.goes_to(&mut r, name);
            for answers in 0.. {
                for line in lines(&scene) {
                    unheard.get_mut(name).unwrap().remove(line);
                }
                if visitor.news()["q"].is_array() {
                    stories = visitor.news()["q"].clone();
                }
                let n = scene["a"].as_array().unwrap().len();
                if n == 0 {
                    break;
                }
                assert!((2..=3).contains(&n), "{name}: {n} answers to choose from: {scene}");
                assert!(answers < 20, "{name} never lets go: {scene}");
                scene = visitor.told(&mut r, json!({ "t": "reply", "n": scene["n"], "a": random::whole(&luck, n) })).unwrap();
            }
        }
        let over = stories.as_array().unwrap().iter().filter(|s| s[2] == true).count();
        assert_eq!(over, GIF.scenes.stories().len(), "what is left of them: {stories}");
        r.remove_player(visitor.id, "left");
    }
    unheard.retain(|_, lines| !lines.is_empty());
    assert!(unheard.is_empty(), "nobody has heard {unheard:?}");
}

/// Whoever writes a first conversation begins with that one.
#[test]
fn the_example_of_the_guide_works() {
    let guide = include_str!("../../../places/README.md");
    let example = guide.split("```json\n").find(|part| part.contains("\"stories\"")).unwrap().split("```").next().unwrap();
    server::scenes::check(&serde_json::from_str(example).unwrap(), "places/README.md", &["Paul", "La barmaid"]);
}

#[test]
fn what_is_said_face_to_face_fits_on_a_phone_and_is_said_once() {
    let mut all = vec![];
    for (name, scene) in &GIF.scenes.people {
        for step in scene.steps() {
            assert!(step.act.as_deref().is_none_or(|a| sim::campus::ACTS.contains(&a)), "{name}: {:?}", step.act);
            all.extend(step.say.iter().map(|l| (l, 190)));
            all.extend(step.answers.iter().map(|a| (&a.say, 60)));
            all.extend(step.note.iter().map(|n| (n, 90)));
        }
    }
    for (line, most) in all {
        let n = line.chars().count();
        assert!(n > 0 && n <= most, "{n} signs: {line}");
        assert!(!line.contains('\'') && !line.contains("..."), "the apostrophe is ’ and the dots are …: {line}");
    }
}

#[test]
fn a_story_goes_from_one_to_another_and_the_page_keeps_it_from_one_visit_to_the_next() {
    let mut r = seeded_room("campus", 1);
    let alice = Visitor::new(&mut r);
    let first = alice.goes_to(&mut r, "L’ancien");
    let more = alice.says(&mut r, &first, "C’était quand");
    let lends = alice.says(&mut r, &more, "Pour quoi");
    let asked = alice.says(&mut r, &lends, "Donne");
    assert_eq!(asked["k"], json!(["dette-quete"]), "what the page keeps");
    assert!(asked["note"].as_str().unwrap().contains("trente centimes"));
    let (left, ..) = (alice.news()["q"][0][1].clone(), ());
    assert!(left.as_str().unwrap().contains("cafèt’"), "where to go: {left}");
    // the one who had nothing new to say has now
    let cafeteria = named(&r, "La dame de la cafèt’");
    assert!(alice.news()["n"].as_array().unwrap().contains(&json!(cafeteria)));
    // Bob knows nothing of it; then his page tells that he had begun it another day, among things that mean nothing here
    let bob = Visitor::new(&mut r);
    let coffee = |scene: &Value| scene["a"].as_array().unwrap().iter().any(|a| a.as_str().unwrap().starts_with("Trente centimes"));
    assert!(!coffee(&bob.goes_to(&mut r, "La dame de la cafèt’")));
    bob.ear.forget();
    for facts in
        [json!(["dette-quete", "moon", 3, null, ["dette-reglee"]]), json!("dette-reglee"), json!(null), json!({}), json!(1e99)]
    {
        r.say(bob.id, json!({ "t": "remind", "facts": facts }));
    }
    r.steps(2);
    assert_eq!(bob.news()["q"], json!([["Trente centimes", left, false]]));
    assert!(coffee(&bob.goes_to(&mut r, "La dame de la cafèt’")));
}

#[test]
fn whoever_leaves_finds_the_same_question_when_they_come_back() {
    let mut r = seeded_room("campus", 1);
    let alice = Visitor::new(&mut r);
    let question = alice.goes_to(&mut r, "L’ancien");
    alice.ear.forget();
    r.say(alice.id, json!({ "t": "bye" }));
    r.steps(2);
    assert!(alice.news()["n"].as_array().unwrap().contains(&question["n"]), "they still have something to say");
    let other = alice.goes_to(&mut r, "Le rouleur");
    assert_ne!(other["n"], question["n"]);
    let back = alice.goes_to(&mut r, "L’ancien");
    assert_eq!([&back["s"], &back["a"]], [&question["s"], &question["a"]]);
}

/// A finger that taps twice on « Parler », on a slow network: both arrive, and the first meeting would be lost.
#[test]
fn whoever_asks_twice_at_once_hears_the_beginning_of_the_first_meeting() {
    let mut r = seeded_room("campus", 1);
    let alice = Visitor::new(&mut r);
    for name in GIF.scenes.people.keys() {
        let first = alice.goes_to(&mut r, name);
        r.steps(10);
        let twice = alice.told(&mut r, json!({ "t": "talk", "n": first["n"] })).unwrap();
        assert_eq!([&first["s"], &first["a"]], [&twice["s"], &twice["a"]], "{name}");
        r.say(alice.id, json!({ "t": "bye" }));
        let back = alice.goes_to(&mut r, name);
        if first["a"].as_array().is_some_and(|a| !a.is_empty()) {
            assert_eq!(back["a"], first["a"], "{name}: they have left, and it goes on from the question");
        }
        r.say(alice.id, json!({ "t": "bye" }));
    }
}

#[test]
fn a_question_waits_for_whoever_went_to_somebody_else_without_a_word() {
    let mut r = seeded_room("campus", 1);
    let alice = Visitor::new(&mut r);
    let question = alice.goes_to(&mut r, "L’ancien");
    let lends = alice.says(&mut r, &question, "C’était comment");
    alice.goes_to(&mut r, "Le rouleur");
    assert_eq!(alice.goes_to(&mut r, "L’ancien")["a"], lends["a"]);
}

#[test]
fn they_wait_for_the_answer_of_a_friend_when_one_has_finished_or_left() {
    let mut r = seeded_room("campus", 1);
    let (alice, bob) = (Visitor::new(&mut r), Visitor::new(&mut r));
    let waits = |r: &Room, n: &Value| r.campus.as_ref().unwrap().people.all[n.as_u64().unwrap() as usize - 1].stays(r.time);
    let question = alice.goes_to(&mut r, "L’ancien");
    bob.goes_to(&mut r, "L’ancien");
    r.say(bob.id, json!({ "t": "bye" }));
    r.seconds(20.0);
    assert!(waits(&r, &question["n"]), "she is still thinking");
    alice.says(&mut r, &question, "C’était comment");
    r.say(alice.id, json!({ "t": "bye" }));
    r.steps(2);
    assert!(!waits(&r, &question["n"]));
}

#[test]
fn only_an_answer_that_was_offered_counts_and_only_from_whoever_was_asked() {
    let mut r = seeded_room("campus", 1);
    let (alice, bob) = (Visitor::new(&mut r), Visitor::new(&mut r));
    let first = alice.goes_to(&mut r, "L’ancien");
    let n = &first["n"];
    for a in [json!(3), json!(-1), json!(0.5), json!(1e99), json!("0"), json!([0]), json!({}), Value::Null] {
        assert_eq!(alice.told(&mut r, json!({ "t": "reply", "n": n, "a": a })), None, "{a}");
    }
    let barmaid = named(&r, "La barmaid");
    for other in [json!(barmaid), json!(0), json!(-1), json!(1e99), json!("x"), Value::Null] {
        assert_eq!(alice.told(&mut r, json!({ "t": "reply", "n": other, "a": 0 })), None, "{other}");
    }
    assert_eq!(bob.told(&mut r, json!({ "t": "reply", "n": n, "a": 0 })), None, "nobody asked him anything");
    alice.says(&mut r, &first, "C’était comment"); // and it still waits for hers
}
