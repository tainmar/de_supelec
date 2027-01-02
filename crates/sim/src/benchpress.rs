//! The bench press of the weight room. The twin of `shared/benchpress.js`, where the rules are explained.
use crate::mapdata::{Entity, numbers};
use crate::math::V3;

pub const LOW: f64 = 0.25;
pub const REST: f64 = 3.0;
pub const HOLD_COST: f64 = 9.0;
pub const PUSH_COST: f64 = 2.2;
pub const REP_COST: f64 = 1.8;
pub const CHEST_COST: f64 = 14.0;
pub const CHEST_DRAIN: f64 = 10.0;
pub const UP: f64 = 1.2;
pub const PUSH: f64 = 7.0;
pub const TIRED: f64 = 0.5;
pub const FALL: f64 = 1.1;
pub const WEIGHT: f64 = 1.8;
pub const HEAVIER: f64 = 0.6;
const DT: f64 = 1.0 / 64.0;

/// A set: repetitions until there is no energy left.
#[derive(Clone, Debug)]
pub struct Set {
    pub ticks: u64,
    /// height of the bar. 0: on the chest, 1: at arm's length
    pub h: f64,
    pub v: f64,
    pub energy: f64,
    pub reps: u32,
    /// the bar came down far enough for the next repetition to count
    pub low: bool,
    pub still: f64,
    pub push: bool,
    /// the bar left its rack, with the first push
    pub begun: bool,
    pub over: bool,
}

impl Default for Set {
    fn default() -> Self {
        Self { ticks: 0, h: 1.0, v: 0.0, energy: 100.0, reps: 0, low: false, still: 0.0, push: false, begun: false, over: false }
    }
}

impl Set {
    pub fn step(&mut self) {
        if self.over {
            return;
        }
        let fresh = self.energy / 100.0;
        let (strength, load) = (TIRED + (1.0 - TIRED) * fresh, 1.0 + HEAVIER * (1.0 - fresh));
        self.ticks += 1;
        self.begun |= self.push;
        if !self.begun {
            return;
        }
        self.v = if self.push {
            (self.v + PUSH * strength * DT).min(UP * strength)
        } else {
            (self.v - WEIGHT * load * DT).max(-FALL * load)
        };
        let was = self.h;
        self.h += self.v * DT;
        if self.push && was < 1.0 {
            self.energy -= PUSH_COST * DT;
        }
        let mut lifted = false;
        if self.h >= 1.0 {
            (self.h, self.v) = (1.0, 0.0);
            if self.low {
                (self.low, lifted) = (false, true);
                self.reps += 1;
                self.energy -= REP_COST;
            }
        } else if self.h <= 0.0 {
            (self.h, self.v) = (0.0, 0.0);
            self.energy -= if was > 0.0 { CHEST_COST } else { CHEST_DRAIN * DT };
        }
        self.low |= self.h <= LOW;
        self.still = if self.low || lifted { 0.0 } else { self.still + DT };
        if self.still > REST {
            self.energy -= HOLD_COST * DT;
        }
        if self.energy <= 0.0 {
            (self.energy, self.over) = (0.0, true);
        }
    }
}

/// The middle of each bench of a map, on the floor.
pub fn find_benches(entities: &[Entity]) -> Vec<V3> {
    let benches = entities.iter().filter(|e| e.get("classname") == Some("env_prop") && e.get("kind") == Some("benchPress"));
    benches.filter_map(|e| numbers(e.get("origin")?).try_into().ok()).collect()
}
