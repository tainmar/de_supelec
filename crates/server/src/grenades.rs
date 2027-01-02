//! Flight, impacts and exposure of grenades. Browsers receive only poses, blast effects and their own flash duration.
use crate::room::{Damage, Player, Room};
use serde_json::{Value, json};
use sim::collision::World;
use sim::constants::*;
use sim::hitzones::ray_player;
use sim::math::{V3, along, angle_vectors, dot, hypot, r1, sub};
use sim::sim::{num, nums};

pub struct Grenade {
    id: u32,
    pub kind: WeaponId,
    owner: u32,
    team: Team,
    pub pos: V3,
    pub velocity: V3,
    pub born: f64,
    pub rest: bool,
    /// when it started to smoke
    pub smoke: Option<f64>,
    pub last_bounce: f64,
}

#[derive(Default)]
pub struct Grenades {
    pub active: Vec<Grenade>,
    launched: u32,
}

/// Somebody in the way of a shot, where they were when it was fired.
#[derive(Clone, Copy, Debug)]
pub struct Target {
    pub id: u32,
    pub origin: V3,
    pub ducked: bool,
    pub yaw: f64,
    pub guarded: bool,
}

/// Where a shot meets the shield of the target. A standing target still exposes the lower legs. Turning away exposes
/// the back, even with the shield up.
pub fn shield_hit(start: V3, dir: V3, target: &Target, range: f64) -> Option<f64> {
    if !target.guarded {
        return None;
    }
    let axes = angle_vectors(0.0, target.yaw);
    let approach = dot(axes.forward, dir);
    if approach > -0.22 {
        return None;
    }
    let local = sub(start, target.origin);
    let t = ((shield::FORWARD - dot(local, axes.forward)) / approach).max(0.0);
    if t > range || dot(local, axes.forward) < 0.0 {
        return None;
    }
    let hit = along(local, dir, t);
    let centre = if target.ducked { shield::CROUCHED - 18.0 } else { shield::STANDING - 36.0 };
    let covered = dot(hit, axes.right).abs() <= shield::HALF_WIDTH && (hit[2] - centre).abs() <= shield::HALF_HEIGHT;
    covered.then_some(t)
}

/// What a flash at `source` does to a player.
pub fn exposure(world: &World, source: V3, p: &Player) -> Option<Value> {
    let eye = p.sim.eye();
    let delta = sub(source, eye);
    let distance = hypot(&delta);
    if distance >= 1500.0 || world.trace_line(source, eye).fraction < 1.0 {
        return None;
    }
    let facing = dot(delta, angle_vectors(p.pitch, p.yaw).forward) >= distance * 0.5;
    let strength = 4.0 * (1.0 - distance / 1500.0);
    let (alpha, hold, fade) = if facing { (1.0, 1.5, 3.0) } else { (0.78, 3.5, 1.75) };
    Some(json!({ "e": "blind", "alpha": num(alpha), "hold": num(strength / hold), "fade": num(strength * fade) }))
}

impl Grenades {
    pub fn snapshot(&self) -> Value {
        self.active
            .iter()
            .map(|g| {
                let [x, y, z] = g.pos.map(|v| num(r1(v)));
                json!([g.id, g.kind, x, y, z, num(g.born), num(g.smoke.unwrap_or(0.0)), i32::from(g.rest)])
            })
            .collect()
    }
}

impl Room {
    pub fn launch(&mut self, id: u32, kind: WeaponId, eye: V3, pitch: f64, yaw: f64) {
        let Some(p) = self.players.get(&id) else { return };
        let pitch = -10.0 + pitch * if pitch < 0.0 { 8.0 / 9.0 } else { 10.0 / 9.0 };
        let forward = angle_vectors(pitch, yaw).forward;
        let speed = ((90.0 - pitch) * 6.0).min(750.0);
        let start = self.world.trace_line(eye, along(eye, forward, 16.0));
        self.grenades.launched += 1;
        self.grenades.active.push(Grenade {
            id: self.grenades.launched,
            kind,
            owner: id,
            team: p.team,
            pos: along(eye, forward, (start.fraction * 16.0 - 1.0).max(0.0)),
            velocity: along(p.sim.velocity, forward, speed),
            born: self.time,
            rest: false,
            smoke: None,
            last_bounce: f64::NEG_INFINITY,
        });
        self.tell_all(json!({ "e": "lob", "w": WEAPONS[kind].id, "p": id }));
    }

