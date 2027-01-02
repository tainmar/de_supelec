//! The opponents played by the computer: they fill the empty places of a match, and leave them to whoever comes. They play by the
//! rules of everybody: each of them sends one command a tick, like a browser, sees what is in front of its eyes, hears what is near,
//! takes time to react and to turn, and misses.
use crate::ground::{GROUNDS, Ground};
use crate::link::Link;
use crate::random::{Random, shuffle, whole};
use crate::room::{Bomb, Phase, Player, Room};
use crate::ways::{ASIDE, straight};
use sim::constants::*;
use sim::math::{V3, aim, angle_vectors, atan2, cos, dist, dot, exp, hypot, sin, sub};
use sim::sim::Cmd;
use std::collections::{BTreeMap, BTreeSet};

/// In each team, with the players.
pub const SIDE: usize = 5;
// Those of the formulas taught at Gif: nobody of the school.
const NAMES: [&str; 2 * SIDE] =
    ["Ampère", "Bode", "Fourier", "Gauss", "Kirchhoff", "Laplace", "Maxwell", "Norton", "Nyquist", "Thévenin"];

const LOOK_EVERY: u64 = 6; // ticks
const LOST: f64 = 2500.0; // ms without seeing somebody, before they are forgotten
const GUNSHOT: f64 = 1500.0; // how far one hears
const FOOTSTEPS: f64 = 420.0;
const SMOKE: f64 = 120.0; // around the middle of a cloud, one sees nothing
const LONG: f64 = 1200.0; // from how far somebody in sight no longer stops an attack
const SHORT: f64 = 35000.0; // ms left in the round, when the bomb comes before everything else
const EYES: f64 = 28.0; // over the middle of a body
const FEET: f64 = 36.0; // under it
const RUN: f64 = 215.0; // units a second, corners included
const SAFE: f64 = rules::BOMB_RADIUS + 100.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Level {
    Easy,
    Normal,
    Hard,
}

impl Level {
    /// As the page names them.
    pub fn named(name: &str) -> Option<Self> {
        [("easy", Self::Easy), ("normal", Self::Normal), ("hard", Self::Hard)].into_iter().find(|(n, _)| *n == name).map(|(_, l)| l)
    }

    fn skill(self) -> Skill {
        match self {
            Self::Easy => Skill {
                reaction: 750.0,
                late: 12,
                wide: 9.0,
                least: 2.2,
                settle: 900.0,
                turn: 200.0,
                recoil: 0.0,
                head: 0.05,
                click: 330.0,
                rest: 750.0,
                spread: 25000.0,
                view: 50.0,
            },
            Self::Normal => Skill {
                reaction: 420.0,
                late: 8,
                wide: 6.0,
                least: 1.5,
                settle: 600.0,
                turn: 320.0,
                recoil: 0.5,
                head: 0.2,
                click: 240.0,
                rest: 480.0,
                spread: 0.0,
                view: 60.0,
            },
            Self::Hard => Skill {
                reaction: 360.0,
                late: 4,
                wide: 3.5,
                least: 0.9,
                settle: 350.0,
                turn: 520.0,
                recoil: 0.85,
                head: 0.35,
                click: 180.0,
                rest: 330.0,
                spread: 0.0,
                view: 70.0,
            },
        }
    }
}

