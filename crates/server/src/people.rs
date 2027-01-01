//! The people of the campus: students, teachers and cooks who walk from one place to another, stop, chat in small groups,
//! make way for the players and answer them. They follow the ways of maps/campus.paths.json, so that they need no
//! collision test, and they are not obstacles. Positions are on the floor, in game units; everything is decided here.
use crate::day::{Hour, hour, in_class, taste, taste_rennes};
use crate::guide::{Stage, Tour};
use crate::questions::Visit;
use crate::random::{self, Random};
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
    /// and to each chair. The last point says where one faces instead of the free space
    #[serde(default)]
    pub seats: Vec<Vec<Point>>,
    /// where the cooks stand, likewise
    #[serde(default)]
    pub posts: Vec<Vec<Point>>,
}

// Spots, seats and posts are numbered one after the other.
impl PlacePaths {
    fn way(&self, spot: usize) -> &[Point] {
        self.spots.iter().chain(&self.seats).chain(&self.posts).nth(spot).map_or(&[], |w| w)
    }
    fn is_seat(&self, spot: usize) -> bool {
        (self.spots.len()..self.spots.len() + self.seats.len()).contains(&spot)
    }
    /// How many can be at a spot, a seat or a post.
    fn room(&self, spot: usize) -> usize {
        if spot < self.spots.len() { ROUND.len() } else { 1 }
    }
    /// Where each of them is: around the spot, facing its middle, or on the chair. The last number says where they face.
    fn slot(&self, spot: usize, seat: usize) -> Point {
        let way = self.way(spot);
        let end = way[way.len() - 1];
        if spot >= self.spots.len() {
            return end;
        }
        let a = (spot * 77) as f64 + ROUND[seat % ROUND.len()];
        [end[0] + cos(a / DEG) * 19.0, end[1] + sin(a / DEG) * 19.0, end[2], (a + 180.0) % 360.0]
    }
    // From the middle of the place.
    fn way_to(&self, spot: usize, seat: usize) -> Vec<Point> {
        let mut way = self.way(spot).to_vec();
        let [x, y, ..] = self.slot(spot, seat);
        if let Some(end) = way.last_mut() {
            (end[0], end[1], end[3]) = (x, y, 6.0); // no room aside
        }
        way
    }
}

/// The directions of three who stand around a spot: two of them are not quite face to face, and the third has room.
const ROUND: [f64; 3] = [0.0, 150.0, 255.0];
/// From the middle of one body to the next one: between two chairs, and between those who stand.
const CHAIRS: f64 = 24.0;
const BESIDE: f64 = 26.0;
/// Two with the same body are at least that far from one another when there is a choice.
const TWINS: f64 = 260.0;

// From one of these two chairs, does one speak to the other?
fn are_next(a: Point, b: Point) -> bool {
    (a[2] - b[2]).abs() < 18.0 && hypot(&[a[0] - b[0], a[1] - b[1]]) < NEXT_TO
}

