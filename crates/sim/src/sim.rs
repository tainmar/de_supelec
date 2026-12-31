//! One command of one player: movement and weapons, as the browser predicts them.
//! Everything here must be deterministic given the state, the command and the context.
use crate::campus;
use crate::collision::{PlayerBox, World};
use crate::constants::*;
use crate::math::{Mulberry32, V3, angle_vectors, dot, hypot, pow, shot_rng, sub};
use crate::pmove::{Body, MoveCmd, move_from_buttons, player_move};
use serde_json::{Map, Value, json};
use std::ops::{Deref, DerefMut};

/// JSON as JavaScript writes it: a whole number has no decimal point.
pub fn num(v: f64) -> Value {
    if v.fract() == 0.0 && v.abs() < 9e15 { Value::from(v as i64) } else { Value::from(v) }
}
pub fn nums(v: &[f64]) -> Value {
    v.iter().map(|x| num(*x)).collect()
}

/// What a player holds in a slot, or what lies on the ground. A bag of grenades has `counts`, in the order of GRENADES,
/// and `id` is the one in front.
#[derive(Clone, Debug, PartialEq)]
pub struct Item {
    pub id: WeaponId,
    pub clip: i32,
    pub reserve: i32,
    pub silenced: Option<bool>,
    pub burst: Option<bool>,
    /// when it can be used again, on the clock of the player who holds it
    pub cooldown: Option<f64>,
    pub counts: Option<[Option<i32>; 3]>,
}

impl Item {
    fn new(id: WeaponId) -> Self {
        Self { id, clip: 0, reserve: 0, silenced: None, burst: None, cooldown: None, counts: None }
    }

    pub fn def(&self) -> &'static Weapon {
        &WEAPONS[self.id]
    }

    pub fn is_silenced(&self) -> bool {
        self.silenced == Some(true)
    }

    pub fn count(&self, id: WeaponId) -> i32 {
        let kind = GRENADES.iter().position(|g| *g == id);
        kind.and_then(|k| self.counts?[k]).unwrap_or(0)
    }

    fn json(&self) -> Value {
        let mut o = Map::new();
        o.insert("id".into(), self.def().id.into());
        if self.def().clip > 0 {
            o.insert("clip".into(), self.clip.into());
            o.insert("reserve".into(), self.reserve.into());
        }
        if let Some(on) = self.silenced {
            o.insert("sil".into(), i32::from(on).into());
        }
        if let Some(on) = self.burst {
            o.insert("burst".into(), i32::from(on).into());
        }
        if let Some(t) = self.cooldown {
            o.insert("na".into(), num(t));
        }
        if let Some(counts) = self.counts {
            let held = GRENADES.iter().zip(counts).filter_map(|(id, n)| Some((WEAPONS[*id].id.to_owned(), n?.into())));
            o.insert("counts".into(), Value::Object(held.collect()));
        }
        Value::Object(o)
    }
}

/// The items by slot: 1 primary weapon or shield, 2 pistol, 3 knife, 4 grenades, 5 bomb. Slot 0 is never used.
pub type Slots = [Option<Item>; 6];

#[derive(Clone, Debug, PartialEq)]
pub struct Sim {
    pub body: Body,
    /// seconds simulated: the clock of the times below
    pub time: f64,
    pub weapon: WeaponId,
    pub last_weapon: WeaponId,
    pub slots: Slots,
    pub pin: f64,
    pub released: bool,
    pub thrown: f64,
    pub shield_up: bool,
    pub shield_time: f64,
    pub next_attack: f64,
    pub next_attack2: f64,
    pub reload_end: f64,
    pub deploy_end: f64,
    pub shots_fired: i32,
    pub decrease_shots_fired: f64,
    pub accuracy: f64,
    pub last_fire: f64,
    pub direction: i32,
    pub zoom: i32,
    pub resume_zoom: i32,
    pub prev_buttons: i32,
    pub plant_start: f64,
    pub defusing: bool,
    pub burst_left: i32, // three-round burst: rounds still to fire
    pub burst_next: f64, // time of the next burst round
    pub sil_end: f64,    // end of the silencer attach/detach animation
}

