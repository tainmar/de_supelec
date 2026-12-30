//! The first minute of a newcomer: one of the students comes to meet them, a ball under the arm, and takes them to the
//! football in the gym. On the way they walk, talk, open a door and sprint, because somebody needs them to and not because a
//! page says so. The student is one of the people of the campus (people.rs) and goes back to their own life afterwards. What
//! to press is shown by the browser (client/guide.js), told here of each stage.
use crate::people::{LINES, PATHS, People, Point, SEEN, direction, route};
use sim::math::{V3, hypot};
use sim::player::Body;

/// How many are shown around at the same time. The others find their way alone.
const MOST: usize = 6;
/// Where they come from: the first one where nobody sees them appear.
const FROM: [&str; 4] = ["Entrée sud", "Amphi Blondel", "Amphi Ferrié", "Cafétéria"];
const UNSEEN: f64 = 600.0;
const MEET: &str = "Parvis";
const TO: &str = "Gymnase";
const NEAR: f64 = 92.0; // close enough to be answered: TALK_REACH in the browser
const LET_GO: f64 = 900.0; // so far from the way that they went elsewhere
const RAN_PAST: f64 = 2000.0; // the same, for somebody who has not been spoken to yet
const SIDE_BY_SIDE: f64 = 130.0; // two doors of the same wall that lead to the same place
const AT_THE_DOOR: f64 = 500.0; // whoever is that near may have opened it just now
const BEFORE_DOOR: f64 = 118.0; // further than the people reach for a door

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
    pub stage: Stage,
    since: f64,
    /// they answered
    pub talked: bool,
    /// the door they will have to open: which one, and where to wait in front of it, from the end of the way until they
    /// set out, then from its start
    door: Option<(usize, f64)>,
    /// the same door, and those beside it, which will do as well: which one, its middle on the ground
    doorways: Vec<(usize, Point)>,
    /// where on the way the pitch is
    end: f64,
    /// since when one waits for them, and when one last called
    waiting: Option<f64>,
    called: f64,
    remarks: usize,
}

impl Tour {
    fn opened(&self, open: impl Fn(usize) -> bool) -> Option<Point> {
        self.doorways.iter().find(|(d, _)| open(*d)).map(|(_, at)| *at)
    }
}

