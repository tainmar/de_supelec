//! The browser predicts its player with `shared/*.js`, the server decides with this crate. If they disagree, the player
//! snaps back. So `browser.mjs` runs the code of the browser on random inputs, and this compares every result.
//! It takes a node on the machine.
use serde_json::{Value, json};
use sim::benchpress::{self as press, Set, find_benches};
use sim::campus::{self, ACTS, LOOKS, PLACES};
use sim::collision::{DIST_EPSILON, Map, Trace, World, player_box};
use sim::constants::{equipment_flags as flags, *};
use sim::doors::{Doors, Swing};
use sim::hitzones::ray_player;
use sim::mapdata::parse_map;
use sim::maps::{MAPS, map_named};
use sim::math::V3;
use sim::sim::{Cmd, Ctx, Event, Sim, simulate_cmd};
use std::process::Command;
use std::sync::Arc;

/// sin, cos and pow differ in the last digits from one engine to the next. Anything more is a difference in the code.
const TOLERANCE: f64 = 1e-6;

fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(a), Value::Number(b)) => {
            let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            (a - b).abs() <= TOLERANCE * a.abs().max(1.0)
        }
        (Value::Array(a), Value::Array(b)) => a.len() == b.len() && a.iter().zip(b).all(|(a, b)| same(a, b)),
        (Value::Object(a), Value::Object(b)) => a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|w| same(v, w))),
        _ => a == b,
    }
}

/// The parts that differ, for the message.
fn differences(browser: &Value, server: &Value) -> String {
    match (browser, server) {
        (Value::Object(a), Value::Object(b)) => {
            let keys: std::collections::BTreeSet<_> = a.keys().chain(b.keys()).collect();
            let pairs = keys.into_iter().map(|k| (k, a.get(k).unwrap_or(&Value::Null), b.get(k).unwrap_or(&Value::Null)));
            pairs.filter(|(_, a, b)| !same(a, b)).map(|(k, a, b)| format!("  {k}: browser {a}, server {b}\n")).collect()
        }
        _ => format!("  browser {browser}\n  server  {server}\n"),
    }
}

fn check(what: &str, browser: &Value, server: &Value) {
    assert!(same(browser, server), "{what}\n{}", differences(browser, server));
}

fn v3(v: &Value) -> V3 {
    [0, 1, 2].map(|k| v[k].as_f64().unwrap())
}

