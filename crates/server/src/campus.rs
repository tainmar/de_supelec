//! The open campus: everyone walks around unarmed, among its people. A room without teams, rounds, weapons or damage.
use crate::link::Link;
use crate::people::{People, Words};
use crate::room::{Player, Room};
use crate::town::town;
use serde_json::{Value, json};
use sim::benchpress::find_benches;
use sim::campus::{EAT_MS, GATES, LOOKS, PIZZA_REACH, Pc, find_pc, find_pizza};
use sim::constants::T;
use sim::maps::{MAPS, map_named};
use sim::math::{V3, hypot};
use sim::player::Body;
use sim::sim::{Sim, num};
use std::collections::BTreeMap;

pub const PEOPLE_EVERY: u64 = 8; // ticks between two positions of the people: 8 times a second

pub struct Campus {
    pub people: People,
    pc: Option<Pc>,
    pizza: Option<V3>,
    /// how many bench presses there are
    pub benches: usize,
}

impl Campus {
    pub fn new(room: &Room) -> Self {
        let entities = &room.world.map.data.entities;
        let place = map_named(room.map_id).map_or("", |i| MAPS[i].place);
        let people = People::new(town(place), entities, room.random.clone());
        Self { people, pc: find_pc(entities), pizza: find_pizza(entities), benches: find_benches(entities).len() }
    }
}

impl Room {
    /// at: "pc" to come back in front of the computer that runs Counter-Strike, "gate:rennes" to come out of the gate that
    /// leads to Rennes. look: the character they chose.
    pub fn add_visitor(&mut self, link: Box<dyn Link>, name: Option<&str>, at: Option<&str>, look: Option<&str>) -> Option<u32> {
        let id = self.add_player(link, name)?;
        let chosen = LOOKS.into_iter().find(|l| Some(*l) == look);
        if let Some(p) = self.players.get_mut(&id) {
            p.look = Some(chosen.unwrap_or(LOOKS[id as usize % LOOKS.len()]));
            p.team = T; // everyone is a student here
        }
        self.place_visitor(id, at);
        Some(id)
    }

    fn place_visitor(&mut self, id: u32, at: Option<&str>) {
        let taken: Vec<_> = self.players.values().filter(|q| q.id != id && q.alive).map(|q| q.sim.origin).collect();
        let free = |to: &V3| taken.iter().all(|o| hypot(&[o[0] - to[0], o[1] - to[1]]) > 33.0);
        let pc = || self.campus.as_ref().and_then(|c| c.pc.as_ref()).map(|pc| (pc.stand, pc.yaw)).filter(|(to, _)| free(to));
        // the first one for those who do not say where they come from
        let gate = |from: &str| {
            let here = || GATES.iter().filter(|g| g.map == self.map_id);
            let gate = here().find(|g| g.to == from).or(here().next())?;
            Some((gate.arrivals().find(free)?, gate.look))
        };
        let asked = match at {
            Some("pc") => pc(),
            Some(at) => at.strip_prefix("gate").and_then(|from| gate(from.trim_start_matches(':'))),
            None => None,
        };
        let (origin, yaw) = asked.unwrap_or_else(|| self.find_spawn(T, &taken));
        let Some(p) = self.players.get_mut(&id) else { return };
        p.sim = Sim::default();
        p.sim.origin = origin;
        p.trail.clear();
        p.alive = true;
        p.health = 100;
        p.history.clear();
        p.tell(json!({ "e": "spawn", "yaw": num(yaw) }));
        self.roster_dirty = true;
    }

    /// Everybody in the way of a door: the players, and the people of the campus.
    pub fn bodies(&self) -> Vec<Body> {
        let people = self.campus.iter().flat_map(|c| c.people.bodies());
        self.player_bodies().into_iter().chain(people).collect()
    }

    pub fn step_people(&mut self) {
        if self.players.is_empty() || self.campus.is_none() {
            return;
        }
        let mut bodies = self.player_bodies();
        let due = self.people_due();
        let Some(campus) = &mut self.campus else { return };
        let players: Vec<_> = self.players.values().filter(|p| p.alive).map(|p| (p.sim.origin, p.sim.velocity)).collect();
        campus.people.step(&players, self.time);
        let world = &self.world;
        campus.people.part_from_gone(world, |id| self.players.get(&id).is_some_and(|p| p.alive));
        let visitors: Vec<_> = players.iter().map(|(o, _)| *o).collect();
        // each in turn is the first: a single one looks for a way at a time
        let mut led: Vec<_> = campus.people.tours.keys().copied().collect();
        let first = (self.tick / 4) as usize % led.len().max(1);
        led.rotate_left(first);
        for (id, p) in self.players.iter().filter(|(_, p)| p.alive) {
            campus.people.give_up(*id, p.sim.origin);
        }
        let_go(campus, &mut self.players);
        for id in led {
            let Some(p) = self.players.get_mut(&id) else { continue };
            let doors = &self.doors.all;
            if let Some(stage) = campus.people.lead(id, p.sim.origin, p.sim.velocity, world, |d| doors[d].is_open()) {
                p.tell(json!({ "e": "guide", "s": stage.name() }));
            }
            if let Some(way) = campus.people.way_to_show(id, p.sim.origin, world) {
                p.tell(
                    json!({ "e": "way", "p": way.iter().map(|q| [q[0].round(), q[1].round(), q[2].round()]).collect::<Vec<_>>() }),
                );
            }
            // nobody shuts a door that a player opened: there would be nothing left to learn after the first newcomer
            for d in campus.people.doors_to_find_shut(id, &visitors) {
                self.world_version += u64::from(self.doors.let_go(d, self.time));
            }
        }
        bodies.extend(campus.people.bodies());
        if due && self.doors.serve(&mut campus.people.all, self.time, &bodies) {
            self.world_version += 1;
        }
        self.pass_on_words();
    }