    fn fly(&mut self, g: &mut Grenade) {
        let time = self.time;
        g.velocity[2] -= if g.kind == HEGRENADE { 440.0 } else { 400.0 } * TICK_DT;
        let speed = hypot(&g.velocity);
        if speed < 0.01 {
            return;
        }
        let dir = g.velocity.map(|x| x / speed);
        let tr = self.world.trace_line(g.pos, along(g.pos, g.velocity, TICK_DT));
        let mut distance = speed * TICK_DT * tr.fraction;
        let mut normal = (tr.fraction < 1.0).then_some(tr.normal);
        for p in self.players.values() {
            if !p.alive || (p.id == g.owner && time - g.born < 250.0) {
                continue;
            }
            if let Some(hit) = ray_player(g.pos, dir, p.sim.origin, p.sim.usehull == 1, distance) {
                distance = hit.t;
                normal = Some(dir.map(|n| -n));
            }
        }
        g.pos = along(g.pos, dir, distance);
        let Some(normal) = normal else { return };
        g.pos = along(g.pos, normal, 0.35);
        let v = &mut g.velocity;
        let incoming = dot(*v, normal);
        let floor = normal[2] > 0.7;
        let (bounce, friction) = if floor { (0.44, 0.77) } else { (0.54, 0.87) };
        for i in 0..3 {
            v[i] = (v[i] - incoming * normal[i]) * friction - incoming * normal[i] * bounce;
        }
        if floor && v[2].abs() < 36.0 {
            v[2] = 0.0;
            if hypot(&[v[0], v[1]]) < 25.0 {
                g.rest = true;
            }
        }
        if incoming < -65.0 && time - g.last_bounce > 100.0 {
            self.tell_all(json!({ "e": "bounce", "at": nums(&g.pos.map(r1)), "w": WEAPONS[g.kind].id }));
            g.last_bounce = time;
        }
    }

    /// Returns whether it stays: only the smoke does.
    fn detonate(&mut self, g: &mut Grenade) -> bool {
        let pos = g.pos;
        let kind = WEAPONS[g.kind].id;
        self.tell_all(json!({ "e": "detonation", "at": nums(&pos.map(r1)), "w": kind }));
        if g.kind == SMOKEGRENADE {
            g.smoke = Some(self.time);
            return true;
        }
        let owner = self.players.get(&g.owner).filter(|p| p.team == g.team).map(|p| p.id);
        for id in self.ids() {
            let Some(p) = self.players.get_mut(&id).filter(|p| p.alive) else { continue };
            if g.kind == FLASHBANG {
                if let Some(blind) = exposure(&self.world, pos, p) {
                    p.blind_until =
                        self.time + blind["hold"].as_f64().unwrap_or(0.0) * 1000.0 + blind["fade"].as_f64().unwrap_or(0.0) * 500.0;
                    p.tell(blind);
                }
                continue;
            }
            // Classic HE damage penetrates walls. The game's friendly-fire
            // rule still applies if the thrower disconnects or changes team.
            if g.team == p.team && owner != Some(id) {
                continue;
            }
            let amount = 100.0 * (1.0 - hypot(&sub(pos, p.sim.origin)) / 350.0);
            if amount >= 1.0 {
                self.damage(id, owner, Damage { amount, weapon: kind, group: HitGroup::Generic, from: Some(pos), pen: 0.5 });
            }
        }
        if g.kind != HEGRENADE {
            return false;
        }
        for i in 0..self.world.parts.len() {
            let b = &mut self.world.parts[i];
            if !b.breakable || b.broken {
                continue;
            }
            let d = hypot(&[0, 1, 2].map(|k| (b.mins[k] - pos[k]).max(0.0).max(pos[k] - b.maxs[k])));
            if d > 180.0 {
                continue;
            }
            b.hp -= 100.0 * (1.0 - d / 180.0);
            if b.hp <= 0.0 {
                b.broken = true;
                self.world_version += 1;
                self.tell_all(json!({ "e": "glass", "i": i, "p": nums(&pos.map(r1)) }));
            }
        }
        false
    }

    pub fn step_grenades(&mut self) {
        let now = self.time;
        let mut active = std::mem::take(&mut self.grenades.active);
        active.retain_mut(|g| {
            if let Some(since) = g.smoke {
                return now - since < SMOKE_LIFE * 1000.0;
            }
            if !g.rest {
                self.fly(g);
            }
            // Smoke waits for the canister to settle. Discard out-of-map objects.
            if now - g.born >= 1500.0 && (g.kind != SMOKEGRENADE || g.rest) { self.detonate(g) } else { now - g.born <= 10000.0 }
        });
        self.grenades.active = active;
    }
}