fn constants() -> Value {
    let weapon = |w: &Weapon| {
        let burst = w.burst.map(|b| json!([b.cycle, b.count, b.gap, b.dmg, b.range, b.spread]));
        let silencer = w.silencer.map(|s| json!([s.dmg, s.range, s.time]));
        json!([
            w.id,
            w.slot,
            w.price,
            w.clip,
            w.reserve,
            w.dmg,
            w.range,
            w.pen,
            w.cycle,
            w.auto,
            w.reload,
            w.speed,
            w.scoped_speed,
            w.deploy,
            w.team,
            w.pellets,
            w.limit,
            w.optic,
            w.suppressed,
            burst,
            silencer
        ])
    };
    let groups = [HitGroup::Generic, HitGroup::Head, HitGroup::Chest, HitGroup::Stomach, HitGroup::Legs];
    let place =
        |p: &campus::Place| json!([p.name, p.min[0], p.min[1], p.max[0], p.max[1], p.feet[0].max(-1e9), p.feet[1].min(1e9)]);
    let mut all = json!({
        "TICK_RATE": TICK_RATE, "SNAPSHOT_EVERY": SNAPSHOT_EVERY, "MAX_UNLAG_MS": MAX_UNLAG_MS, "CLOSE_IDLE": CLOSE_IDLE, "CLOSE_AGAIN": CLOSE_AGAIN, "SMOKE_LIFE": SMOKE_LIFE,
        "VIEW": [VIEW_STAND, VIEW_DUCK], "HULLS": [PLAYER_MINS, PLAYER_MAXS], "HITGROUP_MULT": groups.map(HitGroup::multiplier),
        "DIST_EPSILON": DIST_EPSILON, "POUR_MS": sim::cafeteria::POUR_MS, "TALK_REACH": campus::TALK_REACH,
        "PIZZA_REACH": campus::PIZZA_REACH, "EAT_MS": campus::EAT_MS,
        "THROW": [THROW_WINDUP, THROW_RECOVERY, SHIELD_TIME],
        "PRICES": [VEST_PRICE, DEFUSER_PRICE, vesthelm_price(99), vesthelm_price(100)],
        "WEAPONS": WEAPONS.iter().map(weapon).collect::<Vec<_>>(),
        "MAPS": MAPS.iter().map(|m| json!([m.id, m.file, m.stroll])).collect::<Vec<_>>(), "DEFAULT_MAP": MAPS[0].id,
        "CAMPUS": { "map": MAPS[*sim::maps::CAMPUS].id, "maxPlayers": campus::MAX_PLAYERS, "walk": campus::WALK, "speed": campus::SPEED, "sprint": campus::SPRINT },
        "LOOKS": LOOKS, "ACTS": ACTS, "PLACES": PLACES.iter().map(place).collect::<Vec<_>>(), "OUTLINES": *campus::OUTLINES,
        "GATES": campus::GATES.iter().map(|g| json!([g.map, g.to, g.at[0], g.at[1], g.at[2], g.yaw, g.look])).collect::<Vec<_>>(),
        "EQUIPMENT_FLAGS": { "CARRY": flags::CARRY, "GUARD": flags::GUARD, "PIN": flags::PIN, "THROW": flags::THROW },
        "SHIELD": { "forward": shield::FORWARD, "halfWidth": shield::HALF_WIDTH, "halfHeight": shield::HALF_HEIGHT, "standing": shield::STANDING, "crouched": shield::CROUCHED },
        "BTN": { "ATTACK": btn::ATTACK, "ATTACK2": btn::ATTACK2, "JUMP": btn::JUMP, "DUCK": btn::DUCK, "USE": btn::USE, "RELOAD": btn::RELOAD, "WALK": btn::WALK,
            "FORWARD": btn::FORWARD, "BACK": btn::BACK, "LEFT": btn::LEFT, "RIGHT": btn::RIGHT, "DROP": btn::DROP, "SPRINT": btn::SPRINT },
    });
    all["MOVE"] = json!({
        "gravity": mv::GRAVITY, "stopspeed": mv::STOPSPEED, "accelerate": mv::ACCELERATE, "airaccelerate": mv::AIRACCELERATE, "friction": mv::FRICTION,
        "edgefriction": mv::EDGEFRICTION, "stepsize": mv::STEPSIZE, "maxvelocity": mv::MAXVELOCITY, "forwardspeed": mv::FORWARDSPEED, "maxspeed": mv::MAXSPEED,
        "jumpSpeed": mv::JUMP_SPEED, "climbSpeed": mv::CLIMB_SPEED, "duckTime": mv::DUCK_TIME, "walkFactor": mv::WALK_FACTOR, "duckFactor": mv::DUCK_FACTOR,
    });
    all["LIFT"] = json!({
        "low": press::LOW, "rest": press::REST, "holdCost": press::HOLD_COST, "pushCost": press::PUSH_COST, "repCost": press::REP_COST,
        "chestCost": press::CHEST_COST, "chestDrain": press::CHEST_DRAIN, "up": press::UP, "push": press::PUSH, "tired": press::TIRED,
        "fall": press::FALL, "weight": press::WEIGHT, "heavier": press::HEAVIER,
    });
    all["RULES"] = json!({
        "maxPlayers": rules::MAX_PLAYERS, "maxPerTeam": rules::MAX_PER_TEAM, "awayAfter": rules::AWAY_AFTER, "idleKick": rules::IDLE_KICK,
        "idleWarning": rules::IDLE_WARNING, "comeBack": rules::COME_BACK, "startMoney": rules::START_MONEY, "maxMoney": rules::MAX_MONEY, "warmupMoney": rules::WARMUP_MONEY,
        "freezeTime": rules::FREEZE_TIME, "roundTime": rules::ROUND_TIME, "buyTime": rules::BUY_TIME, "roundEndTime": rules::ROUND_END_TIME,
        "bombTimer": rules::BOMB_TIMER, "plantTime": rules::PLANT_TIME, "defuseTime": rules::DEFUSE_TIME, "defuseTimeKit": rules::DEFUSE_TIME_KIT,
        "winRounds": rules::WIN_ROUNDS, "killReward": rules::KILL_REWARD, "winElim": rules::WIN_ELIM, "winBomb": rules::WIN_BOMB, "winTime": rules::WIN_TIME,
        "lossBase": rules::LOSS_BASE, "lossStep": rules::LOSS_STEP, "lossMax": rules::LOSS_MAX, "plantBonus": rules::PLANT_BONUS,
        "buyZoneRadius": rules::BUY_ZONE_RADIUS, "defuseRange": rules::DEFUSE_RANGE, "bombRadius": rules::BOMB_RADIUS, "bombDamage": rules::BOMB_DAMAGE,
        "warmupRespawn": rules::WARMUP_RESPAWN,
    });
    all
}

