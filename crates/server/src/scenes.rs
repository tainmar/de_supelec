//! A conversation face to face with a character: what they say depends on what one answers, and on what one has done or said
//! before. Everything is in the file that the people.json of the place names: to add a conversation, a name there.
//! The page (client/talk.js) only knows the words it has to show: the next ones come with each answer.
use crate::people::People;
use crate::random;
use serde::{Deserialize, Deserializer};
use serde_json::{Value, json};
use std::collections::{BTreeMap, BTreeSet};

/// The most that one may answer: under one thumb, on a phone held sideways.
const MOST: usize = 3;
/// Somebody asked twice within this was asked once: a finger taps twice, and the network keeps both.
const TWICE: f64 = 1500.0;
/// How long they stay turned to whoever thinks about an answer.
const PATIENT: f64 = 120_000.0;

#[derive(Deserialize)]
pub struct Answer {
    pub say: String,
    /// what comes next; one of these by chance when there are several: a throw of the dice
    #[serde(deserialize_with = "one_or_more")]
    pub to: Vec<String>,
    #[serde(flatten)]
    when: When,
}

/// What one must have done or said before, and must not have.
#[derive(Default, Deserialize)]
pub struct When {
    #[serde(default, rename = "if", deserialize_with = "one_or_more")]
    with: Vec<String>,
    #[serde(default, rename = "unless", deserialize_with = "one_or_more")]
    without: Vec<String>,
}

#[derive(Deserialize)]
pub struct Start {
    at: String,
    #[serde(flatten)]
    when: When,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Step {
    pub say: Vec<String>,
    /// how they say it: one of ACTS
    #[serde(default, rename = "as")]
    pub act: Option<String>,
    #[serde(default)]
    pub answers: Vec<Answer>,
    /// what comes next without an answer
    #[serde(default)]
    pub then: Option<String>,
    /// what will be remembered of it
    #[serde(default, deserialize_with = "one_or_more")]
    keep: Vec<String>,
    /// what the page tells of it
    #[serde(default)]
    pub note: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scene {
    /// the first one whose conditions are met
    starts: Vec<Start>,
    steps: BTreeMap<String, Step>,
}

fn one_or_more<'de, D: Deserializer<'de>>(from: D) -> Result<Vec<String>, D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Some {
        One(String),
        More(Vec<String>),
    }
    Ok(match Some::deserialize(from)? {
        Some::One(one) => vec![one],
        Some::More(all) => all,
    })
}

impl Scene {
    pub fn steps(&self) -> impl Iterator<Item = &Step> {
        self.steps.values()
    }

    fn start(&self, known: &BTreeSet<&'static str>) -> Option<&str> {
        self.starts.iter().find(|s| s.when.is_met(known)).map(|s| s.at.as_str())
    }
}

impl When {
    fn is_free(&self) -> bool {
        self.with.is_empty() && self.without.is_empty()
    }

