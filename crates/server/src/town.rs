//! Who lives in a place, and what the hour does to them: how many they are, where they like to be and when, where they gather,
//! what they say and who shows a newcomer around. It all comes from places/<place>/people.json and the files it names, which
//! places/README.md describes; the ways between its places come from maps/<map>.paths.json. people.rs draws lots with it.
//! A day starts with its first hour; every room has its own, from the moment it opens.
use crate::people::{Job, students};
use crate::questions::Book;
use crate::scenes::{self, Scenes};
use crate::ways::{Paths, Queue, length};
use serde::de::{DeserializeOwned, Error, MapAccess, SeqAccess, Visitor};
use serde::{Deserialize, Deserializer};
use serde_json::{Map, Value, json};
use sim::site::{SITE, data, list, text};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fmt;
use std::sync::LazyLock;

/// A story, told by one person one press at a time, or by two in turn.
pub type Story = Vec<String>;

/// What is said there. Every list may come in several files: see `merge`.
#[derive(Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Lines {
    pub student: Vec<Story>,
    pub teacher: Vec<Story>,
    pub cook: Vec<String>,
    /// what a student says about the place they are in
    pub places: HashMap<String, Vec<Story>>,
    /// what a student says about the moment, by name of the hour
    pub hours: HashMap<String, Vec<Story>>,
    /// to a player who asks for more at once
    pub again: Vec<String>,
    /// what somebody one can come back to tells, one story at each visit, unless they have a conversation of their own (scenes.rs)
    pub characters: HashMap<String, Vec<Story>>,
    /// what students say to one another, anywhere
    pub chatter: Vec<Story>,
    /// and in one place only
    pub between: HashMap<String, Vec<Story>>,
    pub bump: Vec<String>,
    pub flee: Vec<String>,
    pub guide: GuideLines,
}

impl Lines {
    // Words under a name that nobody and no place has would never be said, and nobody would know.
    fn check(&self, file: &str, places: &[&str], day: &[Hour], characters: &[Character]) {
        let none = |names: &HashMap<String, Vec<Story>>, what: &str, has: &dyn Fn(&str) -> bool| {
            let wrong = names.keys().find(|name| !has(name));
            assert!(wrong.is_none(), "{file}: no {what} is called « {} »", wrong.unwrap());
        };
        none(&self.places, "place of place.js", &|name| is_known(name, places));
        none(&self.between, "place of place.js", &|name| is_known(name, places));
        none(&self.hours, "hour of the day", &|name| day.iter().any(|h| h.name == name));
        none(&self.characters, "character", &|name| characters.iter().any(|c| c.name == name));
    }
}

/// What the one who shows a newcomer around says (guide.rs).
#[derive(Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct GuideLines {
    pub meet: Vec<String>,
    pub go: Vec<String>,
    /// to somebody else who speaks to them
    pub busy: Vec<String>,
    /// of what they walk past, in the order of `Guide::remarks`
    pub remarks: Vec<Vec<String>>,
    pub door: Vec<String>,
    pub thanks: Vec<String>,
    pub push: Vec<String>,
    pub run: Vec<String>,
    pub wait: Vec<String>,
    pub there: Vec<String>,
    pub lost: Vec<String>,
}

/// Somebody one can come back to, always at the same place.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Character {
    pub name: String,
    pub role: String,
    pub model: String,
    /// where it has paths
    pub place: Option<String>,
    pub at: [f64; 4], // x, y, feet, yaw
    pub item: Option<String>,
    pub costume: Option<String>,
    /// keeps an office
    #[serde(default)]
    pub manager: bool,
}

#[derive(Debug, PartialEq)]
pub struct Hour {
    /// as in the lines. Several may have the same one
    pub name: String,
    /// in milliseconds
    pub lasts: f64,
    /// where there is a lecture
    pub class: Vec<usize>,
    /// one goes home, however far it is, and stays there
    pub home: bool,
    /// its place in the day
    pub rank: usize,
}