struct Skill {
    /// ms between seeing somebody and firing
    reaction: f64,
    /// ticks: they aim at where their target was
    late: usize,
    /// degrees aside of the target at first, then once the aim has settled, which takes this many ms
    wide: f64,
    least: f64,
    settle: f64,
    /// degrees a second
    turn: f64,
    /// share of the recoil they hold back
    recoil: f64,
    /// how often they aim at the head
    head: f64,
    /// ms between two shots of a pistol
    click: f64,
    /// ms between two bursts
    rest: f64,
    /// ms within which the terrorists leave, one after the other
    spread: f64,
    /// degrees on each side of where they look
    view: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Errand {
    /// Be there, and watch.
    Guard,
    Plant,
    Defuse,
    /// Get there, and no more: the bomb on the floor, somebody one saw, a place far from the blast.
    Go,
}

/// Somebody they see, or saw a moment ago.
#[derive(Clone, Copy)]
struct Foe {
    id: u32,
    since: f64,
    seen: f64,
    at: V3,
    head: bool,
}

/// What one of them has in mind.
struct Mind {
    round: u32,
    /// of this round: not before that, for them not to leave all at once
    start: f64,
    bought: bool,
    /// the site a counter-terrorist watches
    site: usize,
    /// what makes their ways differ
    taste: u64,
    errand: Errand,
    way: Vec<usize>,
    end: V3,
    decide_at: f64,
    /// what the last decision was made on
    knew: u8,
    /// the last time the others called
    called: f64,
    foe: Option<Foe>,
    /// somebody heard, or a place to watch, and until when
    gaze: (V3, f64),
    /// how far aside they aim, in parts of their skill, and until when
    off: [f64; 2],
    off_until: f64,
    burst_end: f64,
    rest_until: f64,
    click_at: f64,
    /// -1, 0 or 1: to the right, nowhere, to the left
    side: f64,
    side_until: f64,
    duck: bool,
    was: (V3, f64),
    stuck: u32,
    /// stepping aside of what is in the way, until then
    aside_until: f64,
    /// ways where they got stuck
    avoid: Vec<(usize, usize)>,
}

/// What a team knows and does together.
struct Plan {
    round: u32,
    /// where the terrorists go
    site: usize,
    /// by team: where one of them last saw somebody, and when
    alarm: [Option<(V3, f64)>; 3],
    /// who goes to the bomb: on the floor for the terrorists, planted for the others
    sent: u32,
}

pub struct Crew {
    level: Level,
    ground: &'static Ground,
    minds: BTreeMap<u32, Mind>,
    plan: Plan,
}

/// There is nobody at the other end.
struct Nobody;
impl Link for Nobody {
    fn is_open(&self) -> bool {
        false
    }
    fn waiting(&self) -> usize {
        0
    }
    fn send(&self, _: String) {}
    fn close(&self, _: u16, _: &'static str) {}
}

/// What they do in this tick.
#[derive(Default)]
struct Move {
    buttons: i32,
    slot: usize,
    pitch: f64,
    yaw: f64,
}

/// From -180 to 180.
fn turn(from: f64, to: f64) -> f64 {
    (to - from + 540.0).rem_euclid(360.0) - 180.0
}
fn flat(a: V3, b: V3) -> f64 {
    hypot(&[a[0] - b[0], a[1] - b[1]])
}
/// Around 0, mostly between -1 and 1.
fn bell(random: &Random) -> f64 {
    (random() + random() + random() - 1.5) * 1.4
}
fn between(random: &Random, a: f64, b: f64) -> f64 {
    a + (b - a) * random()
}
fn any<V: Copy>(random: &Random, all: &[V]) -> Option<V> {
    (!all.is_empty()).then(|| all[whole(random, all.len())])
}

/// Whether smoke hides one from the other.
fn smoked(room: &Room, eye: V3, at: V3) -> bool {
    let d = sub(at, eye);
    let l = dot(d, d).max(1.0);
    room.grenades.active.iter().filter(|g| g.smoke.is_some_and(|since| room.time - since > 800.0)).any(|g| {
        let t = (dot(sub(g.pos, eye), d) / l).clamp(0.0, 1.0);
        dist(std::array::from_fn(|k| eye[k] + d[k] * t), g.pos) < SMOKE
    })
}

impl Mind {
    fn new(time: f64) -> Self {
        Self {
            round: 0,
            start: time,
            bought: false,
            site: 0,
            taste: 0,
            errand: Errand::Guard,
            way: vec![],
            end: [0.0; 3],
            decide_at: 0.0,
            knew: 0,
            called: f64::NEG_INFINITY,
            foe: None,
            gaze: ([0.0; 3], 0.0),
            off: [0.0; 2],
            off_until: 0.0,
            burst_end: 0.0,
            rest_until: 0.0,
            click_at: 0.0,
            side: 0.0,
            side_until: 0.0,
            duck: false,
            was: ([0.0; 3], 0.0),
            stuck: 0,
            aside_until: 0.0,
            avoid: vec![],
        }
    }

    // ---------------------------------------------------------------- what they see and hear

    fn sees(&self, room: &Room, me: &Player, q: &Player, glass: &[usize], view: f64) -> bool {
        let eye = me.sim.eye();
        let body = q.sim.origin;
        let (_, yaw) = aim(eye, body);
        if turn(me.yaw, yaw).abs() > view || me.blind_until > room.time {
            return false;
        }
        let clear = |to: V3| room.world.trace_shot(eye, to, glass).fraction == 1.0;
        (clear(q.sim.eye()) || clear(body)) && !smoked(room, eye, body)
    }

