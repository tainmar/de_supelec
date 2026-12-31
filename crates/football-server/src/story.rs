//! What is worth telling at the end of a match: who scored, and the best thing anybody did. The words are the page's.
use football::{Act, Event, GOAL_X, Match, Phase, TICK_RATE, V2, side, team_of};
use serde_json::{Value, json};

const JUST_BEFORE: u32 = 4 * TICK_RATE; // between a move and the goal it made possible
const LAST_SECONDS: f32 = 20.0;
const FAR: f32 = 12.0; // metres

#[derive(Default)]
pub struct Story {
    scorers: Vec<Scorer>,
    best: Option<(f32, Value)>,
    /// the last kick towards the goal: by whom, from where, and whether it was a super shot
    shot: Option<(u8, V2, bool)>,
    /// the last move that left somebody behind: by whom, which one, when
    trick: Option<(u8, Act, u32)>,
}

struct Scorer {
    who: String,
    team: u8,
    own: bool,
    goals: u32,
}

/// The name of a player, and whether somebody holds them.
pub type Who<'a> = &'a dyn Fn(u8) -> (String, bool);

impl Story {
    /// Something happened in the match, which is as it was left by that step.
    pub fn hear(&mut self, e: &Event, m: &Match, who: Who) {
        if m.phase == Phase::Warmup {
            return;
        }
        match *e {
            Event::Kick { player, .. } => self.shot = m.ball.shot.then_some((player, m.ball.pos, false)),
            Event::Super { player } => self.shot = self.shot.filter(|s| s.0 == player).map(|s| (s.0, s.1, true)),
            Event::Trick { player, act, beaten } if beaten > 0 => {
                self.trick = Some((player, act, m.tick));
                self.offer(1.0 + beaten as f32, player, who, json!({ "k": "trick", "move": act as u8, "beaten": beaten }));
            }
            Event::Goal { team, scorer, assist, own } => {
                let (name, _) = who(scorer);
                match self.scorers.iter_mut().find(|s| s.who == name && s.team == team && s.own == own) {
                    Some(s) => s.goals += 1,
                    None => self.scorers.push(Scorer { who: name, team, own, goals: 1 }),
                }
                if !own {
                    self.goal(m, team, scorer, assist, who);
                }
                (self.shot, self.trick) = (None, None);
            }
            _ => {}
        }
    }

    fn goal(&mut self, m: &Match, team: u8, scorer: u8, assist: Option<u8>, who: Who) {
        let shot = self.shot.filter(|s| s.0 == scorer);
        let far = shot.map_or(0.0, |s| s.1.dist(V2(GOAL_X * side(team as usize), 0.0)));
        let trick = self.trick.filter(|t| t.0 == scorer && m.tick.wrapping_sub(t.2) < JUST_BEFORE);
        let mate = assist.filter(|&a| a != scorer && team_of(a as usize) == team as usize);
        let (worth, mut told) = if shot.is_some_and(|s| s.2) {
            (6.0, json!({ "k": "super" }))
        } else if let Some((_, act, _)) = trick {
            (5.0, json!({ "k": "solo", "move": act as u8 }))
        } else if far > FAR {
            (4.0 + 0.1 * (far - FAR), json!({ "k": "far", "m": far.round() }))
        } else if let Some(mate) = mate {
            (3.5, json!({ "k": "pass", "mate": who(mate).0 }))
        } else {
            (3.0, json!({ "k": "goal" }))
        };
        // one that changes the result at the very end is the one they will talk about
        let [ours, theirs] = [m.score[team as usize], m.score[1 - team as usize]];
        let late = m.half == 1 && m.clock < LAST_SECONDS && (ours == theirs || ours == theirs + 1);
        told["late"] = json!(late);
        self.offer(worth + if late { 3.0 } else { 0.0 }, scorer, who, told);
    }

    /// Kept if nothing better was done. What people do is worth a little more than what the computer does.
    fn offer(&mut self, worth: f32, player: u8, who: Who, mut told: Value) {
        let (name, person) = who(player);
        let worth = worth + if person { 0.8 } else { 0.0 };
        if self.best.as_ref().is_none_or(|b| worth >= b.0) {
            told["who"] = json!(name);
            told["team"] = json!(team_of(player as usize));
            self.best = Some((worth, told));
        }
    }