/// Where there must be so many of them before anybody goes elsewhere.
pub struct Gathering {
    pub places: Vec<usize>,
    pub least: usize,
    /// that many wait for somebody else to come before they leave
    pub last: usize,
    /// by name of the hour, from and until how long after its beginning (ms)
    when: HashMap<String, [f64; 2]>,
}

/// What one does in a place.
#[derive(Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Habit {
    /// one waits for their turn first, along the queue of the paths
    pub queue: bool,
    /// how often one sits when there is a chair: with 1, nobody comes when there is none left
    sits: Option<f64>,
    teachers_sit: Option<f64>,
    /// how many of the spots are for those who sit on the ground, where there is room
    ground: f64,
    /// one stays until the bell when there is a class at that hour
    pub lesson: bool,
    /// for how long, in seconds
    pub stays: Option<[f64; 2]>,
    /// whoever comes at the hour when one goes home, or at the one before, stays until so many seconds after its end
    pub night: Option<[f64; 2]>,
    /// there they speak of nothing else
    only: bool,
}

impl Habit {
    pub fn sits(&self, job: Job) -> f64 {
        self.teachers_sit.filter(|_| job == Job::Teacher).or(self.sits).unwrap_or(0.5)
    }
}

/// Seats of the map taken by students who never leave.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Seated {
    #[serde(rename = "box")]
    within: [f64; 4],
    pub students: usize,
}
impl Seated {
    pub fn holds(&self, x: f64, y: f64) -> bool {
        let [x0, y0, x1, y1] = self.within;
        x > x0 && x < x1 && y > y0 && y < y1
    }
}

/// The way on which a newcomer is shown around: guide.rs.
pub struct Guide {
    /// where the guide comes from: the first one where nobody sees them appear
    pub from: Vec<usize>,
    pub meet: usize,
    /// not always the shortest way: the one that shows the place
    pub by: usize,
    pub to: usize,
    /// where they say something of what they walk past
    pub remarks: Vec<[f64; 2]>,
}