    fn look(&mut self, room: &Room, me: &Player, glass: &[usize], skill: &Skill, plan: &mut Plan) {
        let now = room.time;
        let enemies = || room.players.values().filter(|q| q.alive && q.team != me.team && q.team != SPEC);
        let known = self.foe.map(|f| f.id);
        let view = |q: &Player| if known == Some(q.id) { 100.0 } else { skill.view };
        let mut seen: Vec<_> = enemies().filter(|q| self.sees(room, me, q, glass, view(q))).collect();
        // whom they already aim at, unless somebody is much nearer
        let far = |q: &Player| dist(q.sim.origin, me.sim.origin) * if known == Some(q.id) { 0.5 } else { 1.0 };
        seen.sort_by(|a, b| far(a).total_cmp(&far(b)));
        if let Some(q) = seen.first() {
            let at = q.sim.origin;
            plan.alarm[me.team] = Some((at, now));
            match &mut self.foe {
                Some(foe) if foe.id == q.id => {
                    if now - foe.seen > 600.0 {
                        foe.since = now - skill.reaction * 0.5; // they expect them
                    }
                    (foe.seen, foe.at) = (now, at);
                }
                foe => {
                    let since = now + skill.reaction * between(&room.random, -0.2, 0.4);
                    *foe = Some(Foe { id: q.id, since, seen: now, at, head: (room.random)() < skill.head });
                }
            }
            return;
        }
        let gone = |f: &Foe| now - f.seen > LOST || !room.players.get(&f.id).is_some_and(|q| q.alive);
        if self.foe.as_ref().is_some_and(gone) {
            self.foe = None;
        }
        if self.foe.is_none() {
            let heard = |q: &&Player| {
                let far = dist(q.sim.origin, me.sim.origin);
                let steps = hypot(&[q.sim.velocity[0], q.sim.velocity[1]]) > 150.0 && !q.sim.in_air();
                (now - q.fought_at < 200.0 && far < GUNSHOT) || (steps && far < FOOTSTEPS)
            };
            let near = |q: &&Player| dist(q.sim.origin, me.sim.origin);
            if let Some(q) = enemies().filter(heard).min_by(|a, b| near(a).total_cmp(&near(b))) {
                // where it comes from, more or less
                let [x, y, z] = q.sim.origin;
                let blur = near(&q) * 0.12;
                self.gaze = ([x + bell(&room.random) * blur, y + bell(&room.random) * blur, z], now + 1300.0);
            }
        }
    }

    // ---------------------------------------------------------------- what they set out to do

    /// Changes with what makes them think again.
    fn news(room: &Room, me: &Player, plan: &Plan) -> u8 {
        let bomb = match room.bomb {
            Bomb::Carried(id) if id == me.id => 1,
            Bomb::Dropped { .. } if me.team == T => 2,
            Bomb::Planted(b) => 3 + u8::from(b.defuser != 0 && b.defuser != me.id),
            _ => 0,
        };
        bomb * 2 + u8::from(plan.sent == me.id)
    }

    fn decide(&mut self, room: &Room, me: &Player, ground: &Ground, plan: &Plan) {
        let (now, random, here) = (room.time, &room.random, me.sim.origin);
        let point = |i: usize| ground.points[i];
        let around = |o: V3, from: f64, to: f64| {
            let all = ground.around(o, from, to);
            any(random, &all).map_or(o, point)
        };
        let away = |bomb: V3| {
            let out = ground.points.iter().filter(|p| dist(**p, bomb) > SAFE);
            out.min_by(|a, b| dist(**a, here).total_cmp(&dist(**b, here))).copied().unwrap_or(here)
        };
        let wait = now + between(random, 8000.0, 18000.0);
        // with nobody left to watch but them, they look for each other: whoever is out does not wait long
        let alone = !room.players.values().any(|p| p.alive && !p.bot);
        let enemies = room.players.values().filter(|q| q.alive && q.team != me.team && q.team != SPEC);
        let hunted = enemies.min_by(|a, b| dist(a.sim.origin, here).total_cmp(&dist(b.sim.origin, here))).map(|q| q.sim.origin);
        let (errand, to, until) = match (me.team, room.bomb) {
            (T, Bomb::Carried(id)) if id == me.id => {
                (Errand::Plant, any(random, &ground.sites[plan.site]).map_or(here, point), now + 60000.0)
            }
            (T, Bomb::Dropped { pos, .. }) if plan.sent == me.id => (Errand::Go, [pos[0], pos[1], pos[2] + FEET], now + 4000.0),
            (_, Bomb::Planted(b)) => {
                let bomb = [b.pos[0], b.pos[1], b.pos[2] + FEET];
                let left = (b.explode_at - now) / 1000.0;
                let need = if me.defuser { rules::DEFUSE_TIME_KIT } else { rules::DEFUSE_TIME };
                let begun = if b.defuser == 0 { need } else { (b.defuse_end - now) / 1000.0 };
                let walk = |to: V3| {
                    ground.length(&ground.route(ground.near(&room.world, here), ground.near(&room.world, to), |_, _| 1.0)) / RUN
                };
                let hopeless = if me.team == CT {
                    b.defuser != me.id && walk(bomb) + begun > left
                } else {
                    left < 12.0 && b.defuser == 0 || left < 5.0
                };
                if hopeless && dist(here, bomb) < SAFE {
                    (Errand::Go, away(bomb), now + 20000.0)
                } else if hopeless {
                    (Errand::Guard, here, now + 20000.0)
                } else if me.team == CT && plan.sent == me.id {
                    (Errand::Defuse, bomb, now + 3000.0)
                } else {
                    (Errand::Guard, around(bomb, 100.0, 500.0), now + 6000.0)
                }
            }
            _ if alone && hunted.is_some() => (Errand::Go, hunted.unwrap_or(here), now + 3000.0),
            (T, _) => (Errand::Guard, around(ground.middle(plan.site), 60.0, 600.0), wait),
            _ => {
                let alarm = plan.alarm[CT].filter(|(at, when)| now - when < 6000.0 && dist(*at, here) < 4500.0);
                match alarm.filter(|_| random() < 0.7) {
                    Some((at, _)) => (Errand::Guard, around(at, 0.0, 400.0), now + 7000.0),
                    None => (Errand::Guard, around(ground.middle(self.site), 80.0, 650.0), wait),
                }
            }
        };
        self.go(room, ground, here, errand, to, until);
    }

