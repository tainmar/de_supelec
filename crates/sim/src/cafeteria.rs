//! The side door of the cafeteria, which slides, and the coffee machines. The server decides when they are used;
//! both sides move the door from those times, including for a player who joins mid-slide.
use crate::collision::{World, trace_aabb};
use crate::mapdata::numbers;
use crate::math::{V3, along, angle_vectors};
use crate::player::Body;
use crate::sim::num;
use serde_json::{Map, Value};

pub const POUR_MS: f64 = 3400.0;
const SLIDE_MS: f64 = 550.0;
const REACH: f64 = 80.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Target {
    Door,
    Espresso,
    Filter,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Open,
    Close,
    Pour(Target),
}

/// When each was last used, in the time of the room.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct State {
    pub open: Option<bool>,
    pub slide: Option<f64>,
    pub espresso: Option<f64>,
    pub filter: Option<f64>,
}

impl State {
    pub fn json(&self) -> Value {
        let mut o = Map::new();
        if let Some(open) = self.open {
            o.insert("open".into(), open.into());
        }
        for (key, at) in [("slide", self.slide), ("espresso", self.espresso), ("filter", self.filter)] {
            if let Some(at) = at {
                o.insert(key.into(), num(at));
            }
        }
        Value::Object(o)
    }
}

pub struct Cafeteria {
    pub state: State,
    door: Option<usize>,
    /// what can be used, and its box. The door comes first, where it is when shut
    targets: Vec<(Target, V3, V3)>,
}

impl Cafeteria {
    pub fn new(world: &World) -> Self {
        let mut cafe = Self { state: State::default(), door: None, targets: vec![] };
        let Some(door) = world.parts.iter().find(|p| p.name == "cafe_service") else { return cafe };
        cafe.door = Some(door.index);
        cafe.targets.push((Target::Door, door.mins, door.maxs));
        // The machines face the hall (+Y). Include the spout and a little
        // tolerance above the controls, so aiming straight ahead works too.
        for e in world.map.data.entities.iter().filter(|e| e.get("kind") == Some("coffeeBar")) {
            let Some(&[x, y, z]) = e.get("origin").map(numbers).as_deref().and_then(|o| o.first_chunk::<3>()) else { continue };
            let (kind, cx, w) =
                if e.get("look") == Some("filter") { (Target::Filter, x + 14.0, 12.0) } else { (Target::Espresso, x + 14.5, 18.0) };
            cafe.targets.push((kind, [cx - w, y - 33.0, z], [cx + w, y, z + 31.0]));
        }
        cafe
    }

    /// What the player at `eye` can use where they look.
    pub fn action(&self, world: &World, eye: V3, pitch: f64, yaw: f64, now: f64) -> Option<Action> {
        let within = |at: Option<f64>, ms: f64| at.is_some_and(|t| now - t < ms);
        for &(target, min, max) in &self.targets {
            if (0..3).any(|i| eye[i] < min[i] - REACH || eye[i] > max[i] + REACH) {
                continue;
            }
            let end = along(eye, angle_vectors(pitch, yaw).forward, REACH);
            let Some(hit) = trace_aabb(eye, end, min, max).filter(|h| !h.startsolid) else { continue };
            if world.trace_line(eye, end).fraction + 0.001 < hit.fraction {
                continue;
            }
            return match target {
                Target::Door if within(self.state.slide, SLIDE_MS) => None,
                Target::Door if self.state.open == Some(true) => Some(Action::Close),
                Target::Door => Some(Action::Open),
                Target::Espresso if within(self.state.espresso, POUR_MS) => None,
                Target::Filter if within(self.state.filter, POUR_MS) => None,
                machine => Some(Action::Pour(machine)),
            };
        }
        None
    }

    // The door slides into the wall along -Y. Keep the broad phase bounds
    // together with the origin used by the detailed traces.
    pub fn slide(&self, world: &mut World, now: f64) {
        let (Some(door), Some((_, min, max))) = (self.door, self.targets.first()) else { return };
        let t = self.state.slide.map_or(1.0, |at| ((now - at) / SLIDE_MS).clamp(0.0, 1.0));
        let offset = (min[1] - max[1]) * if self.state.open == Some(true) { t } else { 1.0 - t };
        let part = &mut world.parts[door];
        part.origin[1] = offset;
        part.mins[1] = min[1] + offset;
        part.maxs[1] = max[1] + offset;
    }

    /// Check the whole opening, not just the moving edge, before advancing.
    fn occupied(&self, bodies: &[Body]) -> bool {
        self.targets.first().is_some_and(|(_, min, max)| bodies.iter().any(|b| b.touches(*min, *max)))
    }

    /// Returns whether it did something.
    pub fn activate(&mut self, action: Action, now: f64, bodies: &[Body]) -> bool {
        match action {
            Action::Close if self.occupied(bodies) => return false,
            Action::Open | Action::Close => {
                self.state.open = Some(action == Action::Open);
                self.state.slide = Some(now);
            }
            Action::Pour(Target::Filter) => self.state.filter = Some(now),
            Action::Pour(_) => self.state.espresso = Some(now),
        }
        true
    }

    /// Every tick. Returns whether the door opened again because somebody stepped in.
    pub fn step(&mut self, world: &mut World, now: f64, bodies: &[Body]) -> bool {
        let (Some(at), Some(door)) = (self.state.slide, self.door) else { return false };
        let reopen = self.state.open != Some(true) && world.parts[door].origin[1] != 0.0 && self.occupied(bodies);
        if reopen {
            self.state.open = Some(true);
            self.state.slide = Some(now - (SLIDE_MS - (now - at)).max(0.0));
        }
        self.slide(world, now);
        reopen
    }
}