    fn people_due(&self) -> bool {
        self.tick.is_multiple_of(PEOPLE_EVERY)
    }

    pub fn talk(&mut self, id: u32, to: i32) {
        if let (Some(campus), Some(p)) = (&mut self.campus, self.players.get(&id)) {
            campus.people.met.retain(|(player, _), _| self.players.contains_key(player));
            campus.people.visits.retain(|player, _| self.players.contains_key(player));
            let before = campus.people.question_to(id).map(|q| q.until);
            let news = campus.people.news_of(id);
            campus.people.talk(id, to, p.sim.origin);
            let told = news.filter(|_| campus.people.news_of(id) != news);
            let asked = campus.people.question_to(id).filter(|q| Some(q.until) != before).map(|q| {
                let answers: Vec<_> = q.question.answers.iter().map(|a| &a.say).collect();
                json!({ "e": "ask", "n": q.person + 1, "s": q.question.ask, "a": answers, "until": num(q.until) })
            });
            let told = told.map(|d| json!({ "e": "told", "d": d })); // the page will not say it again on their next visit
            let_go(campus, &mut self.players);
            if let Some(p) = self.players.get_mut(&id) {
                asked.into_iter().chain(told).for_each(|e| p.tell(e)); // the others only hear the words
            }
            self.pass_on_words();
        }
    }

    /// The answer of a player to what they have just been asked: which one of those they were given.
    pub fn reply(&mut self, id: u32, to: &Value, choice: &Value) {
        let number = |v: &Value| v.as_u64().and_then(|n| usize::try_from(n).ok());
        let (Some(to), Some(choice)) = (number(to), number(choice)) else { return };
        if let (Some(campus), Some(p)) = (&mut self.campus, self.players.get(&id)) {
            campus.people.reply(id, to, choice, p.sim.origin);
            self.pass_on_words();
        }
    }

    /// What they say they have achieved since they came, in games that this room knows nothing of. It earns them a remark.
    pub fn hear_of(&mut self, id: u32, deeds: &Value) {
        let Some(campus) = self.campus.as_mut().filter(|_| self.players.contains_key(&id)) else { return };
        for deed in deeds.as_array().into_iter().flatten().filter_map(Value::as_str).take(8) {
            campus.people.heard_of(id, deed);
        }
    }

    /// They walk away from a conversation.
    pub fn leave_scene(&mut self, id: u32) {
        if let Some(campus) = &mut self.campus {
            campus.people.leave_scene(id);
        }
        self.pass_on_words();
    }

    /// What their page remembers of earlier visits.
    pub fn remind(&mut self, id: u32, facts: &Value) {
        if let Some(campus) = self.campus.as_mut().filter(|_| self.players.contains_key(&id)) {
            campus.people.remind(id, facts);
        }
        self.pass_on_words();
    }

    /// A newcomer would like to be shown around, or no longer.
    pub fn guide(&mut self, id: u32, no: bool) {
        let doors: Vec<_> = self.doors.all.iter().map(sim::doors::Door::body).collect();
        let others: Vec<_> = self.players.values().filter(|p| p.id != id && p.alive).map(|p| p.sim.origin).collect();
        let (Some(campus), Some(p)) = (&mut self.campus, self.players.get_mut(&id)) else { return };
        if no {
            campus.people.part(id, &self.world);
        } else if let Some(who) = campus.people.meet(id, p.sim.origin, &others, &doors) {
            p.tell(json!({ "e": "guide", "s": "come", "n": who }));
        }
    }

    /// A slice from the pizza stand, one at a time. Everybody sees it being eaten.
    pub fn take_slice(&mut self, id: u32) {
        let Some([x, y, z]) = self.campus.as_ref().and_then(|c| c.pizza) else { return };
        let Some(p) = self.players.get_mut(&id).filter(|p| p.alive && self.time >= p.full_until) else { return };
        let o = p.sim.origin;
        if hypot(&[x - o[0], y - o[1]]) > PIZZA_REACH || (z - o[2]).abs() > 50.0 {
            return;
        }
        p.full_until = self.time + EAT_MS;
        self.tell_all(json!({ "e": "pizza", "p": id }));
    }

    fn pass_on_words(&mut self) {
        let words = self.campus.as_mut().map(|c| std::mem::take(&mut c.people.words)).unwrap_or_default();
        for Words { who, with, to, mut lines } in words {
            let then = lines.split_off(1);
            let mut say = json!({ "e": "say", "n": who, "s": lines[0] });
            if !then.is_empty() {
                say["then"] = json!(then);
            }
            if let Some(with) = with {
                say["with"] = json!(with);
            }
            if let Some(to) = to {
                say["to"] = json!(to);
            }
            self.tell_all(say);
        }
        let aside = self.campus.as_mut().map(|c| std::mem::take(&mut c.people.aside)).unwrap_or_default();
        for (id, event) in aside {
            if let Some(p) = self.players.get_mut(&id) {
                p.tell(event);
            }
        }
    }
}

/// Tells those whose answer is no longer expected: nothing would come of it.
fn let_go(campus: &mut Campus, players: &mut BTreeMap<u32, Player>) {
    for (id, person) in campus.people.let_go.drain(..) {
        if let Some(p) = players.get_mut(&id) {
            p.tell(json!({ "e": "letgo", "n": person + 1 }));
        }
    }
}