    fn go(&mut self, room: &Room, ground: &Ground, here: V3, errand: Errand, to: V3, until: f64) {
        let (from, last) = (ground.near(&room.world, here), ground.near(&room.world, to));
        let (taste, avoid) = (self.taste, &self.avoid);
        // up to twice as long, always the same for the same way in the same round
        let dear = |a: usize, b: usize| {
            let (lo, hi) = (a.min(b) as u64 / 8, a.max(b) as u64 / 8); // whole stretches, rather than zigzags
            let mixed = (lo * 2_654_435_761 + hi * 40503 + taste).wrapping_mul(0x9e37_79b9_7f4a_7c15) >> 54;
            let blocked = avoid.iter().any(|w| *w == (a, b) || *w == (b, a));
            1.0 + mixed as f64 / 1024.0 + if blocked { 30.0 } else { 0.0 }
        };
        self.way = ground.route(from, last, dear);
        // no step back to the first one
        if let [a, b, ..] = self.way[..] {
            let [x, y, z] = ground.points[b];
            if dist(here, ground.points[a]) > 8.0 && straight(&room.world, here, &[x, y, z - FEET, ASIDE]) {
                self.way.remove(0);
            }
        }
        (self.errand, self.end, self.decide_at) = (errand, to, until);
        self.was = (here, room.time);
    }

    /// Where the next step goes. None: they are there.
    fn ahead(&mut self, here: V3, ground: &Ground) -> Option<V3> {
        while let Some(&next) = self.way.first() {
            let p = ground.points[next];
            if flat(p, here) > 18.0 || (p[2] - here[2]).abs() > 60.0 {
                return Some(p);
            }
            self.way.remove(0);
        }
        let near = if self.errand == Errand::Defuse { 30.0 } else { 14.0 };
        (flat(self.end, here) > near && flat(self.end, here) < 400.0).then_some(self.end)
    }

    // Somebody or something is in the way: a step aside, then another way, then something else to do.
    fn unstick(&mut self, room: &Room, here: V3, ground: &Ground) {
        if room.time - self.was.1 < 600.0 {
            return;
        }
        let moved = flat(here, self.was.0) > 25.0;
        self.was = (here, room.time);
        if moved {
            self.stuck = 0;
            return;
        }
        self.stuck += 1;
        self.aside_until = room.time + 350.0;
        self.side = if (room.random)() < 0.5 { -1.0 } else { 1.0 };
        if self.stuck.is_multiple_of(3) {
            if let Some(&next) = self.way.first() {
                let near = ground.near(&room.world, here);
                self.avoid.push((near, next));
                self.avoid.drain(..self.avoid.len().saturating_sub(6));
            }
            let (errand, end, until) = (self.errand, self.end, self.decide_at);
            self.go(room, ground, here, errand, end, until);
        }
        if self.stuck >= 9 {
            (self.stuck, self.decide_at) = (0, 0.0);
        }
    }

    /// The furthest place they see of the way the others come by.
    fn watch(&mut self, room: &Room, me: &Player, ground: &Ground) {
        let (now, random, eye) = (room.time, &room.random, me.sim.eye());
        let other = if me.team == T { CT } else { T };
        let spawn = room.world.spawns(other).first().map_or(eye, |s| s.origin);
        let here = ground.near(&room.world, me.sim.origin);
        let to = match room.bomb {
            Bomb::Planted(b) if random() < 0.3 => [b.pos[0], b.pos[1], b.pos[2] + FEET],
            _ if random() < 0.25 => any(random, &ground.points).unwrap_or(spawn),
            _ => spawn,
        };
        let way = ground.route(here, ground.near(&room.world, to), |_, _| 1.0);
        let seen = |p: &V3| room.world.trace_line(eye, [p[0], p[1], p[2] + EYES]).fraction == 1.0;
        let far = way.iter().map(|i| ground.points[*i]).take_while(seen).last().unwrap_or(to);
        self.gaze = (far, now + between(random, 2500.0, 6000.0));
    }

    // ---------------------------------------------------------------- what they do with their hands

