//! The first minute of a newcomer: one of the students comes to meet them, a ball under the arm, and takes them to the
//! football in the gym. On the way they walk, talk, open a door and sprint, because somebody needs them to and not because a
//! page says so. The student is one of the people of the campus (people.rs) and goes back to their own life afterwards. What
//! to press is shown by the browser (client/guide.js), told here of each stage.
use crate::people::{LINES, PATHS, People, Point, SEEN, direction, route};
use crate::ways::{ASIDE, at_once, beside_a_way, corners, nearest, round_to, straight, towards};
use sim::collision::World;
use sim::math::{V3, hypot};
use sim::player::Body;

/// How many are shown around at the same time. The others find their way alone.
const MOST: usize = 6;
/// Where they come from: the first one where nobody sees them appear.
const FROM: [&str; 4] = ["Entrée sud", "Amphi Blondel", "Amphi Ferrié", "Cafétéria"];
const UNSEEN: f64 = 600.0;
const MEET: &str = "Parvis";
const TO: &str = "Gymnase";
/// Not the shortest way, by the restaurant: the one that shows the school.
const BY: &str = "Grand hall";
const NEAR: f64 = 92.0; // close enough to be answered: TALK_REACH in the browser
const LET_GO: f64 = 900.0; // so far from the way that they went elsewhere
const RAN_PAST: f64 = 2000.0; // the same, or from the guide, for somebody who has not answered yet
const REACH: f64 = 60.0; // over a table or a railing, one is close enough
const A_BEND: f64 = 20.0; // how much longer than straight ahead a way may be
const SIDE_BY_SIDE: f64 = 130.0; // two doors of the same wall that lead to the same place
const AT_THE_DOOR: f64 = 700.0; // whoever is that near may have opened it just now, or get there before it has shut
const AHEAD: f64 = 25.0; // they stop that much before a corner hides them
const PATIENCE: f64 = 2500.0; // ms, for somebody they are about to lose sight of
const LOST: f64 = 4500.0; // ms out of sight, after which the way to them shows on the floor: they first go on, for whoever had only stopped
const STEPS_APART: f64 = 40.0;
const MOST_STEPS: usize = 80;
const BEFORE_DOOR: f64 = 118.0; // further than the people reach for a door
const HANDS_FULL: f64 = 14000.0; // ms in front of the door, after which they push it with a shoulder
const WAIT_FOR_OTHERS: f64 = 40000.0; // the same, when it would be opened in front of another newcomer who has just come
/// Where each of them stands when several wait at the same door: how far behind the first one, how far aside. And on which side
/// of the way they walk.
const PLACES: [[f64; 2]; MOST] = [[0.0, 0.0], [50.0, 26.0], [50.0, -26.0], [100.0, 0.0], [150.0, 26.0], [150.0, -26.0]];
const ONE_BODY: f64 = 44.0; // as near as they walk behind one another

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stage {
    /// runs out of the school towards the newcomer
    Come,
    /// waits for a word from them
    Meet,
    Lead,
    /// in front of a shut door, hands full
    Door,
    /// the long halls, late
    Run,
    /// at the pitch
    There,
    /// arrived, or let go. Kept while the visitor is there: nobody comes twice
    Over,
}

impl Stage {
    pub fn name(self) -> &'static str {
        match self {
            Self::Come => "come",
            Self::Meet => "meet",
            Self::Lead => "lead",
            Self::Door => "door",
            Self::Run => "run",
            Self::There => "there",
            Self::Over => "over",
        }
    }
}

pub struct Tour {
    pub person: usize,
    /// which of PLACES is theirs
    pub rank: usize,
    pub stage: Stage,
    since: f64,
    /// they answered
    pub talked: bool,
    /// where the newcomer was when a way to them was last looked for, when that was, and whether there was one
    sought: V3,
    pub looked: f64,
    found: bool,
    /// the door they will have to open: which one, and where to wait in front of it, from the end of the way until they
    /// set out, then from its start
    door: Option<(usize, f64)>,
    /// the same door, and those beside it, which will do as well: which one, its middle on the ground
    doorways: Vec<(usize, Point)>,
    /// the newcomer opened one of them, and nobody else
    opened_it: bool,
    /// where on the way the pitch is
    end: f64,
    /// since when a corner is between them
    hidden: Option<f64>,
    /// the way to the guide shows on the floor
    shown: bool,
    /// when the newcomer last had them in sight, though not the corner ahead of them
    seen: f64,
    /// where the newcomer walked, from the last place beside one of the ways: how to go back there
    steps: Vec<Point>,
    /// since when one waits for them, and when one last called
    waiting: Option<f64>,
    called: f64,
    remarks: [bool; 2],
}

