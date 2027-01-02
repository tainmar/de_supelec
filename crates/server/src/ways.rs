//! The ways of the people between the places of a map, computed in advance, which go round the walls and the furniture. And how one
//! of them reaches somebody who may stand anywhere (guide.rs): along those ways, then the last steps over the floor, if nothing is
//! in between.
use crate::people::DEG;
use serde::Deserialize;
use sim::collision::World;
use sim::math::{V3, cos, hypot, sin};
use std::collections::BTreeMap;

/// Instead of the free space around, for a point aside of the ways: whoever goes there comes back by the same steps.
pub const ASIDE: f64 = -1.0;
const FEET: f64 = 36.0; // under the middle of a body
const STRIDE: f64 = 16.0;
const STEP: f64 = 18.0; // as high as one goes up without a jump
const FAR: f64 = 900.0; // from a way: nobody goes there
const TRIES: usize = 24; // where there is a way, it is among the first ones; and where there is none, it takes 5 ms at most to know

/// The directions of three who stand around a spot: two of them are not quite face to face, and the third has room.
const ROUND: [f64; 3] = [0.0, 150.0, 255.0];
/// How far from the middle of the spot they are: standing, and sitting on the ground, where the legs need room.
const STANDS: f64 = 19.0;
const LIES: f64 = 38.0;
/// Free space around a spot where three people sit on the ground.
const LAWN: f64 = 60.0;

/// x, y, floor, and free space around, or ASIDE
pub type Point = [f64; 4];

#[derive(Deserialize)]
pub struct PlacePaths {
    pub name: String,
    /// the ways from the middle of the place to each spot where one can stand
    pub spots: Vec<Vec<Point>>,
    /// and to each chair. The last point says where one faces instead of the free space
    #[serde(default)]
    pub seats: Vec<Vec<Point>>,
    /// where the cooks stand, likewise
    #[serde(default)]
    pub posts: Vec<Vec<Point>>,
    /// of each spot: does one sit on the ground there? From the habits of the place
    #[serde(skip)]
    pub ground: Vec<bool>,
}

// Spots, seats and posts are numbered one after the other.
impl PlacePaths {
    pub(crate) fn way(&self, spot: usize) -> &[Point] {
        self.spots.iter().chain(&self.seats).chain(&self.posts).nth(spot).map_or(&[], |w| w)
    }
    pub(crate) fn is_seat(&self, spot: usize) -> bool {
        (self.spots.len()..self.spots.len() + self.seats.len()).contains(&spot)
    }
    /// One spot in so many, always the same ones: those who share it all sit, or all stand.
    pub(crate) fn sit_down(&mut self, often: f64) {
        let some = |k: usize| (k as f64 + 0.5) * 0.618_034 % 1.0 < often;
        self.ground = self.spots.iter().enumerate().map(|(k, way)| some(k) && way[way.len() - 1][3] >= LAWN).collect();
    }
    pub(crate) fn is_ground(&self, spot: usize) -> bool {
        self.ground.get(spot).is_some_and(|sits| *sits)
    }
    /// How many can be at a spot, a seat or a post.
    pub(crate) fn room(&self, spot: usize) -> usize {
        if spot < self.spots.len() { ROUND.len() } else { 1 }
    }
    /// Where each of them is: around the spot, facing its middle, or on the chair. The last number says where they face.
    pub(crate) fn slot(&self, spot: usize, seat: usize) -> Point {
        let way = self.way(spot);
        let end = way[way.len() - 1];
        if spot >= self.spots.len() {
            return end;
        }
        let a = (spot * 77) as f64 + ROUND[seat % ROUND.len()];
        let far = if self.is_ground(spot) { LIES } else { STANDS };
        [end[0] + cos(a / DEG) * far, end[1] + sin(a / DEG) * far, end[2], (a + 180.0) % 360.0]
    }
    // From the middle of the place.
    pub(crate) fn way_to(&self, spot: usize, seat: usize) -> Vec<Point> {
        let mut way = self.way(spot).to_vec();
        let [x, y, ..] = self.slot(spot, seat);
        if let Some(end) = way.last_mut() {
            (end[0], end[1], end[3]) = (x, y, 6.0); // no room aside
        }
        way
    }
}

/// The self-service of the restaurant.
#[derive(Default, Deserialize)]
pub struct Queue {
    /// from the cash desk back to the last one who waits
    pub line: Vec<Point>,
    /// from the middle of the restaurant to the end of the queue
    #[serde(rename = "in")]
    pub arrive: Vec<Point>,
    /// from the cash desk to the middle of the restaurant
    #[serde(rename = "out")]
    pub depart: Vec<Point>,
}