    /// What they ask for, in this order: the shop refuses what they cannot pay.
    fn shop(room: &Room, me: &Player) -> Vec<&'static str> {
        let (money, random) = (me.money, &room.random);
        let mut list = vec![];
        let mut left = money;
        if me.sim.slots[1].is_none() {
            if (1100..2400).contains(&money) && random() < 0.6 {
                return list; // for a better one in the next round
            }
            let (best, cheap, small) = match me.team {
                T => (["ak47", "sg552"], "galil", ["mac10", "mp5", "ump45", "m3"]),
                _ => (["m4a1", "aug"], "famas", ["tmp", "mp5", "ump45", "m3"]),
            };
            let price = |id: &str| weapon_id(id).map_or(0, |w| WEAPONS[w].price);
            let best = best[usize::from(random() < 0.15)];
            let gun = [best, cheap].into_iter().find(|g| money >= price(g) + VEST_PRICE).unwrap_or(small[whole(random, 4)]);
            left -= if money >= price(gun) { price(gun) } else { 0 };
            list.push(gun);
        }
        let helmet = left >= 1600 && !me.helmet;
        if helmet || me.armor < 50 {
            list.push(if helmet { "vesthelm" } else { "vest" });
        }
        if me.team == CT && left >= 1000 {
            list.push("defuser");
        }
        list
    }

    /// The weapon they want in their hands: the slot, and 0 when they have it.
    fn arm(&self, me: &Player, fights: bool) -> usize {
        let s = &me.sim;
        let loaded = |slot: usize| s.slots[slot].as_ref().is_some_and(|i| i.clip > 0);
        let usable = |slot: usize| s.slots[slot].as_ref().is_some_and(|i| i.clip + i.reserve > 0);
        let best = if fights && loaded(1) {
            1
        } else if fights && loaded(2) {
            2
        } else {
            [1, 2].into_iter().find(|slot| usable(*slot)).unwrap_or(3)
        };
        if s.def().slot == best { 0 } else { best }
    }

    /// Aims at somebody and fires.
    fn fight(&mut self, room: &Room, me: &Player, foe: Foe, skill: &Skill, out: &mut Move) {
        let (now, random, s) = (room.time, &room.random, &me.sim);
        let eye = s.eye();
        // where they were a moment ago: whoever moves is harder to hit
        let (mut at, mut speed) = (foe.at, 0.0);
        if let Some(q) = room.players.get(&foe.id).filter(|_| now - foe.seen < 150.0) {
            at = q.was(skill.late).unwrap_or(q.sim.origin);
            at[2] += if foe.head { q.sim.view_ofs } else { 10.0 };
            speed = hypot(&[q.sim.velocity[0], q.sim.velocity[1]]);
        }
        if now >= self.off_until {
            self.off = [bell(random), bell(random)];
            self.off_until = now + between(random, 250.0, 500.0);
        }
        let watched = (now - foe.since).max(0.0);
        let wide = (skill.least + (skill.wide - skill.least) * exp(-watched / skill.settle)) * (1.0 + speed / 400.0);
        let (pitch, yaw) = aim(eye, at);
        let punch = s.punch;
        let (pitch, yaw) =
            (pitch + self.off[0] * wide * 0.6 - punch[0] * skill.recoil, yaw + self.off[1] * wide - punch[1] * skill.recoil);
        self.face(me, pitch, yaw, skill.turn * 1.5, out);

        let (def, far) = (s.def(), dist(eye, at));
        if def.slot == 3 {
            out.buttons |= if far < 70.0 { btn::ATTACK } else { 0 };
            return;
        }
        let aligned = turn(out.yaw, yaw).abs() < 2.5 && (out.pitch - pitch).abs() < 2.5;
        if !aligned || now < foe.since + skill.reaction || now - foe.seen > 250.0 || now < self.rest_until {
            return;
        }
        if !def.auto {
            if now >= self.click_at && s.prev_buttons & btn::ATTACK == 0 {
                self.click_at = now + skill.click * between(random, 0.8, 1.5);
                out.buttons |= btn::ATTACK;
            }
            return;
        }
        if self.burst_end == 0.0 {
            let long = if far < 350.0 {
                1100.0
            } else if far < 900.0 {
                450.0
            } else {
                220.0
            };
            self.burst_end = now + long * between(random, 0.7, 1.3);
        }
        if now < self.burst_end {
            out.buttons |= btn::ATTACK;
        } else {
            (self.burst_end, self.rest_until) = (0.0, now + skill.rest * between(random, 0.7, 1.4));
        }
    }

    // Turns the eyes, no faster than a hand on a mouse.
    fn face(&self, me: &Player, pitch: f64, yaw: f64, fast: f64, out: &mut Move) {
        let most = fast * TICK_DT;
        out.yaw = (me.yaw + (turn(me.yaw, yaw) * 0.25).clamp(-most, most)).rem_euclid(360.0);
        out.pitch = (me.pitch + ((pitch - me.pitch) * 0.25).clamp(-most, most)).clamp(-89.0, 89.0);
    }

    // The keys that lead there, whatever they look at.
    fn step(here: V3, to: V3, yaw: f64) -> i32 {
        let a = turn(yaw, atan2(to[1] - here[1], to[0] - here[0]) * 180.0 / std::f64::consts::PI);
        let ahead = if a.abs() < 67.5 {
            btn::FORWARD
        } else if a.abs() > 112.5 {
            btn::BACK
        } else {
            0
        };
        let aside = if !(22.5..157.5).contains(&a.abs()) {
            0
        } else if a > 0.0 {
            btn::LEFT
        } else {
            btn::RIGHT
        };
        ahead | aside
    }

