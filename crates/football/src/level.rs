//! How well the computer plays against people. Three levels; the second is the one it has when it plays with them, or when
//! there are people on both sides: nobody should have better teammates than the others.
use crate::*;

pub(crate) struct Skill {
    /// How long they take to look again, and to do something of the ball they just got.
    pub slow: f32,
    /// How fast they run, 1 being as fast as they can.
    pub pace: f32,
    /// How often they go for a tackle that is there.
    pub bite: f32,
    /// How often they shoot when they could.
    pub shoot: f32,
    /// How many of them go to whoever has the ball.
    pub press: usize,
}

const SKILLS: [Skill; 3] = [
    Skill { slow: 1.1, pace: 0.88, bite: 0.8, shoot: 1.0, press: 1 },
    Skill { slow: 1.0, pace: 1.0, bite: 1.0, shoot: 1.0, press: 1 },
    Skill { slow: 0.6, pace: 1.0, bite: 1.8, shoot: 1.3, press: 2 },
];

impl Match {
    pub(crate) fn skill(&self, p: usize) -> &'static Skill {
        let people = |team: usize| self.humans.iter().any(|h| h.used && h.team as usize == team);
        let against = !people(team_of(p)) && people(1 - team_of(p));
        &SKILLS[if against { self.level as usize - 1 } else { 1 }]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Somebody at a phone, more or less at ease: what they do is decided from what they see, a moment later.
    struct Person {
        /// seconds between two decisions
        slow: f32,
        /// sprints, passes, tackles at the right moment, tries a move
        at_ease: bool,
        wait: f32,
        now: Input,
    }

    impl Person {
        fn beginner() -> Self {
            Person { slow: 0.45, at_ease: false, wait: 0.0, now: Input::default() }
        }
        fn regular() -> Self {
            Person { slow: 0.35, at_ease: true, wait: 0.0, now: Input::default() }
        }

        /// luck: between 0 and 1
        fn play(&mut self, m: &Match, slot: usize, luck: f32) -> Input {
            self.wait -= DT;
            if self.wait > 0.0 {
                return self.now;
            }
            self.wait = self.slow;
            let held = std::mem::take(&mut self.now.buttons);
            let (h, ball) = (&m.humans[slot], &m.ball);
            let (p, team) = (h.player as usize, h.team as usize);
            let me = m.players[p].pos;
            let goal = V2(GOAL_X * side(team), 0.0);
            let owner = ball.owner.map(|o| o as usize);
            let foe = m.clearance_around(p);
            let to = if owner == Some(p) { goal } else { ball.pos + ball.vel * if self.at_ease { 0.3 } else { 0.0 } };
            self.now.dir = (to - me).cap(1.0);
            if held != 0 {
                return self.now; // the button is let go of
            }
            self.now.buttons = match owner {
                Some(o) if o == p => {
                    if me.dist(goal) < if self.at_ease { 9.0 } else { 11.0 } {
                        self.now.dir = V2(0.4 * side(team), if luck < 0.5 { 1.0 } else { -1.0 }).cap(1.0);
                        button::SHOOT
                    } else if foe < 1.8 && luck < if self.at_ease { 0.5 } else { 0.15 } {
                        button::PASS
                    } else if foe < 1.6 && self.at_ease && m.players[p].rest <= 0.0 {
                        button::TRICK
                    } else if self.at_ease {
                        button::SPRINT
                    } else {
                        0
                    }
                }
                Some(o) if team_of(o) != team => {
                    let near = me.dist(ball.pos) < if self.at_ease { 1.4 } else { 2.0 };
                    if near && luck < if self.at_ease { 0.8 } else { 0.4 } {
                        button::SHOOT
                    } else if me.dist(ball.pos) > 6.0 && luck < 0.5 {
                        button::PASS
                    } else if self.at_ease {
                        button::SPRINT
                    } else {
                        0
                    }
                }
                _ => 0,
            };
            self.now
        }
    }

    /// Matches won, drawn and lost by somebody alone against the computer, and the goals of both.
    fn results(level: u8, person: fn() -> Person, matches: u32) -> ([u32; 3], [f32; 2]) {
        let (mut results, mut goals) = ([0; 3], [0.0; 2]);
        for seed in 0..matches {
            let mut m = Match::new(seed * 7919 + 1);
            m.level = level;
            m.phase_t = 0.0;
            let slot = m.join(Some((seed & 1) as u8)).unwrap();
            let team = m.humans[slot].team as usize;
            let mut someone = person();
            let mut dice = seed.wrapping_mul(0x9E37_79B9) | 1;
            while m.phase != Phase::End {
                dice = dice.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                let input = someone.play(&m, slot, (dice >> 16) as f32 / 65536.0);
                m.set_input(slot, input);
                m.step();
            }
            let (ours, theirs) = (m.score[team], m.score[1 - team]);
            results[if ours > theirs { 0 } else { 1 + (ours < theirs) as usize }] += 1;
            goals[0] += ours as f32 / matches as f32;
            goals[1] += theirs as f32 / matches as f32;
        }
        (results, goals)
    }

    #[test]
    fn a_level_is_felt() {
        let won = |r: &([u32; 3], [f32; 2])| r.0[0] as f32 / r.0.iter().sum::<u32>() as f32;
        let lost = |r: &([u32; 3], [f32; 2])| r.0[2] as f32 / r.0.iter().sum::<u32>() as f32;
        let of = |person: fn() -> Person| [1, 2, 3].map(|level| results(level, person, 30));
        let (beginner, regular) = (of(Person::beginner), of(Person::regular));
        println!("wins, draws, defeats and goals per match\nbeginner {beginner:?}\nregular {regular:?}");
        assert!(won(&beginner[0]) > 0.7, "somebody who starts wins at the first level");
        assert!((0.2..0.7).contains(&won(&beginner[1])), "at the second, it can go either way");
        assert!(lost(&beginner[2]) > 0.9 && lost(&regular[2]) > 0.55, "the third wins most of the time");
        assert!(won(&regular[2]) > 0.0, "but not always");
    }

    #[test]
    fn the_level_is_for_the_opponents_of_people_who_are_alone() {
        let mut m = Match::new(3);
        m.level = 3;
        let slow = |m: &Match| [1, 6].map(|p| m.skill(p).slow);
        let usual = SKILLS[1].slow;
        assert_eq!(slow(&m), [usual; 2], "nobody plays");
        m.join(Some(0)).unwrap();
        assert_eq!(slow(&m), [usual, SKILLS[2].slow]);
        m.join(Some(0)).unwrap();
        assert_eq!(slow(&m), [usual, SKILLS[2].slow], "two friends on the same side");
        m.join(Some(1)).unwrap();
        assert_eq!(slow(&m), [usual; 2], "nobody has better teammates than the others");
    }
}