pub struct Town {
    pub paths: Paths,
    pub lines: Lines,
    pub characters: Vec<Character>,
    /// how many they are, without the characters, and how many of those are cooks
    pub people: usize,
    pub cooks: usize,
    /// how many students there are besides, in each of the groups that have tastes of their own
    pub groups: Vec<usize>,
    /// of each student, one after the other: body, and name with their year
    pub students: Vec<(&'static str, String)>,
    /// what the teachers teach: nobody does when it is empty
    pub teachers: Vec<String>,
    /// what students ask, and say of what one has done: see questions.rs
    pub book: Book,
    /// the conversations face to face, by the name of the character: see scenes.rs
    pub scenes: Scenes,
    pub day: Vec<Hour>,
    /// where visitors arrive: never empty, whatever the hour
    pub arrival: Option<Gathering>,
    /// at some hours only
    gatherings: Vec<Gathering>,
    /// of each place of the paths
    pub habits: Vec<Habit>,
    pub seated: Vec<Seated>,
    pub guide: Option<Guide>,
    /// how much they like each place at each hour: the students, the teachers, the cooks, then each group; hour; place
    tastes: Vec<Vec<Vec<f64>>>,
    /// where one speaks of nothing else
    only: Vec<String>,
    /// how long the way is from each place to each other one
    pub apart: Vec<Vec<f64>>,
    /// the way of the queue, from the middle of its place to the cash desk
    pub queue_long: f64,
}

// ---- the files

/// places/<place>/people.json
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Folk {
    people: usize,
    #[serde(default)]
    cooks: usize,
    years: Vec<Year>,
    #[serde(default)]
    teachers: Vec<String>,
    lines: Vec<String>,
    characters: Option<String>,
    questions: Option<String>,
    scenes: Option<String>,
    /// where people stop besides the places of place.js, and that the visitor knows by no name
    #[serde(default)]
    spots: Vec<(String, f64, f64, f64, f64, f64, f64)>,
    day: Vec<FolkHour>,
    tastes: Tastes,
    #[serde(default)]
    groups: Vec<Group>,
    arrival: Option<FolkGathering>,
    #[serde(default)]
    gatherings: Vec<FolkGathering>,
    #[serde(default)]
    habits: BTreeMap<String, Map<String, Value>>,
    #[serde(default)]
    seated: Vec<Seated>,
    guide: Option<FolkGuide>,
}

/// What follows the first name of a student.
#[derive(Clone, Deserialize)]
#[serde(untagged)]
pub enum Year {
    All(String),
    /// of a man, of a woman
    Each([String; 2]),
}
impl Year {
    pub fn of(&self, woman: bool) -> &str {
        match self {
            Self::All(year) => year,
            Self::Each(both) => &both[usize::from(woman)],
        }
    }
    pub fn is(&self, year: &str) -> bool {
        [false, true].iter().any(|woman| self.of(*woman) == year)
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FolkHour {
    name: String,
    minutes: f64,
    #[serde(default)]
    class: Vec<String>,
    #[serde(default)]
    home: bool,
}

/// By name of place: `X*` is for all those that begin with X.
type Table = BTreeMap<String, f64>;
/// By name of the hour, to which `always` is added. In them, `class` is for the places where there is a lecture.
type Hours = BTreeMap<String, Table>;
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Tastes {
    student: Hours,
    #[serde(default)]
    teacher: Hours,
    #[serde(default)]
    cook: Hours,
}

/// Students who do not spend their day as the others do.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Group {
    students: usize,
    tastes: Hours,
}
impl Folk {
    fn tastes(&self) -> impl Iterator<Item = &Hours> {
        let Tastes { student, teacher, cook } = &self.tastes;
        [student, teacher, cook].into_iter().chain(self.groups.iter().map(|g| &g.tastes))
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FolkGathering {
    places: Vec<String>,
    least: usize,
    #[serde(default)]
    last: usize,
    /// in seconds
    #[serde(default)]
    when: HashMap<String, [f64; 2]>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FolkGuide {
    from: Vec<String>,
    meet: String,
    by: String,
    to: String,
    #[serde(default)]
    remarks: Vec<[f64; 2]>,
}

/// What a file holds, by its name as people.json writes it: `gif/lines.json`.
pub type Files<'a> = &'a dyn Fn(&str) -> Option<&'static str>;

fn parsed<T: DeserializeOwned>(files: Files, file: &str) -> T {
    let text = files(file).unwrap_or_else(|| panic!("{file}: no such file"));
    let Once = serde_json::from_str(text).unwrap_or_else(|e| panic!("{file}: {e}"));
    serde_json::from_str(text).unwrap_or_else(|e| panic!("{file}: {e}"))
}

/// A file where nothing is written twice under the same name: the first one would be lost, and nobody would know.
struct Once;
impl<'de> Deserialize<'de> for Once {
    fn deserialize<D: Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        from.deserialize_any(Self)
    }
}
impl<'de> Visitor<'de> for Once {
    type Value = Self;
    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("JSON")
    }
    fn visit_bool<E>(self, _: bool) -> Result<Self, E> {
        Ok(self)
    }
    fn visit_i64<E>(self, _: i64) -> Result<Self, E> {
        Ok(self)
    }
    fn visit_u64<E>(self, _: u64) -> Result<Self, E> {
        Ok(self)
    }
    fn visit_f64<E>(self, _: f64) -> Result<Self, E> {
        Ok(self)
    }
    fn visit_str<E>(self, _: &str) -> Result<Self, E> {
        Ok(self)
    }
    fn visit_unit<E>(self) -> Result<Self, E> {
        Ok(self)
    }
    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self, A::Error> {
        while seq.next_element::<Self>()?.is_some() {}
        Ok(self)
    }
    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self, A::Error> {
        let mut seen = BTreeSet::new();
        while let Some(key) = map.next_key::<String>()? {
            if seen.contains(&key) {
                return Err(A::Error::custom(format!("« {key} » is there twice")));
            }
            seen.insert(key);
            map.next_value::<Self>()?;
        }
        Ok(self)
    }
}

// Where there is a story without a line, or a line without a word: it would be drawn like the others.
fn hollow(lines: &Value, at: &str) -> Option<String> {
    match lines {
        Value::String(line) => line.trim().is_empty().then(|| at.to_owned()),
        Value::Array(all) if all.is_empty() => Some(at.to_owned()),
        Value::Array(all) => all.iter().zip(1..).find_map(|(one, k)| hollow(one, &format!("{at}, {k}"))),
        Value::Object(all) => all.iter().find_map(|(key, one)| hollow(one, &format!("{at}, {key}"))),
        _ => None,
    }
}

// A whole list may be empty, as long as nobody needs it: see Town::check.
fn all_said(file: &str, lines: &Value) {
    let lists = lines.as_object().into_iter().flatten().filter(|(_, all)| **all != json!([]));
    let empty = lists.into_iter().find_map(|(key, all)| hollow(all, key));
    assert!(empty.is_none(), "{file}: nothing is said in « {} »", empty.unwrap());
}

// The lists one after the other, and key by key.
fn merge(all: &mut Value, more: Value) {
    match (all, more) {
        (Value::Object(all), Value::Object(more)) => {
            for (key, value) in more {
                match all.get_mut(&key) {
                    Some(before) => merge(before, value),
                    None => _ = all.insert(key, value),
                }
            }
        }
        (Value::Array(all), Value::Array(more)) => all.extend(more),
        (all, more) => *all = more,
    }
}

// What a table says of a place, the closest to its name last: `*`, then `Amphi*`, then its own name.
fn about<'a, V>(table: &'a BTreeMap<String, V>, place: &str) -> Vec<&'a V> {
    let fits = |key: &str| key.strip_suffix('*').map_or(key == place, |start| place.starts_with(start));
    let mut all: Vec<_> = table.iter().filter(|(key, _)| fits(key)).collect();
    all.sort_by_key(|(key, _)| (!key.ends_with('*'), key.len()));
    all.into_iter().map(|(_, value)| value).collect()
}

// The name of a place, or `Amphi*` for all those that begin with it.
fn is_known(name: &str, places: &[&str]) -> bool {
    name.strip_suffix('*').map_or(places.contains(&name), |start| places.iter().any(|p| p.starts_with(start)))
}

/// What is said in a place: in its own name, or else in that of all those that begin like it.
pub fn said_in<'a>(lines: &'a HashMap<String, Vec<Story>>, place: &str) -> Option<&'a Vec<Story>> {
    let fits = |key: &&String| key.strip_suffix('*').is_some_and(|start| place.starts_with(start));
    lines.get(place).or_else(|| lines.get(lines.keys().filter(fits).max_by_key(|key| key.len())?))
}