    // From side to side between two bursts, where the floor allows it.
    fn dodge(&mut self, room: &Room, me: &Player, yaw: f64) -> i32 {
        let (now, random, [x, y, z]) = (room.time, &room.random, me.sim.origin);
        if now >= self.side_until {
            self.side = [-1.0, 0.0, 1.0][whole(random, 3)];
            self.side_until = now + between(random, 300.0, 900.0);
            self.duck = random() < 0.15;
        }
        let a = (yaw + 90.0) * std::f64::consts::PI / 180.0;
        let to = [x + cos(a) * 40.0 * self.side, y + sin(a) * 40.0 * self.side, z - FEET, ASIDE];
        if self.side == 0.0 || !straight(&room.world, me.sim.origin, &to) {
            return 0;
        }
        if self.side > 0.0 { btn::LEFT } else { btn::RIGHT }
    }

    fn think(&mut self, room: &Room, me: &Player, ground: &Ground, glass: &[usize], skill: &Skill, plan: &mut Plan) -> Move {
        let (now, random, here) = (room.time, &room.random, me.sim.origin);
        let mut out = Move { pitch: me.pitch, yaw: me.yaw, ..Move::default() };
        if (room.tick + u64::from(me.id)).is_multiple_of(LOOK_EVERY) {
            self.look(room, me, glass, skill, plan);
        }
        let news = Self::news(room, me, plan);
        // somebody calls: some of the others come
        let call = plan.alarm[me.team].map_or(f64::NEG_INFINITY, |(_, when)| when);
        let called = me.team == CT && self.foe.is_none() && call - self.called > 6000.0;
        self.called = if called { call } else { self.called };
        if now >= self.decide_at || news != self.knew || called {
            self.knew = news;
            self.decide(room, me, ground, plan);
        }
        let s = &me.sim;
        let next = self.ahead(here, ground);

        // too late to let go of the bomb
        let busy = match (self.errand, room.bomb) {
            (Errand::Plant, _) => s.plant_start != 0.0 && s.time - s.plant_start > rules::PLANT_TIME * 0.5,
            (Errand::Defuse, Bomb::Planted(b)) => b.defuser == me.id && b.defuse_end - now < 2500.0,
            _ => false,
        };
        let late = self.errand == Errand::Plant && room.phase_end - now < SHORT;
        let plants = self.errand == Errand::Plant && next.is_none();
        let foe = self.foe.filter(|f| !busy && now - f.seen < 900.0 && !(plants && (late || dist(here, f.at) > LONG)));
        if let Some(foe) = foe {
            out.slot = self.arm(me, true);
            self.fight(room, me, foe, skill, &mut out);
            // Somebody at the other end of a long corridor does not stop an attack: one aims at them, shoots, and goes on. Nor does
            // anybody, for the one who has the bomb when time is short.
            let attacks = me.team == T && !matches!(room.bomb, Bomb::Planted(_));
            if let Some(next) = next.filter(|_| now >= self.start && (late || attacks && dist(here, foe.at) > LONG)) {
                self.walk(room, ground, here, next, &mut out);
                return out;
            }
            self.was = (here, now);
            let knife = s.def().slot == 3;
            if knife && let Some(q) = room.players.get(&foe.id) {
                out.buttons |= Self::step(here, q.sim.origin, out.yaw);
            } else if now - foe.seen > 300.0 || s.reload_end != 0.0 {
                out.buttons |= self.dodge(room, me, out.yaw);
            } else if if s.def().auto { now < self.rest_until } else { dist(here, foe.at) < 300.0 && now < self.click_at } {
                out.buttons |= self.dodge(room, me, out.yaw);
                out.buttons |= if self.duck { btn::DUCK } else { 0 };
            }
            return out;
        }
        self.burst_end = 0.0;

        // the one they saw has gone behind something
        if let Some(lost) = self.foe.take()
            && !busy
            && !matches!(self.errand, Errand::Plant | Errand::Defuse)
            && random() < 0.5
        {
            self.go(room, ground, here, Errand::Go, lost.at, now + 5000.0);
        }

        match (self.errand, next) {
            (Errand::Plant, None) if room.world.in_bomb_target(here).is_some() => {
                out.slot = if s.weapon == C4 { 0 } else { 5 };
                out.buttons |= if s.weapon == C4 { btn::ATTACK } else { 0 };
                self.face(me, 30.0, me.yaw, skill.turn, &mut out);
                return out;
            }
            (Errand::Defuse, None) => {
                if let Bomb::Planted(b) = room.bomb {
                    let (pitch, yaw) = aim(s.eye(), b.pos);
                    self.face(me, pitch, yaw, skill.turn, &mut out);
                    let there = dot(angle_vectors(out.pitch, out.yaw).forward, sub(b.pos, s.eye())) > 0.0;
                    out.buttons |= if there { btn::USE } else { 0 };
                }
                return out;
            }
            (Errand::Plant | Errand::Go, None) => self.decide_at = self.decide_at.min(now + 200.0),
            _ => {}
        }

        out.slot = self.arm(me, false);
        let gun = s.def();
        let low = s.current_item().is_some_and(|i| f64::from(i.clip) < f64::from(gun.clip) * 0.6 && i.reserve > 0);
        if low && s.reload_end == 0.0 && s.prev_buttons & btn::RELOAD == 0 {
            out.buttons |= btn::RELOAD;
        }
        let Some(next) = next else {
            if now >= self.gaze.1 {
                self.watch(room, me, ground);
            }
            let (pitch, yaw) = aim(s.eye(), [self.gaze.0[0], self.gaze.0[1], self.gaze.0[2] + EYES]);
            self.face(me, pitch, yaw, skill.turn * 0.6, &mut out);
            self.was = (here, now);
            return out;
        };
        // where they go, or where a noise came from
        let (to, height) = if now < self.gaze.1 && self.errand != Errand::Go { (self.gaze.0, EYES) } else { (next, EYES) };
        let (pitch, yaw) = aim(s.eye(), [to[0], to[1], to[2] + height]);
        self.face(me, pitch.clamp(-25.0, 25.0), yaw, skill.turn, &mut out);
        if now < self.start || room.phase == Phase::Freeze {
            self.was = (here, now);
            return out;
        }
        self.walk(room, ground, here, next, &mut out);
        out
    }