impl Default for Sim {
    fn default() -> Self {
        Self {
            body: Body::default(),
            time: 0.0,
            weapon: KNIFE,
            last_weapon: KNIFE,
            slots: [None, None, None, Some(Item::new(KNIFE)), None, None],
            pin: 0.0,
            released: false,
            thrown: 0.0,
            shield_up: false,
            shield_time: 0.0,
            next_attack: 0.0,
            next_attack2: 0.0,
            reload_end: 0.0,
            deploy_end: 0.0,
            shots_fired: 0,
            decrease_shots_fired: 0.0,
            accuracy: 0.0,
            last_fire: 0.0,
            direction: 0,
            zoom: 0,
            resume_zoom: 0,
            prev_buttons: 0,
            plant_start: 0.0,
            defusing: false,
            burst_left: 0,
            burst_next: 0.0,
            sil_end: 0.0,
        }
    }
}

impl Deref for Sim {
    type Target = Body;
    fn deref(&self) -> &Body {
        &self.body
    }
}
impl DerefMut for Sim {
    fn deref_mut(&mut self) -> &mut Body {
        &mut self.body
    }
}

fn initial_accuracy(profile: &str) -> f64 {
    match profile {
        "glock" | "deagle" => 0.9,
        "usp" => 0.92,
        "ak47" | "m4a1" => 0.2,
        _ => 0.0,
    }
}