fn event(e: &Event) -> Value {
    let id = |w: &WeaponId| WEAPONS[*w].id;
    match e {
        Event::Land { vel } => json!(["land", [vel]]),
        Event::Drop { item } => json!(["drop", [item.def().id]]),
        Event::Pin => json!(["pin", []]),
        Event::Shield => json!(["shield", []]),
        Event::Throw { weapon, eye: [x, y, z] } => json!(["throw", [id(weapon), x, y, z]]),
        Event::Reload { weapon } => json!(["reload", [id(weapon)]]),
        Event::Dry => json!(["dry", []]),
        Event::Silencer => json!(["silencer", []]),
        Event::PlantStart => json!(["plantStart", []]),
        Event::Plant { origin } => json!(["plant", origin]),
        Event::Knife { stab, eye, dir } => {
            let numbers: Vec<f64> = [f64::from(u8::from(*stab))].into_iter().chain(*eye).chain(*dir).collect();
            json!(["knife", numbers])
        }
        Event::Fire(s) => {
            let mut list = vec![json!(id(&s.weapon))];
            let after = [s.spread, s.dmg, s.range, f64::from(u8::from(s.silenced))];
            list.extend(s.eye.into_iter().chain(s.dir).chain(after).chain(s.pellets.iter().copied().flatten()).map(|v| json!(v)));
            json!(["fire", list])
        }
    }
}

struct Episode {
    sim: Sim,
    seed: u32,
    unarmed: bool,
    other: V3,
    bomb: Option<V3>,
}

fn begin(l: &Value) -> Episode {
    let mut sim = Sim::default();
    (sim.origin, sim.time) = (v3(&l["start"]), 10.0);
    let weapon = |v: &Value| weapon_id(v.as_str().unwrap()).unwrap();
    l["guns"].as_array().unwrap().iter().for_each(|g| sim.give_weapon(weapon(g)));
    sim.deploy(weapon(&l["hand"]));
    let seed = l["seed"].as_u64().unwrap() as u32;
    Episode { sim, seed, unarmed: l["unarmed"] == true, other: v3(&l["box"]), bomb: l["bomb"].is_array().then(|| v3(&l["bomb"])) }
}

fn command(world: &World, e: &mut Episode, l: &Value, place: &str) {
    let c = &l["c"];
    let int = |k: usize| c[k].as_i64().unwrap() as i32;
    let cmd =
        Cmd { seq: int(0), buttons: int(1), pitch: c[2].as_f64().unwrap(), yaw: c[3].as_f64().unwrap(), slot: int(4) as usize };
    let boxes = [player_box(7, e.other, false)];
    let ctx = Ctx { world, boxes: &boxes, frozen: false, unarmed: e.unarmed, seed: e.seed, can_plant: true, bomb: e.bomb };
    let events: Vec<Value> = simulate_cmd(&mut e.sim, &cmd, &ctx).iter().map(event).collect();
    check(&format!("{place}, command {c}"), &l["s"], &e.sim.pack());
    check(&format!("{place}, what command {c} does"), &l["e"], &json!(events));
}

fn traces(world: &World, l: &Value, place: &str) {
    let flat = |t: Trace| {
        let mut v = vec![t.fraction, f64::from(u8::from(t.startsolid))];
        v.extend(t.endpos.into_iter().chain(t.normal));
        v.extend([t.ent as f64, f64::from(u8::from(t.sky))]);
        json!(v)
    };
    let (from, to, hull) = (v3(&l["from"]), v3(&l["to"]), l["hull"].as_u64().unwrap() as usize);
    let d = [0, 1, 2].map(|k| to[k] - from[k]);
    let n = sim::math::hypot(&d);
    let hit = ray_player(from, d.map(|v| v / n), v3(&l["body"]), hull == 1, 200.0);
    let buy = [T, CT].map(|t| world.in_buy_zone(t, from));
    let server = json!({
        "move": flat(world.player_trace(from, to, hull, &[])), "shot": flat(world.trace_line(from, to)), "at": world.point_contents(to),
        "site": world.in_bomb_target(from).is_some(), "buy": buy, "hit": hit.map(|h| json!([h.t, h.group as i32])),
    });
    let browser: Value = server.as_object().unwrap().keys().map(|k| (k.clone(), l[k].clone())).collect();
    check(&format!("{place}, from {from:?} to {to:?}"), &browser, &server);
}