impl Tour {
    /// The newcomer comes back after a cut: what was shown last may never have arrived.
    pub fn show_again(&mut self) {
        self.shown = false;
    }
    fn remember(&mut self, world: &World, o: V3) {
        let at = [o[0], o[1], o[2] - 36.0, ASIDE];
        let far = |q: &Point| hypot(&[q[0] - at[0], q[1] - at[1], q[2] - at[2]]);
        let walked = self.steps.last().map_or(f64::INFINITY, far);
        if walked < STEPS_APART {
            return;
        }
        if walked > 4.0 * STEPS_APART || self.steps.len() >= MOST_STEPS || beside_a_way(world, &at) {
            self.steps.clear();
        } else if let Some(k) = self.steps.iter().position(|q| far(q) < STEPS_APART) {
            self.steps.truncate(k + 1); // they are on their way back already
        }
        self.steps.push(at);
    }
    fn opened(&self, open: impl Fn(usize) -> bool) -> Option<Point> {
        self.doorways.iter().find(|(d, _)| open(*d)).map(|(_, at)| *at)
    }
}

/// Where they say something of the place: the cafeteria, and the main hall, in front of the sculpture.
const REMARKS: [[f64; 2]; 2] = [[520.0, -1264.0], [1056.0, 2850.0]];

fn way() -> Vec<Point> {
    let mut way = route(place(MEET), place(BY));
    way.extend(route(place(BY), place(TO)));
    way
}

fn place(name: &str) -> usize {
    PATHS.places.iter().position(|p| p.name == name).unwrap_or(0)
}

// This door first, then those beside it. With their middle, on the ground.
fn beside(doors: &[Body], d: usize) -> Vec<(usize, Point)> {
    let at = |d: usize| (d, [doors[d].o[0], doors[d].o[1], doors[d].o[2] - doors[d].ext[2], 0.0]);
    let apart = |e: usize| hypot(&std::array::from_fn::<_, 3, _>(|k| doors[e].o[k] - doors[d].o[k]));
    [d].into_iter().chain((0..doors.len()).filter(|e| *e != d && apart(*e) < SIDE_BY_SIDE)).map(at).collect()
}

impl People {
    /// Somebody new stands at `o`, and would like to be shown around. doors: what each takes when it is shut.
    pub fn meet(&mut self, player: u32, o: V3, others: &[V3], doors: &[Body]) -> Option<usize> {
        let shown = self.tours.values().filter(|t| t.stage != Stage::Over).count();
        let watched = |x: f64, y: f64| others.iter().any(|q| hypot(&[q[0] - x, q[1] - y]) < UNSEEN);
        let hidden = |name: &&str| route(place(name), place(MEET)).first().is_some_and(|q| !watched(q[0], q[1]));
        let way = route(place(FROM.into_iter().find(hidden).unwrap_or(FROM[0])), place(MEET));
        let out = way.last()?;
        if self.tours.contains_key(&player) || shown >= MOST || hypot(&[out[0] - o[0], out[1] - o[1]]) > 1000.0 {
            return None;
        }
        // the one whom the fewest can see, since they will be somewhere else at once
        let alone = |x: f64, y: f64| others.iter().chain([&o]).map(|q| hypot(&[q[0] - x, q[1] - y])).fold(SEEN, f64::min);
        let free = self.all.iter().enumerate().filter(|(_, p)| p.is_free());
        let (i, _) = free.map(|(i, p)| (i, alone(p.x, p.y))).reduce(|a, b| if b.1 > a.1 { b } else { a })?;
        self.unsettle(i);
        self.send(i, way);
        self.hush(i);
        let taken = |rank: &usize| self.tours.values().any(|t| t.stage != Stage::Over && t.rank == *rank);
        let rank = (0..MOST).find(|rank| !taken(rank)).unwrap_or(0);
        let p = &mut self.all[i];
        (p.guide, p.ball, p.beside) = (true, true, PLACES[rank][1]);
        p.s = 0.0;
        p.follow(1.0);
        let door = self.door_ahead(doors);
        let tour = Tour {
            person: i,
            rank,
            stage: Stage::Come,
            since: self.time,
            talked: false,
            sought: [0.0; 3],
            looked: f64::NEG_INFINITY,
            found: false,
            door,
            doorways: door.map_or(vec![], |(d, _)| beside(doors, d)),
            opened_it: false,
            end: 0.0,
            hidden: None,
            shown: false,
            seen: f64::NEG_INFINITY,
            steps: vec![],
            waiting: None,
            called: 0.0,
            remarks: [false; 2],
        };
        self.tours.insert(player, tour);
        Some(self.all[i].id)
    }