    fn is_met(&self, known: &BTreeSet<&'static str>) -> bool {
        self.with.iter().all(|f| known.contains(f.as_str())) && !self.without.iter().any(|f| known.contains(f.as_str()))
    }
}

/// What one has been asked to do, and has to remember: the page lists those one has begun.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Story {
    title: String,
    /// in their order: the last one whose fact is known says what is left to do
    steps: Vec<Chapter>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Chapter {
    #[serde(rename = "if")]
    with: String,
    say: String,
    #[serde(default)]
    done: bool,
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scenes {
    #[serde(default)]
    stories: Vec<Story>,
    /// by the name of the character
    pub people: BTreeMap<String, Scene>,
}

impl Scenes {
    pub fn stories(&self) -> &[Story] {
        &self.stories
    }

    fn steps(&self) -> impl Iterator<Item = &Step> {
        self.people.values().flat_map(Scene::steps)
    }
}

/// Everything that may be remembered.
pub fn facts(scenes: &'static Scenes) -> BTreeSet<&'static str> {
    scenes.steps().flat_map(|s| &s.keep).map(String::as_str).collect()
}

/// Stops at the first thing that is wrong, and says what.
pub fn check(scenes: &Scenes, file: &str, characters: &[&str]) {
    let kept: BTreeSet<&String> = scenes.steps().flat_map(|s| &s.keep).collect();
    for Story { title, steps } in &scenes.stories {
        let lost = steps.iter().find(|c| !kept.contains(&c.with));
        assert!(lost.is_none(), "{file}: « {title} » waits for « {} », that nothing makes one remember", lost.unwrap().with);
        assert!(steps.last().is_some_and(|c| c.done), "{file}: « {title} » has no end");
    }
    for (name, scene) in &scenes.people {
        assert!(characters.contains(&name.as_str()), "{file}: no character is called « {name} »");
        assert!(
            scene.starts.last().is_some_and(|s| s.when.is_free()),
            "{file}: {name} has nothing to say to whoever comes for the first time"
        );
        let whens = scene.starts.iter().map(|s| &s.when).chain(scene.steps.values().flat_map(|s| &s.answers).map(|a| &a.when));
        for fact in whens.flat_map(|w| w.with.iter().chain(&w.without)) {
            assert!(kept.contains(fact), "{file}: {name} speaks of « {fact} », that nothing makes one remember");
        }
        let mut reached: BTreeSet<&str> = BTreeSet::new();
        let mut next: Vec<&str> = scene.starts.iter().map(|s| s.at.as_str()).collect();
        while let Some(at) = next.pop() {
            let step = scene.steps.get(at).unwrap_or_else(|| panic!("{file}: {name} has no step « {at} »"));
            if !reached.insert(at) {
                continue;
            }
            assert!(
                !step.say.is_empty() && step.say.iter().all(|l| !l.trim().is_empty()),
                "{file}: {name} says nothing at « {at} »"
            );
            assert!(
                step.answers.is_empty() || step.then.is_none(),
                "{file}: {name}, « {at} »: an answer or what comes next, not both"
            );
            assert!(step.answers.iter().all(|a| !a.to.is_empty()), "{file}: {name}, « {at} »: an answer leads nowhere");
            let free = step.answers.iter().filter(|a| a.when.is_free()).count();
            assert!(step.answers.is_empty() || free > 0, "{file}: {name}, « {at} »: there may be nothing to answer");
            next.extend(step.answers.iter().flat_map(|a| &a.to).map(String::as_str).chain(step.then.as_deref()));
        }
        let lost = scene.steps.keys().find(|k| !reached.contains(k.as_str()));
        assert!(lost.is_none(), "{file}: {name} never comes to « {} »", lost.unwrap());
        for (at, step) in &scene.steps {
            let mut then = step.then.as_ref();
            for _ in &scene.steps {
                then = then.and_then(|t| scene.steps[t].then.as_ref());
            }
            assert!(then.is_none(), "{file}: {name} never stops talking after « {at} »");
        }
    }
}

/// Where a player is in a conversation.
pub struct Talk {
    pub(crate) person: usize,
    at: &'static str,
}

impl People {
    /// Goes on from where they had left, or starts.
    pub(crate) fn open_scene(&mut self, player: u32, i: usize) {
        let Some(scene) = self.town.scenes.people.get(self.all[i].name) else { return };
        let visit = self.visits.entry(player).or_default();
        // what they have just been told may have changed how it starts
        let again = visit.began.filter(|(person, _, when)| *person == i && self.time - when < TWICE).map(|(_, at, _)| at);
        if let Some(Talk { person, at }) = visit.talk.take() {
            visit.left.insert(person, at);
        }
        let waits = visit.left.remove(&i);
        let at = again.or(waits).or_else(|| scene.start(&visit.facts));
        if let Some(at) = at {
            visit.heard.insert(i, at);
            visit.began = Some((i, at, self.time));
            self.only_with(player, &[i]);
            self.play(player, i, at);
        }
    }

    /// Tells a player who has something to say to them that they have not heard.
    pub(crate) fn tell_who_has_news(&mut self, player: u32) {
        let visit = self.visits.entry(player).or_default();
        let has = |(i, name): (usize, &str)| {
            let start = self.town.scenes.people.get(name)?.start(&visit.facts);
            (visit.left.contains_key(&i) || start != visit.heard.get(&i).copied()).then_some(i + 1)
        };
        let who: Vec<usize> = self.all.iter().map(|p| p.name).enumerate().filter_map(has).collect();
        let begun = |s: &'static Story| {
            let now = s.steps.iter().rfind(|c| visit.facts.contains(c.with.as_str()))?;
            Some(json!([s.title, now.say, now.done]))
        };
        let stories: Vec<Value> = self.town.scenes.stories.iter().filter_map(begun).collect();
        self.aside.push((player, json!({ "e": "news", "n": who, "q": stories })));
    }

    fn play(&mut self, player: u32, i: usize, mut at: &'static str) {
        let Some(scene) = self.town.scenes.people.get(self.all[i].name) else { return };
        let visit = self.visits.entry(player).or_default();
        let (mut lines, mut kept, mut note) = (vec![], vec![], None);
        let step = loop {
            let Some(step) = scene.steps.get(at) else { return };
            lines.extend(step.say.iter().map(|l| json!([l, step.act])));
            for fact in &step.keep {
                if visit.facts.insert(fact) {
                    kept.push(fact);
                }
            }
            note = step.note.as_ref().or(note);
            match &step.then {
                Some(then) => at = then,
                None => break step,
            }
        };
        let answers: Vec<&String> =
            step.answers.iter().filter(|a| a.when.is_met(&visit.facts)).take(MOST).map(|a| &a.say).collect();
        visit.talk = (!answers.is_empty()).then_some(Talk { person: i, at });
        let over = answers.is_empty();
        self.aside.push((player, json!({ "e": "scene", "n": i + 1, "s": lines, "a": answers, "k": &kept, "note": note })));
        if over || !kept.is_empty() {
            self.tell_who_has_news(player);
        }
        let p = &mut self.all[i];
        p.spoke = self.time;
        p.stay_for(player, 0.0, self.time + if over { 8000.0 } else { PATIENT });
    }

    /// The answer of a player. Returns whether they were in a conversation with that person.
    pub(crate) fn answer(&mut self, player: u32, i: usize, choice: usize) -> bool {
        let Some(visit) = self.visits.get_mut(&player) else { return false };
        let Some(talk) = visit.talk.take_if(|t| t.person == i) else { return false };
        let Some(step) = self.town.scenes.people.get(self.all[i].name).and_then(|s| s.steps.get(talk.at)) else { return false };
        match step.answers.iter().filter(|a| a.when.is_met(&visit.facts)).take(MOST).nth(choice) {
            Some(answer) => {
                visit.began = None;
                let k = random::whole(&self.chance, answer.to.len());
                self.play(player, i, &answer.to[k]);
            }
            None => visit.talk = Some(talk),
        }
        true
    }

    /// They walk away: the conversation waits for them there.
    pub fn leave_scene(&mut self, player: u32) {
        let Some(visit) = self.visits.get_mut(&player) else { return };
        visit.began = None;
        if let Some(Talk { person, at }) = visit.talk.take() {
            visit.left.insert(person, at);
            self.all[person].leave_be(player);
            self.tell_who_has_news(player);
        }
    }

    /// What they remember of an earlier visit, as their page kept it: it changes nothing but words.
    pub fn remind(&mut self, player: u32, facts: &Value) {
        let all = self::facts(&self.town.scenes);
        let known = facts.as_array().into_iter().flatten().filter_map(|f| all.get(f.as_str()?).copied());
        self.visits.entry(player).or_default().facts.extend(known.take(200));
        self.tell_who_has_news(player);
    }
}
