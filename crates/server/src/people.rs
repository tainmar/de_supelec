//! The people of the campus: students, teachers and cooks who walk from one place to another, stop, chat in small groups,
//! make way for the players and answer them. They follow the ways of maps/campus.paths.json, so that they need no
//! collision test, and they are not obstacles. Positions are on the floor, in game units; everything is decided here.
use crate::guide::{Stage, Tour};
use crate::random::Random;
use crate::ways::{ASIDE, Near, length, nearest};
use serde::Deserialize;
use serde_json::{Value, json};
use sim::campus::{ACTS, TALK_REACH, place_at};
use sim::doors::Walker;
use sim::mapdata::{Entity, numbers};
use sim::math::{V3, atan2, cos, exp, hypot, r1, round, sin};
use sim::player::Body;
use sim::sim::num;
use std::collections::{BTreeMap, HashMap};
use std::sync::LazyLock;

const EVERY: u64 = 4;
const DT: f64 = EVERY as f64 / 64.0; // moved 16 times a second
pub const SEEN: f64 = 2600.0; // sent to a player: how far, how many
const MOST: usize = 32;
const PUT_AWAY: f64 = 1200.0; // nobody nearer: one puts the ball away
const DEG: f64 = 180.0 / std::f64::consts::PI;
const NEVER: f64 = -1e9;

/// x, y, floor, and free space around, or ways::ASIDE
pub type Point = [f64; 4];

#[derive(Deserialize)]
pub struct PlacePaths {
    pub name: String,
    /// the ways from the middle of the place to each spot where one can stand
    pub spots: Vec<Vec<Point>>,
}

#[derive(Deserialize)]
pub struct Paths {
    pub places: Vec<PlacePaths>,
    pub routes: BTreeMap<String, Vec<Point>>,
}

#[derive(Deserialize)]
pub struct Lines {
    pub student: Vec<Vec<String>>,
    pub teacher: Vec<Vec<String>>,
    pub cook: Vec<String>,
    pub welcome: Vec<String>,
    pub manager: Vec<String>,
    pub places: HashMap<String, Vec<Vec<String>>>,
    pub characters: HashMap<String, Vec<Vec<String>>>,
    pub pairs: HashMap<String, Vec<Vec<String>>>,
    pub chatter: Vec<Vec<String>>,
    pub bump: Vec<String>,
    pub flee: Vec<String>,
    pub guide: GuideLines,
}

/// What the one who takes a newcomer to the gym says (guide.rs).
#[derive(Deserialize)]
pub struct GuideLines {
    pub meet: Vec<String>,
    pub go: Vec<String>,
    /// to somebody else who speaks to them
    pub busy: Vec<String>,
    pub cafe: Vec<String>,
    pub door: Vec<String>,
    pub thanks: Vec<String>,
    pub push: Vec<String>,
    pub run: Vec<String>,
    pub hall: Vec<String>,
    pub wait: Vec<String>,
    pub there: Vec<String>,
    pub lost: Vec<String>,
}

pub static PATHS: LazyLock<Paths> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../../maps/campus.paths.json")).expect("maps/campus.paths.json"));
pub static LINES: LazyLock<Lines> =
    LazyLock::new(|| serde_json::from_str(include_str!("../data/lines.json")).expect("data/lines.json"));

/// People one can come back to. The grounds outside the poly have no paths yet.
#[derive(Deserialize)]
struct Character {
    name: String,
    role: String,
    model: String,
    place: Option<String>,
    at: [f64; 4], // x, y, feet, yaw
    item: Option<String>,
    costume: Option<String>,
    partner: Option<String>,
}

static CHARACTERS: LazyLock<Vec<Character>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../data/characters.json")).expect("data/characters.json"));

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Job {
    Student,
    Teacher,
    Cook,
    Manager,
    Regular,
}

// about as many women as the library has: two for three men
const STUDENTS: [&str; 22] = [
    "etudiant1",
    "eleve1",
    "eleve4",
    "etudiant2",
    "eleve15",
    "eleve8",
    "eleve2",
    "eleve5",
    "eleve11",
    "etudiante",
    "eleve3",
    "eleve16",
    "eleve9",
    "eleve6",
    "eleve10",
    "eleve17",
    "eleve12",
    "eleve7",
    "eleve13",
    "eleve18",
    "eleve14",
    "eleve19",
];
const TEACHERS: [&str; 10] = ["prof1", "prof4", "prof5", "prof2", "prof3", "prof6", "prof9", "prof7", "prof10", "prof8"];
const YEARS: [&str; 6] = ["Élève de 1A", "Élève de 2A", "Élève de 3A", "Élève de 1A", "Élève de 2A", "Doctorant"];
const COURSES: [&str; 5] = ["Prof d’automatique", "Prof de signal", "Prof d’électronique", "Prof de physique", "Prof de maths"];