    /// The scorers, those who scored most first, and the best action.
    pub fn end(mut self) -> (Value, Value) {
        self.scorers.sort_by_key(|s| std::cmp::Reverse(s.goals));
        let scorers =
            self.scorers.iter().map(|s| json!({ "who": s.who, "team": s.team, "own": s.own, "goals": s.goals })).collect();
        (scorers, self.best.map_or(Value::Null, |b| b.1))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ANNE: u8 = 3; // the only one somebody holds
    type Step = (Event, fn(&mut Match)); // what happens, and what the match was like

    fn told(happens: &[Step]) -> (Value, Value) {
        let mut m = Match::new(1);
        m.phase = Phase::Play;
        let mut story = Story::default();
        for (e, before) in happens {
            before(&mut m);
            story.hear(e, &m, &|p| (format!("n{p}"), p == ANNE));
        }
        story.end()
    }
    fn goal(team: u8, scorer: u8, assist: Option<u8>, own: bool) -> Event {
        Event::Goal { team, scorer, assist, own }
    }
    const KICK: Event = Event::Kick { player: ANNE, power: 1.0 };
    fn shoots(m: &mut Match) {
        (m.ball.shot, m.ball.pos) = (true, V2(14.0, 0.0));
    }
    fn from_far(m: &mut Match) {
        (m.ball.shot, m.ball.pos) = (true, V2(2.0, 0.0));
    }
    fn as_it_is(_: &mut Match) {}

    #[test]
    fn the_scorers_are_all_there_the_best_first() {
        let (scorers, _) = told(&[
            (goal(1, 7, None, false), as_it_is),
            (goal(0, 7, None, true), as_it_is),
            (goal(0, ANNE, None, false), as_it_is),
            (goal(0, ANNE, None, false), as_it_is),
        ]);
        let short: Vec<_> =
            scorers.as_array().unwrap().iter().map(|s| (s["who"].as_str().unwrap(), &s["team"], &s["own"], &s["goals"])).collect();
        assert_eq!(
            short,
            [
                ("n3", &json!(0), &json!(false), &json!(2)),
                ("n7", &json!(1), &json!(false), &json!(1)),
                ("n7", &json!(0), &json!(true), &json!(1))
            ]
        );
    }

    #[test]
    fn the_best_action_is_the_one_they_will_talk_about() {
        let kind = |happens: &[Step]| told(happens).1["k"].as_str().map(str::to_string);
        assert_eq!(kind(&[]), None);
        assert_eq!(kind(&[(goal(1, 7, None, true), as_it_is)]), None, "nobody is proud of that one");
        let nutmeg = Event::Trick { player: ANNE, act: Act::Nutmeg, beaten: 1 };
        assert_eq!(kind(&[(nutmeg, as_it_is)]).unwrap(), "trick");
        assert_eq!(kind(&[(nutmeg, as_it_is), (goal(1, 7, None, false), as_it_is)]).unwrap(), "goal");
        assert_eq!(kind(&[(KICK, shoots), (goal(0, ANNE, Some(2), false), as_it_is)]).unwrap(), "pass");
        assert_eq!(kind(&[(nutmeg, as_it_is), (KICK, shoots), (goal(0, ANNE, None, false), as_it_is)]).unwrap(), "solo");
        assert_eq!(
            kind(&[(nutmeg, as_it_is), (goal(0, ANNE, None, false), |m| m.tick += JUST_BEFORE)]).unwrap(),
            "goal",
            "long before"
        );
        let fire = Event::Super { player: ANNE };
        assert_eq!(kind(&[(KICK, from_far), (fire, as_it_is), (goal(0, ANNE, None, false), as_it_is)]).unwrap(), "super");
        let (_, far) = told(&[(KICK, from_far), (goal(0, ANNE, None, false), as_it_is)]);
        assert_eq!((&far["k"], &far["m"], &far["who"], &far["late"]), (&json!("far"), &json!(18.0), &json!("n3"), &json!(false)));

        // the goal of the last seconds, unless it changes nothing
        let at_the_end: fn(&mut Match) = |m| (m.half, m.clock, m.score) = (1, 5.0, [2, 1]);
        let before = [(KICK, from_far as fn(&mut Match)), (fire, as_it_is), (goal(0, ANNE, None, false), as_it_is)];
        let (_, late) = told(&[&before[..], &[(goal(0, 2, None, false), at_the_end)]].concat());
        assert_eq!(
            (&late["who"], &late["late"]),
            (&json!("n3"), &json!(false)),
            "a super shot by a person is still better than a plain goal"
        );
        let (_, late) = told(&[&before[..], &[(KICK, shoots), (goal(0, ANNE, Some(2), false), at_the_end)]].concat());
        assert_eq!((&late["k"], &late["late"]), (&json!("pass"), &json!(true)));
        let (_, five) = told(
            &[&before[..], &[(KICK, shoots), (goal(0, ANNE, Some(2), false), |m| (m.half, m.clock, m.score) = (1, 5.0, [5, 1]))]]
                .concat(),
        );
        assert_eq!(five["k"], "super");
    }

    #[test]
    fn the_warm_up_is_not_told() {
        let mut m = Match::new(1);
        let mut story = Story::default();
        story.hear(&Event::Trick { player: 3, act: Act::Flick, beaten: 2 }, &m, &|_| ("a".into(), true));
        m.phase = Phase::Play;
        assert_eq!(story.end().1, Value::Null);
    }
}
