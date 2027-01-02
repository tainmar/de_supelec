//! The bench press of the weight room, on the campus walk. The browser plays the set and sends the moments when the
//! player pushed and let go; the server replays them with the same rules, so the count is its own.
//! Its messages are those of a mini-game played in the room of the campus: `client/games/README.md`.
use crate::room::Room;
use serde_json::{Value, json};
use sim::benchpress::Set;
use sim::sim::num;
use std::collections::VecDeque;

/// How far behind the player the set is replayed (ticks), so that the others see the bar move without a jump. A push that
/// takes longer to arrive counts late.
const LATE: u64 = 64;
/// Pushes that wait to be replayed: nobody has more to say in a second.
const WAITING: usize = 64;

/// Somebody lying on a bench.
pub struct Lift {
    bench: usize,
    begun: u64,
    set: Set,
    /// what the player did and the server has not replayed yet: the tick, and whether they push
    pushes: VecDeque<(u64, bool)>,
}

impl Room {
    pub fn on_lift(&mut self, id: u32, msg: &Value) {
        if msg["up"] == 1 {
            self.leave_bench(id);
        } else if let Some(bench) = msg["b"].as_u64() {
            self.lie_down(id, bench as usize);
        } else if let Some(at) = msg["at"].as_u64() {
            let now = self.tick;
            let Some(lift) = self.players.get_mut(&id).and_then(|p| p.lift.as_mut()) else { return };
            let last = lift.pushes.back().map_or(0, |p| p.0);
            if lift.pushes.len() < WAITING {
                lift.pushes.push_back((at.min(now - lift.begun).max(last), msg["on"] == 1));
            }
        }
    }

    /// Also starts a new set for someone who already lies there.
    fn lie_down(&mut self, id: u32, bench: usize) {
        if self.campus.as_ref().is_none_or(|c| bench >= c.benches) {
            return;
        }
        let taken = self.players.values().any(|p| p.id != id && p.lift.as_ref().is_some_and(|l| l.bench == bench));
        let begun = self.tick;
        let Some(p) = self.players.get_mut(&id) else { return };
        if !taken {
            p.lift = Some(Lift { bench, begun, set: Set::default(), pushes: VecDeque::new() });
        }
        p.tell(json!({ "e": "play", "g": "muscu", "b": bench, "ok": i32::from(!taken) }));
    }

    fn leave_bench(&mut self, id: u32) {
        if let Some(p) = self.players.get_mut(&id) {
            p.lift = None;
        }
    }

    pub fn step_lifts(&mut self) {
        for p in self.players.values_mut() {
            let Some(lift) = &mut p.lift else { continue };
            let over = lift.set.over;
            lift.replay((self.tick - lift.begun).saturating_sub(LATE));
            if lift.set.over && !over {
                p.events.push(json!({ "e": "play", "g": "muscu", "reps": lift.set.reps }));
            }
        }
    }

    /// Who lies on which bench, for everybody: [player, bench, height of the bar, repetitions, energy, set in progress].
    /// None when nobody does.
    pub fn lifts(&self) -> Option<Value> {
        let lifts: Vec<_> = self.players.values().filter_map(|p| Some((p.id, p.lift.as_ref()?))).collect();
        if lifts.is_empty() {
            return None;
        }
        let all = lifts.into_iter().map(|(id, l)| {
            let (h, busy) = ((l.set.h * 1000.0).round() / 1000.0, l.set.begun && !l.set.over);
            json!([id, l.bench, num(h), l.set.reps, num(l.set.energy.round()), i32::from(busy)])
        });
        Some(all.collect())
    }
}

impl Lift {
    fn replay(&mut self, to: u64) {
        while self.set.ticks < to && !self.set.over {
            while let Some((_, on)) = self.pushes.pop_front_if(|p| p.0 <= self.set.ticks) {
                self.set.push = on;
            }
            self.set.step();
        }
    }
}
