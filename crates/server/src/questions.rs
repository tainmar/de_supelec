//! What the students ask, and what they know of whoever they talk to: how they answered, and what they have just achieved.
//! One answers with one of two or three words (client/answers.js). Everything is in the file that the people.json of the place
//! names: to add a question, a line there. What is known of a visitor is forgotten when they leave.
use crate::people::People;
use crate::scenes::Talk;
use crate::town::Year;
use serde::Deserialize;
use sim::campus::TALK_REACH;
use sim::math::V3;
use std::collections::{BTreeMap, BTreeSet};

/// How long one has to answer, in ms.
const PATIENCE: f64 = 14_000.0;
/// How often a student asks rather than tells: about the place where they are, or about anything.
const HERE: f64 = 0.5;
const ANYWHERE: f64 = 0.3;
/// Farther than that, one has walked away.
const FAR: f64 = TALK_REACH + 60.0;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Choice {
    pub say: String,
    /// what they reply, the first line at once
    pub then: Vec<String>,
    /// what they say when one comes back to them
    #[serde(default)]
    pub later: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Question {
    /// the places it is asked in; anywhere when there is none
    #[serde(default)]
    pub at: Vec<String>,
    /// those who would not ask it, by their year: lectures, exams and Thursday nights are behind a doctoral student
    #[serde(default)]
    pub not_by: Option<String>,
    pub ask: String,
    pub answers: Vec<Choice>,
}

#[derive(Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Book {
    pub questions: Vec<Question>,
    /// to whoever does not answer
    pub silence: Vec<String>,
    /// about what a player has just achieved: a quest (shared/quests.js), or the old computer found
    pub deeds: BTreeMap<String, Vec<Vec<String>>>,
}

impl Book {
    /// places: those of the campus. years: what its students study. Stops at the first thing that is wrong, and says what.
    pub fn check(&self, file: &str, places: &[&str], years: &[Year]) {
        assert!(
            self.questions.is_empty() || !self.silence.is_empty(),
            "{file}: nobody has a word for a question without an answer"
        );
        for q in &self.questions {
            let nobody = q.not_by.as_ref().filter(|year| !years.iter().any(|y| y.is(year)));
            assert!(nobody.is_none(), "{file}: « {} » is not asked by « {} », and nobody is", q.ask, nobody.unwrap());
            let lost = q.at.iter().find(|at| !places.contains(&at.as_str()));
            assert!(lost.is_none(), "{file}: « {} » is asked where no place is called « {} »", q.ask, lost.unwrap());
            assert!(q.answers.len() > 1, "{file}: « {} » has one answer, or none", q.ask);
        }
    }
}

pub struct Pending {
    /// who waits for an answer
    pub person: usize,
    pub question: &'static Question,
    pub until: f64,
}

/// What the people know of a player.
#[derive(Default)]
pub struct Visit {
    pub pending: Option<Pending>,
    /// the questions they were asked, by anybody
    asked: BTreeSet<usize>,
    /// what somebody has to say when they come back
    later: BTreeMap<usize, &'static str>,
    /// what they have achieved and nobody has talked to them about; then all they have achieved
    news: Vec<&'static str>,
    deeds: BTreeSet<&'static str>,
    /// what they said or did that somebody may speak of: scenes.rs
    pub(crate) facts: BTreeSet<&'static str>,
    pub(crate) talk: Option<Talk>,
    /// the last conversation they went to: with whom, how it began and when
    pub(crate) began: Option<(usize, &'static str, f64)>,
    /// how each conversation last began
    pub(crate) heard: BTreeMap<usize, &'static str>,
    /// the conversations they walked away from
    pub(crate) left: BTreeMap<usize, &'static str>,
}

impl People {
    /// What a player has to answer.
    pub fn question_to(&self, player: u32) -> Option<&Pending> {
        self.visits.get(&player)?.pending.as_ref()
    }

    /// What the next student will speak to them about.
    pub fn news_of(&self, player: u32) -> Option<&'static str> {
        self.visits.get(&player)?.news.first().copied()
    }

    /// They have just achieved that. It changes nothing but what one student says to them, once.
    pub fn heard_of(&mut self, player: u32, deed: &str) {
        let Some((deed, _)) = self.town.book.deeds.get_key_value(deed) else { return };
        let visit = self.visits.entry(player).or_default();
        if visit.deeds.insert(deed) {
            visit.news.push(deed);
        }
    }