const MINUTE: f64 = 60_000.0;
/// The first of the tastes that are those of a group: see Town::taste.
pub const GROUPS: usize = 3;

impl Town {
    /// Where nobody lives.
    fn empty() -> Self {
        Self {
            paths: Paths::default(),
            lines: Lines::default(),
            characters: vec![],
            people: 0,
            cooks: 0,
            students: vec![],
            teachers: vec![],
            book: Book::default(),
            scenes: Scenes::default(),
            day: vec![Hour { name: "day".into(), lasts: 60.0 * MINUTE, class: vec![], home: false, rank: 0 }],
            arrival: None,
            gatherings: vec![],
            habits: vec![],
            seated: vec![],
            guide: None,
            tastes: vec![],
            groups: vec![],
            only: vec![],
            apart: vec![],
            queue_long: 0.0,
        }
    }

    /// place: as places/<place>/place.js describes it. Stops at the first thing that is wrong in its files, and says what.
    pub fn read(place: &'static Value, files: Files) -> Self {
        let id = text(&place["id"]);
        let file = format!("{id}/people.json");
        if files(&file).is_none() {
            return Self::empty();
        }
        let map = list(place, "maps").find(|m| m["stroll"] == true).map_or(id, |m| text(&m["file"]));
        let (folk, mut paths): (Folk, Paths) = (parsed(files, &file), parsed(files, &format!("maps/{map}.paths.json")));
        let shown: Vec<&str> = list(place, "places").map(|p| text(&p[0])).collect();
        let twice = folk.spots.iter().zip(1..).find(|(s, k)| shown.contains(&&*s.0) || folk.spots[*k..].iter().any(|o| o.0 == s.0));
        assert!(twice.is_none(), "{file}: there are two places called « {} »", twice.unwrap().0.0);
        let named: Vec<&str> = shown.into_iter().chain(folk.spots.iter().map(|s| &*s.0)).collect();
        folk.check(&file, &named);
        let characters: Vec<Character> = folk.characters.as_deref().map_or(vec![], |name| parsed(files, name));
        let who = folk.characters.as_deref().unwrap_or(&file);
        for c in &characters {
            let wrong = c.place.as_ref().filter(|at| !named.contains(&at.as_str()));
            assert!(wrong.is_none(), "{who}: {} is where no place is called « {} »", c.name, wrong.unwrap());
        }

        let habit = |name: &str| -> Habit {
            let whole: Map<String, Value> =
                about(&folk.habits, name).into_iter().flatten().map(|(k, v)| (k.clone(), v.clone())).collect();
            let habit: Habit = serde_json::from_value(whole.into()).unwrap_or_else(|e| panic!("{file}, habits of « {name} »: {e}"));
            let often = [habit.sits, habit.teachers_sit, Some(habit.ground)];
            assert!(
                often.iter().flatten().all(|sits| (0.0..=1.0).contains(sits)),
                "{file}, habits of « {name} »: one sits from 0 to 1"
            );
            // of a night, it is from the end of the hour
            let long = habit.stays.iter().all(|[a, b]| 0.0 <= *a && a <= b) && habit.night.iter().all(|[a, b]| a <= b);
            assert!(long, "{file}, habits of « {name} »: one stays from so many seconds to more");
            habit
        };
        let habits: Vec<Habit> = paths.places.iter().map(|p| habit(&p.name)).collect();
        paths.places.iter_mut().zip(&habits).for_each(|(p, habit)| p.sit_down(habit.ground));

        let index = |name: &String| {
            let found = paths.places.iter().position(|p| p.name == *name);
            found.unwrap_or_else(|| panic!("{file}: no way leads to « {name} » yet: node tools/map/paths.mjs"))
        };
        // in the order of the paths
        let indices = |names: &[String]| {
            let mut all: Vec<usize> = names.iter().map(index).collect();
            all.sort_unstable();
            all
        };
        let hour = |(rank, h): (usize, &FolkHour)| Hour {
            name: h.name.clone(),
            lasts: h.minutes * MINUTE,
            class: indices(&h.class),
            home: h.home,
            rank,
        };
        let day: Vec<Hour> = folk.day.iter().enumerate().map(hour).collect();
        let taste = |hours: &Hours, hour: &Hour, i: usize| {
            let like = |table: &str, name: &str| hours.get(table).and_then(|t| about(t, name).last().map(|v| **v)).unwrap_or(0.0);
            let name = &paths.places[i].name;
            like("always", name) + like(&hour.name, if hour.class.contains(&i) { "class" } else { name })
        };
        let all = 0..paths.places.len();
        let tastes = folk
            .tastes()
            .map(|hours| day.iter().map(|hour| all.clone().map(|i| taste(hours, hour, i)).collect()).collect())
            .collect();
        let gathering = |g: &FolkGathering| Gathering {
            places: indices(&g.places),
            least: g.least,
            last: g.last,
            when: g.when.iter().map(|(hour, span)| (hour.clone(), span.map(|s| s * 1000.0))).collect(),
        };
        let guide = folk.guide.as_ref().map(|g| Guide {
            from: g.from.iter().map(index).collect(),
            meet: index(&g.meet),
            by: index(&g.by),
            to: index(&g.to),
            remarks: g.remarks.clone(),
        });
        let mut lines = Value::Object(Map::new());
        for name in &folk.lines {
            parsed::<Lines>(files, name).check(name, &named, &day, &characters);
            let more: Value = parsed(files, name);
            all_said(name, &more);
            merge(&mut lines, more);
        }
        let lines: Lines = serde_json::from_value(lines).expect("each of them was read");
        characters.iter().filter_map(|c| c.place.as_ref()).for_each(|name| _ = index(name));
        for hours in folk.tastes() {
            hours
                .values()
                .flat_map(BTreeMap::keys)
                .filter(|name| *name != "class" && !name.ends_with('*'))
                .for_each(|name| _ = index(name));
        }
        let talks = folk.scenes.as_deref().map_or_else(Scenes::default, |name| {
            let all = parsed(files, name);
            scenes::check(&all, name, &characters.iter().map(|c| c.name.as_str()).collect::<Vec<_>>());
            all
        });
        let Queue { line, arrive, .. } = &paths.queue;
        let queue: Vec<_> = arrive.iter().chain(line.iter().rev()).copied().collect();
        let town = Self {
            lines,
            characters,
            people: folk.people,
            cooks: folk.cooks,
            students: students(folk.people + folk.groups.iter().map(|g| g.students).sum::<usize>(), &folk.years),
            groups: folk.groups.iter().map(|g| g.students).collect(),
            arrival: folk.arrival.as_ref().map(gathering),
            gatherings: folk.gatherings.iter().map(gathering).collect(),
            habits,
            guide,
            tastes,
            only: named.iter().filter(|name| habit(name).only).map(|name| (*name).to_owned()).collect(),
            apart: all.clone().map(|a| all.clone().map(|b| length(&paths.route(a, b))).collect()).collect(),
            queue_long: length(&queue),
            day,
            paths,
            teachers: folk.teachers,
            book: folk.questions.as_deref().map_or_else(Book::default, |name| parsed(files, name)),
            seated: folk.seated,
            scenes: talks,
        };
        town.check(&file);
        if let Some(name) = &folk.questions {
            all_said(name, &parsed(files, name));
            town.book.check(name, &named, &folk.years);
        }
        town
    }

