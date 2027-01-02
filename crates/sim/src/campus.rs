//! What the server needs to know about the walk around the campus. The same values as `shared/campus.js` and
//! `shared/places.js`. What belongs to one place is in its file, places/<place>/place.js: names and gates are added there.
use crate::collision::World;
use crate::constants::PLAYER_MAXS;
use crate::mapdata::{Entity, numbers};
use crate::math::{DEG, V3, cos, sin};
use crate::site::{SITE, list, number, text};
use serde_json::Value;
use std::sync::LazyLock;

pub const MAX_PLAYERS: usize = 24;
pub const WALK: f64 = 80.0; // speeds in units/s, that is inches
pub const SPEED: f64 = 190.0;
pub const SPRINT: f64 = 400.0;
pub const TALK_REACH: f64 = 100.0; // how far one can speak to somebody
pub const PIZZA_REACH: f64 = 95.0;
pub const EAT_MS: f64 = 10000.0; // for one slice

/// Whom one can be on the campus, and what someone can be doing (by index in the snapshots).
pub const LOOKS: [&str; 15] = [
    "etudiant1",
    "etudiante",
    "etudiant2",
    "eleve4",
    "eleve2",
    "eleve6",
    "eleve1",
    "eleve7",
    "eleve3",
    "eleve5",
    "prof1",
    "prof3",
    "prof2",
    "prof5",
    "prof4",
];
pub const ACTS: [&str; 15] =
    ["idle", "walk", "run", "talk", "talk2", "talk3", "listen", "laugh", "phone", "text", "wait", "sit", "wave", "ground", "tells"];

/// Where the pizzas are sold by the slice, at the stand of the cafeteria: the middle of the boards on the counter.
pub fn find_pizza(entities: &[Entity]) -> Option<V3> {
    let e = entities.iter().find(|e| e.get("classname") == Some("env_prop") && e.get("kind") == Some("slices"))?;
    let [x, y, z] = *numbers(e.get("origin")?).first_chunk::<3>()?;
    let height = e.get("height").and_then(|h| numbers(h).first().copied()).unwrap_or(0.0);
    Some([x, y, z + height])
}

/// The computer of the student union office that still runs Counter-Strike: where one stands in front of it.
pub struct Pc {
    pub at: V3,
    pub stand: V3,
    pub yaw: f64,
}

pub fn find_pc(entities: &[Entity]) -> Option<Pc> {
    let e = entities.iter().find(|e| e.get("classname") == Some("env_prop") && e.get("kind") == Some("oldPc"))?;
    let o = numbers(e.get("origin")?);
    let yaw = e.get("angles").and_then(|a| numbers(a).get(1).copied()).unwrap_or(0.0);
    // its back is towards +y before it is turned
    let out = [sin(yaw * DEG), -cos(yaw * DEG)];
    Some(Pc {
        at: [o[0], o[1], o[2] + 40.0],
        stand: [o[0] + out[0] * 62.0, o[1] + out[1] * 62.0, o[2] + PLAYER_MAXS[0][2] + 1.0],
        yaw: (yaw + 90.0) % 360.0,
    })
}

/// A gate between two places, before the entrance of each.
pub struct Gate {
    /// the map where it stands, and the one it leads to
    pub map: &'static str,
    pub to: &'static str,
    /// its foot
    pub at: V3,
    /// where its front looks, and where one looks on coming out of it
    pub yaw: f64,
    pub look: f64,
}

pub static GATES: LazyLock<Vec<Gate>> = LazyLock::new(|| {
    let gate = |g: &'static Value| Gate {
        map: text(&g["on"]),
        to: text(&g["to"]),
        at: [0, 1, 2].map(|k| number(&g["at"][k])),
        yaw: number(&g["yaw"]),
        look: number(&g["look"]),
    };
    SITE.iter().flat_map(|place| list(place, "gates")).map(gate).collect()
});

impl Gate {
    /// Where those who come out of it stand, the best place first: the middle of their bodies.
    pub fn arrivals(&self) -> impl Iterator<Item = V3> {
        let ([x, y, feet], front) = (self.at, [cos(self.yaw * DEG), sin(self.yaw * DEG)]);
        let rows = [70.0, 115.0, 160.0].into_iter().flat_map(|far| [0.0, 45.0, -45.0].map(|aside| (far, aside)));
        rows.map(move |(far, aside)| {
            let side = |k: usize| front[k] * far + [-front[1], front[0]][k] * aside;
            [x + side(0), y + side(1), feet + PLAYER_MAXS[0][2] + 1.0]
        })
    }
}

/// A named part of the campus: a box on the plan, and the lowest and highest feet it holds.
pub struct Place {
    pub name: &'static str,
    pub min: [f64; 2],
    pub max: [f64; 2],
    pub feet: [f64; 2],
}

/// Those of the place where one arrives: nothing here asks for the names of the others yet.
pub static PLACES: LazyLock<Vec<Place>> = LazyLock::new(|| {
    // written in units of the map, or in those of a plan
    let (here, plan) = (&SITE[0], &SITE[0]["plan"]);
    let scale = plan["scale"].as_f64().unwrap_or(1.0);
    let corner = |p: &Value, k: usize| [0, 1].map(|i| scale * number(&p[k + i]) + plan["origin"][i].as_f64().unwrap_or(0.0));
    let place = |p: &'static Value| Place {
        name: text(&p[0]),
        min: corner(p, 1),
        max: corner(p, 3),
        feet: [p[5].as_f64().unwrap_or(f64::NEG_INFINITY), p[6].as_f64().unwrap_or(f64::INFINITY)],
    };
    list(here, "places").map(place).collect()
});

/// The walls of those that do not stand along the axes: a name, and [x, y] of each corner.
pub type Outline = (&'static str, Vec<[f64; 2]>);
pub static OUTLINES: LazyLock<Vec<Outline>> = LazyLock::new(|| {
    let corners = |o: &Value| o[1].as_array().into_iter().flatten().map(|c| [number(&c[0]), number(&c[1])]).collect();
    list(&SITE[0], "outlines").map(|o| (text(&o[0]), corners(o))).collect()
});

/// Whether a point is between the walls of a place: how many of them a line to the east crosses.
fn between(outline: &[[f64; 2]], x: f64, y: f64) -> bool {
    let mut odd = false;
    let mut last = outline.len() - 1;
    for i in 0..outline.len() {
        let ([ax, ay], [bx, by]) = (outline[i], outline[last]);
        if (ay > y) != (by > y) && x < ax + ((y - ay) / (by - ay)) * (bx - ax) {
            odd = !odd;
        }
        last = i;
    }
    odd
}

/// The place that contains a point, feet being its height.
pub fn place_at(x: f64, y: f64, feet: f64) -> Option<&'static str> {
    let within = |p: &&Place| {
        x >= p.min[0]
            && x <= p.max[0]
            && y >= p.min[1]
            && y <= p.max[1]
            && feet >= p.feet[0]
            && feet < p.feet[1]
            && OUTLINES.iter().find(|o| o.0 == p.name).is_none_or(|o| between(&o.1, x, y))
    };
    PLACES.iter().find(within).map(|p| p.name)
}

/// Only four lecture theatres hold exams. Their rectangles spill over the lawn, so check for a roof too.
pub fn in_amphi(world: &World, [x, y, z]: V3, usehull: usize) -> bool {
    if !place_at(x, y, z - PLAYER_MAXS[usehull][2]).is_some_and(|name| name.starts_with("Amphi") && name != "Amphi Janet") {
        return false;
    }
    let up = world.trace_line([x, y, z], [x, y, z + 1000.0]);
    up.fraction < 1.0 && !up.sky
}
