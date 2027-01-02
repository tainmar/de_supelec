//! Where the players of the computer walk in a match: points, and the straight ways between them, computed in advance by
//! tools/map/ways.mjs.
use crate::ways::{ASIDE, straight};
use serde::Deserialize;
use sim::collision::World;
use sim::maps::MAPS;
use sim::math::{V3, dist, hypot};
use sim::site::data;
use std::cmp::Ordering;
use std::collections::{BTreeMap, BinaryHeap};
use std::sync::LazyLock;

const FEET: f64 = 36.0; // under the middle of a body
const LOOKED_AT: usize = 8; // points around somebody, among which one is straight ahead

/// maps/<map>.ways.json
#[derive(Deserialize)]
pub struct Ground {
    /// the middle of a body that stands there
    pub points: Vec<V3>,
    /// where one walks straight ahead from each, and back
    pub ways: Vec<Vec<usize>>,
    /// of each bomb site, in the order of the map: from where one plants
    pub sites: Vec<Vec<usize>>,
}

/// By map. None where nobody walked ahead: the computer does not play there.
pub static GROUNDS: LazyLock<BTreeMap<&str, Ground>> = LazyLock::new(|| {
    let read = |id| data(&format!("maps/{id}.ways.json")).map(|text| serde_json::from_str(text).expect("maps/<map>.ways.json"));
    MAPS.iter().filter_map(|m| Some((m.id, read(m.id)?))).collect()
});

/// What is left to look at, the nearest first.
struct Next {
    cost: f64,
    point: usize,
}
impl PartialEq for Next {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other).is_eq()
    }
}
impl Eq for Next {}
impl PartialOrd for Next {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}
impl Ord for Next {
    fn cmp(&self, other: &Self) -> Ordering {
        other.cost.total_cmp(&self.cost).then(other.point.cmp(&self.point))
    }
}

impl Ground {
    /// The nearest point to which somebody walks straight ahead, or the nearest of all.
    pub fn near(&self, world: &World, o: V3) -> usize {
        // another storey is far
        let far = |i: &usize| {
            let p = self.points[*i];
            hypot(&[p[0] - o[0], p[1] - o[1]]) + ((p[2] - o[2]).abs() - 20.0).max(0.0) * 8.0
        };
        let mut all: Vec<_> = (0..self.points.len()).map(|i| (far(&i), i)).collect();
        all.select_nth_unstable_by(LOOKED_AT, |a, b| a.0.total_cmp(&b.0));
        all.truncate(LOOKED_AT);
        all.sort_by(|a, b| a.0.total_cmp(&b.0));
        let ahead = |(_, i): &&(f64, usize)| {
            let p = self.points[*i];
            straight(world, o, &[p[0], p[1], p[2] - FEET, ASIDE])
        };
        all.iter().find(ahead).unwrap_or(&all[0]).1
    }

    /// The points from one to another, both included. dear: how many times longer each way seems to whoever asks, for them not to
    /// take all the same one.
    pub fn route(&self, from: usize, to: usize, dear: impl Fn(usize, usize) -> f64) -> Vec<usize> {
        let mut cost = vec![f64::INFINITY; self.points.len()];
        let mut back = vec![usize::MAX; self.points.len()];
        let mut next = BinaryHeap::from([Next { cost: 0.0, point: from }]);
        cost[from] = 0.0;
        while let Some(Next { cost: so_far, point }) = next.pop() {
            if point == to {
                break;
            }
            if so_far > cost[point] {
                continue;
            }
            for &there in &self.ways[point] {
                let c = so_far + dist(self.points[point], self.points[there]) * dear(point, there).max(0.1);
                if c < cost[there] {
                    (cost[there], back[there]) = (c, point);
                    next.push(Next { cost: c, point: there });
                }
            }
        }
        let mut way = vec![to];
        while let Some(&before) = way.last().map(|p| &back[*p]).filter(|p| **p != usize::MAX) {
            way.push(before);
        }
        way.reverse();
        way
    }

    pub fn length(&self, way: &[usize]) -> f64 {
        way.windows(2).map(|w| dist(self.points[w[0]], self.points[w[1]])).sum()
    }

    /// The middle of the points of a site.
    pub fn middle(&self, site: usize) -> V3 {
        let all = &self.sites[site];
        std::array::from_fn(|k| all.iter().map(|p| self.points[*p][k]).sum::<f64>() / all.len() as f64)
    }

    /// The points so far from a place, on the same storey.
    pub fn around(&self, o: V3, from: f64, to: f64) -> Vec<usize> {
        let fits = |p: &V3| (from..to).contains(&hypot(&[p[0] - o[0], p[1] - o[1]])) && (p[2] - o[2]).abs() < 90.0;
        (0..self.points.len()).filter(|i| fits(&self.points[*i])).collect()
    }
}