    // The first door between the forecourt and the gym, and how far from the end of the way one stops in front of it.
    fn door_ahead(&self, doors: &[Body]) -> Option<(usize, f64)> {
        let way = way();
        let mut left: f64 = way.windows(2).map(|w| hypot(&[w[1][0] - w[0][0], w[1][1] - w[0][1]])).sum();
        for w in way.windows(2) {
            let l = hypot(&[w[1][0] - w[0][0], w[1][1] - w[0][1]]);
            let mut s = 0.0;
            while s < l {
                let at = |k: usize| w[0][k] + (w[1][k] - w[0][k]) * s / l;
                let within =
                    |d: &Body| (0..2).all(|k| (at(k) - d.o[k]).abs() < d.ext[k] + 6.0) && (at(2) + 40.0 - d.o[2]).abs() < d.ext[2];
                if let Some(d) = doors.iter().position(within) {
                    return Some((d, left - s + BEFORE_DOOR));
                }
                s += 4.0;
            }
            left -= l;
        }
        None
    }

    /// Those that a newcomer will have to open, as long as nobody is near who may have opened them, or be about to go through:
    /// left open, they would teach nothing. visitors: the middle of each player.
    pub fn doors_to_find_shut(&self, player: u32, visitors: &[V3]) -> Vec<usize> {
        let far = |q: &Point| visitors.iter().all(|o| hypot(&[q[0] - o[0], q[1] - o[1]]) > AT_THE_DOOR);
        let tour = self.tours.get(&player).filter(|t| matches!(t.stage, Stage::Come | Stage::Meet | Stage::Lead));
        tour.filter(|t| t.doorways.iter().all(|(_, q)| far(q))).map_or(vec![], |t| t.doorways.iter().map(|(d, _)| *d).collect())
    }

    /// A player has just opened a door.
    pub fn opened(&mut self, player: u32, door: usize) {
        if let Some(tour) = self.tours.get_mut(&player) {
            tour.opened_it |= tour.doorways.iter().any(|(d, _)| *d == door);
        }
    }

    // From where they are to the gym, where they will stay afterwards: back to the usual way, then along it.
    fn set_out(&mut self, i: usize, world: &World) {
        let (from, gym) = (place(MEET), place(TO));
        self.all[i].place = gym;
        self.settle(i);
        let (back, usual) = (self.all[i].back(), way());
        let [x, y, z, _] = back[0];
        let on = nearest(&usual, [x, y, z + 36.0]);
        let mut whole = match towards(world, &back, [on.at[0], on.at[1], on.at[2] + 36.0], 0.0) {
            Some(way) => [&way[..], &[on.at], &usual[on.leg + 1..]].concat(),
            None => [round_to(&back, from), usual].concat(),
        };
        whole.extend(self.last_steps(i));
        let p = &self.all[i];
        self.turn_to(i, &[[p.x, p.y, p.z, ASIDE], back[0]], &whole);
    }