/// Where they like to be. The other places: a little, for students.
fn taste(job: Job, place: &str) -> f64 {
    match job {
        Job::Student => match place {
            "Cafétéria" => 9.0,
            "Restaurant U" => 8.0,
            "Hall bleu" => 7.0,
            "Grand hall" | "Entrée sud" | "Parvis" => 6.0,
            "Parvis nord" | "Cour intérieure" | "Couloir des assos" => 5.0,
            "BDE" | "Bibliothèque" => 4.0,
            "Résidence A" | "Résidence B" | "Résidence C" | "Gymnase" | "Terrain de basket" => 3.0,
            "Résidence I" | "Court de tennis" | "Salles de TD" | "Salle de muscu" => 2.0,
            _ => 0.7,
        },
        Job::Teacher => match place {
            "Cafétéria" | "Grand hall" => 5.0,
            "Amphi Janet" | "Amphi Mesny" | "Amphi Boucherot" | "Entrée sud" | "Parvis nord" | "Hall bleu" => 4.0,
            "Amphi Ferrié" | "Amphi Blondel" | "Bibliothèque" | "Salles de TD" => 3.0,
            "Parvis" => 2.0,
            _ => 0.0,
        },
        Job::Cook => f64::from(place == "Self du RU"),
        Job::Manager | Job::Regular => 0.0,
    }
}

/// Seats of the map taken by a student who stays there: box, how many.
const SEATED: [([f64; 4], usize); 4] = [
    ([1180.0, -2118.0, 1991.0, -1080.0], 7), // Boucherot lecture theatre
    ([-1521.0, 1344.0, -576.0, 3650.0], 4),  // library
    ([-976.0, -1375.0, 992.0, -245.0], 4),   // cafeteria
    ([-2010.0, 4100.0, -236.0, 5262.0], 4),  // Janet lecture theatre
];

/// The manager of the halls of residence never leaves his office, and lectures whoever comes in.
const OFFICE: &str = "CESAL";
const NOTICE: f64 = 260.0;

fn turn(from: f64, to: f64) -> f64 {
    (((to - from) % 360.0) + 540.0) % 360.0 - 180.0
}
pub fn direction(dy: f64, dx: f64) -> f64 {
    (atan2(dy, dx) * DEG + 360.0) % 360.0
}

/// The way between two places, from the middle of one to the middle of the other.
pub fn route(a: usize, b: usize) -> Vec<Point> {
    if a == b {
        return vec![];
    }
    let way = PATHS.routes.get(&format!("{}-{}", a.min(b), a.max(b))).cloned().unwrap_or_default();
    if a < b { way } else { way.into_iter().rev().collect() }
}

struct Way {
    points: Vec<Point>,
    /// distance from the start to each point
    at: Vec<f64>,
}

/// Point of a way after some distance.
struct OnWay {
    x: f64,
    y: f64,
    z: f64,
    free: f64,
    dx: f64,
    dy: f64,
}

pub struct Person {
    pub id: usize,
    pub job: Job,
    pub model: &'static str,
    pub name: &'static str,
    character: Option<&'static Character>,
    pub act: &'static str,
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub yaw: f64,
    pub seated: bool,
    /// stays at the same place for ever, standing: the direction they face when alone
    pub posted: Option<f64>,
    pub until: f64,
    /// shows a newcomer around: guide.rs says where they go
    pub guide: bool,
    /// has a football under the arm, as long as somebody sees them
    pub ball: bool,
    pub place: usize,
    spot: usize,
    seat: usize,
    way: Option<Way>,
    length: f64,
    leg: usize,
    pub s: f64,
    pace: f64,
    side: f64,
    speed: Option<f64>,
    push: [f64; 2],
    fear: f64,
    bumped: f64,
    pub spoke: f64,
    answer: f64,
    more: &'static [String],
    face: f64,
    next: f64,
    left: f64,
    solo: Option<&'static str>,
    pub said: Vec<String>,
}

impl Person {
    pub fn walking(&self) -> bool {
        self.way.is_some()
    }

    fn on(&mut self, s: f64) -> OnWay {
        let Some(Way { points, at }) = &self.way else {
            return OnWay { x: self.x, y: self.y, z: self.z, free: 0.0, dx: 1.0, dy: 0.0 };
        };
        let s = s.min(self.length).max(0.0);
        let mut i = self.leg.min(points.len() - 2);
        while i > 0 && at[i] > s {
            i -= 1;
        }
        while i < points.len() - 2 && at[i + 1] < s {
            i += 1;
        }
        self.leg = i;
        let (a, b) = (points[i], points[i + 1]);
        let l = if at[i + 1] == at[i] { 1.0 } else { at[i + 1] - at[i] };
        let f = (s - at[i]) / l;
        let mix = |k: usize| a[k] + (b[k] - a[k]) * f;
        OnWay { x: mix(0), y: mix(1), z: mix(2), free: mix(3), dx: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l }
    }

    // Moves towards where the way says one should be: on its right side, and out of the way of a player. In the middle for a
    // guide, who hurries through narrow places.
    pub fn follow(&mut self, share: f64) {
        let OnWay { x, y, free, dx, dy, .. } = self.on(self.s);
        let side = if self.guide { 0.0 } else { self.side.min(free - 6.0).max(0.0) };
        let l = hypot(&self.push);
        let pushed = ((free - 2.0).max(0.0) / if l == 0.0 { 1.0 } else { l }).min(1.0);
        let wx = x + dy * side + self.push[0] * pushed;
        let wy = y - dx * side + self.push[1] * pushed;
        self.x += (wx - self.x) * share;
        self.y += (wy - self.y) * share;
        // it lags behind by that much, on the stairs as well
        let late = self.speed.unwrap_or(0.0) * DT * (1.0 - share) / share;
        self.z = self.on(self.s - late).z;
        self.yaw = direction(dy, dx);
    }
}

