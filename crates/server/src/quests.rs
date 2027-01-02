//! What the server decides about the quests: the exams and their grades, and who deserves the victory of a match.
//! The browser remembers what was achieved, and the server too for someone signed in: results.rs. See shared/quests.js.
use crate::random::{Random, shuffle};
use crate::results::Feat;
use crate::room::Room;
use serde_json::{Value, json};
use sim::campus::in_amphi;
use sim::constants::{CT, SPEC, T, Team};
use std::collections::BTreeMap;
use std::sync::LazyLock;

/// Of each subject: [question, right answer, three wrong ones, explanation]. Never sent as is.
pub static POOLS: LazyLock<BTreeMap<String, Vec<[String; 6]>>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../data/exams.json")).expect("data/exams.json"));

pub const EXAM_QUESTIONS: usize = 10;
const EXAM_POINTS: usize = 2; // out of 20
const PASS_ABOVE: usize = 10;
// A sheet is a hundred times longer than the message asking for it.
pub const EXAM_BURST: f64 = 20.0;
const EXAM_EVERY: f64 = 2.0; // s
pub const ROUNDS_TO_WIN: u32 = 8; // rounds to have played in the winning team: half of those that win the match, in a short one too

/// What a player has to answer, with the answers.
pub struct Sheet {
    /// which of the sheets they had: a grade told again after a cut could be that of the one before
    number: u32,
    subject: String,
    right: Vec<usize>,
    why: Vec<&'static str>,
}

fn sheet(random: &Random, number: u32, subject: &str, pool: &'static [[String; 6]]) -> (Sheet, Vec<Value>) {
    let mut drawn: Vec<_> = pool.iter().collect();
    shuffle(random, &mut drawn);
    let mut out = Sheet { number, subject: subject.to_owned(), right: vec![], why: vec![] };
    let mut questions = vec![];
    for [question, answers @ .., reason] in drawn.into_iter().take(EXAM_QUESTIONS) {
        let mut order = [0, 1, 2, 3];
        shuffle(random, &mut order);
        out.right.push(order.iter().position(|i| *i == 0).unwrap_or(0));
        out.why.push(reason);
        questions.push(json!({ "q": question, "c": order.map(|i| &answers[i]) }));
    }
    (out, questions)
}

impl Room {
    /// Hands a sheet to the player, in place of the one they had.
    pub fn start_exam(&mut self, id: u32, subject: Option<&str>) {
        let Some(p) = self.players.get_mut(&id).filter(|_| self.campus.is_some()) else { return };
        let (left, counted) = p.exam_tokens;
        let left = (left + (self.time - counted) / 1000.0 / EXAM_EVERY).min(EXAM_BURST);
        p.exam_tokens = (left, self.time);
        if left < 1.0 {
            return;
        }
        p.exam_tokens.0 -= 1.0;
        let out = match subject.and_then(|s| Some((s, POOLS.get(s)?))) {
            None => json!({ "t": "exam", "no": "unknown" }),
            Some((s, _)) if !in_amphi(&self.world, p.sim.origin, p.sim.usehull) => json!({ "t": "exam", "s": s, "no": "place" }),
            Some((s, pool)) => {
                p.sheets += 1;
                let (sheet, questions) = sheet(&self.random, p.sheets, s, pool);
                (p.sheet, p.grade) = (Some(sheet), None);
                json!({ "t": "exam", "n": p.sheets, "s": s, "q": questions })
            }
        };
        p.link.send(out.to_string());
    }

    /// answers: the index of a choice for each question, anything else for a blank. A sheet is graded once.
    pub fn grade_exam(&mut self, id: u32, answers: &Value) {
        let (Some(p), Some(answers)) = (self.players.get_mut(&id), answers.as_array()) else { return };
        let Some(sheet) = p.sheet.take() else { return };
        let answered = |i: usize| answers.get(i).and_then(Value::as_f64);
        let grade = sheet.right.iter().enumerate().filter(|(i, r)| answered(*i) == Some(**r as f64)).count() * EXAM_POINTS;
        let out =
            json!({ "t": "grade", "n": sheet.number, "s": sheet.subject, "g": grade, "ok": grade > PASS_ABOVE, "r": sheet.right, "w": sheet.why })
                .to_string();
        p.link.send(out.clone());
        p.grade = Some((self.time, out));
        if let Some(campus) = self.campus.as_mut().filter(|_| grade > PASS_ABOVE) {
            campus.people.heard_of(id, "exams");
        }
        self.diary.write(p.account, Feat::Exam { subject: sheet.subject, grade });
    }

    /// At the end of each round: it counts for those who had someone in front of them, there and not away. The computer is
    /// nobody.
    pub fn count_round(&mut self) {
        let there: Vec<Team> = self.humans().filter(|p| p.team != SPEC && !p.away).map(|p| p.team).collect();
        for p in self.players.values_mut().filter(|p| p.team != SPEC) {
            p.rounds += u32::from(there.iter().any(|t| *t != p.team));
        }
    }

    pub fn reward_winners(&mut self, winner: Team) {
        let count = |team: Team| self.humans().filter(|p| p.team == team).count();
        let sides = [T, CT].map(|team| (team, count(if team == T { CT } else { T })));
        let least = ROUNDS_TO_WIN.min(self.win_rounds.div_ceil(2));
        for p in self.players.values_mut().filter(|p| p.rounds >= least) {
            let Some((_, against)) = sides.into_iter().find(|(team, _)| *team == p.team) else { continue };
            let (won, points) = (p.team == winner, (p.kills - p.easy_kills).max(0) as u32);
            self.diary.write(p.account, Feat::Match { game: "cs", won, points, against });
            if won {
                p.tell(json!({ "e": "quest", "q": "cs" }));
            }
        }
    }
}