    /// What a student starts with because they know whom they talk to.
    pub(crate) fn knows(&mut self, player: u32, i: usize, back: bool) -> Option<&'static [String]> {
        let visit = self.visits.get_mut(&player).filter(|_| self.curiosity > 0.0)?;
        if visit.news.is_empty() || visit.later.contains_key(&i) && back {
            return None;
        }
        let deed = visit.news.remove(0);
        Some(self.story(&self.town.book.deeds[deed]))
    }

    /// The last word on what a player had answered them, when they come back.
    pub(crate) fn recalls(&mut self, player: u32, i: usize) -> Option<&'static str> {
        self.visits.get_mut(&player)?.later.remove(&i)
    }

    /// Whether this student asks them something, at that place.
    pub(crate) fn asks(&mut self, player: u32, i: usize, place: Option<&'static str>) -> bool {
        let asked = self.visits.get(&player).map(|v| &v.asked);
        let new = |k: &usize| asked.is_none_or(|a| !a.contains(k));
        let (name, questions) = (self.all[i].name, &self.town.book.questions);
        let all =
            || questions.iter().enumerate().filter(|(_, q)| q.not_by.as_ref().is_none_or(|year| !name.contains(year.as_str())));
        let here: Vec<_> =
            all().filter(|(k, q)| new(k) && place.is_some_and(|p| q.at.iter().any(|a| a == p))).map(|(k, _)| k).collect();
        let anywhere: Vec<_> = all().filter(|(k, q)| new(k) && q.at.is_empty()).map(|(k, _)| k).collect();
        let only = place.is_some_and(|p| self.town.speaks_only_of(p));
        let k = [(here, HERE), (anywhere, if only { 0.0 } else { ANYWHERE })].into_iter().find_map(|(some, luck)| {
            let wants = !some.is_empty() && (self.chance)() < luck * self.curiosity;
            wants.then(|| some[((self.chance)() * some.len() as f64) as usize % some.len()])
        });
        let Some(k) = k else { return false };
        let (question, until) = (&questions[k], self.time + PATIENCE);
        let visit = self.visits.entry(player).or_default();
        visit.asked.insert(k);
        visit.pending = Some(Pending { person: i, question, until });
        self.all[i].stay_for(player, 0.0, until);
        self.say(i, &question.ask);
        true
    }

    /// This player speaks to somebody: nobody waits for their answer any more. They would rather talk of something else.
    /// What another player was asked is between the two of them.
    pub(crate) fn drop_questions(&mut self, player: u32) {
        let Some(asked) = self.visits.get_mut(&player).and_then(|v| v.pending.take()) else { return };
        self.all[asked.person].leave_be(player);
        self.let_go.push((player, asked.person));
    }

    /// The choice of a player, whose middle is at `o`, among those of the question that this person has just asked them.
    pub fn reply(&mut self, player: u32, id: usize, choice: usize, o: V3) {
        let before = self.words.len();
        self.answered(player, id, choice, o);
        self.said_to(player, before);
    }

    fn answered(&mut self, player: u32, id: usize, choice: usize, o: V3) {
        if id.checked_sub(1).is_some_and(|i| self.answer(player, i, choice)) {
            return;
        }
        let Some(visit) = self.visits.get_mut(&player) else { return };
        let Some(p) = visit.pending.as_ref().filter(|p| p.person + 1 == id) else { return };
        let (person, late) = (p.person, self.time >= p.until);
        let Some(choice) = p.question.answers.get(choice).filter(|_| !late && self.all[person].within(o, FAR)) else { return };
        visit.pending = None;
        match &choice.later {
            Some(line) => visit.later.insert(person, line),
            None => visit.later.remove(&person),
        };
        self.all[person].turn_to(o);
        self.tells(player, person, &choice.then);
    }

    /// Whoever walks away is let go. Whoever only stands there is told something, and that is all.
    pub(crate) fn give_up(&mut self, player: u32, o: V3) {
        let Some(visit) = self.visits.get_mut(&player) else { return };
        let Some(p) = &visit.pending else { return };
        let (person, late) = (&self.all[p.person], self.time >= p.until);
        let busy = person.guide || person.afraid(self.time); // with a newcomer, or running away
        if !late && !busy && person.within(o, FAR) {
            return;
        }
        let i = p.person;
        visit.pending = None;
        self.let_go.push((player, i));
        if !busy {
            self.all[i].leave_be(player);
            if late {
                self.speak(i, &self.town.book.silence);
            }
        }
    }
}