    // On the way to the newcomer. They move: it is looked for again now and then, and the last one is good until then.
    fn seek(&mut self, player: u32, i: usize, o: V3, world: &World) {
        let time = self.time;
        let Some(tour) = self.tours.get_mut(&player) else { return };
        let moved = hypot(&[o[0] - tour.sought[0], o[1] - tour.sought[1], o[2] - tour.sought[2]]) > 40.0;
        let p = &self.all[i];
        // the ways are for walls and stairs: as soon as nothing is in between, straight to them, without a bend at the end
        let bends = p.length() - p.s > hypot(&[o[0] - p.x, o[1] - p.y]) + A_BEND;
        if time - tour.looked < if moved { 300.0 } else { 1000.0 } || tour.found && !moved && !bends || self.looked == self.ticks {
            return;
        }
        self.looked = self.ticks;
        let mut back = self.all[i].back();
        let way = if tour.found && !moved { at_once(world, &back[0], o, REACH) } else { towards(world, &back, o, REACH) };
        if way.is_none() && tour.found && !moved {
            tour.looked = time; // not yet: the same way, until the next look
            return;
        }
        (tour.sought, tour.looked, tour.found) = (o, time, way.is_some());
        if let Some(way) = way {
            back.reverse();
            self.turn_to(i, &back, &way);
        }
    }

    /// The doors that a newcomer is about to open. The others stop at some distance: held open by somebody else, there would be
    /// nothing to learn.
    pub(crate) fn doors_kept(&self) -> Vec<Point> {
        let soon = |t: &&Tour| match (t.stage, t.door) {
            (Stage::Lead, Some((_, at))) => at - self.all[t.person].s < 2200.0,
            (stage, _) => stage == Stage::Door,
        };
        self.tours.values().filter(soon).flat_map(|t| t.doorways.iter().map(|(_, q)| *q)).collect()
    }

    /// They go on alone: the newcomer has arrived, went elsewhere, or did not want any of it.
    pub fn part(&mut self, player: u32, world: &World) {
        let Some(tour) = self.tours.get_mut(&player) else { return };
        let (i, before) = (tour.person, tour.stage);
        tour.stage = Stage::Over;
        if before == Stage::Over {
            return;
        }
        if matches!(before, Stage::Come | Stage::Meet) {
            self.set_out(i, world);
        }
        let p = &mut self.all[i];
        (p.guide, p.hands_off) = (false, f64::INFINITY);
    }

    /// Forgets those who left.
    pub fn part_from_gone(&mut self, world: &World, there: impl Fn(u32) -> bool) {
        let gone: Vec<u32> = self.tours.keys().copied().filter(|id| !there(*id)).collect();
        for id in gone {
            self.part(id, world);
            self.tours.remove(&id);
        }
    }