// For the one who shows a newcomer around (guide.rs).
impl Person {
    /// Can they be asked something?
    pub fn is_free(&self) -> bool {
        self.job == Job::Student && !self.seated && !self.guide
    }
    pub fn spot(&self) -> usize {
        self.spot
    }
    pub fn length(&self) -> f64 {
        self.length
    }
    pub fn pace_now(&self) -> f64 {
        self.speed.unwrap_or(0.0)
    }

    /// Length of the last points of the way.
    pub fn last_points(&self, n: usize) -> f64 {
        self.way.as_ref().map_or(0.0, |w| self.length - w.at[w.at.len().saturating_sub(n + 1)])
    }

    /// What is left of the way, through this door instead of the one `from` that it goes through.
    pub fn way_through(&mut self, door: Point, from: Point) -> Vec<Point> {
        let mut points = vec![[self.x, self.y, self.z, 20.0]];
        let on = self.on(self.s);
        let Some(way) = &self.way else { return points };
        let ahead = |q: &Point| (q[0] - from[0]) * on.dx + (q[1] - from[1]) * on.dy;
        let past = (0..way.points.len()).find(|k| way.at[*k] > self.s && ahead(&way.points[*k]) > 80.0);
        points.extend([-50.0, 60.0].map(|d| [door[0] + on.dx * d, door[1] + on.dy * d, self.z, 16.0]));
        points.extend(&way.points[past.unwrap_or(way.points.len())..]);
        points
    }

    /// The place that much further on the way.
    pub fn further(&mut self, distance: f64) -> Point {
        let OnWay { x, y, z, .. } = self.on(self.s + distance);
        [x, y, z, ASIDE]
    }

    /// Are they at the end of their way?
    pub fn arrived(&self) -> bool {
        self.s >= self.length
    }

    /// From the place of their way where they are (their body is a little behind it, and on its right side) back to where they
    /// last left the ways of the campus: only one point as long as they are on them.
    pub fn back(&mut self) -> Vec<Point> {
        let OnWay { x, y, z, free, .. } = self.on(self.s);
        let Some(Way { points, .. }) = &self.way else { return vec![[x, y, z, ASIDE]] };
        if points[self.leg][3] != ASIDE && points[self.leg + 1][3] != ASIDE {
            return vec![[x, y, z, free]];
        }
        let left = points[..=self.leg].iter().rposition(|q| q[3] != ASIDE).unwrap_or(0);
        [vec![[x, y, z, ASIDE]], points[left..=self.leg].iter().rev().copied().collect()].concat()
    }

    /// Goes on for one step, at that speed after a moment, and stops at the end of the way.
    pub fn go(&mut self, want: f64) {
        let want = want.min((self.length - self.s) * 4.0 + 8.0);
        let before = self.speed.unwrap_or(want);
        let speed = before + (want - before) * 0.35;
        self.s = (self.s + speed * DT).min(self.length);
        self.speed = Some(if self.arrived() { 0.0 } else { speed });
        self.follow(1.0 - exp(-DT * 9.0));
        self.keep_to_the_way();
    }

    // The body is a little behind on the way, and would cut its corners: not by more than the room there is.
    fn keep_to_the_way(&mut self) {
        self.on(self.s - 60.0);
        let from = self.leg;
        self.on(self.s);
        let Some(Way { points, .. }) = &self.way else { return };
        let Near { at, far, .. } = nearest(&points[from..=self.leg + 1], [self.x, self.y, self.z + 36.0]);
        // little by little: they may come from aside
        let back = (far - at[3].max(1.0)).clamp(0.0, 4.0) / far.max(1.0);
        self.x += (at[0] - self.x) * back;
        self.y += (at[1] - self.y) * back;
    }

    /// How far behind them on the way somebody is (negative: ahead), and how far aside.
    pub fn behind(&self, o: V3) -> (f64, f64) {
        let Some(Way { points, at }) = &self.way else { return (0.0, 0.0) };
        let near = nearest(points, o);
        (self.s - at[near.leg] - near.along, near.far)
    }
}

impl Walker for Person {
    fn feet(&self) -> Option<V3> {
        self.way.as_ref().map(|_| [self.x, self.y, self.z])
    }
    fn ahead(&mut self, distance: f64) -> [f64; 2] {
        let p = self.on(self.s + distance);
        [p.x, p.y]
    }
}

/// A player, as the people see them: feet and speed.
struct Visitor {
    x: f64,
    y: f64,
    z: f64,
    vx: f64,
    vy: f64,
    speed: f64,
}