/// maps/<map>.paths.json, which tools/map/paths.mjs makes.
#[derive(Default, Deserialize)]
pub struct Paths {
    pub places: Vec<PlacePaths>,
    pub routes: BTreeMap<String, Vec<Point>>,
    /// none where nobody serves
    #[serde(default)]
    pub queue: Queue,
}

impl Paths {
    /// The way between two places, from the middle of one to the middle of the other.
    pub fn route(&self, a: usize, b: usize) -> Vec<Point> {
        if a == b {
            return vec![];
        }
        let way = self.routes.get(&format!("{}-{}", a.min(b), a.max(b))).cloned().unwrap_or_default();
        if a < b { way } else { way.into_iter().rev().collect() }
    }
}

fn middle(q: &Point) -> V3 {
    [q[0], q[1], q[2] + FEET]
}
pub fn length(way: &[Point]) -> f64 {
    way.windows(2).map(|w| hypot(&[w[1][0] - w[0][0], w[1][1] - w[0][1]])).sum()
}

/// The same way with its corners only, and the edges of its stairs.
pub fn corners(way: &[Point]) -> Vec<Point> {
    let mut kept: Vec<Point> = vec![];
    for (k, q) in way.iter().enumerate() {
        let straight_on = |a: &Point, b: &Point| {
            let l = hypot(&[b[0] - a[0], b[1] - a[1]]).max(1.0);
            let t = hypot(&[q[0] - a[0], q[1] - a[1]]) / l;
            (0..3).all(|k| (a[k] + (b[k] - a[k]) * t - q[k]).abs() < 1.0)
        };
        if !kept.last().zip(way.get(k + 1)).is_some_and(|(a, b)| straight_on(a, b)) {
            kept.push(*q);
        }
    }
    kept
}

/// The place of a way nearest to somebody.
pub struct Near {
    /// after which of its points, and how far from there
    pub leg: usize,
    pub along: f64,
    pub at: Point,
    pub far: f64,
}

/// o: the middle of a body. Another floor is far.
pub fn nearest(way: &[Point], o: V3) -> Near {
    // squares until the end: a guide who looks for somebody asks it of all the ways of the campus, 90,000 legs
    let (mut leg, mut part, mut least) = (0, 0.0, f64::INFINITY);
    for (k, w) in way.windows(2).enumerate() {
        let [dx, dy, dz] = [w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]];
        let t = (((o[0] - w[0][0]) * dx + (o[1] - w[0][1]) * dy) / (dx * dx + dy * dy).max(1.0)).clamp(0.0, 1.0);
        let (x, y) = (w[0][0] + dx * t - o[0], w[0][1] + dy * t - o[1]);
        let z = ((w[0][2] + dz * t + FEET - o[2]).abs() - 40.0).max(0.0) * 6.0;
        let far = x * x + y * y + z * z;
        if far < least {
            (leg, part, least) = (k, t, far);
        }
    }
    let (a, b) = (way[leg], way[(leg + 1).min(way.len() - 1)]);
    Near {
        leg,
        along: hypot(&[b[0] - a[0], b[1] - a[1]]) * part,
        at: std::array::from_fn(|k| a[k] + (b[k] - a[k]) * part),
        far: least.sqrt(),
    }
}

// Straight over the floor from a to b, with the height of the floor at each stride. None when something is in the way, unless
// it is less than `reach` before b and one sees over it: a table, a railing.
fn steps(world: &World, a: &Point, b: &Point, reach: f64) -> Option<Vec<Point>> {
    let l = hypot(&[b[0] - a[0], b[1] - a[1]]);
    let n = (l / STRIDE).ceil().max(1.0);
    let mut way = vec![*a];
    for k in 1..=n as usize {
        let [x, y, z, _] = way[k - 1];
        let k = k as f64 / n;
        let (tx, ty) = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
        // lifted less under a low lintel
        let floor = [STEP, STEP / 2.0, 1.0].into_iter().find_map(|up| {
            let z = z + FEET;
            let ahead = world.player_trace([x, y, z + up], [tx, ty, z + up], 0, &[]);
            let down = world.player_trace([tx, ty, z + up], [tx, ty, z - STEP - 1.0], 0, &[]);
            let clear = !ahead.startsolid && ahead.fraction == 1.0 && !down.startsolid && down.fraction < 1.0;
            clear.then_some(down.endpos[2] - FEET)
        });
        let Some(floor) = floor else {
            let near = hypot(&[b[0] - x, b[1] - y]) < reach && (b[2] - z).abs() < 60.0;
            let seen = || world.trace_line([x, y, z + 60.0], [b[0], b[1], b[2] + 60.0]).fraction == 1.0;
            return (near && seen()).then_some(way);
        };
        way.push([tx, ty, floor, ASIDE]);
    }
    ((b[2] - way[way.len() - 1][2]).abs() < 60.0).then_some(way)
}