    // Nobody is there without something to say: better no server than one that stops at the first word.
    fn check(&self, file: &str) {
        let l = &self.lines;
        let said = |who: &str, n: usize| assert!(n > 0, "{file}: none of its lines are for « {who} »");
        if self.people > 0 {
            let all = [("student", l.student.len()), ("chatter", l.chatter.len()), ("again", l.again.len())];
            let all = all.into_iter().chain([("bump", l.bump.len()), ("flee", l.flee.len())]);
            all.for_each(|(who, n)| said(who, n));
        }
        if !self.teachers.is_empty() {
            said("teacher", l.teacher.len());
        }
        if self.cooks > 0 {
            said("cook", l.cook.len());
        }
        for c in &self.characters {
            if !self.scenes.people.contains_key(&c.name) {
                said(&c.name, l.characters.get(&c.name).map_or(0, Vec::len));
            }
        }
        if let Some(Guide { remarks, .. }) = &self.guide {
            let g = &l.guide;
            let all = [&g.meet, &g.go, &g.busy, &g.door, &g.thanks, &g.push, &g.run, &g.wait, &g.there, &g.lost];
            assert!(all.iter().all(|lines| !lines.is_empty()), "{file}: the guide has nothing to say at some stage");
            assert!(g.remarks.len() == remarks.len(), "{file}: as many remarks of the guide as places for them");
        }
    }