pub struct People {
    pub all: Vec<Person>,
    /// who is at each spot of each place, or on the way there
    groups: HashMap<(usize, usize), Vec<usize>>,
    /// what was said since the room last looked: who, what
    pub words: Vec<(usize, String, Option<f64>)>,
    chats: Vec<Chat>,
    /// the newcomers being shown around, by the number of the player
    pub tours: BTreeMap<u32, Tour>,
    /// doors that a newcomer is about to open: see doors_kept
    kept: Vec<Point>,
    random: Random,
    pub time: f64,
    ticks: u64,
}

// Two students take turns until one of them leaves or a visitor talks to them.
struct Chat {
    pair: [usize; 2],
    rest: &'static [String],
    due: f64,
}

impl People {
    pub fn new(entities: &[Entity], random: Random) -> Self {
        let count = 46; // seated students, the manager and the walkers
        let mut this = Self {
            all: vec![],
            groups: HashMap::new(),
            words: vec![],
            chats: vec![],
            tours: BTreeMap::new(),
            kept: vec![],
            random,
            time: 0.0,
            ticks: 0,
        };
        let places = &PATHS.places;
        for ([x0, y0, x1, y1], n) in SEATED {
            let within = |x: f64, y: f64| x > x0 && x < x1 && y > y0 && y < y1;
            let seats: Vec<(V3, f64)> = entities
                .iter()
                .filter(|e| e.get("kind") == Some("seat"))
                .filter_map(|e| {
                    let o = numbers(e.get("origin")?);
                    let yaw = e.get("angles").and_then(|a| numbers(a).get(1).copied()).unwrap_or(0.0);
                    Some((*o.first_chunk::<3>()?, yaw - 90.0))
                })
                .filter(|(o, _)| within(o[0], o[1]))
                .collect();
            if seats.is_empty() {
                continue;
            }
            let k = seats.len() as f64 / n as f64; // spread over the rows, always the same seats
            let place = places.iter().position(|p| p.spots.iter().any(|w| w.last().is_some_and(|q| within(q[0], q[1]))));
            for i in 0..n {
                let (o, yaw) = seats[(i as f64 * k + ((i * 7) % 3) as f64 * k * 0.3) as usize];
                let p = this.add(Job::Student, place.unwrap_or(0), None);
                let p = &mut this.all[p];
                (p.act, p.seated) = ("sit", true);
                (p.x, p.y, p.z, p.yaw) = (o[0], o[1], o[2], (yaw + 360.0) % 360.0);
            }
        }
        // Reserve the manager’s place before anybody chooses a destination.
        let manager = |c: &&Character| c.place.as_deref() == Some(OFFICE);
        if let Some(c) = CHARACTERS.iter().find(manager) {
            let i = this.post(c, Job::Manager);
            let p = &this.all[i];
            for (spot, way) in places[p.place].spots.iter().enumerate() {
                let [x, y, ..] = way[way.len() - 1];
                if hypot(&[x - p.x, y - p.y]) < 44.0 {
                    this.groups.insert((p.place, spot), vec![i, i, i]);
                }
            }
        }
        for i in this.all.len()..count {
            let job = if i >= count - 2 {
                Job::Cook
            } else if i % 5 == 4 {
                Job::Teacher
            } else {
                Job::Student
            };
            let place = this.choose(job, None);
            let p = this.add(job, place, None);
            let spot = this.free_spot(place);
            this.settle(p, spot);
            let [x, y, z, _] = this.slot(p);
            (this.all[p].x, this.all[p].y, this.all[p].z) = (x, y, z);
            if i % 2 == 1 {
                // half of them on their way
                this.leave(p);
                let r = (this.random)();
                let p = &mut this.all[p];
                p.s = r * p.length;
                p.follow(1.0);
            }
        }
        // The others stand off the paths. Adding one leaves the walkers and guides unchanged.
        for c in CHARACTERS.iter().filter(|c| !manager(c)) {
            this.post(c, Job::Regular);
        }
        this
    }

    fn post(&mut self, c: &'static Character, job: Job) -> usize {
        let place = c.place.as_ref().map(|name| PATHS.places.iter().position(|p| &p.name == name).expect("known place"));
        let i = self.add(job, place.unwrap_or(0), Some(c));
        let p = &mut self.all[i];
        [p.x, p.y, p.z, p.yaw] = c.at;
        p.posted = Some(p.yaw);
        i
    }

