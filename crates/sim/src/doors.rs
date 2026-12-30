//! The swing doors of the school. The server decides when a door is used; both sides turn the same leaves from the time
//! it happened. A door is one or two func_door_rotating with the same targetname: each has its hinge ("pivot" "x y") and
//! the angle it opens by ("distance", degrees, counter-clockwise seen from above, a multiple of 90). The map draws them
//! shut. Only the map of the campus walk has any: in a match the same leaves are walls that never move.
use crate::collision::{World, trace_aabb};
use crate::math::{V3, along, angle_vectors};
use crate::player::Body;
use crate::sim::num;
use serde_json::{Map, Value};

const SWING_MS: f64 = 520.0;
const REACH: f64 = 80.0;
// The people of the campus: how far ahead they reach for a door, when it shuts behind them.
const AHEAD: f64 = 75.0;
/// Half the width of a look: there is daylight between the two leaves of a door, right in its middle.
const LOOK: V3 = [2.0, 2.0, 2.0];
const HOLD_MS: f64 = 2500.0;

/// Which way a door last went, and when. held: one of the people opened it, and somebody last needed it then.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Swing {
    pub open: bool,
    pub at: f64,
    pub held: Option<f64>,
}

pub struct Door {
    pub name: String,
    pub leaves: Vec<usize>,
    pub min: V3,
    pub max: V3,
    pub last: Option<Swing>,
}

impl Door {
    fn swinging(&self, now: f64) -> bool {
        self.last.is_some_and(|s| now - s.at < SWING_MS)
    }
    pub fn is_open(&self) -> bool {
        self.last.is_some_and(|s| s.open)
    }
    /// What it takes when it is shut.
    pub fn body(&self) -> Body {
        let half = |k: usize| (self.max[k] - self.min[k]) / 2.0;
        Body { o: std::array::from_fn(|k| self.min[k] + half(k)), ext: std::array::from_fn(half) }
    }
    fn occupied(&self, bodies: &[Body]) -> bool {
        bodies.iter().any(|b| b.touches(self.min, self.max))
    }
}

/// Somebody of the campus on their way: where they are, and where their way takes them.
pub trait Walker {
    fn feet(&self) -> Option<V3>;
    fn ahead(&mut self, distance: f64) -> [f64; 2];
}

pub struct Doors {
    pub all: Vec<Door>,
}

impl Doors {
    pub fn new(world: &mut World) -> Self {
        let mut all: Vec<Door> = vec![];
        for leaf in &world.parts {
            let Some(h) = &leaf.hinge else { continue };
            match all.iter_mut().find(|d| d.name == leaf.name) {
                Some(door) => {
                    door.leaves.push(leaf.index);
                    for k in 0..3 {
                        door.min[k] = door.min[k].min(h.shut_mins[k]);
                        door.max[k] = door.max[k].max(h.shut_maxs[k]);
                    }
                }
                None => all.push(Door {
                    name: leaf.name.clone(),
                    leaves: vec![leaf.index],
                    min: h.shut_mins,
                    max: h.shut_maxs,
                    last: None,
                }),
            }
        }
        let doors = Self { all };
        doors.turn(world, 0.0);
        doors
    }

    /// The door in front of the eyes, within reach, wherever its leaves are.
    fn facing(&self, world: &World, eye: V3, pitch: f64, yaw: f64) -> Option<usize> {
        let end = along(eye, angle_vectors(pitch, yaw).forward, REACH);
        let mut best: Option<(usize, f64)> = None;
        for (i, door) in self.all.iter().enumerate() {
            for &leaf in &door.leaves {
                let leaf = &world.parts[leaf];
                if (0..3).any(|k| eye[k] < leaf.mins[k] - REACH || eye[k] > leaf.maxs[k] + REACH) {
                    continue;
                }
                let hit = world.trace_part(leaf, eye, end, Some(LOOK));
                if hit.startsolid || hit.fraction == 1.0 || best.is_some_and(|(_, f)| f <= hit.fraction) {
                    continue;
                }
                best = Some((i, hit.fraction));
            }
        }
        best.filter(|(_, f)| world.trace_line(eye, end).fraction + 0.001 >= *f).map(|(i, _)| i)
    }