    /// One step of a tour, at the rate of the people. o, v: the middle of the newcomer and their speed. Returns the stage
    /// that has just begun.
    pub fn lead(&mut self, player: u32, o: V3, v: V3, world: &World, open: impl Fn(usize) -> bool) -> Option<Stage> {
        let time = self.time;
        let tour = self.tours.get(&player).filter(|t| self.moved_now() && t.stage != Stage::Over)?;
        let (i, stage, since) = (tour.person, tour.stage, time - tour.since);
        if matches!(stage, Stage::Come | Stage::Meet) {
            self.seek(player, i, o, world);
        }
        let ahead = self.all[i].further(AHEAD);
        let (in_front, patience) = (self.in_front(player), self.patience(player));
        let at_the_door = self.tours.get(&player)?.door.map(|(_, at)| at - PLACES[1][0] - self.all[i].s);
        let room = at_the_door.map_or(f64::INFINITY, |d| self.all[i].room_at(d));
        let tour = self.tours.get_mut(&player)?;
        // before the door, or one behind the other where two do not fit side by side
        let back = if room * 0.7 - 4.0 < PLACES[1][1] { tour.rank as f64 * ONE_BODY } else { PLACES[tour.rank][0] };
        let p = &self.all[i];
        let d = hypot(&[o[0] - p.x, o[1] - p.y]);
        let (mut want, mut next) = (0.0, stage);
        match stage {
            Stage::Come | Stage::Meet => {
                // as they walk: there may be a wall in between
                let moved = hypot(&[o[0] - tour.sought[0], o[1] - tour.sought[1]]);
                let far = if tour.found { d.max(p.length() - p.s - moved) } else { f64::INFINITY };
                // stops in front of them, not behind: they often walk up to each other
                let towards = ((p.x - o[0]) * v[0] + (p.y - o[1]) * v[1]) / d.max(1.0);
                let left = far - towards.max(0.0) * 0.35;
                // or they walked on, or stopped before they were near enough
                let coming = stage == Stage::Come || far > 170.0 || hypot(&[v[0], v[1]]) < 20.0;
                if coming && left > NEAR && !p.arrived() {
                    want = ((left - 50.0) * 2.0).clamp(40.0, if far > 500.0 { 340.0 } else { 200.0 });
                }
                // no way leads to them: one stays where the last one ends, and calls
                tour.waiting = (far > 170.0 && want == 0.0).then(|| tour.waiting.unwrap_or(time));
                let strayed = d.max(nearest(&route(place(MEET), place(TO)), o).far) > RAN_PAST;
                if since > 40000.0 || strayed && (stage == Stage::Meet || since > 10000.0) {
                    next = Stage::Over;
                } else if stage == Stage::Come {
                    if left < NEAR || p.arrived() {
                        next = Stage::Meet;
                    }
                } else if tour.talked || since > 14000.0 && far < 400.0 {
                    next = Stage::Lead;
                }
            }
            Stage::Lead | Stage::Run => {
                let (behind, aside) = p.behind(o);
                let speed = hypot(&[v[0], v[1]]);
                want = match behind {
                    b if b < 70.0 => (speed * 1.2).clamp(200.0, 420.0),
                    b if b < 210.0 => (speed * 1.05).clamp(150.0, 400.0),
                    b if b < 340.0 => 110.0,
                    _ => 0.0,
                };
                // before a corner or a railing gets in between, they wait for a moment, then go on slowly: whoever walks straight
                // towards them would stay behind it, or go up the stairs they have just come down
                let hidden = behind > 100.0 && !straight(world, o, &ahead);
                tour.hidden = hidden.then(|| tour.hidden.unwrap_or(time));
                if let Some(since) = tour.hidden {
                    want = want.min(if time - since < PATIENCE { 0.0 } else { 70.0 });
                }
                let shut = tour.door.filter(|_| stage == Stage::Lead && tour.opened(&open).is_none()).map(|(d, at)| (d, at - back));
                if let Some((_, at)) = shut {
                    want = want.min((at - p.s).max(0.0) * 4.0 + 8.0); // and does not run into it
                }
                if want > 0.0 {
                    tour.waiting = None;
                }
                let waited = if want > 0.0 { 0.0 } else { time - *tour.waiting.get_or_insert(time) };
                if waited > 45000.0 || aside > LET_GO {
                    next = Stage::Over;
                } else if p.s >= tour.end {
                    next = Stage::There;
                } else if shut.is_some_and(|(_, at)| p.s >= at) {
                    next = Stage::Door;
                } else if stage == Stage::Lead && tour.door.map_or(since > 5000.0, |(_, at)| p.s >= at + BEFORE_DOOR + 60.0) {
                    next = Stage::Run; // it was open, or behind them already
                }
            }
            Stage::Door => {
                if tour.opened(&open).is_some() || since > patience {
                    next = Stage::Run;
                } else if d > LET_GO {
                    next = Stage::Over;
                }
            }
            Stage::There => {
                if since > 25000.0 || d > LET_GO {
                    next = Stage::Over;
                }
            }
            Stage::Over => {}
        }
        if let Some(pace) = in_front.filter(|_| stage != Stage::Meet) {
            want = want.min(pace * 0.7); // not in the steps of another guide
        }
        let keeps_off = matches!(stage, Stage::Lead | Stage::Door) && tour.opened(&open).is_none();
        self.all[i].hands_off = tour.door.filter(|_| keeps_off).map_or(f64::INFINITY, |(_, at)| at + BEFORE_DOOR / 2.0);
        self.walk_ahead(i, want, o);
        self.remark(player, i, stage);
        if next == stage {
            return None;
        }
        self.begin(player, i, stage, next, world, &open);
        Some(next)
    }