/// Straight ahead, to somebody whose middle is at `o`, or as near as `reach`.
pub fn at_once(world: &World, from: &Point, o: V3, reach: f64) -> Option<Vec<Point>> {
    steps(world, from, &[o[0], o[1], o[2] - FEET, ASIDE], reach)
}

/// Whether somebody whose middle is at o gets to `to` straight ahead: no corner, wall nor railing in between.
pub fn straight(world: &World, o: V3, to: &Point) -> bool {
    // the floor under them: they may be crouched, or in the middle of a jump
    let under = world.player_trace([o[0], o[1], o[2] + 20.0], [o[0], o[1], o[2] - 120.0], 0, &[]);
    under.startsolid || steps(world, &[o[0], o[1], under.endpos[2] - FEET, ASIDE], to, 0.0).is_some()
}

impl Paths {
    /// Whether one gets from there to one of the ways in a few steps.
    pub fn beside(&self, world: &World, feet: &Point) -> bool {
        let near = self.routes.values().map(|way| nearest(way, middle(feet))).filter(|on| on.far < 60.0);
        near.min_by(|a, b| a.far.total_cmp(&b.far)).is_some_and(|on| steps(world, &on.at, feet, 0.0).is_some())
    }

    // By the shortest of the ways that pass near both.
    fn by_a_way(&self, world: &World, from: &Point, to: &Point, reach: f64) -> Option<Vec<Point>> {
        let mut all: Vec<_> = self
            .routes
            .values()
            .map(|way| (way, nearest(way, middle(from)), nearest(way, middle(to))))
            .filter(|(_, on, off)| on.far < FAR && off.far < FAR)
            .map(|(way, on, off)| {
                let (a, b) = (length(&way[..=on.leg]) + on.along, length(&way[..=off.leg]) + off.along);
                // twice as long aside of the ways, or one would leave them too early
                ((b - a).abs() + (on.far + off.far) * 2.0, b < a, way, on, off)
            })
            .collect();
        all.sort_by(|a, b| a.0.total_cmp(&b.0));
        let mut blocked: Vec<Point> = vec![]; // many ways pass by the same places
        for (_, back, way, on, off) in all {
            let known = |q: &Point| blocked.iter().any(|b| hypot(&[b[0] - q[0], b[1] - q[1], b[2] - q[2]]) < 12.0);
            if blocked.len() >= TRIES {
                return None;
            }
            if known(&on.at) || known(&off.at) {
                continue;
            }
            let Some(last) = steps(world, &off.at, to, reach) else {
                blocked.push(off.at);
                continue;
            };
            let Some(mut whole) = steps(world, from, &on.at, 0.0) else {
                blocked.push(on.at);
                continue;
            };
            if let Some(there) = whole.last_mut() {
                *there = on.at;
            }
            if back {
                whole.extend(way[off.leg + 1..=on.leg].iter().rev());
            } else {
                whole.extend(&way[on.leg + 1..=off.leg]);
            }
            whole.extend(last);
            return Some(whole);
        }
        None
    }

    /// To somebody whose middle is at `o`, or as near as `reach`. back: from where one stands, the steps back to one of the ways.
    /// None when nobody gets there: behind a counter, between two rows of seats, on a roof.
    pub fn towards(&self, world: &World, back: &[Point], o: V3, reach: f64) -> Option<Vec<Point>> {
        let (from, anchor) = (back.first()?, back.last()?);
        let to = [o[0], o[1], o[2] - FEET, ASIDE];
        steps(world, from, &to, reach).or_else(|| self.by_a_way(world, from, &to, reach)).or_else(|| {
            let way = self.by_a_way(world, anchor, &to, reach).filter(|_| back.len() > 1)?;
            Some([back, &way].concat())
        })
    }

    /// To the middle of a place, by one end of the way they are on: long, but always there.
    pub fn round_to(&self, back: &[Point], place: usize) -> Vec<Point> {
        let Some(anchor) = back.last() else { return vec![] };
        let on = self.routes.iter().map(|(name, way)| (name, way, nearest(way, middle(anchor))));
        let Some((name, way, on)) = on.min_by(|a, b| a.2.far.total_cmp(&b.2.far)) else { return back.to_vec() };
        let end = name.split('-').next().and_then(|n| n.parse().ok()).unwrap_or(place);
        let mut whole = back.to_vec();
        whole.extend(way[..=on.leg].iter().rev());
        whole.extend(self.route(end, place));
        whole
    }
}