    /// A player pressed the key. Returns whether something moved: a door does not shut on somebody.
    pub fn activate(&mut self, world: &mut World, eye: V3, pitch: f64, yaw: f64, now: f64, bodies: &[Body]) -> bool {
        let Some(i) = self.facing(world, eye, pitch, yaw) else { return false };
        let door = &mut self.all[i];
        let open = !door.is_open();
        if door.swinging(now) || (!open && door.occupied(bodies)) {
            return false;
        }
        door.last = Some(Swing { open, at: now, held: None });
        self.turn(world, now);
        true
    }

    /// Whoever opened it has left: it shuts like one that somebody of the campus opened.
    pub fn let_go(&mut self, i: usize, now: f64) -> bool {
        let Some(s) = self.all[i].last.as_mut().filter(|s| s.open && s.held.is_none()) else { return false };
        s.held = Some(now);
        true
    }

    /// People who walk open the doors in their way, and those shut again behind them.
    pub fn serve<W: Walker>(&mut self, people: &mut [W], now: f64, bodies: &[Body]) -> bool {
        let mut changed = false;
        for door in &mut self.all {
            if door.swinging(now) || door.last.is_some_and(|s| s.open && s.held.is_none()) {
                continue;
            }
            let (min, max) = (door.min, door.max);
            let coming = people.iter_mut().any(|p| {
                let Some([x, y, z]) = p.feet() else { return false };
                let far = |v: f64, k: usize| v < min[k] - 120.0 || v > max[k] + 120.0;
                if z > max[2] || z + 72.0 < min[2] || far(x, 0) || far(y, 1) {
                    return false;
                }
                let ([tx, ty], z) = (p.ahead(AHEAD), (min[2] + max[2]) / 2.0);
                let (lo, hi) = ([min[0] - 16.0, min[1] - 16.0, min[2]], [max[0] + 16.0, max[1] + 16.0, max[2]]);
                trace_aabb([x, y, z], [tx, ty, z], lo, hi).is_some()
            });
            let held = door.last.filter(|s| s.open).and_then(|s| s.held);
            if coming {
                if held.is_none() {
                    door.last = Some(Swing { open: true, at: now, held: None });
                    changed = true;
                }
                if let Some(s) = &mut door.last {
                    s.held = Some(now);
                }
            } else if held.is_some_and(|h| now - h > HOLD_MS) && !door.occupied(bodies) {
                door.last = Some(Swing { open: false, at: now, held: None });
                changed = true;
            }
        }
        changed
    }

    /// Every tick. Somebody who steps in while it shuts makes it open again.
    pub fn step(&mut self, world: &mut World, now: f64, bodies: &[Body]) -> bool {
        let mut changed = false;
        for door in &mut self.all {
            let Some(s) = door.last else { continue };
            if s.open || now - s.at >= SWING_MS || !door.occupied(bodies) {
                continue;
            }
            door.last = Some(Swing { open: true, at: now - (SWING_MS - (now - s.at)), held: None });
            changed = true;
        }
        self.turn(world, now);
        changed
    }

    fn turn(&self, world: &mut World, now: f64) {
        for door in &self.all {
            let t = door.last.map_or(1.0, |s| {
                let t = ((now - s.at) / SWING_MS).clamp(0.0, 1.0);
                t * t * (3.0 - 2.0 * t)
            });
            let share = if door.is_open() { t } else { 1.0 - t };
            for &leaf in &door.leaves {
                let part = &mut world.parts[leaf];
                if let Some(angle) = part.hinge.as_ref().map(|h| (h.opens_by * share, h.angle)).filter(|(a, b)| a != b) {
                    part.turn(angle.0);
                }
            }
        }
    }

    pub fn json(&self) -> Value {
        let swing = |s: Swing| {
            let mut o = Map::new();
            o.insert("open".into(), s.open.into());
            o.insert("at".into(), num(s.at));
            if let Some(held) = s.held {
                o.insert("auto".into(), true.into());
                o.insert("held".into(), num(held));
            }
            Value::Object(o)
        };
        Value::Object(self.all.iter().filter_map(|d| Some((d.name.clone(), swing(d.last?)))).collect())
    }
}
