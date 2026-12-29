//! Collision against the convex brushes of the map, with the tolerances of the Quake / GoldSrc engine,
//! plus axis-aligned boxes for players.
use crate::constants::{PLAYER_MAXS, PLAYER_MINS, Team, rules};
use crate::mapdata::{MapData, contents, numbers};
use crate::math::{V3, cos, hypot, round, sin};
use std::sync::Arc;

pub const DIST_EPSILON: f64 = 0.03125;

/// What a trace says it hit: nothing, the map, a part of the map that can move or break, or a player.
pub const NOTHING: i64 = -1;
pub const PART: i64 = 100_000;
pub const PLAYER: i64 = 200_000;

#[derive(Clone, Copy, Debug)]
pub struct Trace {
    pub fraction: f64,
    pub allsolid: bool,
    pub startsolid: bool,
    pub endpos: V3,
    pub normal: V3,
    pub ent: i64,
    pub contents: i32,
    pub sky: bool,
}

impl Trace {
    fn new(end: V3) -> Self {
        Self {
            fraction: 1.0,
            allsolid: false,
            startsolid: false,
            endpos: end,
            normal: [0.0; 3],
            ent: NOTHING,
            contents: contents::EMPTY,
            sky: false,
        }
    }
}

const LEAF: usize = 4; // brushes per leaf of the tree

enum Inside {
    Leaf(Vec<usize>),
    Split(Box<Node>, Box<Node>),
}
struct Node {
    bounds: [f64; 6],
    inside: Inside,
}

/// The convex brushes of one model, in a bounding volume tree. Moving a player box through a brush is moving
/// a point through the brush grown by the box: each plane is pushed out by the box's extent along its normal.
struct BrushSet {
    root: Option<Node>,
}

impl BrushSet {
    fn new(map: &MapData, first: usize, count: usize) -> Self {
        Self { root: (count > 0).then(|| Self::build(map, (first..first + count).collect())) }
    }