fn leaves(world: &mut World, doors: &mut Doors, l: &Value, place: &str) {
    for door in &mut doors.all {
        let s = &l["doors"][&door.name];
        door.last = s.is_object().then(|| Swing { open: s["open"] == true, at: s["at"].as_f64().unwrap(), held: None });
    }
    doors.step(world, l["now"].as_f64().unwrap(), &[]);
    let leaf = |i: &usize| {
        let p = &world.parts[*i];
        let h = p.hinge.as_ref().unwrap();
        let mut v = vec![*i as f64, h.angle, f64::from(u8::from(h.moving))];
        v.extend(p.mins.into_iter().chain(p.maxs));
        v
    };
    let server: Vec<_> = doors.all.iter().flat_map(|d| d.leaves.iter().map(leaf)).collect();
    check(&format!("{place}, doors {}", l["doors"]), &l["leaves"], &json!(server));
    for look in l["looks"].as_array().unwrap() {
        let n = |i: usize| look[i].as_f64().unwrap();
        let facing = doors.facing(world, [n(0), n(1), n(2)], n(3), n(4)).map(|i| &doors.all[i].name);
        check(&format!("{place}, {look}, doors {}", l["doors"]), &look[5], &json!(facing));
    }
}

/// A set at the bench press: the ticks when the player pushed or let go, then the bar after each tick.
fn lift(l: &Value, place: &str) {
    let mut set = Set::default();
    let pushes: Vec<u64> = l["pushes"].as_array().unwrap().iter().map(|t| t.as_u64().unwrap()).collect();
    for browser in l["steps"].as_array().unwrap() {
        set.push ^= pushes.contains(&set.ticks);
        set.step();
        let server = json!([set.h, set.v, set.energy, set.reps, i32::from(set.low), set.still]);
        check(&format!("{place}, bench press, tick {}", set.ticks), browser, &server);
    }
    assert!(set.over, "{place}: the set ends on both sides");
}

#[test]
fn the_browser_and_the_server_compute_the_same() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../..");
    let run = Command::new("node").arg(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/browser.mjs")).output().expect("node");
    assert!(run.status.success(), "{}", String::from_utf8_lossy(&run.stderr));
    let text = String::from_utf8(run.stdout).unwrap();
    let mut lines = text.lines().map(|l| serde_json::from_str::<Value>(l).unwrap());
    let (browser, server) = (lines.next().unwrap(), constants());
    for (k, v) in browser.as_object().unwrap() {
        check(k, v, &server[k]);
    }

    let mut now: Option<(String, World, Doors)> = None;
    let mut episode = None;
    let mut done = [0; 4];
    for (i, l) in lines.enumerate() {
        if let Some(id) = l["map"].as_str().filter(|id| now.as_ref().is_none_or(|n| n.0 != **id)) {
            let file = MAPS[map_named(id).unwrap()].file;
            let bytes = std::fs::read(format!("{root}/maps/{file}.dsm")).unwrap();
            let mut world = World::new(Arc::new(Map::new(parse_map(&bytes).unwrap())));
            let doors = Doors::new(&mut world);
            now = Some((id.to_owned(), world, doors));
        }
        let (id, world, doors) = now.as_mut().unwrap();
        let place = format!("{id}, line {}", i + 2);
        if l["c"].is_array() {
            command(world, episode.as_mut().unwrap(), &l, &place);
            done[0] += 1;
        } else if l["start"].is_array() {
            episode = Some(begin(&l));
        } else if l["from"].is_array() {
            traces(world, &l, &place);
            done[1] += 1;
        } else if l["steps"].is_array() {
            lift(&l, &place);
            done[3] += 1;
        } else if l["benches"].is_array() {
            check(&place, &l["benches"], &json!(find_benches(&world.map.data.entities)));
        } else {
            leaves(world, doors, &l, &place);
            done[2] += 1;
        }
    }
    assert_eq!(done, [(25 * MAPS.len() + 6) * 240, 1500 * MAPS.len(), 300, 40]);
}