// Is nobody there, when each has the room they need?
fn is_clear(taken: &[Point], [x, y, z, _]: Point, sits: bool) -> bool {
    let near = |q: &Point| (q[2] - z).abs() < 40.0 && hypot(&[q[0] - x, q[1] - y]) < if sits { CHAIRS } else { q[3] };
    !taken.iter().any(near)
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

#[derive(Deserialize)]
pub struct Paths {
    pub places: Vec<PlacePaths>,
    pub routes: BTreeMap<String, Vec<Point>>,
    /// none where nobody serves
    #[serde(default)]
    pub queue: Queue,
}

#[derive(Deserialize)]
pub struct Lines {
    pub student: Vec<Vec<String>>,
    pub teacher: Vec<Vec<String>>,
    pub cook: Vec<String>,
    pub welcome: Vec<String>,
    pub manager: Vec<String>,
    /// what a student says about the place they are in
    pub places: HashMap<String, Vec<Vec<String>>>,
    /// what a student says about the moment, by name of the hour
    pub hours: HashMap<String, Vec<Vec<String>>>,
    /// to a player who comes back to them
    pub again: Vec<String>,
    pub characters: HashMap<String, Vec<Vec<String>>>,
    pub pairs: HashMap<String, Vec<Vec<String>>>,
    /// what students say to one another, anywhere
    pub chatter: Vec<Vec<String>>,
    /// and in one place only
    pub between: HashMap<String, Vec<Vec<String>>>,
    pub bump: Vec<String>,
    pub flee: Vec<String>,
    pub late: Vec<String>,
    pub guide: GuideLines,
    pub rennes: ElsewhereLines,
}

/// What the students say on another campus, whatever the place.
#[derive(Deserialize)]
pub struct ElsewhereLines {
    pub student: Vec<Vec<String>>,
    pub chatter: Vec<Vec<String>>,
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
pub struct Character {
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
const WOMEN: [&str; 10] =
    ["eleve4", "eleve15", "eleve5", "etudiante", "eleve16", "eleve6", "eleve17", "eleve7", "eleve18", "eleve19"];
/// First names usual among those born around 1990, nobody’s in particular: enough for no two students of a campus to share one.
const HER: &str = "Camille Julie Marion Pauline Claire Mathilde Laura Chloé Sarah Lucie Émilie Manon Élodie Charlotte Anaïs \
    Caroline Margaux Céline Alice Aurélie Justine Hélène Sophie Juliette Morgane Audrey Amandine Clémence Laure \
    Mélanie Léa Fanny Solène Marine Agathe Noémie Virginie Estelle Lise Inès Delphine Perrine Adèle Flore Capucine \
    Ophélie";
const HIS: &str = "Thomas Nicolas Julien Alexandre Maxime Antoine Pierre Guillaume Clément Romain Kévin Quentin Florian Benjamin \
    Vincent Hugo Paul Simon Adrien Gaël Jérémy Arnaud Baptiste Rémi Damien Sylvain Valentin Alexis Loïc Bastien \
    Fabien Xavier Étienne Cédric Victor Grégoire Olivier Aurélien Samuel Yann François Charles Gautier Arthur \
    Mehdi Karim Yassine Tristan Corentin Erwan Matthias Raphaël Denis Sébastien";
const YEARS: [&str; 6] = ["1A", "2A", "3A", "1A", "2A", DOCTOR];
pub const DOCTOR: &str = "doctorant";
const COURSES: [&str; 5] = ["Prof d’automatique", "Prof de signal", "Prof d’électronique", "Prof de physique", "Prof de maths"];

/// Seats of the map taken by a student who never leaves: box, how many.
const SEATED: [([f64; 4], usize); 2] = [
    ([-1521.0, 1344.0, -576.0, 3650.0], 4), // library
    ([-976.0, -1375.0, 992.0, -245.0], 4),  // cafeteria
];

const ALL: usize = 112;
const COOKS: usize = 3;
/// Where one arrives on the campus: never empty, whatever the hour.
const SOUTH: [&str; 1] = ["Parvis"];
const IN_THE_SOUTH: usize = 15;
/// The last ones there wait for others to arrive before they leave.
const LAST_IN_THE_SOUTH: usize = 10;
/// Where the evening is spent, far from everything: the first to leave their clubs set off early, and stay.
const PARTY: [&str; 2] = ["La coopé", "La poly"];
/// And so many have gone home, before anybody goes elsewhere.
const HOMES: [&str; 3] = ["Résidence A", "Résidence B", "Résidence C"];
const AT_HOME: usize = 9;
const AT_THE_PARTY: usize = 6;
/// ms from the school to there, and more.
const LONG_WALK: f64 = 160_000.0;
/// The first to go home leave their clubs that long before the evening (ms): the residences were empty for most of it.
const OFF_EARLY: f64 = 30_000.0;
const RESTAURANT: &str = "Restaurant U";
/// Practical work is done by several, and so far away that on some days nobody would have drawn it.
const LAB: &str = "La fosse";
const IN_THE_LAB: usize = 4;
const LAST_IN_THE_LAB: usize = 3;
/// The further it is, the fewer go there: about a third of them at that distance.
const FAR: f64 = 4000.0;
/// The queue: units from one to the next, how many at most, ms for each at the cash desk.
const GAP: f64 = 40.0;
const LINE: usize = 17;
const SERVED_EVERY: f64 = 6000.0;
/// People who walk keep that far from one another.
const ROOM: f64 = 30.0;
/// The least there is from the middle of whoever walks to the middle of somebody who stands still, of somebody else who walks, and
/// of a friend.
const BODY: f64 = 22.0;
const PASSING: f64 = 18.0;
const FRIENDS: f64 = 12.0;
/// How far back whoever goes round somebody is pushed at most, at each step.
const PUSHED_BACK: f64 = 2.0;
/// Behind somebody they keep at least that much of their pace: nobody ever waits for somebody who waits for them.
const SLOWEST: f64 = 0.12;

/// The manager of the halls of residence never leaves his office, and lectures whoever comes in.
const OFFICE: &str = "CESAL";
const NOTICE: f64 = 260.0;

/// A story heard less long ago than that is not told again, as long as there is another one: most of a day.
const LATELY: f64 = 15.0 * 60_000.0;
/// Of a list that was all heard lately, the last ones are not said again.
const NOT_AGAIN: usize = 5;
/// Two students who have nothing else to tell each other than what was heard so shortly ago keep quiet, and so does whoever is late.
const JUST_HEARD: f64 = 3.0 * 60_000.0;
/// A player who comes back to somebody after that long is told that they remember them.
const BACK: f64 = 45_000.0;
/// Two people who were interrupted go on once left alone, or that long after the answer. After a while they forget what it was about.
const RESUME: f64 = 3000.0;
const FORGOTTEN: f64 = 40_000.0;
/// Units from where a player hears people speak to one another.
const EARSHOT: f64 = 300.0;
/// Units left to walk to somebody, who then waits for them; and how long the two stay together at least: a conversation.
const COMES: f64 = 700.0;
const CHAT: f64 = 45_000.0;
/// Somebody who leaves is followed by each of those they stood or sat with, that often. One walks beside them, a second one
/// behind; where it is too narrow for two, one after the other.
const ALONG: f64 = 0.85;
const ABREAST: f64 = 31.0;
const AFTER: f64 = 40.0;
/// Two chairs from which one speaks to the other.
const NEXT_TO: f64 = 130.0;
/// ms before they would have stood up anyway.
const DONE: f64 = 15_000.0;
/// The first one slows down when somebody who came along is that far behind.
const LOST: f64 = 90.0;

fn turn(from: f64, to: f64) -> f64 {
    (((to - from) % 360.0) + 540.0) % 360.0 - 180.0
}
pub fn direction(dy: f64, dx: f64) -> f64 {
    (atan2(dy, dx) * DEG + 360.0) % 360.0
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

/// The same at Gif.
pub fn route(a: usize, b: usize) -> Vec<Point> {
    PATHS.route(a, b)
}

/// With more people than first names, some are heard twice, and a test says so.
fn students(years: &[&str]) -> Vec<(&'static str, String)> {
    let (mut her, mut his) = (HER.split(' ').cycle(), HIS.split(' ').cycle());
    (0..ALL)
        .map(|k| {
            let (model, year) = (STUDENTS[k % STUDENTS.len()], years[k % years.len()]);
            let woman = WOMEN.contains(&model);
            let name = if woman { her.next() } else { his.next() }.expect("first names");
            (model, format!("{name}, {year}{}", if woman && year == DOCTOR { "e" } else { "" }))
        })
        .collect()
}

/// What the people of a campus have of their own.
pub struct Town {
    pub paths: &'static Paths,
    /// how long the way is from each place to each other one
    apart: Vec<Vec<f64>>,
    /// the way of the queue, from the middle of the restaurant to the cash desk
    queue_long: f64,
    taste: fn(Job, &str, Hour) -> f64,
    student: &'static [Vec<String>],
    chatter: &'static [Vec<String>],
    /// what a student says about the moment, by name of the hour
    hours: Option<&'static HashMap<String, Vec<Vec<String>>>>,
    /// whether they ask questions, and speak of what one has done: see questions.rs
    curious: bool,
    /// of each student, one after the other: body, and name with their year
    students: Vec<(&'static str, String)>,
    courses: &'static [&'static str],
    characters: &'static [Character],
    seated: &'static [([f64; 4], usize)],
    all: usize,
    cooks: usize,
    /// where one arrives: never empty, whatever the hour. How many.
    arrival: &'static [&'static str],
    at_the_arrival: usize,
    /// that many wait for somebody else to come before they leave it
    last_there: usize,
}

impl Town {
    fn new(paths: &'static Paths) -> Self {
        let long = |way: &[Point]| way.windows(2).map(|w| hypot(&[w[1][0] - w[0][0], w[1][1] - w[0][1]])).sum();
        let all = 0..paths.places.len();
        let apart = all.clone().map(|a| all.clone().map(|b| long(&paths.route(a, b))).collect()).collect();
        let Queue { line, arrive, .. } = &paths.queue;
        let queue: Vec<Point> = arrive.iter().chain(line.iter().rev()).copied().collect();
        Self {
            paths,
            apart,
            queue_long: long(&queue),
            taste,
            student: &LINES.student,
            chatter: &LINES.chatter,
            hours: Some(&LINES.hours),
            curious: true,
            students: students(&YEARS),
            courses: &COURSES,
            characters: &CHARACTERS,
            seated: &SEATED,
            all: ALL,
            cooks: COOKS,
            arrival: &SOUTH,
            at_the_arrival: IN_THE_SOUTH,
            last_there: LAST_IN_THE_SOUTH,
        }
    }
}

pub static GIF: LazyLock<Town> = LazyLock::new(|| Town::new(&PATHS));

static RENNES_PATHS: LazyLock<Paths> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../../maps/rennes.paths.json")).expect("maps/rennes.paths.json"));

/// What is said of the moment holds for both campuses, but for the queue of the RU.
static RENNES_HOURS: LazyLock<HashMap<String, Vec<Vec<String>>>> = LazyLock::new(|| {
    let elsewhere = |s: &&Vec<String>| !s.iter().any(|line| line.contains("RU"));
    LINES.hours.iter().map(|(hour, all)| (hour.clone(), all.iter().filter(elsewhere).cloned().collect())).collect()
});

/// Nothing they say is about a place of Gif, and nothing about Rennes is made up. No restaurant where one queues yet.
pub static RENNES: LazyLock<Town> = LazyLock::new(|| Town {
    taste: taste_rennes,
    student: &LINES.rennes.student,
    chatter: &LINES.rennes.chatter,
    hours: Some(&RENNES_HOURS),
    curious: false,
    students: students(&["élève", "élève", "élève", DOCTOR]),
    characters: &[],
    seated: &[],
    all: 44,
    cooks: 0,
    arrival: &["Parvis"],
    at_the_arrival: 5,
    last_there: 2,
    ..Town::new(&RENNES_PATHS)
});

/// How somebody walks with others: who is in front, which side they keep, and their rank beside or behind.
#[derive(Clone, Copy)]
struct Along {
    with: usize,
    side: f64,
    rank: usize,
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
    /// those of the campus they live on
    paths: &'static Paths,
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
    /// a guide walks a little aside of the others: to the right, or to the left when negative
    pub beside: f64,
    /// how far along their way they may reach for a door: the one behind is for somebody else to open
    pub hands_off: f64,
    pub place: usize,
    spot: usize,
    seat: usize,
    way: Option<Way>,
    length: f64,
    leg: usize,
    pub s: f64,
    pace: f64,
    side: f64,
    /// the friend they walk with, who is in front
    along: Option<Along>,
    /// somebody walks beside them
    leads: bool,
    /// whom they last came with, or themselves: they stay as long as one another
    group: usize,
    /// from the start of the way to where those who left together are on the same one
    joins: f64,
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
    /// for their lunch
    pub queueing: bool,
    /// the class has begun without them
    pub hurry: bool,
}

impl Person {
    pub fn walking(&self) -> bool {
        self.way.is_some()
    }
    /// o: the middle of a player
    pub(crate) fn within(&self, o: V3, reach: f64) -> bool {
        hypot(&[self.x - o[0], self.y - o[1]]) <= reach && (self.z + 36.0 - o[2]).abs() <= 70.0
    }
    pub(crate) fn afraid(&self, time: f64) -> bool {
        time < self.fear
    }
    pub fn sits(&self) -> bool {
        self.seated || !self.walking() && self.paths.places[self.place].is_seat(self.spot)
    }
    /// What is left of the way.
    fn left_to_walk(&self) -> f64 {
        self.length - self.s
    }

    // Which side of the way they keep, when it has that much room.
    fn aside(&self, free: f64) -> f64 {
        let room = free * 0.7 - 4.0;
        if self.guide {
            return self.beside.clamp(-room.max(0.0), room.max(0.0));
        }
        let side = match self.along {
            Some(Along { side, rank: 1, .. }) => (side.min(room - ABREAST).max(0.0) + ABREAST).min(room),
            Some(Along { side, .. }) => side.min(room - ABREAST),
            None if self.leads => self.side.min(room - ABREAST),
            None => self.side.min(room),
        };
        side.max(0.0)
    }

    // How far behind their friend they walk: beside them when there is room, or else one after the other, already before a door.
    fn lag(&mut self, Along { side, rank, .. }: Along) -> f64 {
        let free = [0.0, 45.0, 90.0].map(|d| self.on(self.s + d).free).into_iter().fold(f64::INFINITY, f64::min);
        let room = free * 0.7 - 4.0;
        let front = side.min(room - ABREAST).max(0.0);
        let apart = (front + ABREAST).min(room).max(0.0) - front;
        let after = (ABREAST * ABREAST - apart * apart).max(0.0).sqrt();
        if rank == 1 { after } else { after + AFTER }
    }

    /// The friend they walk with, who is in front: which one of all.
    pub fn friend(&self) -> Option<usize> {
        self.along.map(|a| a.with)
    }

    /// Do they stand at the same spot, sit next to one another, or walk together?
    pub fn is_with(&self, q: &Person) -> bool {
        if self.walking() || q.walking() {
            let together = self.group == q.group && (self.along.is_some() || q.along.is_some());
            self.walking() && q.walking() && together && hypot(&[q.x - self.x, q.y - self.y]) < LOST
        } else if self.sits() && q.sits() {
            (self.z - q.z).abs() < 18.0 && hypot(&[q.x - self.x, q.y - self.y]) < NEXT_TO
        } else {
            !self.sits() && !q.sits() && (self.place, self.spot) == (q.place, q.spot)
        }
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

    // Moves towards where the way says one should be: on its right side, and out of the way of a player. Near the middle
    // for a guide, who hurries through narrow places.
    pub fn follow(&mut self, share: f64) {
        let OnWay { x, y, free, .. } = self.on(self.s);
        let soon = self.on(self.s + 40.0).free;
        let side = self.aside(free.min(soon)); // before a door, back in the middle
        // they cut the corners, all the more as they are far from the middle
        let (from, to) = (self.on(self.s - side.abs() - 12.0), self.on(self.s + side.abs() + 12.0));
        let (dx, dy) = (to.x - from.x, to.y - from.y);
        let l = hypot(&[dx, dy]);
        let (dx, dy) = if l > 1.0 { (dx / l, dy / l) } else { (to.dx, to.dy) };
        // the side they keep and the step aside, together, stay within the way
        let (ox, oy) = (dy * side + self.push[0], self.push[1] - dx * side);
        let within = ((free - 2.0).max(side.abs()) / hypot(&[ox, oy]).max(1.0)).min(1.0);
        let (wx, wy) = (x + ox * within, y + oy * within);
        let (ax, ay) = ((wx - self.x) * share, (wy - self.y) * share);
        // no faster aside than a step, except when put there
        let most = if share < 1.0 { self.stride() } else { f64::INFINITY };
        let k = (most / hypot(&[ax, ay]).max(0.01)).min(1.0);
        self.x += ax * k;
        self.y += ay * k;
        // the height of the way where they are: some paces behind, on the stairs as well, or ahead when they have just turned round
        let behind = ((wx - self.x) * dx + (wy - self.y) * dy).clamp(-40.0, 40.0);
        self.z = self.on(self.s - behind).z;
        self.yaw = direction(dy, dx);
    }
}

// For the one who shows a newcomer around (guide.rs).
impl Person {
    /// Can they be asked something?
    pub fn is_free(&self) -> bool {
        self.job == Job::Student && !self.seated && !self.guide && !self.queueing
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

    /// How much room there is on both sides of the way, that much further.
    pub fn room_at(&mut self, distance: f64) -> f64 {
        self.on(self.s + distance).free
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

    // How far they can go at once.
    fn stride(&self) -> f64 {
        self.pace_now().max(60.0) * DT + 3.0
    }

    // Puts the body there, unless it is out of the way, and further out than where it is.
    fn move_to(&mut self, x: f64, y: f64) {
        self.on(self.s - 60.0);
        let from = self.leg;
        self.on(self.s);
        let Some(Way { points, .. }) = &self.way else { return };
        let out = |x: f64, y: f64| {
            let Near { at, far, .. } = nearest(&points[from..=self.leg + 1], [x, y, self.z + 36.0]);
            far - (at[3] - 2.0).max(0.0)
        };
        if out(x, y) <= out(self.x, self.y).max(0.0) {
            (self.x, self.y) = (x, y);
        }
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
    fn pace(&self) -> f64 {
        self.pace_now()
    }
    fn ahead(&mut self, distance: f64) -> [f64; 2] {
        let p = self.on((self.s + distance).min(self.hands_off.max(self.s)));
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
    pub town: &'static Town,
    pub all: Vec<Person>,
    /// those who have a spot in their place, there or on the way to it, in the order they chose it
    settled: Vec<usize>,
    /// where some are for ever: the last number is the room they need
    reserved: Vec<Point>,
    /// what was said since the room last looked: who, what
    pub words: Vec<(usize, String, Option<f64>)>,
    chats: Vec<Chat>,
    /// those interrupted, with when they will have forgotten it
    paused: Vec<Chat>,
    /// when each line was last heard in this room, whoever said it
    told: HashMap<&'static str, f64>,
    /// what a player and somebody they have spoken to remember, for the visit
    pub met: BTreeMap<(u32, usize), Met>,
    /// what they all know of a player: see questions.rs
    pub visits: BTreeMap<u32, Visit>,
    /// the players whose answer is no longer expected, and by whom: their page does not know yet
    pub let_go: Vec<(u32, usize)>,
    /// how often they ask rather than tell: 1 in the game, and a test may have it always or never
    pub curiosity: f64,
    /// the newcomers being shown around, by the number of the player
    pub tours: BTreeMap<u32, Tour>,
    /// doors that a newcomer is about to open: see doors_kept
    kept: Vec<Point>,
    random: Random,
    /// for their words and their gestures: with other lines, everybody still goes to the same places
    pub(crate) chance: Random,
    pub time: f64,
    pub(crate) ticks: u64,
    /// at which of them a guide last looked for a way: one at a time
    pub(crate) looked: u64,
    pub hour: Hour,
    pub hour_ends: f64,
    /// those in the queue, the first one at the cash desk
    pub queue: Vec<usize>,
    /// when somebody last paid
    paid: f64,
}

// Two students take turns until one of them leaves or a visitor talks to them.
struct Chat {
    pair: [usize; 2],
    rest: &'static [String],
    due: f64,
}

pub struct Met {
    last: f64,
    /// how many of their stories they have told this player
    stories: usize,
}

impl People {
    fn nobody(town: &'static Town, random: Random) -> Self {
        Self {
            town,
            all: vec![],
            settled: vec![],
            reserved: vec![],
            words: vec![],
            chats: vec![],
            paused: vec![],
            told: HashMap::new(),
            met: BTreeMap::new(),
            visits: BTreeMap::new(),
            let_go: vec![],
            curiosity: if town.curious { 1.0 } else { 0.0 },
            tours: BTreeMap::new(),
            kept: vec![],
            chance: random::seeded((random() * (1_u64 << 53) as f64) as u64),
            random,
            time: 0.0,
            ticks: 0,
            looked: 0,
            hour: hour(0.0).0,
            hour_ends: hour(0.0).1,
            queue: vec![],
            paid: 0.0,
        }
    }

    pub fn new(town: &'static Town, entities: &[Entity], random: Random) -> Self {
        let mut this = Self::nobody(town, random);
        let places = &town.paths.places;
        for &([x0, y0, x1, y1], n) in town.seated {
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
            let inside = |p: &PlacePaths| {
                let there = |w: &&Vec<Point>| w.last().is_some_and(|q| within(q[0], q[1]) && (q[2] - seats[0].0[2]).abs() < 30.0);
                p.spots.iter().filter(there).count()
            };
            let place = (0..places.len()).max_by_key(|i| inside(&places[*i]));
            for i in 0..n {
                let (o, yaw) = seats[(i as f64 * k + ((i * 7) % 3) as f64 * k * 0.3) as usize];
                let one = this.add(Job::Student, place.unwrap_or(0), None);
                this.reserved.push([o[0], o[1], o[2], BESIDE]);
                let p = &mut this.all[one];
                (p.act, p.seated) = ("sit", true);
                (p.x, p.y, p.z, p.yaw) = (o[0], o[1], o[2], (yaw + 360.0) % 360.0);
            }
        }
        // Nobody stops against those who always stand at the same place: theirs is reserved before anybody chooses a destination.
        let manager = |c: &&Character| c.place.as_deref() == Some(OFFICE);
        if let Some(c) = town.characters.iter().find(manager) {
            this.post(c, Job::Manager);
        }
        this.reserved.extend(town.characters.iter().map(|Character { at: [x, y, z, _], .. }| [*x, *y, *z, 44.0]));
        for i in this.all.len()..town.all {
            let job = if i >= town.all - town.cooks {
                Job::Cook
            } else if i % 8 == 4 {
                Job::Teacher
            } else {
                Job::Student
            };
            let place = this.choose(job, None);
            let p = this.add(job, place, None);
            this.settle(p);
            let [x, y, z, _] = this.slot(p);
            (this.all[p].x, this.all[p].y, this.all[p].z) = (x, y, z);
            if i % 2 == 1 && job != Job::Cook {
                // half of them on their way
                this.leave(p);
                let r = (this.random)();
                let p = &mut this.all[p];
                p.s = if p.queueing { 0.0 } else { r * p.length };
                p.follow(1.0);
            }
        }
        // The others stand off the paths. Adding one changes nothing for the walkers and guides, but for those who stop there.
        for c in town.characters.iter().filter(|c| !manager(c)) {
            this.post(c, Job::Regular);
        }
        this
    }

    fn post(&mut self, c: &'static Character, job: Job) -> usize {
        let place = c.place.as_ref().map(|name| self.town.paths.places.iter().position(|p| &p.name == name).expect("known place"));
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
            Job::Teacher => (TEACHERS[k % TEACHERS.len()], self.town.courses[k % self.town.courses.len()]),
            Job::Student => {
                let (model, name) = &self.town.students[k];
                (*model, name.as_str())
            }
        };
        let (pace, side) = if job == Job::Regular { (0.0, 0.0) } else { (self.between(54.0, 74.0), self.between(8.0, 40.0)) };
        self.all.push(Person {
            paths: self.town.paths,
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
            beside: 0.0,
            hands_off: f64::INFINITY,
            place,
            spot: 0,
            seat: 0,
            way: None,
            length: 0.0,
            leg: 0,
            s: 0.0,
            pace,
            side,
            along: None,
            leads: false,
            group: self.all.len(),
            joins: 0.0,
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
            queueing: false,
            hurry: false,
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
        let town = self.town;
        // no chair left where one comes to sit, too many who wait, or nowhere to stand either
        let taken = self.taken();
        let full = |i: usize| {
            let p = &town.paths.places[i];
            let waiting = || self.all.iter().filter(|q| q.queueing).count() >= LINE;
            let to_sit = p.name == RESTAURANT || p.name.starts_with("Amphi") && job == Job::Student && !p.seats.is_empty();
            let mut open = (0..p.spots.len() + p.seats.len()).filter(|k| !to_sit || p.is_seat(*k));
            p.name == RESTAURANT && waiting()
                || !open.any(|k| (0..p.room(k)).any(|seat| is_clear(&taken, p.slot(k, seat), p.is_seat(k))))
        };
        // the regulars are there whatever the hour: a place is not livelier for it
        let there = |place: &dyn Fn(usize) -> bool| self.all.iter().filter(|p| p.posted.is_none() && place(p.place)).count();
        if job == Job::Student {
            let south = |i: usize| town.arrival.contains(&town.paths.places[i].name.as_str());
            let here = self.all.iter().filter(|p| !p.seated && p.posted.is_none() && south(p.place)).count();
            let open: Vec<usize> = (0..town.paths.places.len()).filter(|i| south(*i) && !full(*i)).collect();
            if here < town.at_the_arrival && !open.is_empty() {
                return *self.pick(&open);
            }
            let lab = town.paths.places.iter().position(|p| p.name == LAB).filter(|i| !full(*i));
            let busy = there(&|i| lab == Some(i)) >= IN_THE_LAB;
            if let Some(lab) = lab.filter(|_| !busy && matches!(self.hour, Hour::Break | Hour::Class(_))) {
                return lab;
            }
        }
        if job == Job::Student && (self.hour == Hour::Clubs || self.hour == Hour::Evening && self.hour_ends - self.time > LONG_WALK)
        {
            let party = |i: usize| PARTY.contains(&town.paths.places[i].name.as_str());
            let open: Vec<usize> = (0..town.paths.places.len()).filter(|i| party(*i) && !full(*i)).collect();
            if there(&party) < AT_THE_PARTY && !open.is_empty() {
                return *self.pick(&open);
            }
            let home = |i: usize| HOMES.contains(&town.paths.places[i].name.as_str());
            let open: Vec<usize> = (0..town.paths.places.len()).filter(|i| home(*i) && !full(*i)).collect();
            let late = self.hour == Hour::Evening || self.hour_ends - self.time < OFF_EARLY;
            if late && there(&home) < AT_HOME && !open.is_empty() {
                return *self.pick(&open);
            }
        }
        let stay = |i: usize| Some(i) == not && job != Job::Cook;
        let far = if self.hour == Hour::Evening { FAR * 4.0 } else { FAR }; // one goes home, however far it is
        let weights: Vec<f64> = (0..town.paths.places.len())
            .map(|i| {
                if stay(i) || full(i) {
                    0.0
                } else {
                    (town.taste)(job, &town.paths.places[i].name, self.hour)
                        * not.map_or(1.0, |from| exp(-town.apart[from][i] / far))
                }
            })
            .collect();
        let weight = |i: usize| weights[i];
        let places = 0..town.paths.places.len();
        let mut r = (self.random)() * places.clone().fold(0.0, |sum, i| sum + weight(i));
        for i in places {
            r -= weight(i);
            if r < 0.0 {
                return i;
            }
        }
        0
    }

    /// Keeps them somewhere in their place where nobody is, nor on the way to it. A chair when there is one and they feel
    /// like it. If not, a spot of the place, rather one where somebody is alone: three at most stand together.
    pub fn settle(&mut self, i: usize) {
        self.settle_with(i, 0);
    }

    // The same, rather where so many friends who come along have room as well.
    fn settle_with(&mut self, i: usize, friends: usize) {
        let (place, job) = (self.all[i].place, self.all[i].job);
        let here = &self.town.paths.places[place];
        let taken = self.taken();
        // two with the same body side by side look like twins
        let alike: Vec<Point> =
            self.settled.iter().filter(|q| self.all[**q].model == self.all[i].model).map(|q| self.slot(*q)).collect();
        let open = |from: usize, n: usize| -> Vec<(usize, usize)> {
            let all = (from..from + n).flat_map(|k| (0..here.room(k)).map(move |seat| (k, seat)));
            let clear: Vec<_> = all.filter(|(k, seat)| is_clear(&taken, here.slot(*k, *seat), here.is_seat(*k))).collect();
            let far = |(k, seat): &(usize, usize)| {
                let [x, y, z, _] = here.slot(*k, *seat);
                alike.iter().all(|q| (q[2] - z).abs() > 70.0 || hypot(&[q[0] - x, q[1] - y]) > TWINS)
            };
            let next = |(k, seat): &(usize, usize)| {
                let here = |&&(l, other): &&(usize, usize)| match l == *k {
                    true => true,
                    false => from > 0 && are_next(here.slot(*k, *seat), here.slot(l, other)),
                };
                clear.iter().filter(here).count() > friends
            };
            let roomy: Vec<_> = clear.iter().copied().filter(next).collect();
            let clear = if roomy.is_empty() { clear } else { roomy };
            let alone: Vec<_> = clear.iter().copied().filter(far).collect();
            if alone.is_empty() { clear } else { alone }
        };
        let (n, seats) = (here.spots.len(), here.seats.len());
        let (posts, seats, stand) = (open(n + seats, here.posts.len()), open(n, seats), open(0, n));
        let sits = match here.name.as_str() {
            RESTAURANT => 1.0,
            name if name.starts_with("Amphi") => f64::from(job == Job::Student),
            "Bibliothèque" | "Salles de TD" => 0.8,
            "Restaurant" | "Salle 218" | "Salle 221" => 0.95,
            _ => 0.5,
        };
        let there = |k: usize| self.settled.iter().filter(|q| (self.all[**q].place, self.all[**q].spot) == (place, k)).count();
        let with = |some: fn(usize) -> bool| stand.iter().copied().filter(|(k, _)| some(there(*k))).collect::<Vec<_>>();
        // somebody alone has nobody to talk to: they are joined first
        let (joined, how_often) = match with(|n| n == 1) {
            one if one.is_empty() => (with(|n| n > 0), 0.5),
            one => (one, 0.9),
        };
        let (spot, seat) = if job == Job::Cook && !posts.is_empty() {
            *self.pick(&posts)
        } else if !seats.is_empty() && (stand.is_empty() || (self.random)() < sits) {
            *self.pick(&seats)
        } else if !joined.is_empty() && (self.random)() < how_often {
            *self.pick(&joined)
        } else if !stand.is_empty() {
            *self.pick(&stand)
        } else {
            (((self.random)() * n as f64) as usize, 0) // choose() does not send anybody where this happens
        };
        self.settled.push(i);
        let p = &mut self.all[i];
        (p.spot, p.seat) = (spot, seat);
    }

    // Where there is room for somebody who comes along: at the same spot, or on the nearest chair.
    fn next_to(&self, i: usize) -> Option<(usize, usize)> {
        let (here, spot, from) = (&self.town.paths.places[self.all[i].place], self.all[i].spot, self.slot(i));
        let taken = self.taken();
        let all = if here.is_seat(spot) { here.spots.len()..here.spots.len() + here.seats.len() } else { spot..spot + 1 };
        let all = all.flat_map(|k| (0..here.room(k)).map(move |seat| (k, seat)));
        let far = |(k, seat): (usize, usize)| hypot(&[here.slot(k, seat)[0] - from[0], here.slot(k, seat)[1] - from[1]]);
        all.filter(|&(k, seat)| is_clear(&taken, here.slot(k, seat), here.is_seat(k)) && are_next(from, here.slot(k, seat)))
            .min_by(|a, b| far(*a).total_cmp(&far(*b)))
    }

    pub fn unsettle(&mut self, i: usize) {
        self.settled.retain(|q| *q != i);
    }

    /// From the middle of their place to their spot in it.
    pub fn last_steps(&self, i: usize) -> Vec<Point> {
        let p = &self.all[i];
        self.town.paths.places[p.place].way_to(p.spot, p.seat)
    }

    fn slot(&self, i: usize) -> Point {
        let p = &self.all[i];
        self.town.paths.places[p.place].slot(p.spot, p.seat)
    }

    // Where nobody else can stand or sit.
    fn taken(&self) -> Vec<Point> {
        let there = self.settled.iter().map(|q| {
            let [x, y, z, _] = self.slot(*q);
            [x, y, z, BESIDE]
        });
        there.chain(self.reserved.iter().copied()).collect()
    }

    // Whether they would leave empty a place that must not be.
    fn is_one_of_the_last(&self, i: usize) -> bool {
        let name = |p: &Person| self.town.paths.places[p.place].name.as_str();
        let here = name(&self.all[i]);
        let (places, least) = match here {
            _ if self.town.arrival.contains(&here) => (self.town.arrival, self.town.last_there),
            LAB if matches!(self.hour, Hour::Class(_)) => (&[LAB][..], LAST_IN_THE_LAB),
            _ => return false,
        };
        self.all.iter().filter(|p| !p.walking() && !p.seated && p.posted.is_none() && places.contains(&name(p))).count() <= least
    }

    // Whether somebody they stand with is about to arrive. In the evening one goes home without waiting.
    fn is_joined(&self, i: usize) -> bool {
        let p = &self.all[i];
        let comes = |q: &Person| q.walking() && !q.queueing && (q.place, q.spot) == (p.place, p.spot) && q.left_to_walk() < COMES;
        self.hour != Hour::Evening && !p.sits() && self.settled.iter().any(|&k| k != i && comes(&self.all[k]))
    }

    // Whoever joins somebody finds them there for a while, unless it is time for both to go.
    fn greet(&mut self, i: usize) {
        let came = |q: &Person| q.group == self.all[i].group && self.all[i].is_with(q);
        let came: Vec<usize> = (0..self.all.len()).filter(|&k| k == i || came(&self.all[k])).collect();
        let last = came.iter().map(|&k| self.all[k].until).fold(0.0, f64::max);
        for k in came {
            self.all[k].until = last;
        }
        let (place, spot, until) = (self.all[i].place, self.all[i].spot, self.time + CHAT);
        if self.all[i].sits() || until > self.hour_ends || self.hour == Hour::Evening {
            return;
        }
        let with: Vec<usize> = (0..self.all.len())
            .filter(|&k| {
                let q = &self.all[k];
                k != i && (q.place, q.spot) == (place, spot) && !q.walking() && !q.seated && !q.guide && q.posted.is_none()
            })
            .collect();
        for &k in with.iter().chain([&i].into_iter().filter(|_| !with.is_empty())) {
            self.all[k].until = self.all[k].until.max(until);
        }
    }

    fn leave_unless_last(&mut self, i: usize) {
        if self.is_one_of_the_last(i) || self.is_joined(i) {
            self.all[i].until = self.time + 4000.0;
        } else {
            self.leave_together(i);
        }
    }

    // Those one stands or sits with: the two nearest.
    fn friends(&self, i: usize) -> Vec<usize> {
        let p = &self.all[i];
        let far = |q: &Person| hypot(&[q.x - p.x, q.y - p.y]);
        // whoever has just sat down with somebody else stays
        let done = |q: &Person| !q.sits() || q.group == p.group || q.until - self.time < DONE;
        let free =
            |q: &Person| q.place == p.place && !q.walking() && !q.guide && self.time >= q.answer && self.time >= q.fear && done(q);
        let mut all: Vec<usize> = self.settled.iter().copied().filter(|&k| k != i).collect();
        all.retain(|&k| self.all[k].job == p.job && p.job != Job::Cook && free(&self.all[k]) && p.is_with(&self.all[k]));
        all.sort_by(|a, b| far(&self.all[*a]).total_cmp(&far(&self.all[*b])));
        all.truncate(2);
        all
    }

    // With those of their friends who feel like it, to the same place.
    fn leave_together(&mut self, i: usize) {
        let mut friends = self.friends(i);
        friends.retain(|_| (self.random)() < ALONG);
        let from = self.all[i].place;
        self.leave_with(i, friends.len());
        let (to, side, hurry) = (self.all[i].place, self.all[i].side, self.all[i].hurry);
        let mut rank = 0;
        for k in friends {
            let waiting = self.all.iter().filter(|q| q.queueing).count();
            if self.is_one_of_the_last(k) || self.town.paths.places[to].name == RESTAURANT && waiting >= LINE {
                continue;
            }
            let Some(at) = self.next_to(i) else { continue };
            let mut way = self.last_steps(k);
            way.reverse();
            self.unsettle(k);
            self.settled.push(k);
            (self.all[k].place, (self.all[k].spot, self.all[k].seat)) = (to, at);
            self.set_off(k, from, way);
            rank += 1;
            (self.all[k].along, self.all[k].group, self.all[k].hurry) = (Some(Along { with: i, side, rank }), i, hurry);
        }
        self.all[i].leads = rank > 0;
    }

    fn leave(&mut self, i: usize) {
        self.leave_with(i, 0);
    }

    fn leave_with(&mut self, i: usize, friends: usize) {
        let (from, job) = (self.all[i].place, self.all[i].job);
        let mut way = self.last_steps(i);
        way.reverse();
        self.unsettle(i);
        let to = self.choose(job, Some(from));
        self.all[i].place = to;
        self.settle_with(i, friends); // its place there is kept
        self.set_off(i, from, way);
        let begun = self.time - (self.hour_ends - self.hour.lasts());
        let class = matches!(self.hour, Hour::Class(theatres) if theatres.iter().chain(&["Amphi"]).any(|t| *t == self.town.paths.places[to].name));
        self.all[i].hurry = class && begun > 22000.0 && job == Job::Student && (self.random)() < 0.5;
    }

    // Towards their spot in another place. way: their first steps, to the middle of the one they leave.
    fn set_off(&mut self, i: usize, from: usize, mut way: Vec<Point>) {
        let (to, joins) = (self.all[i].place, length(&way));
        way.extend(self.town.paths.route(from, to));
        let queueing = self.town.paths.places[to].name == RESTAURANT;
        if queueing {
            way.extend(&self.town.paths.queue.arrive);
            way.extend(self.town.paths.queue.line.iter().rev());
        } else {
            way.extend(self.last_steps(i));
        }
        self.send(i, way);
        (self.all[i].queueing, self.all[i].joins, self.all[i].group) = (queueing, joins, i);
    }

    // The pace that keeps together those who left together: of whoever comes along, who stays beside their friend; the most
    // for the one in front, who waits for the others.
    fn in_step(&mut self, i: usize) -> Option<f64> {
        let time = self.time;
        if let Some(along) = self.all[i].along {
            let (p, q) = (&self.all[i], &self.all[along.with]);
            let gone = !q.walking() || q.guide || q.place != p.place || self.queue.contains(&along.with);
            if gone || time < q.fear || time < p.fear {
                self.all[i].along = None;
                return None;
            }
            let (speed, at, most) = (q.pace_now(), q.s - q.joins, q.pace_now().max(q.pace) * 1.8);
            let p = &mut self.all[i];
            let behind = at - p.lag(along) - (p.s - p.joins);
            return Some((speed + behind * 1.5).clamp(0.0, most));
        }
        if !self.all[i].leads {
            return None;
        }
        let p = &self.all[i];
        let others: Vec<&Person> = self.all.iter().filter(|q| q.along.is_some_and(|a| a.with == i)).collect();
        let lost = others.iter().any(|q| p.s - p.joins - (q.s - q.joins) > LOST);
        let most = match others.iter().any(|q| time < q.answer) {
            true => 0.0, // somebody speaks to them
            false if lost => p.pace * 0.75,
            false => f64::INFINITY,
        };
        self.all[i].leads = !others.is_empty();
        Some(most)
    }

    // How far they may go on their way: up to the one before them in the queue. Whoever has paid goes to their table.
    fn queue_up(&mut self, i: usize) -> f64 {
        if !self.all[i].queueing {
            return f64::INFINITY;
        }
        let (length, left) = (self.all[i].length, self.all[i].left_to_walk());
        let rank = self.queue.iter().position(|q| *q == i);
        // those who arrive: one after the other too
        let shared = self.town.queue_long;
        let ahead = |k: &usize| (self.all[*k].left_to_walk(), *k) < (left, i);
        let before = (0..self.all.len()).filter(|k| *k != i && self.all[*k].queueing && left < shared).filter(ahead);
        let before = before.map(|k| self.all[k].left_to_walk() + GAP * 0.9).fold(0.0, f64::max);
        let Some(rank) = rank else {
            let end = self.queue.len() as f64 * GAP;
            if left < end + 12.0 {
                self.queue.push(i);
                self.all[i].solo = Some(*self.pick(&["wait", "phone", "idle", "text"]));
            }
            return length - end.max(before);
        };
        if rank == 0 && left < 6.0 && self.time - self.paid > SERVED_EVERY {
            self.paid = self.time;
            self.queue.remove(0);
            let p = &mut self.all[i];
            p.queueing = false;
            let mut way = vec![[p.x, p.y, p.z, 16.0]];
            way.extend(&self.town.paths.queue.depart);
            way.extend(self.last_steps(i));
            self.send(i, way);
            return f64::INFINITY;
        }
        length - before.max(rank as f64 * GAP)
    }

    // Until when they stay where they have just arrived.
    fn stay(&mut self, i: usize) -> f64 {
        let (name, sits) = (self.town.paths.places[self.all[i].place].name.as_str(), self.all[i].sits());
        if in_class(name, self.hour) {
            return self.hour_ends + self.between(0.0, 20.0) * 1000.0;
        }
        let (home, party) = (name.starts_with("Résidence"), PARTY.contains(&name));
        if (home || party) && matches!(self.hour, Hour::Clubs | Hour::Evening) {
            let more = if self.hour == Hour::Clubs { Hour::Evening.lasts() } else { 0.0 };
            // the night, or until the party is over
            return self.hour_ends + more + if home { self.between(0.0, 60.0) } else { self.between(-30.0, 30.0) } * 1000.0;
        }
        self.time
            + 1000.0
                * match name {
                    RESTAURANT => self.between(50.0, 90.0),
                    LAB => self.between(120.0, 240.0), // practical work lasts longer than a lecture
                    _ if sits => self.between(50.0, 120.0),
                    _ => self.between(30.0, 100.0),
                }
    }

    // The bell: those who are no longer where they would like to be leave, one after the other.
    fn next_hour(&mut self) {
        let before = self.hour;
        (self.hour, self.hour_ends) = hour(self.time);
        for i in 0..self.all.len() {
            let p = &self.all[i];
            let name = &self.town.paths.places[p.place].name;
            if !p.walking()
                && !p.seated
                && !p.guide
                && p.posted.is_none()
                && (self.town.taste)(p.job, name, self.hour) < (self.town.taste)(p.job, name, before)
            {
                let soon = self.time + self.between(0.0, 40.0) * 1000.0;
                self.all[i].until = self.all[i].until.min(soon);
            }
        }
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
        (p.along, p.leads, p.joins) = (None, false, 0.0);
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
        if time >= self.hour_ends {
            self.next_hour();
        }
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
                self.all[i].next = time + (8.0 + (self.chance)() * 4.0) * 1000.0;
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
        if self.all[i].walking() && !self.queue.contains(&i) {
            let (slower, x, y) = self.mind_the_others(i);
            (ahead, wx, wy) = (slower.min(ahead), wx + x, wy + y);
        }
        let limit = self.queue_up(i);
        if self.all[i].hurry && self.time - self.all[i].spoke > 15000.0 {
            let p = &self.all[i];
            let close = players.iter().any(|q| (q.z - p.z).abs() < 70.0 && hypot(&[q.x - p.x, q.y - p.y]) < 170.0);
            if close && LINES.late.iter().any(|l| !self.just_heard(l)) {
                self.speak(i, &LINES.late);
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
        let step = if self.all[i].walking() { self.in_step(i) } else { None };
        let most = 34.0 / hypot(&[wx, wy]).max(34.0);
        let p = &mut self.all[i];
        p.push[0] += (wx * most - p.push[0]) * 0.3;
        p.push[1] += (wy * most - p.push[1]) * 0.3;

        let answering = time < p.answer;
        if p.way.is_some() {
            let scared = time < p.fear;
            let want = if answering {
                0.0
            } else if let Some(step) = step.filter(|_| p.along.is_some()) {
                if ahead < 1.0 { step.min(p.pace * ahead) } else { step } // behind somebody else, not into them
            } else if scared || p.hurry {
                200.0 * f64::max(ahead, 0.5)
            } else {
                p.pace * ahead
            };
            let want = want.min(step.unwrap_or(f64::INFINITY)).min((limit - p.s).max(0.0) * 2.0);
            let before = p.speed.unwrap_or(want);
            let speed = before + (want - before) * 0.35;
            p.speed = Some(speed);
            p.s = (p.s + speed * DT).min(limit.max(p.s));
            let (yaw, from) = (p.yaw, [p.x, p.y]);
            p.follow(1.0 - exp(-DT * 5.0));
            if !p.queueing && !answering {
                self.go_round(i, from);
            }
            let p = &mut self.all[i];
            p.act = if answering {
                "talk"
            } else if speed > 120.0 {
                "run"
            } else if speed > 12.0 {
                "walk"
            } else {
                p.solo.filter(|_| p.queueing).unwrap_or("idle")
            };
            if answering {
                p.yaw = p.face;
            } else if speed <= 12.0 {
                p.yaw = yaw;
            }
            if p.s >= p.length && !p.queueing {
                (p.way, p.hurry) = (None, false);
                p.next = 0.0;
                self.all[i].until = self.stay(i);
                self.greet(i);
                self.all[i].solo = Some(*self.pick(&["phone", "text", "wait", "idle", "text"]));
            }
            return;
        }
        let [x, y, z, yaw] = self.slot(i);
        let p = &mut self.all[i];
        if p.sits() {
            // the last step, to the chair
            (p.x, p.y, p.z) = (p.x + (x - p.x) * 0.4, p.y + (y - p.y) * 0.4, z);
            (p.yaw, p.act) = (yaw, "sit");
            if time > p.until && !answering {
                self.leave_unless_last(i);
            }
            return;
        }
        p.x += (x + p.push[0] * 0.5 - p.x) * 0.25;
        p.y += (y + p.push[1] * 0.5 - p.y) * 0.25;
        p.z = z;
        p.yaw = if answering { p.face } else { yaw };
        if answering {
            p.act = "talk";
            return;
        }
        let at = (p.place, p.spot);
        let there = |q: &Person| (q.place, q.spot) == at && !q.walking();
        let here: Vec<usize> = self.settled.iter().copied().filter(|q| there(&self.all[*q])).collect();
        if here.len() < 2 {
            self.all[i].act = self.all[i].solo.unwrap_or("wait");
        } else if here[0] == i && time > self.all[i].next {
            // the first to arrive says whose turn it is
            self.all[i].next = time + (4.0 + (self.chance)() * 5.0) * 1000.0;
            let speaker = here[random::whole(&self.chance, here.len())];
            for q in here {
                self.all[q].act = if q == speaker {
                    ["talk", "talk2", "talk3"][random::whole(&self.chance, 3)]
                } else if (self.chance)() < 0.2 {
                    "laugh"
                } else {
                    "listen"
                };
            }
        }
        if time > self.all[i].until {
            self.leave_unless_last(i);
        }
    }

    // Nobody walks through somebody: the body of whoever walks goes round the others, as far as the way has room. Hardly back: they
    // could stay behind a group while their way goes on. from: where they were before this step.
    pub(crate) fn go_round(&mut self, i: usize, from: [f64; 2]) {
        let p = &self.all[i];
        let (hx, hy) = (cos(p.yaw / DEG), sin(p.yaw / DEG));
        let (mut x, mut y) = (p.x, p.y);
        for (k, q) in self.all.iter().enumerate() {
            let (dx, dy) = (x - q.x, y - q.y);
            let d = hypot(&[dx, dy]);
            if k == i || d >= BODY || (q.z - p.z).abs() > 40.0 {
                continue;
            }
            let room = match q.pace_now() > 12.0 && q.walking() {
                true if q.group == p.group => FRIENDS, // pushed further, they would lose each other
                true => PASSING,
                false => BODY,
            };
            // right behind them, on their right side
            let (ux, uy) = if d > 1.0 { (dx / d, dy / d) } else { (hy, -hx) };
            let out = (room - d).clamp(0.0, 6.0);
            (x, y) = (x + ux * out, y + uy * out);
        }
        let back = (-(hx * (x - p.x) + hy * (y - p.y)) - PUSHED_BACK).max(0.0);
        let (dx, dy) = (x + hx * back - from[0], y + hy * back - from[1]);
        let k = (p.stride() / hypot(&[dx, dy]).max(0.01)).min(1.0);
        self.all[i].move_to(from[0] + dx * k, from[1] + dy * k);
    }

    // Those in the way of somebody who walks: behind whoever goes the same way, aside of the others and when they run. Returns how much of
    // their pace they keep, and the step aside.
    fn mind_the_others(&self, i: usize) -> (f64, f64, f64) {
        let p = &self.all[i];
        let (hx, hy) = (cos(p.yaw / DEG), sin(p.yaw / DEG));
        let (mut slower, mut right) = (1.0f64, 0.0);
        let runs = p.hurry || self.time < p.fear;
        let (first, rank) =
            (|k: usize| self.all[k].along.map_or(k, |a| a.with), |k: usize| self.all[k].along.map_or(0, |a| a.rank));
        for (k, q) in self.all.iter().enumerate() {
            let (dx, dy) = (q.x - p.x, q.y - p.y);
            let ours = first(k) == first(i);
            if k == i || ours && rank(k) > rank(i) || dx.abs() > 90.0 || dy.abs() > 90.0 || (q.z - p.z).abs() > 40.0 {
                continue;
            }
            let (ahead, left) = (hx * dx + hy * dy, hx * dy - hy * dx);
            // side by side with a friend, but not on their heels
            if !(-14.0..90.0).contains(&ahead) || left.abs() > if ours { 16.0 } else { ROOM } {
                continue;
            }
            if ours {
                slower = slower.min(((ahead - 8.0) / 14.0).clamp(SLOWEST, 1.0));
                continue;
            }
            let (qx, qy) = (cos(q.yaw / DEG), sin(q.yaw / DEG));
            let same = !runs && q.pace_now() > 12.0 && q.walking() && hx * qx + hy * qy > 0.5;
            if same {
                // when each is before the other, or side by side, only one of them waits
                let behind = -(qx * dx + qy * dy);
                if ahead < ROOM * 1.4 && (ahead > 2.0 && behind < -2.0 || i > k && (ahead > -2.0 || behind > -2.0)) {
                    let close = ((ahead - 8.0) / ROOM).clamp(0.25, 1.0);
                    slower = slower.min((q.pace_now() / p.pace * close).max(SLOWEST));
                }
            } else if ahead < 2.0 {
                continue;
            } else {
                right += (ROOM - left.abs()) * if left < -6.0 { -1.0 } else { 1.0 };
            }
        }
        (slower, hy * right, -hx * right)
    }

    fn chat(&mut self, players: &[Visitor]) {
        let time = self.time;
        let far = |q: &Visitor, p: &Person| if (q.z - p.z).abs() < 70.0 { hypot(&[q.x - p.x, q.y - p.y]) } else { f64::INFINITY };
        let heard = |p: &Person| players.iter().any(|q| far(q, p) < EARSHOT);
        // Nobody can follow two conversations at once.
        let quiet = |all: &[Person], chats: &[Chat], pair: [usize; 2]| {
            let hears = |q: &Visitor, c: [usize; 2]| c.iter().any(|&i| far(q, &all[i]) < EARSHOT);
            !players.iter().any(|q| hears(q, pair) && chats.iter().any(|c| hears(q, c.pair)))
        };
        let free = |p: &Person| !p.guide && !p.queueing && time >= p.answer && time >= p.fear;
        self.chats.retain(|c| {
            let [p, q] = c.pair.map(|i| &self.all[i]);
            let there = p.posted.is_some() || p.is_with(q);
            (!c.rest.is_empty() || c.due > time) && there && [p, q].into_iter().all(|p| free(p) && heard(p))
        });
        // Those interrupted go on once whoever it was has left, or has nothing more to say to them.
        let alone = |p: &Person| !players.iter().any(|q| (q.z - p.z).abs() < 70.0 && hypot(&[q.x - p.x, q.y - p.y]) < TALK_REACH);
        let done = |p: &Person| time >= p.fear && time - p.spoke > RESUME && (alone(p) || time > p.answer + RESUME);
        for mut c in std::mem::take(&mut self.paused) {
            let [p, q] = c.pair.map(|i| &self.all[i]);
            let there = p.job == Job::Regular || p.is_with(q);
            if !there || time > c.due {
                continue;
            }
            if done(p) && done(q) && heard(p) && heard(q) && quiet(&self.all, &self.chats, c.pair) {
                for i in c.pair {
                    (self.all[i].more, self.all[i].answer) = (&[], 0.0);
                }
                c.due = time;
                self.chats.push(c);
            } else {
                self.paused.push(c);
            }
        }
        // Start at most one exchange per group, from the nearest one. Seated neighbours have no standing spot.
        let nearest = |p: &Person| players.iter().map(|q| far(q, p)).fold(f64::INFINITY, f64::min);
        let mut near: Vec<_> = self.all.iter().map(nearest).enumerate().filter(|&(_, d)| d < EARSHOT).collect();
        near.sort_by(|a, b| a.1.total_cmp(&b.1));
        for (i, _) in near {
            let p = &self.all[i];
            let available = |k: usize| {
                let q = &self.all[k];
                free(q)
                    && time - q.spoke > 14000.0
                    && heard(q)
                    && !self.chats.iter().chain(&self.paused).any(|c| c.pair.contains(&k))
            };
            let partner = p.character.and_then(|c| c.partner.as_deref());
            if (p.job != Job::Student && partner.is_none()) || !available(i) {
                continue;
            }
            let (other, stories) = if let Some(name) = partner {
                (self.all.iter().position(|q| q.name == name), LINES.pairs[p.name].as_slice())
            } else {
                let student = |q: &Person| q.job == Job::Student && p.is_with(q);
                let other = (0..self.all.len()).find(|&j| j != i && student(&self.all[j]) && available(j));
                // those who walk will be elsewhere before the end of it
                let local = place_at(p.x, p.y, p.z).filter(|_| !p.walking()).and_then(|name| LINES.between.get(name));
                let new = local.filter(|all| all.iter().any(|s| !self.lately(&s[0])));
                (other, new.filter(|_| (self.chance)() < 0.7).map_or(self.town.chatter, Vec::as_slice))
            };
            let Some(j) = other.filter(|&j| available(j) && quiet(&self.all, &self.chats, [i, j])) else { continue };
            if partner.is_none() && stories.iter().all(|s| self.just_heard(&s[0])) {
                continue;
            }
            let rest = self.story(stories);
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
            if !self.all[i].sits() {
                self.all[i].act = "talk";
                self.all[j].act = "listen";
                self.all[i].next = chat.due;
                self.all[j].next = chat.due;
            }
            self.say(i, line);
        }
    }

    // They were speaking to one another when something else came up.
    pub(crate) fn interrupt(&mut self, i: usize) {
        if let Some(k) = self.chats.iter().position(|c| c.pair.contains(&i)) {
            let mut chat = self.chats.remove(k);
            chat.due = self.time + FORGOTTEN;
            if !chat.rest.is_empty() {
                self.paused.push(chat);
            }
        }
    }

    /// Whatever they were telling, they do not go on with it.
    pub fn hush(&mut self, i: usize) {
        self.chats.retain(|c| !c.pair.contains(&i));
        self.paused.retain(|c| !c.pair.contains(&i));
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
        self.interrupt(i);
        (self.all[i].more, self.all[i].answer) = (&[], 0.0);
        self.speak(i, if again { &LINES.flee } else { &LINES.bump });
        if !again {
            return;
        }
        if self.all[i].way.is_none() {
            self.leave(i);
        }
        self.all[i].fear = self.time + self.between(5.0, 8.0) * 1000.0;
    }

    /// One of these lines, not one heard lately.
    pub fn speak(&mut self, i: usize, lines: &'static [String]) {
        let k = self.fresh(lines.iter());
        self.say(i, &lines[k]);
    }

    pub(crate) fn story(&self, stories: &'static [Vec<String>]) -> &'static [String] {
        &stories[self.fresh(stories.iter().map(|s| &s[0]))]
    }

    fn just_heard(&self, line: &str) -> bool {
        self.told.get(line).is_some_and(|t| self.time - t < JUST_HEARD)
    }

    fn lately(&self, line: &str) -> bool {
        self.told.get(line).is_some_and(|t| self.time - t < LATELY)
    }

    // Which one of these to say: by chance among those not heard lately, or else among those heard the longest ago.
    fn fresh<'a>(&self, lines: impl Iterator<Item = &'a String>) -> usize {
        let mut all: Vec<(usize, f64, bool)> =
            lines.enumerate().map(|(k, l)| (k, self.told.get(l.as_str()).copied().unwrap_or(f64::MIN), self.lately(l))).collect();
        all.sort_by(|a, b| a.1.total_cmp(&b.1));
        let new = all.iter().filter(|(.., lately)| !lately).count();
        let n = if new > 0 { new } else { all.len().saturating_sub(NOT_AGAIN).max(1) };
        all[random::whole(&self.chance, n)].0
    }

    pub(crate) fn say(&mut self, i: usize, text: &'static str) {
        self.told.insert(text, self.time);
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
        if !p.within(o, TALK_REACH + 20.0) {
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
        self.interrupt(i);
        self.drop_questions(player, i);
        let met = self.met.entry((player, i)).or_insert(Met { last: time, stories: 0 });
        let back = time - met.last > BACK;
        met.last = time;
        let told = met.stories;
        met.stories += usize::from(rest.is_empty());
        let lines = if !rest.is_empty() {
            rest
        } else {
            match job {
                Job::Cook => return self.speak(i, &LINES.cook),
                // theirs follow one another: each player hears them from the first one
                Job::Manager | Job::Regular => {
                    let stories = &LINES.characters[self.all[i].name];
                    &stories[told % stories.len()]
                }
                Job::Teacher => self.story(&LINES.teacher),
                Job::Student => {
                    if let Some(lines) = self.knows(player, i, back) {
                        return self.tells(i, lines);
                    }
                    if !back && !self.tours.get(&player).is_some_and(|t| t.stage != Stage::Over) && self.asks(player, i, place) {
                        return;
                    }
                    let subject = self.subject(place);
                    self.story(subject)
                }
            }
        };
        if !(back && rest.is_empty() && job == Job::Student) {
            return self.tells(i, lines);
        }
        self.all[i].more = lines;
        self.all[i].answer = time + 10000.0;
        match self.recalls(player, i) {
            Some(line) => self.say(i, line),
            None => self.speak(i, &LINES.again),
        }
    }

    /// The first of these lines now, the others when somebody asks to hear them.
    pub(crate) fn tells(&mut self, i: usize, lines: &'static [String]) {
        let p = &mut self.all[i];
        p.more = &lines[1..];
        p.answer = self.time + if p.more.is_empty() { 4200.0 } else { 10000.0 };
        self.say(i, &lines[0]);
    }

    /// Stays there, turned towards whoever speaks to them.
    pub(crate) fn wait_for(&mut self, i: usize, until: f64) {
        (self.all[i].more, self.all[i].answer) = (&[], until);
    }

    // What a student talks about: where they are above all, then the moment, then the rest. In Janet, of nothing but Janet.
    fn subject(&self, place: Option<&'static str>) -> &'static [Vec<String>] {
        let local = place.and_then(|name| LINES.places.get(name));
        if let Some(stories) = local.filter(|_| place == Some("Amphi Janet")) {
            return stories;
        }
        for (stories, luck) in [(local, 0.65), (self.town.hours.and_then(|all| all.get(self.hour.name())), 0.5)] {
            let new = stories.filter(|all| all.iter().any(|s| !self.lately(&s[0])));
            if let Some(stories) = new.filter(|_| (self.chance)() < luck) {
                return stories;
            }
        }
        self.town.student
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
