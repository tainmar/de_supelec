//! What the server needs to know about the walk around the campus. The same values as `shared/campus.js` and
//! `shared/places.js`.
use crate::collision::World;
use crate::constants::PLAYER_MAXS;
use crate::mapdata::{Entity, numbers};
use crate::math::{DEG, V3, cos, sin};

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
pub const ACTS: [&str; 13] =
    ["idle", "walk", "run", "talk", "talk2", "talk3", "listen", "laugh", "phone", "text", "wait", "sit", "wave"];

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

/// A gate between two campuses, before the entrance of each: the same as in `shared/campus.js`.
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

pub static GATES: [Gate; 2] = [
    Gate { map: "campus", to: "rennes", at: [415.0, -2165.0, 201.0], yaw: 215.0, look: 135.0 },
    Gate { map: "rennes", to: "campus", at: [-31160.0, -100.0, 181.0], yaw: 135.0, look: 0.0 },
];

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

pub static PLACES: [Place; 52] = [
    Place { name: "Entrée nord", min: [616.0, 3990.0], max: [1746.0, 4460.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Parvis nord", min: [0.0, 4000.0], max: [1960.0, 5680.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Self du RU", min: [-334.0, -545.0], max: [421.0, -224.0], feet: [-1000000000.0, 130.0] },
    Place { name: "Restaurant U", min: [-334.0, -1356.0], max: [421.0, -545.0], feet: [-1000000000.0, 130.0] },
    Place { name: "Escalier du RU", min: [-800.0, -1250.0], max: [-334.0, -576.0], feet: [-1000000000.0, 130.0] },
    Place { name: "Escalier du RU", min: [421.0, -1250.0], max: [897.0, -528.0], feet: [-1000000000.0, 130.0] },
    Place { name: "Sous-sol", min: [421.0, -528.0], max: [897.0, 740.0], feet: [-1000000000.0, 130.0] },
    Place { name: "Amphi Janet", min: [-2010.0, 4100.0], max: [-236.0, 5262.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Gymnase", min: [-570.0, 1148.0], max: [670.0, 3240.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Salle de muscu", min: [-869.0, 2336.0], max: [-630.0, 3005.0], feet: [-1000000000.0, 130.0] },
    Place { name: "Salles de TD", min: [-1489.0, 2336.0], max: [-885.0, 3568.0], feet: [-1000000000.0, 130.0] },
    Place { name: "Bibliothèque", min: [-1521.0, 1344.0], max: [-576.0, 3650.0], feet: [130.0, f64::INFINITY] },
    Place { name: "BDE", min: [-1489.0, 257.0], max: [-1200.0, 481.0], feet: [130.0, f64::INFINITY] },
    Place { name: "J2S", min: [-1489.0, 17.0], max: [-1200.0, 241.0], feet: [130.0, f64::INFINITY] },
    Place { name: "BDA", min: [-931.0, -219.0], max: [-640.0, 1.0], feet: [130.0, f64::INFINITY] },
    Place { name: "BDS", min: [-931.0, 17.0], max: [-640.0, 241.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Court-Circuit", min: [-931.0, 257.0], max: [-640.0, 481.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Couloir des assos", min: [-1489.0, -245.0], max: [-640.0, 485.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Forum", min: [1195.0, 1243.0], max: [1587.0, 1549.0], feet: [130.0, f64::INFINITY] },
    Place { name: "CESAL", min: [1195.0, 2853.0], max: [1587.0, 3158.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Salles est", min: [1195.0, 1549.0], max: [1587.0, 3158.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Bureaux", min: [-427.0, 514.0], max: [554.0, 740.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Hall bleu", min: [-1521.0, 118.0], max: [-132.0, 1344.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Stand pizza", min: [-330.0, -1070.0], max: [425.0, -795.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Cafétéria", min: [-976.0, -1375.0], max: [992.0, -245.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Entrée sud", min: [-320.0, -2063.0], max: [418.0, -1375.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Amphi Ferrié", min: [-1085.0, -2118.0], max: [-320.0, -1375.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Amphi Blondel", min: [418.0, -2118.0], max: [1180.0, -1375.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Amphi Mesny", min: [-1875.0, -2118.0], max: [-1085.0, -1080.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Amphi Boucherot", min: [1180.0, -2118.0], max: [1991.0, -1080.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Aile ouest", min: [-1856.0, -1420.0], max: [-651.0, 715.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Aile est", min: [669.0, -1400.0], max: [1626.0, 490.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Grand hall", min: [671.0, 490.0], max: [1619.0, 3997.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Hall nord", min: [-1521.0, 3240.0], max: [671.0, 4100.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "La fosse", min: [3800.0, 2916.0], max: [4725.0, 4244.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Sous-sol", min: [-1521.0, 640.0], max: [671.0, 2336.0], feet: [-1000000000.0, 130.0] },
    Place { name: "Galerie du gymnase", min: [-651.0, 740.0], max: [671.0, 1148.0], feet: [130.0, f64::INFINITY] },
    Place { name: "Cour intérieure", min: [-651.0, -245.0], max: [671.0, 1148.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Court de tennis", min: [-5560.0, -4400.0], max: [-4500.0, -3450.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Terrain de basket", min: [-6560.0, -4400.0], max: [-5860.0, -3500.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Terrain de sport", min: [-7253.0, -4929.0], max: [-2622.0, -3300.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Résidence A", min: [-7980.0, 866.0], max: [-5604.0, 1870.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Résidence B", min: [-5100.0, -490.0], max: [-4196.0, 1886.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Résidence C", min: [-6620.0, -2060.0], max: [-4244.0, -1150.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Résidence D", min: [-8620.0, -4750.0], max: [-7590.0, -3400.0], feet: [f64::NEG_INFINITY, f64::INFINITY] }, // closed: the ground around it
    Place { name: "Résidence I", min: [-11672.0, -3238.0], max: [-7272.0, 1722.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Le stu", min: [-5696.0, 2618.0], max: [-5168.0, 2960.0], feet: [190.0, f64::INFINITY] },
    Place { name: "La radio", min: [-5923.0, 2891.0], max: [-5507.0, 3247.0], feet: [190.0, f64::INFINITY] },
    Place { name: "La coopé", min: [-6264.0, 2850.0], max: [-5657.0, 3674.0], feet: [f64::NEG_INFINITY, 190.0] },
    Place { name: "Toilettes", min: [-5207.0, 2850.0], max: [-4600.0, 3682.0], feet: [f64::NEG_INFINITY, 190.0] },
    Place { name: "La poly", min: [-6264.0, 2680.0], max: [-4600.0, 4282.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
    Place { name: "Parvis", min: [-900.0, -2900.0], max: [1100.0, -2063.0], feet: [f64::NEG_INFINITY, f64::INFINITY] },
];

/// The rooms of the poly do not stand along the axes: their walls, [x, y] of each corner.
pub static OUTLINES: [(&str, &[[f64; 2]]); 4] = [
    (
        "La coopé",
        &[[-6032.0, 2850.0], [-5657.0, 2850.0], [-5657.0, 3300.0], [-6031.0, 3674.0], [-6264.0, 3450.0], [-6032.0, 3218.0]],
    ),
    (
        "Toilettes",
        &[
            [-5207.0, 2850.0],
            [-4832.0, 2850.0],
            [-4832.0, 3218.0],
            [-4600.0, 3450.0],
            [-4832.0, 3682.0],
            [-4832.0, 3465.0],
            [-5127.0, 3170.0],
            [-5207.0, 3150.0],
        ],
    ),
    ("Le stu", &[[-5507.0, 2960.0], [-5696.0, 2891.0], [-5432.0, 2618.0], [-5168.0, 2891.0], [-5357.0, 2960.0]]),
    ("La radio", &[[-5507.0, 2960.0], [-5795.0, 3247.0], [-5923.0, 3119.0], [-5696.0, 2891.0]]),
];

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
            && OUTLINES.iter().find(|o| o.0 == p.name).is_none_or(|o| between(o.1, x, y))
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