    fn walk(&mut self, room: &Room, ground: &Ground, here: V3, next: V3, out: &mut Move) {
        out.buttons |= Self::step(here, next, out.yaw);
        if room.time < self.aside_until {
            out.buttons |= if self.side > 0.0 { btn::LEFT } else { btn::RIGHT };
            out.buttons |= if self.stuck > 1 { btn::JUMP } else { 0 };
        }
        self.unstick(room, here, ground);
    }
}

impl Plan {
    fn prepare(&mut self, room: &Room, ground: &Ground, minds: &BTreeMap<u32, Mind>) {
        if self.round != room.round {
            *self = Self { round: room.round, site: whole(&room.random, ground.sites.len()), alarm: [None; 3], sent: 0 };
        }
        if !room.tick.is_multiple_of(16) {
            return;
        }
        // a player who has the bomb decides where it goes
        if let Bomb::Carried(id) = room.bomb
            && let Some(p) = room.players.get(&id).filter(|p| !p.bot)
        {
            let far = |site: &usize| dist(ground.middle(*site), p.sim.origin);
            self.site = (0..ground.sites.len()).min_by(|a, b| far(a).total_cmp(&far(b))).unwrap_or(0);
        }
        let (team, pos) = match room.bomb {
            Bomb::Dropped { pos, .. } => (T, pos),
            Bomb::Planted(b) => (CT, b.pos),
            _ => return self.sent = 0,
        };
        let alive = |id: &u32| room.players.get(id).filter(|p| p.alive && p.team == team).map(|p| dist(p.sim.origin, pos));
        // whoever was sent stays so, unless another one is much nearer
        let far = |id: &u32| alive(id).map(|d| if *id == self.sent { d - 300.0 } else { d });
        let nearest = minds.keys().filter_map(|id| Some((far(id)?, *id))).min_by(|a, b| a.0.total_cmp(&b.0));
        self.sent = nearest.map_or(0, |(_, id)| id);
    }
}

impl Room {
    /// The empty places of the match go to the computer. Nothing happens on a map where it does not know its way.
    pub fn invite_bots(&mut self, level: Level) {
        let Some(ground) = GROUNDS.get(self.map_id).filter(|_| self.campus.is_none()) else { return };
        let plan = Plan { round: 0, site: 0, alarm: [None; 3], sent: 0 };
        self.crew = Some(Crew { level, ground, minds: BTreeMap::new(), plan });
    }

    /// The players who are somebody.
    pub fn humans(&self) -> impl Iterator<Item = &Player> {
        self.players.values().filter(|p| !p.bot)
    }