    fn between(&mut self, a: f64, b: f64) -> f64 {
        a + (self.random)() * (b - a)
    }
    fn pick<'a, V>(&mut self, list: &'a [V]) -> &'a V {
        &list[((self.random)() * list.len() as f64) as usize]
    }

    fn add(&mut self, job: Job, place: usize, character: Option<&'static Character>) -> usize {
        let k = self.all.iter().filter(|p| p.job == job).count();
        let (model, name) = match job {
            Job::Cook => ("cuisine", "Cantinière"),
            Job::Manager | Job::Regular => {
                let c = character.expect("named character");
                (c.model.as_str(), c.name.as_str())
            }
            Job::Teacher => (TEACHERS[k % TEACHERS.len()], COURSES[k % COURSES.len()]),
            Job::Student => (STUDENTS[k % STUDENTS.len()], YEARS[k % YEARS.len()]),
        };
        let (pace, side) = if job == Job::Regular { (0.0, 0.0) } else { (self.between(54.0, 74.0), self.between(8.0, 16.0)) };
        self.all.push(Person {
            id: self.all.len() + 1,
            job,
            model,
            name,
            character,
            act: "idle",
            x: 0.0,
            y: 0.0,
            z: 0.0,
            yaw: 0.0,
            seated: false,
            posted: None,
            until: 0.0,
            guide: false,
            ball: false,
            place,
            spot: 0,
            seat: 0,
            way: None,
            length: 0.0,
            leg: 0,
            s: 0.0,
            pace,
            side,
            speed: None,
            push: [0.0; 2],
            fear: 0.0,
            bumped: NEVER,
            spoke: NEVER,
            answer: 0.0,
            more: &[],
            face: 0.0,
            next: 0.0,
            left: NEVER,
            solo: None,
            said: vec![],
        });
        self.all.len() - 1
    }

    pub fn roster(&self) -> Value {
        self.all
            .iter()
            .map(|p| match p.character {
                Some(c) => json!([p.id, p.model, p.name, c.role, c.item, c.costume]),
                None => json!([p.id, p.model, p.name]),
            })
            .collect()
    }

    // ---- where to go

    fn choose(&mut self, job: Job, not: Option<usize>) -> usize {
        let weight = |i: usize| if Some(i) == not && job != Job::Cook { 0.0 } else { taste(job, &PATHS.places[i].name) };
        let places = 0..PATHS.places.len();
        let mut r = (self.random)() * places.clone().fold(0.0, |sum, i| sum + weight(i));
        for i in places {
            r -= weight(i);
            if r < 0.0 {
                return i;
            }
        }
        0
    }

    // A spot of the place, rather one where somebody is alone. Three at most stand together.
    pub fn free_spot(&mut self, place: usize) -> usize {
        let n = PATHS.places[place].spots.len();
        let there = |i: &usize| self.groups.get(&(place, *i)).map_or(0, Vec::len);
        let open: Vec<usize> = (0..n).filter(|i| there(i) < 3).collect();
        let alone: Vec<usize> = open.iter().copied().filter(|i| there(i) > 0).collect();
        if !alone.is_empty() && (self.random)() < 0.6 {
            *self.pick(&alone)
        } else if !open.is_empty() {
            *self.pick(&open)
        } else {
            ((self.random)() * n as f64) as usize
        }
    }

    pub fn settle(&mut self, i: usize, spot: usize) {
        let here = self.groups.entry((self.all[i].place, spot)).or_default();
        let seat = (0..3).find(|k| !here.iter().any(|q| self.all[*q].seat == *k)).unwrap_or(0);
        here.push(i);
        let p = &mut self.all[i];
        (p.spot, p.seat) = (spot, seat);
    }

    pub fn unsettle(&mut self, i: usize) {
        let p = &self.all[i];
        if let Some(here) = self.groups.get_mut(&(p.place, p.spot))
            && let Some(k) = here.iter().position(|q| *q == i)
        {
            here.remove(k);
        }
    }

    // Around the spot, facing its middle.
    fn slot(&self, i: usize) -> Point {
        let p = &self.all[i];
        let spot = &PATHS.places[p.place].spots[p.spot];
        let [x, y, z, _] = spot[spot.len() - 1];
        let a = (p.spot * 77 + p.seat * 150) as f64 / DEG;
        [x + cos(a) * 19.0, y + sin(a) * 19.0, z, (a * DEG + 180.0) % 360.0]
    }

    fn leave(&mut self, i: usize) {
        let (from, spot, job) = (self.all[i].place, self.all[i].spot, self.all[i].job);
        let mut way: Vec<Point> = PATHS.places[from].spots[spot].iter().rev().copied().collect();
        self.unsettle(i);
        let to = self.choose(job, Some(from));
        self.all[i].place = to;
        let spot = self.free_spot(to);
        self.settle(i, spot); // its place there is kept
        way.extend(route(from, to));
        way.extend(&PATHS.places[to].spots[spot]);
        self.send(i, way);
    }

    /// On this way, from its start.
    pub fn send(&mut self, i: usize, mut way: Vec<Point>) {
        way.dedup_by(|q, before| q[0] == before[0] && q[1] == before[1]);
        if way.len() < 2 {
            way.push(way[0]);
        }
        let mut at = vec![0.0];
        for w in way.windows(2) {
            at.push(at[at.len() - 1] + hypot(&[w[1][0] - w[0][0], w[1][1] - w[0][1]]));
        }
        let p = &mut self.all[i];
        p.length = at[at.len() - 1];
        p.way = Some(Way { points: way, at });
        (p.s, p.leg, p.act) = (0.0, 0, "walk");
    }

    /// On another way, without a break in their pace. past: how they came to its start, where they are.
    pub fn turn_to(&mut self, i: usize, past: &[Point], way: &[Point]) {
        let s = length(past);
        self.send(i, [past, way].concat());
        self.all[i].s = s;
    }

    // ---- every tick of the room

    /// players: the middle of their body and their speed
    pub fn step(&mut self, players: &[(V3, V3)], time: f64) {
        self.time = time;
        self.ticks += 1;
        if !self.ticks.is_multiple_of(EVERY) {
            return;
        }
        let near: Vec<Visitor> = players
            .iter()
            .map(|(o, v)| Visitor { x: o[0], y: o[1], z: o[2] - 36.0, vx: v[0], vy: v[1], speed: hypot(&[v[0], v[1]]) })
            .collect();
        self.kept = self.doors_kept();
        for i in 0..self.all.len() {
            let p = &mut self.all[i];
            p.ball &= p.guide || near.iter().any(|q| hypot(&[q.x - p.x, q.y - p.y]) < PUT_AWAY);
            if let Some(rest) = self.all[i].posted {
                self.face_visitor(i, rest, &near);
            } else if !self.all[i].seated && !self.all[i].guide {
                self.live(i, &near);
            }
        }
        if self.ticks.is_multiple_of(32) {
            self.chat(&near);
        }
    }

    /// Have they moved at this tick of the room?
    pub fn moved_now(&self) -> bool {
        self.ticks.is_multiple_of(EVERY)
    }

    // The manager alone greets visitors before they ask him anything.
    fn face_visitor(&mut self, i: usize, rest: f64, players: &[Visitor]) {
        let time = self.time;
        let (mut who, mut least) = (None, NOTICE);
        let (x, y, z) = (self.all[i].x, self.all[i].y, self.all[i].z);
        for q in players {
            let d = hypot(&[q.x - x, q.y - y]);
            if d < least && (q.z - z).abs() < 70.0 {
                (who, least) = (Some(q), d);
            }
        }
        if who.is_some() && self.all[i].job == Job::Manager {
            if time > self.all[i].next && time >= self.all[i].answer {
                let back = time - self.all[i].left > 20000.0;
                self.speak(i, if back { &LINES.welcome } else { &LINES.manager });
                self.all[i].next = time + self.between(8.0, 12.0) * 1000.0;
            }
            self.all[i].left = time; // last time somebody was there
        }
        let partner = self.chats.iter().find(|c| c.pair.contains(&i)).map(|c| {
            let [a, b] = c.pair;
            &self.all[if a == i { b } else { a }]
        });
        let yaw =
            if let Some(q) = partner { direction(q.y - y, q.x - x) } else { who.map_or(rest, |q| direction(q.y - y, q.x - x)) };
        let p = &mut self.all[i];
        p.yaw = (p.yaw + turn(p.yaw, yaw) * 0.25 + 360.0) % 360.0;
        p.act = match time - p.spoke < 5500.0 {
            true if p.said.len() % 2 == 1 => "talk2",
            true => "talk3",
            false => "idle",
        };
    }

    fn live(&mut self, i: usize, players: &[Visitor]) {
        let time = self.time;
        let (mut ahead, mut wx, mut wy) = (1.0, 0.0, 0.0);
        for q in players {
            let p = &self.all[i];
            let (dx, dy) = (p.x - q.x, p.y - q.y);
            let d = hypot(&[dx, dy]);
            let d = if d == 0.0 { 1.0 } else { d };
            if d > 90.0 || (p.z - q.z).abs() > 70.0 {
                continue;
            }
            let coming = (q.vx * dx + q.vy * dy) / d;
            if q.speed > 200.0 && coming > 120.0 && d < 60.0 {
                self.bump(i);
            }
            // aside of the player's path when they come, or simply back when they are too close
            let reach = if coming > 40.0 { 78.0 } else { 40.0 };
            if d < reach {
                if coming > 40.0 {
                    let across = if q.vx * dy - q.vy * dx > 0.0 { 1.0 } else { -1.0 };
                    let k = (reach - d) * 0.85;
                    wx += (-q.vy / q.speed) * across * k;
                    wy += (q.vx / q.speed) * across * k;
                } else {
                    wx += (dx / d) * (reach - d);
                    wy += (dy / d) * (reach - d);
                }
            }
            let p = &self.all[i];
            if p.act == "walk" && d < 44.0 && (cos(p.yaw / DEG) * -dx + sin(p.yaw / DEG) * -dy) / d > 0.6 {
                ahead = 0.35;
            }
        }
        let p = &self.all[i];
        // only the nearest: whoever is at one door already goes through, and does not hold it open because of the one beside it
        let kept = self.kept.iter().filter(|q| (p.z - q[2]).abs() < 70.0).map(|q| [q[0] - p.x, q[1] - p.y]);
        if let Some([dx, dy]) = kept.min_by(|a, b| hypot(a).total_cmp(&hypot(b))) {
            let d = hypot(&[dx, dy]);
            if (150.0..300.0).contains(&d) && cos(p.yaw / DEG) * dx + sin(p.yaw / DEG) * dy > 0.5 * d {
                ahead = 0.0;
            }
        }
        let most = 34.0 / hypot(&[wx, wy]).max(34.0);
        let p = &mut self.all[i];
        p.push[0] += (wx * most - p.push[0]) * 0.3;
        p.push[1] += (wy * most - p.push[1]) * 0.3;

        let answering = time < p.answer;
        if p.way.is_some() {
            let scared = time < p.fear;
            let want = if answering {
                0.0
            } else if scared {
                200.0
            } else {
                p.pace * ahead
            };
            let before = p.speed.unwrap_or(want);
            let speed = before + (want - before) * 0.35;
            p.speed = Some(speed);
            p.s += speed * DT;
            let yaw = p.yaw;
            p.follow(1.0 - exp(-DT * 5.0));
            p.act = if answering {
                "talk"
            } else if scared {
                "run"
            } else if speed > 12.0 {
                "walk"
            } else {
                "idle"
            };
            if answering {
                p.yaw = p.face;
            } else if speed <= 12.0 {
                p.yaw = yaw;
            }
            if p.s >= p.length {
                p.way = None;
                p.next = 0.0;
                self.all[i].until = time + self.between(14.0, 48.0) * 1000.0;
                self.all[i].solo = Some(*self.pick(&["phone", "text", "wait", "idle", "text"]));
            }
            return;
        }
        let [x, y, z, yaw] = self.slot(i);
        let p = &mut self.all[i];
        p.x += (x + p.push[0] * 0.5 - p.x) * 0.25;
        p.y += (y + p.push[1] * 0.5 - p.y) * 0.25;
        p.z = z;
        p.yaw = if answering { p.face } else { yaw };
        if answering {
            p.act = "talk";
            return;
        }
        let group = self.groups.get(&(p.place, p.spot));
        let here: Vec<usize> = group.into_iter().flatten().copied().filter(|q| !self.all[*q].walking()).collect();
        if here.len() < 2 {
            self.all[i].act = self.all[i].solo.unwrap_or("wait");
        } else if here[0] == i && time > self.all[i].next {
            // the first to arrive says whose turn it is
            self.all[i].next = time + self.between(4.0, 9.0) * 1000.0;
            let speaker = *self.pick(&here);
            for q in here {
                self.all[q].act = if q == speaker {
                    *self.pick(&["talk", "talk2", "talk3"])
                } else if (self.random)() < 0.2 {
                    "laugh"
                } else {
                    "listen"
                };
            }
        }
        if time > self.all[i].until {
            self.leave(i);
        }
    }

    fn chat(&mut self, players: &[Visitor]) {
        let time = self.time;
        let heard = |p: &Person| players.iter().any(|q| (q.z - p.z).abs() < 70.0 && hypot(&[q.x - p.x, q.y - p.y]) < 300.0);
        let free = |p: &Person| !p.guide && !p.walking() && time >= p.answer && time >= p.fear;
        let together = |p: &Person, q: &Person| {
            if p.seated && q.seated {
                (p.z - q.z).abs() < 18.0 && hypot(&[q.x - p.x, q.y - p.y]) < 130.0
            } else {
                !p.seated && !q.seated && (p.place, p.spot) == (q.place, q.spot)
            }
        };
        self.chats.retain(|c| {
            (!c.rest.is_empty() || c.due > time) && c.pair.iter().all(|&i| self.all.get(i).is_some_and(|p| free(p) && heard(p)))
        });
        // Start at most one exchange per group. Seated neighbours have no standing spot.
        for i in 0..self.all.len() {
            let p = &self.all[i];
            let available = |k: usize| {
                let q = &self.all[k];
                free(q) && time - q.spoke > 14000.0 && heard(q) && !self.chats.iter().any(|c| c.pair.contains(&k))
            };
            let partner = p.character.and_then(|c| c.partner.as_deref());
            if (p.job != Job::Student && partner.is_none()) || !available(i) {
                continue;
            }
            let (other, stories) = if let Some(name) = partner {
                (self.all.iter().position(|q| q.name == name), &LINES.pairs[p.name])
            } else {
                let student = |q: &Person| q.job == Job::Student && together(p, q);
                ((i + 1..self.all.len()).find(|&j| student(&self.all[j]) && available(j)), &LINES.chatter)
            };
            let Some(j) = other.filter(|&j| available(j)) else { continue };
            let rest = self.story(i, stories);
            self.chats.push(Chat { pair: [i, j], rest, due: time });
        }
        for k in 0..self.chats.len() {
            let chat = &mut self.chats[k];
            if chat.due > time {
                continue;
            }
            let [i, j] = chat.pair;
            let line = &chat.rest[0];
            chat.rest = &chat.rest[1..];
            chat.pair.swap(0, 1);
            chat.due = time + 2300.0 + line.chars().count() as f64 * 40.0;
            if !self.all[i].seated {
                self.all[i].act = "talk";
                self.all[j].act = "listen";
                self.all[i].next = chat.due;
                self.all[j].next = chat.due;
            }
            self.say(i, line);
        }
    }

    /// Whatever they were telling, they do not go on with it.
    pub fn hush(&mut self, i: usize) {
        self.chats.retain(|c| !c.pair.contains(&i));
        self.all[i].more = &[];
        self.all[i].answer = 0.0;
    }

    fn bump(&mut self, i: usize) {
        let since = self.time - self.all[i].bumped;
        if since < 2500.0 {
            return;
        }
        let again = since < 15000.0;
        self.all[i].bumped = self.time;
        self.hush(i);
        self.speak(i, if again { &LINES.flee } else { &LINES.bump });
        if !again {
            return;
        }
        if self.all[i].way.is_none() {
            self.leave(i);
        }
        self.all[i].fear = self.time + self.between(5.0, 8.0) * 1000.0;
    }

    // One of these lines, not one they said lately.
    pub fn speak(&mut self, i: usize, lines: &[String]) {
        let fresh: Vec<&String> = lines.iter().filter(|l| !self.all[i].said.contains(l)).collect();
        let text = if fresh.is_empty() { self.pick(lines) } else { *self.pick(&fresh) };
        self.say(i, text);
    }

    fn story(&mut self, i: usize, stories: &'static [Vec<String>]) -> &'static [String] {
        let fresh: Vec<_> = stories.iter().filter(|s| !self.all[i].said.contains(&s[0])).collect();
        if fresh.is_empty() { self.pick(stories) } else { self.pick(&fresh) }
    }

    fn say(&mut self, i: usize, text: &str) {
        let p = &mut self.all[i];
        p.said.push(text.to_owned());
        if p.said.len() > 6 {
            p.said.remove(0);
        }
        p.spoke = self.time;
        self.words.push((p.id, text.to_owned(), (self.time < p.answer && !p.more.is_empty()).then_some(p.answer)));
    }

    /// A player, whose middle is at `o`, speaks to them.
    pub fn talk(&mut self, player: u32, id: i32, o: V3) {
        let Some(i) = usize::try_from(id).ok().and_then(|id| id.checked_sub(1)).filter(|i| *i < self.all.len()) else { return };
        let time = self.time;
        let p = &mut self.all[i];
        if hypot(&[p.x - o[0], p.y - o[1]]) > TALK_REACH + 20.0 || (p.z + 36.0 - o[2]).abs() > 70.0 {
            return;
        }
        let tour = self.tours.get_mut(&player).filter(|t| t.person == i && t.stage == Stage::Meet);
        if let Some(tour) = tour {
            tour.talked = true; // however fast they answer
            return;
        }
        if time < p.fear || (time - p.spoke < 700.0 && !self.chats.iter().any(|c| c.pair.contains(&i))) {
            return;
        }
        if p.guide {
            let theirs = self.tours.get(&player).filter(|t| t.person == i).map(|t| t.stage);
            return self.speak(
                i,
                match theirs {
                    None => &LINES.guide.busy,
                    Some(Stage::Door) => &LINES.guide.door,
                    Some(Stage::There) => &LINES.guide.there,
                    Some(_) => &LINES.guide.go,
                },
            );
        }
        let rest = if time < p.answer { p.more } else { &[] };
        p.answer = time + 4200.0;
        p.face = direction(o[1] - p.y, o[0] - p.x);
        if p.job == Job::Manager {
            p.next = time + 9000.0;
        }
        let job = p.job;
        let place = place_at(p.x, p.y, p.z);
        self.chats.retain(|c| !c.pair.contains(&i));
        let lines = if !rest.is_empty() {
            rest
        } else if place == Some("Amphi Janet") && job == Job::Student {
            self.story(i, &LINES.places["Amphi Janet"])
        } else {
            match job {
                Job::Cook => return self.speak(i, &LINES.cook),
                Job::Manager | Job::Regular => self.story(i, &LINES.characters[self.all[i].name]),
                Job::Teacher => self.story(i, &LINES.teacher),
                Job::Student => {
                    let local = place
                        .and_then(|name| LINES.places.get(name))
                        .filter(|stories| stories.iter().any(|s| !self.all[i].said.contains(&s[0])));
                    self.story(i, local.filter(|_| (self.random)() < 0.8).unwrap_or(&LINES.student))
                }
            }
        };
        let p = &mut self.all[i];
        p.more = &lines[1..];
        if !p.more.is_empty() {
            p.answer = time + 10000.0;
        }
        self.say(i, &lines[0]);
    }

    /// Those around a player, as sent to them: [id, x, y, z, yaw, act, speed], and 1 for whoever has a ball under the arm.
    pub fn around(&self, o: V3) -> Value {
        let mut list: Vec<(f64, &Person)> =
            self.all.iter().map(|p| (hypot(&[p.x - o[0], p.y - o[1]]), p)).filter(|(d, _)| *d < SEEN).collect();
        if list.len() > MOST {
            list.sort_by(|a, b| a.0.total_cmp(&b.0));
            list.truncate(MOST);
        }
        list.iter()
            .map(|(_, p)| {
                let act = ACTS.iter().position(|a| *a == p.act).unwrap_or(0);
                let speed = if p.walking() { round(p.speed.unwrap_or(0.0)) } else { 0.0 };
                let mut one =
                    vec![json!(p.id), num(round(p.x)), num(round(p.y)), num(r1(p.z)), num(round(p.yaw)), json!(act), num(speed)];
                one.extend(p.ball.then(|| json!(1)));
                Value::Array(one)
            })
            .collect()
    }

    pub fn bodies(&self) -> impl Iterator<Item = Body> {
        self.all.iter().map(|p| Body { o: [p.x, p.y, p.z + 36.0], ext: sim::constants::PLAYER_MAXS[0] })
    }
}