    /// What time it is in a room, from the milliseconds since it opened: the hour, and when it ends.
    pub fn hour(&self, time: f64) -> (&Hour, f64) {
        let whole: f64 = self.day.iter().map(|h| h.lasts).sum();
        let mut end = (time / whole).floor() * whole;
        for hour in &self.day {
            end += hour.lasts;
            if time < end {
                return (hour, end);
            }
        }
        (&self.day[0], end + self.day[0].lasts)
    }

    pub fn after(&self, hour: &Hour) -> &Hour {
        &self.day[(hour.rank + 1) % self.day.len()]
    }

    /// How much they like to be there at that hour. Nobody goes where it is 0.
    /// likes: 0 for the students, 1 for the teachers, 2 for the cooks, then GROUPS and after for those who have their own.
    pub fn taste(&self, likes: usize, place: usize, hour: &Hour) -> f64 {
        self.tastes[likes][hour.rank][place]
    }

    /// Where there must be so many, that long after the beginning of an hour (ms).
    pub fn gathered<'a>(&'a self, hour: &'a Hour, since: f64) -> impl Iterator<Item = &'a Gathering> {
        let now = move |[from, until]: &[f64; 2]| since >= *from && since < *until;
        self.gatherings.iter().filter(move |g| g.when.get(&hour.name).is_some_and(now))
    }