    // How fast another guide goes who walks right in front of this one, the same way. Of two side by side, the last to come waits.
    fn in_front(&self, player: u32) -> Option<f64> {
        let tour = self.tours.get(&player)?;
        let p = &self.all[tour.person];
        let (sin, cos) = p.yaw.to_radians().sin_cos();
        let others = self.tours.iter().filter(|(id, t)| **id != player && t.stage != Stage::Over);
        let near = others.filter_map(|(_, t)| {
            let q = &self.all[t.person];
            let (dx, dy) = (q.x - p.x, q.y - p.y);
            let (ahead, same_way) = (dx * cos + dy * sin, (q.yaw - p.yaw).to_radians().cos() > 0.5);
            let first = if ahead.abs() < 6.0 { t.rank < tour.rank } else { ahead > 0.0 };
            let close = hypot(&[dx, dy]) < ONE_BODY && (q.z - p.z).abs() < 60.0;
            (first && same_way && close && q.pace_now() > 40.0).then(|| q.pace_now())
        });
        near.reduce(f64::min)
    }

    // How long they wait for the door to be opened. Longer when another newcomer comes to the same one, or has just come: it
    // would open by itself in front of them.
    fn patience(&self, player: u32) -> f64 {
        let Some(tour) = self.tours.get(&player) else { return HANDS_FULL };
        let about_to = |t: &Tour| match (t.stage, t.door) {
            (Stage::Lead, Some((_, at))) => at - self.all[t.person].s < AT_THE_DOOR,
            (stage, _) => stage == Stage::Door && t.since > tour.since && self.time - t.since <= HANDS_FULL,
        };
        let same = |t: &Tour| t.doorways.iter().any(|(d, _)| tour.doorways.iter().any(|(e, _)| d == e));
        if self.tours.values().any(|t| about_to(t) && same(t)) { WAIT_FOR_OTHERS } else { HANDS_FULL }
    }

    /// The way from a newcomer to the guide they have lost sight of, on the floor: what to show them from now on, nothing once
    /// they see each other. None: what is shown stays.
    pub fn way_to_show(&mut self, player: u32, o: V3, world: &World) -> Option<Vec<Point>> {
        let time = self.time;
        let tour = self.tours.get_mut(&player).filter(|t| t.stage != Stage::Over)?;
        let leads = matches!(tour.stage, Stage::Lead | Stage::Run);
        tour.remember(world, o); // while the guide waits at a door too: one may have gone for a look around
        let nothing = |tour: &mut Tour| std::mem::take(&mut tour.shown).then(Vec::new);
        if !leads || tour.hidden.is_none_or(|since| time - since.max(tour.seen) < LOST) {
            return nothing(tour);
        }
        // often enough for a line that leads somewhere. Where no way does, every one of them has been tried: not again at once
        let moved = hypot(&[o[0] - tour.sought[0], o[1] - tour.sought[1], o[2] - tour.sought[2]]) > 40.0;
        if time - tour.looked
            < if tour.shown {
                500.0
            } else if moved {
                1000.0
            } else {
                4000.0
            }
            || self.looked == self.ticks
        {
            return None;
        }
        (tour.looked, tour.sought, self.looked) = (time, o, self.ticks);
        let i = tour.person;
        let p = &self.all[i];
        if straight(world, o, &[p.x, p.y, p.z, ASIDE]) {
            tour.seen = time; // it is only the corner in front of them that hides the rest of their way
            return nothing(tour);
        }
        let back = self.all[i].back();
        let tour = self.tours.get_mut(&player)?;
        let mut way = towards(world, &back, o, REACH);
        if way.is_none()
            && let Some(q) = tour.steps.first()
        {
            // against a wall, or between two tables: back by their own steps first
            way = towards(world, &back, [q[0], q[1], q[2] + 36.0], REACH);
            if let Some(way) = &mut way {
                way.extend(&tour.steps);
                way.push([o[0], o[1], o[2] - 36.0, ASIDE]);
            }
        }
        (tour.shown || way.is_some()).then(|| {
            tour.shown = way.is_some();
            way.map_or(vec![], |mut way| {
                way.reverse();
                corners(&way)
            })
        })
    }