    fn build(map: &MapData, mut items: Vec<usize>) -> Node {
        let b = &map.brush_bounds;
        let mut bounds = [f64::INFINITY, f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
        for &i in &items {
            for k in 0..3 {
                bounds[k] = bounds[k].min(b[i][k]);
                bounds[k + 3] = bounds[k + 3].max(b[i][k + 3]);
            }
        }
        if items.len() <= LEAF {
            return Node { bounds, inside: Inside::Leaf(items) };
        }
        let size = [bounds[3] - bounds[0], bounds[4] - bounds[1], bounds[5] - bounds[2]];
        let widest = size[0].max(size[1]).max(size[2]);
        let ax = size.iter().position(|s| *s == widest).unwrap_or(0);
        items.sort_by(|&p, &q| (b[p][ax] + b[p][ax + 3]).total_cmp(&(b[q][ax] + b[q][ax + 3])).then(p.cmp(&q)));
        let right = items.split_off(items.len() / 2);
        Node { bounds, inside: Inside::Split(Box::new(Self::build(map, items)), Box::new(Self::build(map, right))) }
    }

    /// Sweeps a box of half-size ext (none: a point) and returns the first hit.
    fn trace(&self, map: &MapData, start: V3, end: V3, ext: Option<V3>) -> Trace {
        let mut tr = Trace::new(end);
        if let Some(root) = &self.root {
            visit(map, root, start, end, ext, &mut tr);
        }
        if tr.startsolid {
            tr.fraction = 0.0;
        }
        // For rays, compare the actual intersections before backing off. Applying
        // the tolerance per plane can select a hidden edge where two brushes meet.
        if ext.is_none() && tr.fraction > 0.0 && tr.fraction < 1.0 {
            let n = tr.normal;
            let approach = n[0] * (start[0] - end[0]) + n[1] * (start[1] - end[1]) + n[2] * (start[2] - end[2]);
            tr.fraction = (tr.fraction - DIST_EPSILON / approach).max(0.0);
        }
        if tr.fraction < 1.0 {
            for k in 0..3 {
                tr.endpos[k] = start[k] + tr.fraction * (end[k] - start[k]);
            }
        }
        tr
    }

    /// Contents at a point, or of the brush touched by a box centred there.
    fn contents(&self, map: &MapData, p: V3, ext: Option<V3>) -> i32 {
        self.root.as_ref().map_or(contents::EMPTY, |root| contents_at(map, root, p, ext))
    }
}

fn visit(map: &MapData, node: &Node, start: V3, end: V3, ext: Option<V3>, tr: &mut Trace) {
    let b = &node.bounds;
    let (mut lo, mut hi) = (0f64, tr.fraction);
    for k in 0..3 {
        let e = ext.map_or(0.0, |x| x[k]) + 1.0;
        let d = end[k] - start[k];
        let (p, q) = (b[k] - e - start[k], b[k + 3] + e - start[k]);
        if d.abs() < 1e-9 {
            if p > 0.0 || q < 0.0 {
                return;
            }
            continue;
        }
        let (f0, f1) = (p / d, q / d);
        lo = lo.max(f0.min(f1));
        hi = hi.min(f0.max(f1));
        if lo > hi {
            return;
        }
    }
    match &node.inside {
        Inside::Leaf(items) => items.iter().for_each(|&i| clip(map, i, start, end, ext, tr)),
        Inside::Split(left, right) => {
            visit(map, left, start, end, ext, tr);
            visit(map, right, start, end, ext, tr);
        }
    }
}

/// How far a side of a brush is from the origin, once the brush is grown by the box.
fn grown(p: &[f64; 4], ext: Option<V3>) -> f64 {
    ext.map_or(p[3], |e| p[3] + p[0].abs() * e[0] + p[1].abs() * e[1] + p[2].abs() * e[2])
}

fn clip(map: &MapData, i: usize, start: V3, end: V3, ext: Option<V3>, tr: &mut Trace) {
    let [first, all, real, contents] = map.brushes[i];
    if contents == contents::CLIP && ext.is_none() {
        return;
    }
    let count = if ext.is_some() { all } else { real };
    let sides = &map.planes[first as usize..(first + count) as usize];
    let epsilon = if ext.is_some() { DIST_EPSILON } else { 0.0 };
    // Not -1: a slow move that starts within the tolerance of a side enters it far below 0, and must still be stopped.
    let (mut enter, mut leave) = (f64::NEG_INFINITY, 1f64);
    let (mut start_out, mut end_out, mut hit) = (false, false, None);
    for p in sides {
        let d = grown(p, ext);
        let d1 = p[0] * start[0] + p[1] * start[1] + p[2] * start[2] - d;
        let d2 = p[0] * end[0] + p[1] * end[1] + p[2] * end[2] - d;
        if d1 >= 0.0 {
            start_out = true;
        }
        if d2 >= 0.0 {
            end_out = true;
        }
        if d1 >= 0.0 && d2 >= 0.0 {
            return; // stays outside this side
        }
        if d1 < 0.0 && d2 < 0.0 {
            continue;
        }
        if d1 > d2 {
            let f = (d1 - epsilon) / (d1 - d2);
            if f > enter {
                enter = f;
                hit = Some(p);
            }
        } else {
            leave = leave.min((d1 + epsilon) / (d1 - d2));
        }
    }
    if !start_out {
        tr.startsolid = true;
        if !end_out {
            tr.allsolid = true;
        }
        tr.contents = contents;
        return;
    }
    let Some(p) = hit else { return };
    if enter >= leave {
        return;
    }
    let enter = enter.max(0.0);
    if enter >= tr.fraction {
        return;
    }
    tr.fraction = enter;
    tr.normal = [p[0], p[1], p[2]];
    tr.contents = contents;
}

fn contents_at(map: &MapData, node: &Node, p: V3, ext: Option<V3>) -> i32 {
    let b = &node.bounds;
    for k in 0..3 {
        let e = ext.map_or(0.0, |x| x[k]);
        if p[k] < b[k] - e || p[k] > b[k + 3] + e {
            return contents::EMPTY;
        }
    }
    match &node.inside {
        Inside::Split(left, right) => match contents_at(map, left, p, ext) {
            contents::EMPTY => contents_at(map, right, p, ext),
            c => c,
        },
        Inside::Leaf(items) => {
            for &i in items {
                let [first, all, real, contents] = map.brushes[i];
                if contents == contents::CLIP && ext.is_none() {
                    continue;
                }
                let count = if ext.is_some() { all } else { real };
                let sides = &map.planes[first as usize..(first + count) as usize];
                if sides.iter().all(|s| s[0] * p[0] + s[1] * p[1] + s[2] * p[2] < grown(s, ext)) {
                    return contents;
                }
            }
            contents::EMPTY
        }
    }
}

/// Swept point vs. axis-aligned box (box already expanded by the mover's extents).
pub fn trace_aabb(start: V3, end: V3, bmin: V3, bmax: V3) -> Option<Trace> {
    let (mut enter, mut leave) = (-1f64, 1f64);
    let (mut start_out, mut end_out) = (false, false);
    let mut hit = (0, 0.0);
    for i in 0..3 {
        for s in 0..2 {
            // plane normal +e_i at bmax (s=0) or -e_i at bmin (s=1); d = signed distance outside the box
            let (d1, d2) = if s == 0 { (start[i] - bmax[i], end[i] - bmax[i]) } else { (bmin[i] - start[i], bmin[i] - end[i]) };
            if d1 > 0.0 {
                start_out = true;
            }
            if d2 > 0.0 {
                end_out = true;
            }
            if d1 > 0.0 && d2 >= d1 {
                return None; // completely outside, never enters
            }
            if d1 <= 0.0 && d2 <= 0.0 {
                continue;
            }
            if d1 > d2 {
                let f = (d1 - DIST_EPSILON) / (d1 - d2);
                if f > enter {
                    enter = f;
                    hit = (i, if s == 0 { 1.0 } else { -1.0 });
                }
            } else {
                leave = leave.min((d1 + DIST_EPSILON) / (d1 - d2));
            }
        }
    }
    let mut tr = Trace::new(end);
    if !start_out {
        tr.startsolid = true;
        tr.allsolid = !end_out;
        tr.fraction = 0.0;
        return Some(tr);
    }
    if enter < leave && enter > -1.0 {
        let enter = enter.max(0.0);
        tr.fraction = enter;
        tr.normal[hit.0] = hit.1;
        for k in 0..3 {
            tr.endpos[k] = start[k] + enter * (end[k] - start[k]);
        }
        return Some(tr);
    }
    None
}

/// The box of another player, in the way of a move.
#[derive(Clone, Copy, Debug)]
pub struct PlayerBox {
    pub id: u32,
    pub mins: V3,
    pub maxs: V3,
}

pub fn player_box(id: u32, origin: V3, ducked: bool) -> PlayerBox {
    let h = if ducked { 18.0 } else { 36.0 };
    PlayerBox {
        id,
        mins: [origin[0] - 16.0, origin[1] - 16.0, origin[2] - h],
        maxs: [origin[0] + 16.0, origin[1] + 16.0, origin[2] + h],
    }
}

/// The hinge of the leaf of a swing door, and where the leaf stands.
#[derive(Clone, Debug)]
pub struct Hinge {
    pub pivot: [f64; 2],
    pub opens_by: f64,
    pub shut_mins: V3,
    pub shut_maxs: V3,
    pub angle: f64,
    pub moving: bool,
    cos: f64,
    sin: f64,
}

/// A part of the map that is not its fixed walls: window, door, ladder, bomb site.
#[derive(Clone, Debug)]
pub struct Part {
    pub index: usize,
    pub name: String,
    pub model: usize,
    pub origin: V3,
    pub mins: V3,
    pub maxs: V3,
    pub health: f64,
    pub hp: f64,
    pub solid: bool,
    pub breakable: bool,
    pub broken: bool,
    pub hinge: Option<Hinge>,
}

impl Part {
    /// Turns the leaf of a door around its hinge, by an angle in degrees from where the map draws it.
    /// It lets players through while it moves, and is solid at both ends of its course, multiples of a right angle.
    pub fn turn(&mut self, angle: f64) {
        let Some(h) = &mut self.hinge else { return };
        let a = angle * std::f64::consts::PI / 180.0;
        h.angle = angle;
        h.moving = angle % 90.0 != 0.0;
        (h.cos, h.sin) = if h.moving { (cos(a), sin(a)) } else { (round(cos(a)), round(sin(a))) };
        let ([px, py], mins, maxs) = (h.pivot, h.shut_mins, h.shut_maxs);
        self.mins = [f64::INFINITY, f64::INFINITY, mins[2]];
        self.maxs = [f64::NEG_INFINITY, f64::NEG_INFINITY, maxs[2]];
        for x in [mins[0] - px, maxs[0] - px] {
            for y in [mins[1] - py, maxs[1] - py] {
                let corner = [px + x * h.cos - y * h.sin, py + x * h.sin + y * h.cos];
                for (k, c) in corner.into_iter().enumerate() {
                    self.mins[k] = self.mins[k].min(c);
                    self.maxs[k] = self.maxs[k].max(c);
                }
            }
        }
    }