impl Sim {
    pub fn has_shield(&self) -> bool {
        self.slots[1].as_ref().is_some_and(|i| i.id == SHIELD)
    }
    pub fn holds(&self, slot: usize, id: WeaponId) -> bool {
        self.slots[slot].as_ref().is_some_and(|i| i.id == id)
    }
    pub fn shield_active(&self) -> bool {
        self.shield_up && self.time >= self.shield_time - SHIELD_TIME * 0.25
    }
    /// A grenade in hand with the pin out, or a bomb being planted: the hands are not free.
    pub fn busy(&self) -> bool {
        self.pin != 0.0 || self.thrown != 0.0 || self.plant_start != 0.0
    }
    pub fn def(&self) -> &'static Weapon {
        &WEAPONS[self.weapon]
    }
    pub fn current_item(&self) -> Option<&Item> {
        self.slots[self.def().slot].as_ref()
    }
    fn current_item_mut(&mut self) -> Option<&mut Item> {
        self.slots[self.def().slot].as_mut()
    }

    pub fn give_weapon(&mut self, id: WeaponId) {
        let def = &WEAPONS[id];
        if let Some(kind) = GRENADES.iter().position(|g| *g == id) {
            let bag = self.slots[4].get_or_insert_with(|| Item { counts: Some([None; 3]), ..Item::new(id) });
            let counts = bag.counts.get_or_insert([None; 3]);
            counts[kind] = Some(def.limit.min(counts[kind].unwrap_or(0) + 1));
            return;
        }
        self.slots[def.slot] = Some(Item { clip: def.clip, reserve: def.reserve, ..Item::new(id) });
    }

    pub fn best_weapon(&self) -> WeaponId {
        match (&self.slots[1], &self.slots[2]) {
            (Some(gun), _) if gun.id != SHIELD => gun.id,
            (_, Some(pistol)) => pistol.id,
            _ => KNIFE,
        }
    }

    /// Puts the weapon in hand away. Its cooldown stays with it, so it neither blocks the next weapon nor disappears by
    /// switching back and forth. A silencer half screwed on or off is back as it was.
    pub fn holster(&mut self) {
        let (weapon, time, next, sil_end) = (self.weapon, self.time, self.next_attack, self.sil_end);
        if let Some(item) = self.current_item_mut().filter(|i| i.id == weapon) {
            if sil_end > time {
                item.silenced = Some(!item.is_silenced());
            } else if next > time {
                item.cooldown = Some(next);
            }
        }
        self.next_attack = time;
        self.sil_end = 0.0;
    }

    pub fn deploy(&mut self, id: WeaponId) {
        self.holster();
        let id = if id == SHIELD { self.best_weapon() } else { id };
        self.pin = 0.0;
        self.thrown = 0.0;
        self.shield_time = 0.0;
        self.shield_up = false;
        self.released = false;
        if self.weapon != id {
            self.last_weapon = self.weapon;
        }
        self.weapon = id;
        let def = &WEAPONS[id];
        self.deploy_end = self.time + def.deploy;
        let cooldown = self.current_item_mut().and_then(|i| i.cooldown.take()).unwrap_or(0.0);
        self.next_attack = cooldown.max(self.time);
        self.next_attack2 = self.next_attack;
        self.reload_end = 0.0;
        self.zoom = 0;
        self.resume_zoom = 0;
        self.shots_fired = 0;
        self.accuracy = initial_accuracy(def.profile);
        self.last_fire = 0.0;
        self.plant_start = 0.0;
        self.burst_left = 0;
    }

    fn max_speed(&self) -> f64 {
        let def = self.def();
        if self.shield_up {
            WEAPONS[SHIELD].speed
        } else if def.scoped_speed > 0.0 && self.zoom > 0 {
            def.scoped_speed
        } else {
            def.speed
        }
    }

    fn kick_back(&mut self, rng: &mut Mulberry32, k: [f64; 6], dir_change: f64) {
        let [up_base, lat_base, up_mod, lat_mod, up_max, lat_max] = k;
        let shots = f64::from(self.shots_fired);
        let (front, side) =
            if self.shots_fired == 1 { (up_base, lat_base) } else { (shots * up_mod + up_base, shots * lat_mod + lat_base) };
        self.punch[0] = (self.punch[0] - front).max(-up_max);
        self.punch[1] =
            if self.direction == 1 { (self.punch[1] + side).min(lat_max) } else { (self.punch[1] - side).max(-lat_max) };
        if (rng.random() * (dir_change + 1.0)).floor() == 0.0 {
            self.direction = i32::from(self.direction == 0);
        }
    }

    fn pistol_accuracy(&mut self, decay: f64, factor: f64, lo: f64, hi: f64) {
        if self.last_fire != 0.0 {
            self.accuracy = (self.accuracy - (decay - (self.time - self.last_fire)) * factor).clamp(lo, hi);
        }
        self.last_fire = self.time;
    }

    /// The spread of a shot, with its effect on the accuracy and the recoil. `shots_fired` already counts it.
    fn spread_and_kick(&mut self, rng: &mut Mulberry32, prev_shots: i32) -> f64 {
        let speed = hypot(&[self.velocity[0], self.velocity[1]]);
        let (air, duck) = (self.in_air(), self.ducking);
        let def = self.def();
        let (silenced, burst) = self.current_item().map_or((false, false), |i| (i.is_silenced(), i.burst == Some(true)));
        let a = 1.0 - self.accuracy;
        let prev = f64::from(prev_shots);
        // in the air, moving, crouched, standing
        let pick = |v: [f64; 4]| {
            v[if air {
                0
            } else if speed > 0.0 {
                1
            } else if duck {
                2
            } else {
                3
            }]
        };
        let spread = match def.profile {
            "glock" => {
                let s = pick(if burst { [1.2, 0.185, 0.095, 0.3] } else { [1.0, 0.165, 0.075, 0.1] }) * a;
                self.pistol_accuracy(0.325, 0.275, 0.6, 0.9);
                self.punch[0] -= 2.0;
                s
            }
            "usp" => {
                let s = pick(if silenced { [1.3, 0.25, 0.125, 0.15] } else { [1.2, 0.225, 0.08, 0.1] }) * a;
                self.pistol_accuracy(0.3, 0.275, 0.6, 0.92);
                self.punch[0] -= 2.0;
                s
            }
            "deagle" => {
                let s = pick([1.5, 0.25, 0.115, 0.13]) * a;
                self.pistol_accuracy(0.4, 0.35, 0.55, 0.9);
                self.punch[0] -= 2.0;
                s
            }
            "mp5" => {
                let acc = if prev_shots == 0 { 0.0 } else { (prev * prev / 220.1 + 0.45).min(0.75) };
                if air {
                    self.kick_back(rng, [0.9, 0.475, 0.35, 0.0425, 5.0, 3.0], 6.0);
                } else if speed > 0.0 {
                    self.kick_back(rng, [0.5, 0.275, 0.2, 0.03, 3.0, 2.0], 10.0);
                } else if duck {
                    self.kick_back(rng, [0.225, 0.15, 0.1, 0.015, 2.0, 1.0], 10.0);
                } else {
                    self.kick_back(rng, [0.25, 0.175, 0.125, 0.02, 2.25, 1.25], 10.0);
                }
                if air { 0.2 * acc } else { 0.04 * acc }
            }
            "ak47" => {
                let acc = if prev_shots == 0 { 0.2 } else { (pow(prev, 3.0) / 200.0 + 0.35).min(1.25) };
                if speed > 0.0 {
                    self.kick_back(rng, [1.5, 0.45, 0.225, 0.05, 6.5, 2.5], 7.0);
                } else if air {
                    self.kick_back(rng, [2.0, 1.0, 0.5, 0.35, 9.0, 6.0], 5.0);
                } else if duck {
                    self.kick_back(rng, [0.9, 0.35, 0.15, 0.025, 5.5, 1.5], 9.0);
                } else {
                    self.kick_back(rng, [1.0, 0.375, 0.175, 0.0375, 5.75, 1.75], 8.0);
                }
                if air {
                    0.04 + 0.4 * acc
                } else if speed > 140.0 {
                    0.04 + 0.07 * acc
                } else {
                    0.0275 * acc
                }
            }
            "m4a1" => {
                let acc = if prev_shots == 0 { 0.2 } else { (pow(prev, 3.0) / 220.0 + 0.3).min(1.0) };
                if speed > 0.0 {
                    self.kick_back(rng, [1.0, 0.45, 0.28, 0.045, 3.75, 3.0], 7.0);
                } else if air {
                    self.kick_back(rng, [1.2, 0.5, 0.23, 0.15, 5.5, 3.5], 6.0);
                } else if duck {
                    self.kick_back(rng, [0.6, 0.3, 0.2, 0.0125, 3.25, 2.0], 7.0);
                } else {
                    self.kick_back(rng, [0.65, 0.35, 0.25, 0.015, 3.5, 2.25], 7.0);
                }
                if air {
                    0.035 + 0.4 * acc
                } else if speed > 140.0 {
                    0.035 + 0.07 * acc
                } else if silenced {
                    0.025 * acc
                } else {
                    0.02 * acc
                }
            }
            "shotgun" => {
                self.punch[0] -= if def.auto { 2.0 } else { 4.0 };
                if air {
                    0.15
                } else if speed > 140.0 {
                    0.095
                } else {
                    0.0675
                }
            }
            "awp" => {
                self.punch[0] -= 2.0;
                let s = if air {
                    0.85
                } else if speed > 140.0 {
                    0.25
                } else if speed > 10.0 {
                    0.1
                } else if duck {
                    0.0
                } else {
                    0.001
                };
                if self.zoom == 0 { s + 0.08 } else { s }
            }
            _ => 0.0,
        };
        if def.optic && self.zoom != 0 { spread * 0.65 } else { spread }
    }

    /// Direction of a bullet: the view and the recoil, then a spread both sides draw from the same numbers (FireBullets3).
    fn shot_direction(punch: V3, cmd: &Cmd, rng: &mut Mulberry32, spread: f64) -> V3 {
        let axes = angle_vectors(cmd.pitch + punch[0], cmd.yaw + punch[1]);
        let (x, y) = loop {
            let x = (rng.random() - 0.5) + (rng.random() - 0.5);
            let y = (rng.random() - 0.5) + (rng.random() - 0.5);
            if x * x + y * y <= 1.0 {
                break (x, y);
            }
        };
        let dir = [0, 1, 2].map(|k| axes.forward[k] + x * spread * axes.right[k] + y * spread * axes.up[k]);
        let l = hypot(&dir);
        dir.map(|v| v / l)
    }

    // Keep the grenade selected through the follow-through, even for the last one.
    // The server starts its timer only at release. The pin can be held indefinitely.
    fn grenade_step(&mut self, cmd: &Cmd, can_act: bool, events: &mut Vec<Event>) {
        let id = self.weapon;
        let attack = cmd.buttons & btn::ATTACK != 0;
        let left = self.slots[4].as_ref().map_or(0, |bag| bag.count(id));
        if self.thrown != 0.0 {
            if self.time < self.thrown + THROW_RECOVERY {
                return;
            }
            if left == 0 {
                let other = self.slots[4].as_ref().and_then(|bag| GRENADES.into_iter().find(|g| bag.count(*g) != 0));
                match (other, &mut self.slots[4]) {
                    (Some(other), Some(bag)) => bag.id = other,
                    (_, slot) => *slot = None,
                }
                self.deploy(self.best_weapon());
            } else {
                self.deploy(id);
            }
            return;
        }
        if !can_act || self.time < self.next_attack {
            return;
        }
        if self.pin == 0.0 && attack && left != 0 {
            self.pin = self.time;
            events.push(Event::Pin);
        }
        if self.pin == 0.0 {
            return;
        }
        if !attack {
            self.released = true;
        }
        if !self.released || self.time < self.pin + THROW_WINDUP {
            return;
        }
        if let (Some(kind), Some(counts)) =
            (GRENADES.iter().position(|g| *g == id), self.slots[4].as_mut().and_then(|bag| bag.counts.as_mut()))
        {
            counts[kind] = Some(left - 1);
        }
        self.thrown = self.time;
        self.pin = 0.0;
        self.released = false;
        events.push(Event::Throw { weapon: id, eye: self.eye() });
    }

    fn start_reload(&mut self, events: &mut Vec<Event>) {
        let def = self.def();
        let wanted = self.current_item().is_some_and(|i| i.clip < def.clip && i.reserve > 0);
        if def.clip > 0 && self.reload_end == 0.0 && self.time >= self.sil_end && wanted {
            self.reload_end = self.time + def.reload;
            self.zoom = 0;
            self.resume_zoom = 0;
            self.shots_fired = 0;
            self.burst_left = 0;
            events.push(Event::Reload { weapon: self.weapon });
        }
    }

    /// The state of the player as sent to their own browser, which goes on from there.
    pub fn pack(&self) -> Value {
        let slots: Map<String, Value> =
            (1..6).map(|k| (k.to_string(), self.slots[k].as_ref().map_or(Value::Null, Item::json))).collect();
        let flag = i32::from;
        json!({
            "o": nums(&self.origin), "v": nums(&self.velocity), "uh": self.usehull, "dk": flag(self.ducking), "id": flag(self.in_duck),
            "dt": num(self.duck_time), "vo": num(self.view_ofs), "og": self.onground, "ob": self.old_buttons, "st": num(self.stamina),
            "fv": num(self.fall_velocity), "mt": self.movetype, "pu": nums(&self.punch),
            "pin": num(self.pin), "rel": flag(self.released), "th": num(self.thrown), "sh": flag(self.shield_up), "sht": num(self.shield_time),
            "t": num(self.time), "w": self.def().id, "lw": WEAPONS[self.last_weapon].id, "sl": slots,
            "na": num(self.next_attack), "na2": num(self.next_attack2), "re": num(self.reload_end), "de": num(self.deploy_end),
            "sf": self.shots_fired, "dsf": num(self.decrease_shots_fired), "ac": num(self.accuracy), "lf": num(self.last_fire),
            "dr": self.direction, "zm": self.zoom, "rz": self.resume_zoom, "pb": self.prev_buttons, "ps": num(self.plant_start),
            "df": flag(self.defusing), "bl": self.burst_left, "bn": num(self.burst_next), "se": num(self.sil_end),
        })
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Cmd {
    pub seq: i32,
    pub buttons: i32,
    pub pitch: f64,
    pub yaw: f64,
    /// slot asked for, or 0
    pub slot: usize,
}

/// What the player's surroundings allow.
pub struct Ctx<'a> {
    pub world: &'a World,
    pub boxes: &'a [PlayerBox],
    pub frozen: bool,
    /// on the campus walk: no weapons, and other speeds
    pub unarmed: bool,
    pub seed: u32,
    /// may plant the bomb, if in a bomb site
    pub can_plant: bool,
    /// the bomb to defuse
    pub bomb: Option<V3>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Shot {
    pub weapon: WeaponId,
    pub eye: V3,
    pub dir: V3,
    pub seq: i32,
    pub spread: f64,
    pub dmg: f64,
    pub range: f64,
    pub silenced: bool,
    /// the other pellets of a shotgun shell
    pub pellets: Vec<V3>,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Event {
    Land { vel: f64 },
    Drop { item: Item },
    Pin,
    Shield,
    Throw { weapon: WeaponId, eye: V3 },
    Reload { weapon: WeaponId },
    Dry,
    Silencer,
    PlantStart,
    Plant { origin: V3 },
    Knife { stab: bool, eye: V3, dir: V3 },
    Fire(Shot),
}

/// Advances a player by one command, and says what happened.
pub fn simulate_cmd(s: &mut Sim, cmd: &Cmd, ctx: &Ctx) -> Vec<Event> {
    let mut events = vec![];
    s.time += TICK_DT;
    let buttons = cmd.buttons;
    let held = |b: i32| buttons & b != 0;
    let before = s.prev_buttons;
    let pressed = |b: i32| buttons & !before & b != 0;

    // Weapon switch (slot request)
    let locked = s.busy();
    if cmd.slot != 0 && !locked {
        let weapon = s.weapon;
        if let Some(item) = &mut s.slots[cmd.slot] {
            if cmd.slot == 4 && item.id == weapon {
                let owned: Vec<_> = GRENADES.into_iter().filter(|g| item.count(*g) != 0).collect();
                let next = owned.iter().position(|g| *g == item.id).map_or(0, |i| i + 1);
                if !owned.is_empty() {
                    item.id = owned[next % owned.len()];
                }
            }
            let asked = item.id;
            let next = if asked == SHIELD { s.best_weapon() } else { asked };
            if next != s.weapon {
                s.deploy(next);
            }
        }
    }

    // Drop current weapon (G)
    if pressed(btn::DROP) && !ctx.frozen && !locked {
        let slot = if s.has_shield() && s.weapon != C4 { 1 } else { s.def().slot };
        if matches!(slot, 1 | 2 | 5) && s.slots[slot].is_some() {
            // Its cooldown goes with it only until it lies on the ground.
            s.holster();
            if let Some(item) = s.slots[slot].take() {
                events.push(Event::Drop { item });
            }
            s.deploy(s.best_weapon());
        }
    }

    // Movement restrictions
    let planting = s.weapon == C4
        && held(btn::ATTACK)
        && !s.in_air()
        && !ctx.frozen
        && ctx.can_plant
        && ctx.world.in_bomb_target(s.origin).is_some();
    s.defusing = !ctx.frozen && ctx.bomb.is_some_and(|bomb| can_defuse_at(s, cmd, bomb));
    let mut move_buttons = buttons;
    let mut maxspeed = if !ctx.unarmed {
        s.max_speed()
    } else {
        move_buttons &= !btn::WALK; // already in the speed
        if held(btn::WALK) {
            campus::WALK
        } else if held(btn::SPRINT) {
            campus::SPRINT
        } else {
            campus::SPEED
        }
    };
    if ctx.frozen || planting || s.defusing {
        maxspeed = 0.0;
        move_buttons &= !(btn::JUMP | btn::FORWARD | btn::BACK | btn::LEFT | btn::RIGHT);
    }
    let (fmove, smove) = move_from_buttons(move_buttons, maxspeed);
    let limit = if ctx.unarmed { maxspeed } else { maxspeed.min(mv::MAXSPEED) };
    let step = MoveCmd { buttons: move_buttons, fmove, smove, pitch: cmd.pitch, yaw: cmd.yaw };
    let moved = player_move(&mut s.body, step, ctx.world, limit, ctx.boxes, ctx.unarmed);
    if moved.landed != 0.0 {
        events.push(Event::Land { vel: moved.landed });
    }

    if !ctx.unarmed {
        use_weapon(s, cmd, ctx, planting, &mut events);
    }
    s.prev_buttons = buttons;
    events
}

fn use_weapon(s: &mut Sim, cmd: &Cmd, ctx: &Ctx, planting: bool, events: &mut Vec<Event>) {
    let buttons = cmd.buttons;
    let held = |b: i32| buttons & b != 0;
    let before = s.prev_buttons;
    let pressed = |b: i32| buttons & !before & b != 0;
    let def = s.def();

    // Shots-fired decay (CS ItemPostFrame)
    if held(btn::ATTACK) {
        s.decrease_shots_fired = s.time + 0.4;
    } else if def.kind == Kind::Pistol {
        s.shots_fired = 0;
    } else if s.shots_fired > 0 && s.time > s.decrease_shots_fired {
        s.decrease_shots_fired = s.time + 0.0225;
        s.shots_fired = s.shots_fired.min(15) - 1;
    }

    if s.reload_end != 0.0 && s.time >= s.reload_end {
        s.reload_end = 0.0;
        if let Some(item) = s.current_item_mut().filter(|_| def.clip > 0) {
            let take = (def.clip - item.clip).min(item.reserve);
            item.clip += take;
            item.reserve -= take;
        }
    }

    // AWP auto re-zoom after the bolt cycles
    if s.resume_zoom != 0 && s.time >= s.next_attack {
        s.zoom = s.resume_zoom;
        s.resume_zoom = 0;
    }

    let shield = s.has_shield() && s.weapon != C4;
    let ready = !ctx.frozen && s.time >= s.deploy_end && s.time >= s.shield_time;
    let idle = s.pin == 0.0 && s.thrown == 0.0 && s.reload_end == 0.0 && !s.defusing && s.time >= s.next_attack;
    if shield && ready && pressed(btn::ATTACK2) && idle {
        s.shield_up = !s.shield_up;
        s.shield_time = s.time + SHIELD_TIME;
        s.burst_left = 0;
        events.push(Event::Shield);
    }
    let can_act = ready && !s.shield_up && s.time >= s.shield_time;
    if def.slot == 4 {
        return s.grenade_step(cmd, can_act, events);
    }

    if can_act && pressed(btn::RELOAD) {
        s.start_reload(events);
    }

    // Integrated optics toggle one level. Sniper scopes cycle two levels.
    if can_act && pressed(btn::ATTACK2) && def.scoped_speed > 0.0 && s.reload_end == 0.0 && s.time >= s.next_attack2 {
        s.zoom = (s.zoom + 1) % if def.optic { 2 } else { ZOOM_LEVELS };
        s.resume_zoom = 0;
        s.next_attack2 = s.time + 0.3;
    }

    // Right click on the USP / M4A1 screws the silencer on or off; on the Glock and FAMAS it toggles burst mode.
    // Both are kept on the weapon itself, so a dropped weapon keeps them (as in CS).
    if !shield && can_act && pressed(btn::ATTACK2) && s.reload_end == 0.0 && s.time >= s.next_attack2 {
        let time = s.time;
        if let Some(item) = s.current_item_mut() {
            if let Some(silencer) = def.silencer {
                item.silenced = Some(!item.is_silenced());
                s.sil_end = time + silencer.time;
                s.next_attack = s.next_attack.max(s.sil_end);
                s.next_attack2 = s.sil_end;
                s.burst_left = 0;
                events.push(Event::Silencer);
            } else if def.burst.is_some() {
                item.burst = Some(item.burst != Some(true));
                s.next_attack2 = time + 0.3;
            }
        }
    }

    if s.weapon == C4 {
        if !planting {
            s.plant_start = 0.0;
        } else if s.plant_start == 0.0 {
            s.plant_start = s.time;
            events.push(Event::PlantStart);
        } else if s.time - s.plant_start >= rules::PLANT_TIME {
            s.plant_start = 0.0;
            s.slots[5] = None;
            events.push(Event::Plant { origin: s.origin });
            s.deploy(s.best_weapon());
        }
    }

    if can_act && def.id == "knife" {
        let slash = held(btn::ATTACK) && s.time >= s.next_attack;
        let stab = !slash && !shield && held(btn::ATTACK2) && s.time >= s.next_attack2;
        if slash {
            s.next_attack = s.time + 0.4;
            s.next_attack2 = s.time + 0.5;
        } else if stab {
            s.next_attack = s.time + 1.1;
            s.next_attack2 = s.time + 1.1;
        }
        if slash || stab {
            events.push(Event::Knife { stab, eye: s.eye(), dir: angle_vectors(cmd.pitch, cmd.yaw).forward });
        }
    }

    if def.clip == 0 {
        return;
    }
    // Guns. The slot of the weapon in hand is never empty.
    let Some((clip, reserve, burst_mode, silenced)) =
        s.current_item().map(|i| (i.clip, i.reserve, i.burst == Some(true), i.is_silenced()))
    else {
        return;
    };
    if can_act && held(btn::ATTACK) && s.reload_end == 0.0 && s.time >= s.next_attack {
        let burst = def.burst.filter(|_| burst_mode);
        let click = before & btn::ATTACK == 0;
        if clip <= 0 {
            if click {
                events.push(Event::Dry);
                s.next_attack = s.time + 0.2;
                s.start_reload(events);
            }
        } else if def.auto || burst.is_some() || click {
            // Semi-automatic weapons need a new click. Burst modes repeat while held.
            let prev_shots = s.shots_fired;
            s.shots_fired += 1;
            use_round(s);
            let mut rng = shot_rng(ctx.seed, cmd.seq);
            // As in CS 1.6, the bullet leaves before the gun kicks: only the recoil of the shots before moves it.
            let punch = s.punch;
            let spread = s.spread_and_kick(&mut rng, prev_shots);
            s.next_attack = s.time + burst.map_or(def.cycle, |b| b.cycle);
            if let Some(b) = burst {
                s.burst_left = b.count - 1;
                s.burst_next = s.time + b.gap;
            }
            if matches!(s.weapon, AWP | SCOUT) && s.zoom > 0 {
                s.resume_zoom = s.zoom;
                s.zoom = 0;
            }
            let dir = Sim::shot_direction(punch, cmd, &mut rng, spread);
            let silencer = def.silencer.filter(|_| silenced);
            events.push(Event::Fire(Shot {
                weapon: s.weapon,
                eye: s.eye(),
                dir,
                seq: cmd.seq,
                spread,
                dmg: silencer.map_or(def.dmg, |x| x.dmg),
                range: silencer.map_or(def.range, |x| x.range),
                silenced: silencer.is_some() || def.suppressed,
                pellets: (1..def.pellets).map(|_| Sim::shot_direction(punch, cmd, &mut rng, spread)).collect(),
            }));
        }
    } else if s.burst_left > 0 && s.time >= s.burst_next {
        // rest of a three-round burst (CS FireRemaining): fixed small spread, lower damage, no extra recoil
        match def.burst {
            Some(b) if clip > 0 && s.reload_end == 0.0 && !ctx.frozen => {
                use_round(s);
                s.burst_left -= 1;
                s.burst_next = s.time + b.gap;
                let dir = Sim::shot_direction(s.punch, cmd, &mut shot_rng(ctx.seed, cmd.seq), b.spread);
                events.push(Event::Fire(Shot {
                    weapon: s.weapon,
                    eye: s.eye(),
                    dir,
                    seq: cmd.seq,
                    spread: b.spread,
                    dmg: b.dmg,
                    range: b.range,
                    silenced: false,
                    pellets: vec![],
                }));
            }
            _ => s.burst_left = 0,
        }
    }
    let empty = s.current_item().is_some_and(|i| i.clip == 0) && reserve > 0;
    if can_act && empty && s.reload_end == 0.0 && s.time >= s.next_attack && !held(btn::ATTACK) {
        s.start_reload(events);
    }
}

fn use_round(s: &mut Sim) {
    if let Some(item) = s.current_item_mut() {
        item.clip -= 1;
    }
}

/// Holding USE, on the ground, close to the planted bomb and roughly facing it.
fn can_defuse_at(s: &Sim, cmd: &Cmd, bomb: V3) -> bool {
    if cmd.buttons & btn::USE == 0 || s.in_air() {
        return false;
    }
    let d = sub(bomb, s.eye());
    let dist = hypot(&d);
    if dist > rules::DEFUSE_RANGE {
        return false;
    }
    dist < 24.0 || dot(angle_vectors(cmd.pitch, cmd.yaw).forward, d) / dist > 0.55
}