    fn begin(&mut self, player: u32, i: usize, before: Stage, next: Stage, world: &World, open: &impl Fn(usize) -> bool) {
        let lines = &LINES.guide;
        match next {
            Stage::Meet => self.speak(i, &lines.meet),
            Stage::Lead => {
                self.set_out(i, world);
                self.speak(i, &lines.go);
            }
            Stage::Door => self.speak(i, &lines.door),
            Stage::Run => {
                let tour = self.tours.get(&player);
                let (own, opened) = (tour.and_then(|t| t.doorways.first()).map(|(_, q)| *q), tour.and_then(|t| t.opened(open)));
                let words = match opened {
                    Some(_) if tour.is_some_and(|t| t.opened_it) => &lines.thanks,
                    None if before == Stage::Door => &lines.push,
                    _ => &lines.run, // somebody else opened it
                };
                self.speak(i, words);
                if let (Some(own), Some(other)) = (own, opened.filter(|q| Some(*q) != own && before == Stage::Door)) {
                    self.go_through(player, i, other, own);
                }
            }
            Stage::There => self.speak(i, &lines.there),
            Stage::Over if before != Stage::There => self.speak(i, &lines.lost),
            _ => {}
        }
        if next == Stage::Over {
            self.part(player, world);
            return;
        }
        let person = &self.all[i];
        // their way ends at a spot of the gym, after its middle: the last points
        let last = self.last_steps(i).len();
        let (length, in_gym, on_pitch) = (person.length(), person.last_points(last.max(1) - 1), person.last_points(last));
        if let Some(tour) = self.tours.get_mut(&player) {
            (tour.stage, tour.since, tour.waiting) = (next, self.time, None);
            if before == Stage::Door {
                tour.hidden = None; // not looked at meanwhile
            }
            if next == Stage::Lead {
                tour.end = length - on_pitch + 240.0;
                let at = |left: f64| length - in_gym - left;
                tour.door = tour.door.map(|(which, left)| (which, at(left))).filter(|(_, at)| at + BEFORE_DOOR > 60.0);
                if tour.door.is_none() {
                    tour.doorways.clear(); // the newcomer had gone past them
                }
            }
        }
    }

    // By the door that was opened for them, which is not the one on their way.
    fn go_through(&mut self, player: u32, i: usize, door: Point, own: Point) {
        let (before, speed) = (self.all[i].length(), self.all[i].pace_now());
        let way = self.all[i].way_through(door, own);
        self.send(i, way);
        self.all[i].go(speed);
        let longer = self.all[i].length() - before;
        if let Some(tour) = self.tours.get_mut(&player) {
            tour.end += longer;
        }
    }

    // What they say of the places on the way, and to somebody who does not follow.
    fn remark(&mut self, player: u32, i: usize, stage: Stage) {
        let (time, x, y) = (self.time, self.all[i].x, self.all[i].y);
        let quiet = time - self.all[i].spoke > 3500.0;
        let Some(tour) = self.tours.get_mut(&player) else { return };
        let on_the_way = matches!(stage, Stage::Lead | Stage::Run);
        let here = |k: &usize| on_the_way && !tour.remarks[*k] && hypot(&[REMARKS[*k][0] - x, REMARKS[*k][1] - y]) < 130.0;
        if let Some(k) = (0..REMARKS.len()).find(here) {
            tour.remarks[k] = true;
            if quiet {
                self.speak(i, [&LINES.guide.cafe, &LINES.guide.hall][k]);
            }
        } else if tour.waiting.is_some_and(|w| time - w > 1500.0) && time - tour.called > 8000.0 && quiet {
            tour.called = time;
            self.speak(i, &LINES.guide.wait);
        }
    }

    // On their way at that speed, or stopped and turned to the one they wait for.
    fn walk_ahead(&mut self, i: usize, want: f64, o: V3) {
        let time = self.time;
        let p = &mut self.all[i];
        let from = [p.x, p.y];
        p.go(want);
        self.go_round(i, from);
        let p = &mut self.all[i];
        if want == 0.0 && p.pace_now() < 12.0 {
            p.yaw = direction(o[1] - p.y, o[0] - p.x);
        }
        p.act = match p.pace_now() {
            s if s > 150.0 => "run",
            s if s > 12.0 => "walk",
            _ if time - p.spoke < 4200.0 => "talk",
            _ if want == 0.0 && hypot(&[o[0] - p.x, o[1] - p.y]) > 260.0 => "wave",
            _ => "idle",
        };
    }
}