    fn apart(&self, lo: V3, hi: V3) -> bool {
        (0..3).any(|k| self.maxs[k] < lo[k] || self.mins[k] > hi[k])
    }

    pub fn centre(&self) -> V3 {
        [0, 1, 2].map(|k| (self.mins[k] + self.maxs[k]) / 2.0)
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Spawn {
    pub origin: V3,
    pub yaw: f64,
}

/// A map read once and shared by all the rooms that play on it.
pub struct Map {
    pub data: MapData,
    sets: Vec<BrushSet>,
    parts: Vec<Part>,
    solid: Vec<usize>,
    pub ladders: Vec<usize>,
    pub bomb_targets: Vec<usize>,
    /// by team
    pub spawns: [Vec<Spawn>; 3],
}

fn vec3(text: Option<&str>) -> V3 {
    text.map(numbers).and_then(|n| n.try_into().ok()).unwrap_or([0.0; 3])
}

impl Map {
    pub fn new(data: MapData) -> Self {
        let sets = data.models.iter().map(|m| BrushSet::new(&data, m.firstbrush, m.numbrushes)).collect();
        let mut map = Self {
            sets,
            parts: vec![],
            solid: vec![],
            ladders: vec![],
            bomb_targets: vec![],
            spawns: [vec![], vec![], vec![]],
            data,
        };
        for e in &map.data.entities {
            let class = e.get("classname").unwrap_or("");
            let origin = vec3(e.get("origin"));
            match class {
                "info_player_start" => map.spawns[2].push(Spawn { origin, yaw: vec3(e.get("angles"))[1] }),
                "info_player_deathmatch" => map.spawns[1].push(Spawn { origin, yaw: vec3(e.get("angles"))[1] }),
                _ => {}
            }
            let Some(model) = e.get("model").and_then(|m| m.strip_prefix('*')).and_then(|m| m.parse::<usize>().ok()) else {
                continue;
            };
            let Some(m) = map.data.models.get(model) else { continue };
            let index = map.parts.len();
            let number = |key: &str| e.get(key).and_then(|v| v.trim().parse::<f64>().ok()).unwrap_or(0.0);
            let health = number("health");
            let mins = [0, 1, 2].map(|k| m.mins[k] + origin[k]);
            let maxs = [0, 1, 2].map(|k| m.maxs[k] + origin[k]);
            let mut part = Part {
                index,
                name: e.get("targetname").unwrap_or("").to_owned(),
                model,
                origin,
                mins,
                maxs,
                health,
                hp: health,
                solid: matches!(
                    class,
                    "func_wall" | "func_breakable" | "func_wall_toggle" | "func_door" | "func_door_rotating" | "func_pushable"
                ),
                // Without health it is unbreakable in GoldSrc, and with the first flag only a trigger breaks it.
                breakable: class == "func_breakable" && health > 0.0 && number("spawnflags") as i64 & 1 == 0,
                broken: false,
                hinge: None,
            };
            // The leaf of a swing door, drawn shut in the map and left open here: see doors.rs.
            if let Some([px, py]) = e.get("pivot").and_then(|p| <[f64; 2]>::try_from(numbers(p)).ok()) {
                let opens_by = number("distance");
                part.hinge = Some(Hinge {
                    pivot: [px, py],
                    opens_by,
                    shut_mins: mins,
                    shut_maxs: maxs,
                    angle: 0.0,
                    moving: false,
                    cos: 1.0,
                    sin: 0.0,
                });
                part.turn(opens_by);
            }
            if part.solid {
                map.solid.push(index);
            }
            match class {
                "func_bomb_target" => map.bomb_targets.push(index),
                "func_ladder" => map.ladders.push(index),
                _ => {}
            }
            map.parts.push(part);
        }
        map
    }
}

/// The map as one room sees it: the same walls for everybody, its own windows and doors.
pub struct World {
    pub map: Arc<Map>,
    pub parts: Vec<Part>,
}

impl World {
    pub fn new(map: Arc<Map>) -> Self {
        Self { parts: map.parts.clone(), map }
    }

    pub fn spawns(&self, team: Team) -> &[Spawn] {
        &self.map.spawns[team]
    }

    pub fn point_contents(&self, p: V3) -> i32 {
        self.map.sets[0].contents(&self.map.data, p, None)
    }

    /// Does the player's box at p touch this part?
    fn touches(&self, part: &Part, p: V3, usehull: usize) -> bool {
        let at = [0, 1, 2].map(|k| p[k] - part.origin[k]);
        self.map.sets[part.model].contents(&self.map.data, at, Some(PLAYER_MAXS[usehull])) != contents::EMPTY
    }

    pub fn trace_part(&self, part: &Part, start: V3, end: V3, ext: Option<V3>) -> Trace {
        let set = &self.map.sets[part.model];
        if let Some(h) = part.hinge.as_ref().filter(|h| h.angle != 0.0) {
            // The leaf stays where it is: the trace turns the other way.
            let ([px, py], cos, sin) = (h.pivot, h.cos, h.sin);
            let back = |[x, y, z]: V3| [px + (x - px) * cos + (y - py) * sin, py - (x - px) * sin + (y - py) * cos, z];
            let ext = ext.map(|e| if cos == 0.0 { [e[1], e[0], e[2]] } else { e });
            let mut tr = set.trace(&self.map.data, back(start), back(end), ext);
            let [nx, ny, nz] = tr.normal;
            tr.normal = [nx * cos - ny * sin, nx * sin + ny * cos, nz];
            tr.endpos = [0, 1, 2].map(|k| start[k] + tr.fraction * (end[k] - start[k]));
            return tr;
        }
        let o = part.origin;
        if o == [0.0; 3] {
            return set.trace(&self.map.data, start, end, ext);
        }
        let mut tr = set.trace(&self.map.data, [0, 1, 2].map(|k| start[k] - o[k]), [0, 1, 2].map(|k| end[k] - o[k]), ext);
        for k in 0..3 {
            tr.endpos[k] += o[k];
        }
        tr
    }

    /// Player-sized trace (PM_PlayerTrace) against the map, its solid parts and other players.
    /// usehull: 0 standing, 1 ducked.
    pub fn player_trace(&self, start: V3, end: V3, usehull: usize, boxes: &[PlayerBox]) -> Trace {
        let (pmins, pmaxs) = (PLAYER_MINS[usehull], PLAYER_MAXS[usehull]); // centred on the origin
        let mut total = self.map.sets[0].trace(&self.map.data, start, end, Some(pmaxs));
        total.ent = if total.fraction == 1.0 && !total.startsolid { NOTHING } else { 0 };
        let lo = [0, 1, 2].map(|k| start[k].min(end[k]) + pmins[k] - 1.0);
        let hi = [0, 1, 2].map(|k| start[k].max(end[k]) + pmaxs[k] + 1.0);
        for &i in &self.map.solid {
            let part = &self.parts[i];
            if part.broken || part.apart(lo, hi) || part.hinge.as_ref().is_some_and(|h| h.moving) {
                continue;
            }
            let mut tr = self.trace_part(part, start, end, Some(pmaxs));
            if part.hinge.is_some() && tr.startsolid {
                continue; // the leaf came to rest on somebody: they walk out of it
            }
            if tr.fraction < total.fraction {
                tr.ent = PART + i as i64;
                total = tr;
            }
        }
        for b in boxes {
            let bmin = [0, 1, 2].map(|k| b.mins[k] - pmaxs[k]);
            let bmax = [0, 1, 2].map(|k| b.maxs[k] - pmins[k]);
            // Players already overlapping each other may separate freely (avoids spawn lock-ups).
            let Some(mut tr) = trace_aabb(start, end, bmin, bmax).filter(|t| !t.startsolid) else { continue };
            if tr.fraction < total.fraction {
                tr.ent = PLAYER + i64::from(b.id);
                total = tr;
            }
        }
        total
    }

    /// Is there room for a player there?
    pub fn stuck(&self, p: V3, usehull: usize, boxes: &[PlayerBox]) -> bool {
        self.player_trace(p, p, usehull, boxes).startsolid
    }

    pub fn trace_line(&self, start: V3, end: V3) -> Trace {
        self.trace_shot(start, end, &[])
    }

    /// Bullet trace against the map and its solid parts.
    /// skip: parts to ignore (glass already broken by this bullet).
    pub fn trace_shot(&self, start: V3, end: V3, skip: &[usize]) -> Trace {
        let mut total = self.map.sets[0].trace(&self.map.data, start, end, None);
        total.ent = if total.fraction < 1.0 || total.startsolid { 0 } else { NOTHING };
        total.sky = total.fraction < 1.0 && total.contents == contents::SKY;
        let lo = [0, 1, 2].map(|k| start[k].min(end[k]) - 1.0);
        let hi = [0, 1, 2].map(|k| start[k].max(end[k]) + 1.0);
        for &i in &self.map.solid {
            let part = &self.parts[i];
            if part.broken || skip.contains(&i) || part.apart(lo, hi) {
                continue;
            }
            let mut tr = self.trace_part(part, start, end, None);
            if tr.startsolid {
                continue; // started inside this brush: ignore it
            }
            if tr.fraction < total.fraction {
                tr.ent = PART + i as i64;
                tr.sky = false;
                total = tr;
            }
        }
        total
    }

    /// Ladder the player is touching, if any (PM_Ladder).
    pub fn ladder_at(&self, o: V3, usehull: usize) -> Option<&Part> {
        let reach = [32.0, 32.0, 40.0];
        let near = |l: &Part| !l.apart([0, 1, 2].map(|k| o[k] - reach[k]), [0, 1, 2].map(|k| o[k] + reach[k]));
        self.map.ladders.iter().map(|&i| &self.parts[i]).find(|l| near(l) && self.touches(l, o, usehull))
    }

    /// The maps have no func_buyzone: buying is allowed around the team's spawn points.
    pub fn in_buy_zone(&self, team: Team, o: V3) -> bool {
        self.spawns(team).iter().any(|s| {
            hypot(&[s.origin[0] - o[0], s.origin[1] - o[1]]) < rules::BUY_ZONE_RADIUS && (s.origin[2] - o[2]).abs() < 160.0
        })
    }

    pub fn in_bomb_target(&self, o: V3) -> Option<&Part> {
        let reach = PLAYER_MAXS[0];
        let near = |b: &Part| !b.apart([0, 1, 2].map(|k| o[k] - reach[k]), [0, 1, 2].map(|k| o[k] + reach[k]));
        self.map.bomb_targets.iter().map(|&i| &self.parts[i]).find(|b| near(b) && self.touches(b, o, 0))
    }
}