    /// As many of them as there are empty places. Nobody takes the place of a bot who is alive in the middle of a round: they wait
    /// for the next one, as they would without.
    pub fn fill_places(&mut self) {
        if self.crew.is_none() {
            return;
        }
        let quiet = matches!(self.phase, Phase::Warmup | Phase::Freeze);
        // they begin with somebody, and go on for whoever watches
        let plays = self.humans().any(|p| p.team != SPEC) || (self.phase != Phase::Warmup && self.humans().next().is_some());
        let mut came = false;
        for team in [T, CT] {
            let taken = self.humans().filter(|p| p.team == team).count();
            let wanted = if plays { SIDE.saturating_sub(taken) } else { 0 };
            let carries = |id: u32| matches!(self.bomb, Bomb::Carried(who) if who == id);
            let all = self.players.values().filter(|p| p.bot && p.team == team);
            let mut bots: Vec<_> = all.map(|p| (p.alive, carries(p.id), p.id)).collect();
            bots.sort_unstable(); // the dead first, and last the one who has the bomb
            while bots.len() > wanted && (quiet || !plays || !bots[0].0) {
                self.remove_player(bots.remove(0).2, "bot");
            }
            for _ in bots.len()..if quiet { wanted } else { 0 } {
                self.add_bot(team);
                came = true;
            }
        }
        // somebody has come with the name of one of them
        let theirs: BTreeSet<_> = self.humans().map(|p| p.name.to_lowercase()).collect();
        let same: Vec<_> =
            self.players.values().filter(|p| p.bot && theirs.contains(&p.name.to_lowercase())).map(|p| p.id).collect();
        for id in same {
            let name = self.free_name();
            if let Some(p) = self.players.get_mut(&id) {
                p.name = name;
                self.roster_dirty = true;
            }
        }
        // a whole team of friends may have left: the match begins again with those who come in their place
        if came {
            self.check_teams_for_warmup();
        }
    }

    /// One that nobody has, somebody included.
    fn free_name(&self) -> String {
        let taken = |n: &str| self.players.values().any(|p| p.name.to_lowercase() == n.to_lowercase());
        let mut names: Vec<_> = NAMES.into_iter().filter(|n| !taken(n)).collect();
        shuffle(&self.random, &mut names);
        names.first().copied().unwrap_or("Ohm").to_owned()
    }

    fn add_bot(&mut self, team: Team) {
        let name = self.free_name();
        let id = self.seat(Box::new(Nobody), name, true);
        let time = self.time;
        if let Some(crew) = &mut self.crew {
            crew.minds.insert(id, Mind::new(time));
        }
        if let Some(p) = self.players.get_mut(&id) {
            p.team = team;
            p.respawn_at = Some(time + 500.0);
        }
        if self.phase == Phase::Freeze {
            self.spawn_player(id, false, None);
        }
    }

    /// What each of those alive is about, for the tests.
    pub fn minds(&self) -> Vec<String> {
        let all = self.crew.iter().flat_map(|c| &c.minds);
        all.filter_map(|(id, m)| {
            let p = self.players.get(id).filter(|p| p.alive)?;
            let o = p.sim.origin.map(f64::round);
            Some(format!(
                "{} {} {o:?} {:?} {} steps to {:?}, stuck {}, foe {:?}, {} hp",
                p.team,
                p.name,
                m.errand,
                m.way.len(),
                m.end.map(f64::round),
                m.stuck,
                m.foe.map(|f| f.id),
                p.health
            ))
        })
        .collect()
    }

    pub fn step_bots(&mut self) {
        if self.tick.is_multiple_of(32) {
            self.fill_places();
        }
        let Some(mut crew) = self.crew.take() else { return };
        let skill = crew.level.skill();
        crew.minds.retain(|id, _| self.players.contains_key(id));
        crew.plan.prepare(self, crew.ground, &crew.minds);
        let glass: Vec<_> = self.world.parts.iter().filter(|b| b.breakable).map(|b| b.index).collect();
        let order: Vec<_> = crew.minds.keys().copied().collect();
        for (k, id) in order.into_iter().enumerate() {
            let (Some(mind), Some(p)) = (crew.minds.get_mut(&id), self.players.get(&id)) else { continue };
            if !p.alive || p.credit < 1 || self.phase == Phase::MatchOver {
                mind.foe = None;
                continue;
            }
            if mind.round != self.round {
                *mind =
                    Mind { round: self.round, site: (k + self.round as usize) % crew.ground.sites.len(), ..Mind::new(self.time) };
                mind.taste = whole(&self.random, 1 << 30) as u64;
                let leads = matches!(self.bomb, Bomb::Carried(carrier) if carrier != id);
                let late = between(&self.random, 0.0, if leads { 1200.0 } else { 2500.0 });
                // five together against two who miss would take the site every time
                let late = late + if p.team == T && skill.spread > 0.0 { between(&self.random, 0.0, skill.spread) } else { 0.0 };
                mind.start = self.time.max(if self.phase == Phase::Freeze { self.phase_end } else { 0.0 }) + late;
            }
            let shops = !mind.bought && self.phase == Phase::Freeze && self.phase_end - self.time < 3500.0 - 250.0 * k as f64;
            let list = if shops { Mind::shop(self, p) } else { vec![] };
            mind.bought |= shops;
            let Move { buttons, slot, pitch, yaw } = mind.think(self, p, crew.ground, &glass, &skill, &mut crew.plan);
            for what in list {
                self.buy(id, what);
            }
            let Some(p) = self.players.get_mut(&id) else { continue };
            p.credit -= 1;
            p.last_seq += 1;
            (p.pitch, p.yaw) = (pitch, yaw);
            let cmd = Cmd { seq: p.last_seq, pitch, yaw, buttons, slot };
            self.run(id, &cmd, self.time);
        }
        self.crew = Some(crew);
    }
}