/// Where they say something of the place, in this order: the cafeteria, then the main hall, in front of the sculpture.
const REMARKS: [[f64; 2]; 2] = [[520.0, -1264.0], [1056.0, 2850.0]];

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
        let mut way = route(place(FROM.into_iter().find(hidden).unwrap_or(FROM[0])), place(MEET));
        let out = way.last_mut()?;
        if self.tours.contains_key(&player) || shown >= MOST || hypot(&[out[0] - o[0], out[1] - o[1]]) > 1000.0 {
            return None;
        }
        // the forecourt is open: straight to them, if they have not left it
        if hypot(&[out[0] - o[0], out[1] - o[1]]) < 450.0 {
            (out[0], out[1]) = (o[0], o[1]);
        }
        // the one whom the fewest can see, since they will be somewhere else at once
        let alone = |x: f64, y: f64| others.iter().chain([&o]).map(|q| hypot(&[q[0] - x, q[1] - y])).fold(SEEN, f64::min);
        let free = self.all.iter().enumerate().filter(|(_, p)| p.is_free());
        let (i, _) = free.map(|(i, p)| (i, alone(p.x, p.y))).reduce(|a, b| if b.1 > a.1 { b } else { a })?;
        self.unsettle(i);
        self.send(i, way);
        self.hush(i);
        let p = &mut self.all[i];
        (p.guide, p.ball) = (true, true);
        p.s = 0.0;
        p.follow(1.0);
        let door = self.door_ahead(doors);
        let tour = Tour {
            person: i,
            stage: Stage::Come,
            since: self.time,
            talked: false,
            door,
            doorways: door.map_or(vec![], |(d, _)| beside(doors, d)),
            end: 0.0,
            waiting: None,
            called: 0.0,
            remarks: 0,
        };
        self.tours.insert(player, tour);
        Some(self.all[i].id)
    }

    // The first door between the forecourt and the gym, and how far from the end of the way one stops in front of it.
    fn door_ahead(&self, doors: &[Body]) -> Option<(usize, f64)> {
        let way = route(place(MEET), place(TO));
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

    /// Those that a newcomer will have to open, as long as they are too far to have done it: left open, they would teach nothing.
    pub fn doors_to_find_shut(&self, player: u32, o: V3) -> Vec<usize> {
        let far = |q: &Point| hypot(&[q[0] - o[0], q[1] - o[1]]) > AT_THE_DOOR;
        let tour = self.tours.get(&player).filter(|t| matches!(t.stage, Stage::Come | Stage::Meet | Stage::Lead));
        tour.filter(|t| t.doorways.iter().all(|(_, q)| far(q))).map_or(vec![], |t| t.doorways.iter().map(|(d, _)| *d).collect())
    }

    // From where they are to the gym, where they will stay afterwards.
    fn set_out(&mut self, i: usize) {
        let (gym, x, y) = (place(TO), self.all[i].x, self.all[i].y);
        self.all[i].place = gym;
        let spot = self.free_spot(gym);
        self.settle(i, spot);
        let way = route(place(MEET), gym);
        // straight to the first point that is further than here
        let near = |p: &Point| hypot(&[p[0] - x, p[1] - y]);
        let k = (0..way.len()).reduce(|a, b| if near(&way[b]) < near(&way[a]) { b } else { a }).unwrap_or(0);
        let mut points = vec![[x, y, self.all[i].z, 20.0]];
        points.extend(&way[(k + 1).min(way.len() - 1)..]);
        points.extend(&PATHS.places[gym].spots[spot]);
        self.send(i, points);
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
    pub fn part(&mut self, player: u32) {
        let Some(tour) = self.tours.get_mut(&player) else { return };
        let (i, before) = (tour.person, tour.stage);
        tour.stage = Stage::Over;
        if before == Stage::Over {
            return;
        }
        if matches!(before, Stage::Come | Stage::Meet) {
            self.set_out(i);
        }
        self.all[i].guide = false;
    }

    /// Forgets those who left.
    pub fn part_from_gone(&mut self, there: impl Fn(u32) -> bool) {
        let gone: Vec<u32> = self.tours.keys().copied().filter(|id| !there(*id)).collect();
        for id in gone {
            self.part(id);
            self.tours.remove(&id);
        }
    }

    /// One step of a tour, at the rate of the people. o, v: the middle of the newcomer and their speed. Returns the stage
    /// that has just begun.
    pub fn lead(&mut self, player: u32, o: V3, v: V3, open: impl Fn(usize) -> bool) -> Option<Stage> {
        let time = self.time;
        let tour = self.tours.get(&player).filter(|t| self.moved_now() && t.stage != Stage::Over)?;
        let (i, stage, since) = (tour.person, tour.stage, time - tour.since);
        let p = &self.all[i];
        let d = hypot(&[o[0] - p.x, o[1] - p.y]);
        let level = (o[2] - 36.0 - p.z).abs() < 70.0;
        let (mut want, mut next) = (0.0, stage);
        match stage {
            Stage::Come | Stage::Meet => {
                // stops in front of them, not behind: they often walk up to each other
                let towards = ((p.x - o[0]) * v[0] + (p.y - o[1]) * v[1]) / d.max(1.0);
                let left = d - towards.max(0.0) * 0.35;
                let coming = stage == Stage::Come || d > 170.0; // or they walked on
                let (arrived, talked) = (p.s >= p.length(), tour.talked);
                if coming && left > NEAR {
                    want = ((left - 50.0) * 2.0).clamp(40.0, if d > 500.0 { 340.0 } else { 200.0 });
                    if level && d < 400.0 && p.end().is_some_and(|q| hypot(&[q[0] - o[0], q[1] - o[1]]) > 40.0) {
                        let here = [p.x, p.y, p.z, 20.0];
                        self.send(i, vec![here, [o[0], o[1], o[2] - 36.0, 20.0]]);
                    }
                }
                if stage == Stage::Come {
                    if level && left < NEAR || arrived {
                        next = Stage::Meet;
                    }
                } else if talked || since > 14000.0 && d < 400.0 {
                    next = Stage::Lead;
                } else if since > 40000.0 || d > RAN_PAST {
                    next = Stage::Over;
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
                let tour = self.tours.get_mut(&player)?;
                let shut = tour.door.filter(|_| stage == Stage::Lead && tour.opened(&open).is_none());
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
                } else if stage == Stage::Lead && tour.door.is_none_or(|(_, at)| p.s >= at + BEFORE_DOOR + 60.0) {
                    next = Stage::Run; // somebody had left it open
                }
            }
            Stage::Door => {
                if tour.opened(&open).is_some() || since > 14000.0 {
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
        self.walk_ahead(i, want, o);
        self.remark(player, i, stage);
        if next == stage {
            return None;
        }
        self.begin(player, i, stage, next, &open);
        Some(next)
    }

    fn begin(&mut self, player: u32, i: usize, before: Stage, next: Stage, open: &impl Fn(usize) -> bool) {
        let lines = &LINES.guide;
        match next {
            Stage::Meet => self.speak(i, &lines.meet),
            Stage::Lead => {
                self.set_out(i);
                self.speak(i, &lines.go);
            }
            Stage::Door => self.speak(i, &lines.door),
            Stage::Run if before == Stage::Door => {
                let tour = self.tours.get(&player);
                let (own, opened) = (tour.and_then(|t| t.doorways.first()).map(|(_, q)| *q), tour.and_then(|t| t.opened(open)));
                self.speak(i, if opened.is_some() { &lines.thanks } else { &lines.push });
                if let (Some(own), Some(other)) = (own, opened.filter(|q| Some(*q) != own)) {
                    self.go_through(player, i, other, own);
                }
            }
            Stage::Run => self.speak(i, &lines.run),
            Stage::There => self.speak(i, &lines.there),
            Stage::Over if before != Stage::There => self.speak(i, &lines.lost),
            _ => {}
        }
        if next == Stage::Over {
            self.part(player);
            return;
        }
        let (length, last) = (self.all[i].length(), PATHS.places[place(TO)].spots[self.all[i].spot()].len());
        // their way ends at a spot of the gym, after its middle: the last points
        let (in_gym, on_pitch) = (self.all[i].last_points(last - 1), self.all[i].last_points(last));
        if let Some(tour) = self.tours.get_mut(&player) {
            (tour.stage, tour.since, tour.waiting) = (next, self.time, None);
            if next == Stage::Lead {
                tour.end = length - on_pitch + 240.0;
                tour.door = tour.door.map(|(which, left)| (which, length - in_gym - left));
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
        let Some(tour) = self.tours.get_mut(&player).filter(|_| matches!(stage, Stage::Lead | Stage::Run)) else { return };
        if let Some([rx, ry]) = REMARKS.get(tour.remarks)
            && hypot(&[rx - x, ry - y]) < 130.0
        {
            let lines = [&LINES.guide.cafe, &LINES.guide.hall][tour.remarks];
            tour.remarks += 1;
            if quiet {
                self.speak(i, lines);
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
        p.go(want);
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