    /// Whether there they speak of nothing else.
    pub fn speaks_only_of(&self, place: &str) -> bool {
        self.only.iter().any(|name| name == place)
    }
}

impl Folk {
    // A name written wrong would be a place where nobody ever goes, and nobody would know.
    fn check(&self, file: &str, places: &[&str]) {
        assert!(!self.day.is_empty() && self.day.iter().all(|h| h.minutes > 0.0), "{file}: a day has hours, and they last");
        let hours: Vec<&str> = self.day.iter().map(|h| h.name.as_str()).collect();
        let known = |name: &str| assert!(is_known(name, places), "{file}: no place of place.js is called « {name} »");
        let one = |name: &str| assert!(places.contains(&name), "{file}: no place of place.js is called « {name} »");
        let an_hour = |name: &str| assert!(hours.contains(&name), "{file}: no hour of the day is called « {name} »");
        for jobs in self.tastes() {
            for (hour, table) in jobs {
                if hour != "always" {
                    an_hour(hour);
                }
                table.keys().filter(|name| *name != "class").for_each(|name| known(name));
                let less = table.iter().find(|(_, taste)| **taste < 0.0);
                assert!(less.is_none(), "{file}: one cannot like « {} » less than 0", less.unwrap().0);
            }
        }
        self.habits.keys().for_each(|name| known(name));
        for g in self.gatherings.iter().chain(&self.arrival) {
            g.places.iter().for_each(|name| one(name));
            g.when.keys().for_each(|hour| an_hour(hour));
            assert!(!g.places.is_empty(), "{file}: a gathering is in some place");
            let (at, least, last, people) = (&g.places[0], g.least, g.last, self.people);
            assert!(last <= least, "{file}: {last} are still in « {at} » at the end, and {least} at the beginning");
            assert!(least <= people, "{file}: {least} people gather in « {at} », and there are {people} in all");
        }
        for g in &self.gatherings {
            assert!(!g.when.is_empty(), "{file}: when do they gather in « {} »?", g.places[0]);
            let lasts = |name: &str| self.day.iter().filter(|h| h.name == name).map(|h| h.minutes * 60.0).fold(0.0, f64::max);
            let never = g.when.iter().find(|(hour, [from, until])| !(0.0 <= *from && from < until && *from < lasts(hour)));
            assert!(never.is_none(), "{file}: « {} » has no such moment for those of « {} »", never.unwrap().0, g.places[0]);
        }
        assert!(self.arrival.iter().all(|g| g.when.is_empty()), "{file}: one arrives at every hour, without « when »");
        self.day.iter().flat_map(|h| &h.class).for_each(|name| one(name));
        if let Some(g) = &self.guide {
            g.from.iter().chain([&g.meet, &g.by, &g.to]).for_each(|name| one(name));
            assert!(!g.from.is_empty(), "{file}: the guide comes from some place");
        }
        assert!(self.people == 0 || !self.years.is_empty(), "{file}: no « years », which follow the first names");
        let seated: usize = self.seated.iter().map(|s| s.students).sum();
        assert!(seated + self.cooks <= self.people, "{file}: the people count those who are seated and the cooks");
    }
}

static TOWNS: LazyLock<Vec<(&str, Town)>> = LazyLock::new(|| SITE.iter().map(|p| (text(&p["id"]), Town::read(p, &data))).collect());
static NOWHERE: LazyLock<Town> = LazyLock::new(Town::empty);

/// Reads the files of every place now, rather than when its first visitor comes: main.rs begins with that.
pub fn read_all() {
    LazyLock::force(&TOWNS);
}

/// The people of a place, by its name in places/: nobody where it has no people.json.
pub fn town(place: &str) -> &'static Town {
    TOWNS.iter().find(|(id, _)| *id == place).map_or(&*NOWHERE, |(_, town)| town)
}
