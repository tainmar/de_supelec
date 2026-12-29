//! The rules of a match, and what each player is told.
mod common;
use common::{Drive, Ear, Press, give, join, live_room, room};
use serde_json::{Value, json};
use server::grenades::{Target, exposure, shield_hit};
use server::room::{Bomb, Damage, Phase, Room};
use sim::collision::World;
use sim::constants::*;
use sim::math::{V3, aim, dist, hypot, sub};
use sim::sim::{Cmd, Ctx, Event, Shot, Sim, simulate_cmd};

const FLOOR: f64 = 273.03; // height of a player standing at the T spawn

fn hurt(room: &mut Room, victim: u32, by: u32, amount: f64, group: HitGroup) {
    room.damage(victim, Some(by), Damage { amount, weapon: "ak47", group, from: None, pen: 0.775 });
}
fn slot(room: &mut Room, id: u32, slot: usize) -> Option<&'static str> {
    room.p(id).sim.slots[slot].as_ref().map(|i| i.def().id)
}
fn slot4(room: &mut Room, id: u32) {
    room.cmd(id, Press { slot: 4, ..Press::default() });
}
fn t_spawn(room: &Room) -> V3 {
    room.world.spawns(T)[0].origin
}
fn shot(weapon: WeaponId, eye: V3, dir: V3) -> Shot {
    let def = &WEAPONS[weapon];
    Shot { weapon, eye, dir, seq: 1, spread: 0.0, dmg: def.dmg, range: def.range, silenced: false, pellets: vec![] }
}

#[test]
fn a_round_warmup_commencing_freeze_live_with_the_bomb_handed_to_a_terrorist() {
    let (mut room, a, b) = live_room();
    assert!(room.p(a).alive && room.p(b).alive);
    assert_eq!(room.bomb, Bomb::Carried(a));
    assert_eq!([slot(&mut room, a, 5), slot(&mut room, a, 2), slot(&mut room, b, 2)], [Some("c4"), Some("glock"), Some("usp")]);
    assert_eq!(room.p(a).money, rules::START_MONEY);
}

#[test]
fn unstuck_back_along_the_way_one_came_then_to_a_spawn_point_neither_in_a_row_nor_in_a_fight() {
    let (mut room, a, b) = live_room();
    let answer = |room: &mut Room| {
        let e = room.p(a).events.iter().rfind(|e| e["e"] == "unstuck").unwrap().clone();
        (e["ok"].as_i64().unwrap(), e["s"].as_i64())
    };
    let mut walked = vec![];
    for _ in 0..160 {
        room.press(a, btn::FORWARD, 0.0, 270.0);
        walked.push(room.p(a).sim.origin);
        room.step();
    }
    let trap = room.p(a).sim.origin;
    let floor = room.world.player_trace(trap, [trap[0], trap[1], trap[2] - 60.0], 0, &[]).endpos[2];
    room.p(a).sim.origin[2] = floor - 30.0;
    assert!(room.world.stuck(room.players[&a].sim.origin, 0, &[]));
    room.say(a, json!({ "t": "unstuck" }));
    assert_eq!(answer(&mut room).0, 1);
    let o = room.p(a).sim.origin;
    assert!(!room.world.stuck(o, 0, &[]), "free");
    assert!(hypot(&[o[0] - trap[0], o[1] - trap[1]]) >= 50.0, "away from the trap");
    assert!(walked.iter().any(|w| dist(*w, o) < 1.0), "somewhere the player walked");

    room.unstuck(a);
    assert_eq!(answer(&mut room), (0, Some(10)), "not twice in a row");
    assert_eq!(room.p(a).sim.origin, o);
    room.seconds(10.0);
    hurt(&mut room, a, b, 10.0, HitGroup::Generic);
    room.unstuck(a);
    assert_eq!(answer(&mut room), (0, Some(5)), "not in a fight");
    room.seconds(5.0);
    room.unstuck(a);
    assert_eq!(answer(&mut room).0, 1);
    let o = room.p(a).sim.origin;
    let near = |s: &sim::collision::Spawn| hypot(&[s.origin[0] - o[0], s.origin[1] - o[1]]) < 100.0;
    assert!(room.world.spawns(T).iter().any(near), "the second time, at a spawn point");
}

#[test]
fn stroll_with_a_player_in_each_team_no_round_starts_and_everyone_stays_free_to_move() {
    let map = room("ecole").world.map.clone();
    let mut room = Room::new("TEST".into(), map, "campus", false, true, server::random::secret());
    let ((a, _), (b, _)) = (join(&mut room, "A"), join(&mut room, "B"));
    room.set_team(a, Some("T"));
    room.set_team(b, Some("CT"));
    room.seconds(12.0);
    assert_eq!(room.phase, Phase::Warmup);
    assert!(room.p(a).alive && room.p(b).alive);
}

#[test]
fn the_first_pistol_shot_is_as_accurate_after_spawning_as_after_drawing_the_gun() {
    let (mut room, a, b) = live_room();
    let first_shot = |world: &World, sim: &Sim| {
        let mut s = sim.clone();
        let ctx = Ctx { world, boxes: &[], frozen: false, unarmed: false, seed: 1, can_plant: false, bomb: None };
        // stands still, then clicks once the gun is ready
        let fired = (1..200).find_map(|seq| {
            let cmd = Cmd { seq, buttons: if seq > 100 { btn::ATTACK } else { 0 }, ..Cmd::default() };
            simulate_cmd(&mut s, &cmd, &ctx).into_iter().find_map(|e| if let Event::Fire(shot) = e { Some(shot) } else { None })
        });
        fired.map(|shot| (shot.weapon, shot.spread)).unwrap()
    };
    let check = |room: &mut Room, id: u32, weapon: WeaponId| {
        let sim = room.p(id).sim.clone();
        let mut drawn = sim.clone();
        drawn.deploy(KNIFE);
        drawn.deploy(weapon);
        let shot = first_shot(&room.world, &sim);
        assert_eq!(shot.0, weapon);
        assert_eq!(shot, first_shot(&room.world, &drawn));
        assert!(shot.1 < 0.015, "{shot:?}");
        assert_eq!(sim.deploy_end, 0.0, "ready right after spawning");
    };
    check(&mut room, a, GLOCK);
    check(&mut room, b, USP);
    // a survivor keeps their pistol for the next round, whatever state they left it in
    give(room.p(a), DEAGLE);
    room.p(a).sim.accuracy = 0.55;
    room.start_round();
    check(&mut room, a, DEAGLE);
}

#[test]
fn freeze_time_blocks_movement_live_allows_it() {
    let mut room = room("ecole");
    let ((a, _), (b, _)) = (join(&mut room, "A"), join(&mut room, "B"));
    room.set_team(a, Some("T"));
    room.set_team(b, Some("CT"));
    room.seconds(3.3);
    let walk = |room: &mut Room, yaw: f64| {
        let o = room.p(a).sim.origin;
        for _ in 0..64 {
            room.press(a, btn::FORWARD, 0.0, yaw);
            room.step();
        }
        let to = room.p(a).sim.origin;
        hypot(&[to[0] - o[0], to[1] - o[1]])
    };
    assert!(walk(&mut room, 0.0) < 1.0, "frozen");
    room.seconds(rules::FREEZE_TIME);
    assert_eq!(room.phase, Phase::Live);
    assert!(walk(&mut room, 90.0) > 100.0, "moves when live"); // north: open from every T spawn
}

#[test]
fn headshots_kill_rewards_are_paid_the_round_ends_by_elimination() {
    let (mut room, a, b) = live_room();
    let base = t_spawn(&room);
    room.put(a, [base[0], base[1], FLOOR]);
    room.put(b, [base[0] + 200.0, base[1], FLOOR]);
    give(room.p(a), AK47);
    room.steps(2);
    let (eye, o) = (room.p(a).sim.eye(), room.p(b).sim.origin);
    let (pitch, yaw) = aim(eye, [o[0], o[1], o[2] + 28.5]);
    let before = room.p(a).money;
    room.press(a, btn::ATTACK, pitch, yaw);
    room.steps(4);
    assert!(!room.p(b).alive, "AK headshot without helmet kills");
    assert_eq!(room.p(a).kills, 1);
    assert_eq!(room.phase, Phase::Over);
    assert_eq!(room.p(a).money, before + rules::KILL_REWARD + rules::WIN_ELIM);
    assert_eq!(room.p(b).money, rules::START_MONEY + rules::LOSS_BASE);
    assert_eq!(room.score[T], 1);
    assert!(room.items.values().any(|it| it.item.id == USP), "a killed player drops their pistol");
}

#[test]
fn friendly_fire_is_off_and_armor_absorbs_damage() {
    let (mut room, a, b) = live_room();
    let (c, _) = join(&mut room, "C");
    room.p(c).team = T;
    room.p(c).alive = true;
    hurt(&mut room, c, a, 50.0, HitGroup::Chest);
    assert_eq!(room.p(c).health, 100);
    room.p(b).armor = 100;
    hurt(&mut room, b, a, 36.0, HitGroup::Chest);
    assert_eq!(room.p(b).health, 100 - 27);
    assert!(room.p(b).armor < 100);
}

#[test]
fn a_bomb_planted_on_a_site_can_be_defused_for_the_win() {
    let (mut room, a, b) = live_room();
    let site = room.world.map.bomb_targets.iter().map(|i| &room.world.parts[*i]).find(|p| p.mins[1] > 0.0).unwrap(); // the gym
    let (mins, maxs) = (site.mins, site.maxs);
    let grid = |k: usize| (0..).map(move |i| mins[k] + 20.0 + 16.0 * f64::from(i)).take_while(move |v| *v < maxs[k]);
    let spots = grid(0).flat_map(|x| grid(1).map(move |y| [x, y, maxs[2] - 10.0]));
    let floor = |o: V3| {
        let t = room.world.player_trace(o, [o[0], o[1], o[2] - 200.0], 0, &[]);
        (!t.startsolid && t.fraction < 1.0 && room.world.in_bomb_target(t.endpos).is_some()).then_some(t.endpos)
    };
    let spot = spots.into_iter().find_map(floor).expect("a spot inside the bomb site");
    room.put(a, spot);
    room.cmd(a, Press { slot: 5, ..Press::default() });
    for _ in 0..64 {
        room.press(a, 0, 0.0, 0.0);
        room.step();
    }
    assert_eq!(room.p(a).sim.weapon, C4);
    for _ in 0..205 {
        room.press(a, btn::ATTACK, 0.0, 0.0);
        room.step();
    }
    let Bomb::Planted(bomb) = room.bomb else { panic!("{:?}", room.bomb) };
    assert_eq!(slot(&mut room, a, 5), None);
    // CT walks over and defuses (no kit = 10 s)
    room.put(b, [bomb.pos[0] + 30.0, bomb.pos[1], spot[2]]);
    room.steps(2);
    let (pitch, yaw) = aim(room.p(b).sim.eye(), bomb.pos);
    let begun = room.time;
    while room.phase == Phase::Live && room.time - begun < 11000.0 {
        room.press(b, btn::USE, pitch, yaw);
        room.step();
    }
    assert!(matches!(room.bomb, Bomb::Defused(_)));
    assert_eq!(room.score[CT], 1);
    assert!(room.time - begun >= rules::DEFUSE_TIME * 1000.0 - 50.0);
}

#[test]
fn a_bomb_not_defused_explodes_and_terrorists_win() {
    let (mut room, a, _) = live_room();
    let o = room.p(a).sim.origin;
    room.plant(a, o);
    room.p(a).sim.slots[5] = None; // as a plant by the player does
    assert!(matches!(room.bomb, Bomb::Planted(_)));
    room.seconds(rules::BOMB_TIMER + 0.1);
    assert!(matches!(room.bomb, Bomb::Exploded(_)));
    assert_eq!(room.score[T], 1);
}

#[test]
fn time_runs_out_in_favour_of_the_counter_terrorists() {
    let (mut room, a, b) = live_room();
    room.seconds(rules::ROUND_TIME);
    assert_eq!((room.phase, room.score[CT]), (Phase::Over, 1));
    assert_eq!(room.p(b).money - room.p(a).money, rules::WIN_TIME - rules::LOSS_BASE);
}

#[test]
fn the_door_of_the_cafeteria_works_from_either_side_never_traps_a_player_and_resets_each_round() {
    let (mut room, a, b) = live_room();
    let (hall, kitchen) = ([495.0, -628.0, 274.0], [395.0, -628.0, 274.0]);
    let blocked = |room: &Room| room.world.player_trace(hall, kitchen, 0, &[]).fraction < 1.0;
    let press = |room: &mut Room, id: u32, yaw: f64| {
        room.press(id, btn::USE, 0.0, yaw);
        room.steps(50);
    };
    room.put(a, hall);
    assert!(blocked(&room));
    press(&mut room, a, 0.0); // looking away
    assert!(blocked(&room));
    room.press(a, 0, 0.0, 0.0);
    press(&mut room, a, 180.0);
    assert!(!blocked(&room));
    press(&mut room, a, 180.0); // held, not a second press
    assert!(!blocked(&room));
    room.put(b, kitchen);
    room.press(b, btn::USE, 0.0, 0.0);
    room.steps(8);
    room.put(a, [446.0, -628.0, 274.0]); // someone enters as the door slides shut
    room.steps(50);
    assert!(!blocked(&room));
    room.put(a, hall);
    room.press(b, 0, 0.0, 0.0);
    press(&mut room, b, 0.0);
    assert!(blocked(&room));
    room.press(b, 0, 0.0, 0.0);
    press(&mut room, b, 0.0);
    assert!(!blocked(&room));
    room.start_round();
    assert!(blocked(&room));
}

#[test]
fn each_coffee_machine_pours_once_per_press_within_reach() {
    let mut room = room("ecole");
    let ((a, ea), (b, eb)) = (join(&mut room, "Alice"), join(&mut room, "Bob"));
    for id in [a, b] {
        room.set_team(id, Some("T"));
    }
    room.seconds(1.0);
    let serve = |room: &mut Room, id: u32| room.press(id, btn::USE, 16.0, 270.0);
    room.put(a, [122.0, -425.0, 274.0]);
    serve(&mut room, a);
    assert_eq!(room.cafe.state.espresso, None, "too far");
    room.press(a, 0, 0.0, 0.0);
    room.put(a, [122.0, -508.0, 274.0]);
    room.put(b, [292.0, -508.0, 274.0]);
    serve(&mut room, a);
    serve(&mut room, b);
    let started = room.time;
    room.steps(2);
    for ear in [ea, eb] {
        let snap = ear.messages().into_iter().rfind(|m| m["ws"].is_object()).unwrap();
        assert_eq!([&snap["ws"]["cafe"]["espresso"], &snap["ws"]["cafe"]["filter"]].map(|v| v.as_f64()), [Some(started); 2]);
    }
    room.press(a, 0, 0.0, 0.0);
    serve(&mut room, a); // already pouring
    room.steps(320);
    serve(&mut room, a); // still held
    assert_eq!(room.cafe.state.espresso, Some(started));
    room.press(a, 0, 0.0, 0.0);
    serve(&mut room, a);
    assert_eq!(room.cafe.state.espresso, Some(room.time));
}

#[test]
fn shooting_a_window_breaks_it_and_the_bullet_continues() {
    let (mut room, a, _) = live_room();
    let glass = room.world.parts.iter().find(|p| p.breakable).unwrap();
    let (index, c) = (glass.index, glass.centre());
    // fire from whichever side has a clear line to the pane
    let at = |d: V3, k: f64| [0, 1, 2].map(|i| c[i] + d[i] * k);
    let clear = |d: &V3| room.world.trace_line(at(*d, -100.0), at(*d, 100.0)).ent == sim::collision::PART + index as i64;
    let d = [[1.0, 0.0, 0.0], [-1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, -1.0, 0.0]].into_iter().find(clear).unwrap();
    room.fire(a, &shot(USP, at(d, -100.0), d), room.time);
    assert!(room.world.parts[index].broken);
    assert!(room.happened("glass").iter().any(|e| e["i"] == index));
}

#[test]
fn lag_compensation_hits_the_target_where_the_shooter_saw_it() {
    let (mut room, a, b) = live_room();
    let base = t_spawn(&room);
    room.put(a, [base[0], base[1], FLOOR]);
    room.put(b, [base[0] + 250.0, base[1] - 60.0, FLOOR]);
    // Use repeatable spread here. A random miss cannot distinguish broken rewind from inaccuracy.
    room.p(a).seed = 1234;
    give(room.p(a), DEAGLE);
    room.steps(8);
    let (seen_at, seen) = (room.time, room.p(b).sim.origin);
    // Bob moves 60 units sideways over the next 150 ms
    for _ in 0..10 {
        room.p(b).sim.origin[1] += 6.0;
        room.step();
    }
    let (pitch, yaw) = aim(room.p(a).sim.eye(), [seen[0], seen[1], seen[2] + 10.0]);
    let (sim, seq) = (room.p(a).sim.clone(), room.p(a).last_seq);
    let press = Press { buttons: btn::ATTACK, pitch, yaw, ..Press::default() };
    room.cmd(a, press);
    assert_eq!(room.p(b).health, 100, "a shot where Bob no longer is misses");
    (room.p(a).sim, room.p(a).last_seq) = (sim, seq);
    room.cmd(a, Press { rt: Some(seen_at), ..press });
    assert!(room.p(b).health < 100, "rewound hit registers");
}

#[test]
fn one_buys_near_the_spawn_points_only_and_what_the_team_may_have() {
    let (mut room, a, b) = live_room();
    room.p(a).money = 5000;
    room.buy(a, "ak47");
    assert_eq!((slot(&mut room, a, 1), room.p(a).money), (Some("ak47"), 2500));
    room.buy(a, "m4a1"); // CT only
    assert_eq!(slot(&mut room, a, 1), Some("ak47"));
    room.p(a).sim.origin = [0.0, 0.0, 300.0];
    room.buy(a, "vest");
    assert_eq!(room.p(a).armor, 0);

    for def in WEAPONS.iter().filter(|w| w.clip > 0) {
        let (buyer, other) = if def.team == CT { (b, a) } else { (a, b) };
        let spawn = room.world.spawns(room.players[&buyer].team)[0].origin;
        room.put(buyer, spawn);
        room.p(buyer).sim.slots[def.slot] = None;
        room.p(buyer).money = 16000;
        room.buy(buyer, def.id);
        assert_eq!(room.p(buyer).money, 16000 - def.price, "{}", def.id);
        assert_eq!(room.p(buyer).sim.def().id, def.id);
        if def.team != 0 {
            room.p(other).money = 16000;
            room.buy(other, def.id);
            assert_eq!(room.p(other).money, 16000, "{} is not for the others", def.id);
        }
    }
    room.seconds(rules::BUY_TIME);
    room.buy(a, "vest");
    assert_eq!(room.p(a).events.last().unwrap()["r"], "time");
}

#[test]
fn with_an_intact_vest_the_helmet_alone_is_paid_for() {
    let (mut room, a, _) = live_room();
    (room.p(a).armor, room.p(a).money) = (100, 400);
    room.buy(a, "vesthelm");
    assert!(room.p(a).helmet);
    assert_eq!(room.p(a).money, 50);
    assert_eq!([vesthelm_price(100), vesthelm_price(99)], [350, 1000]);
}

#[test]
fn a_dropped_weapon_keeps_its_silencer_and_silenced_shots_are_flagged() {
    let (mut room, a, _) = live_room();
    let wait = |room: &mut Room, n: usize| {
        for _ in 0..n {
            room.press(a, 0, 0.0, 0.0); // the time of the player advances with their commands
            room.step();
        }
    };
    give(room.p(a), USP);
    wait(&mut room, 80);
    room.press(a, btn::ATTACK2, 0.0, 0.0);
    assert_ne!(room.p(a).flags() & 512, 0, "body shows the silencer");
    wait(&mut room, 200);
    room.events.clear();
    room.press(a, btn::ATTACK, 10.0, 0.0);
    assert_eq!(room.happened("shot")[0]["sl"], 1);
    wait(&mut room, 1);
    room.press(a, btn::DROP, 0.0, 0.0);
    assert!(room.items.values().any(|it| it.item.id == USP && it.item.is_silenced()));
}

#[test]
fn a_shotgun_shell_is_one_shot_event_and_its_pellets() {
    let (mut room, a, _) = live_room();
    for weapon in [M3, XM1014] {
        give(room.p(a), weapon);
        room.events.clear();
        room.press(a, 0, 0.0, 0.0);
        room.press(a, btn::ATTACK, 0.0, 0.0);
        let shots = room.happened("shot");
        assert_eq!(shots.iter().filter(|e| e.get("pellet").is_none()).count(), 1);
        assert_eq!(shots.len(), WEAPONS[weapon].pellets);
    }
}

// ---------------------------------------------------------------- grenades and shield

#[test]
fn grenades_have_carry_limits_and_the_same_key_cycles_through_them() {
    let (mut room, a, _) = live_room();
    room.p(a).money = 5000;
    for id in ["hegrenade", "flashbang", "smokegrenade"] {
        for _ in 0..3 {
            room.buy(a, id);
        }
    }
    assert_eq!(room.p(a).money, 4000);
    let bag = room.p(a).sim.slots[4].clone().unwrap();
    assert_eq!(GRENADES.map(|g| bag.count(g)), [1, 2, 1]);
    for id in [HEGRENADE, FLASHBANG, SMOKEGRENADE, HEGRENADE] {
        slot4(&mut room, a);
        assert_eq!(room.p(a).sim.weapon, id);
    }
}

#[test]
fn the_fuse_starts_on_release_the_grenade_bounces_and_hurts_its_owner() {
    let (mut room, a, _) = live_room();
    room.buy(a, "hegrenade");
    slot4(&mut room, a);
    (0..40).for_each(|_| room.press(a, 0, 0.0, 0.0));
    (0..40).for_each(|_| room.press(a, btn::ATTACK, 0.0, 0.0));
    assert!(room.grenades.active.is_empty());
    room.press(a, 0, 65.0, 0.0);
    assert!(room.grenades.active[0].velocity[2] < 0.0);
    room.steps(95);
    let g = &room.grenades.active[0];
    assert!(g.last_bounce > g.born);
    assert_eq!(room.p(a).health, 100);
    room.step();
    assert!((1..100).contains(&room.p(a).health));
    assert!(room.grenades.active.is_empty());
}

#[test]
fn a_grenade_respects_friendly_fire_and_armor_even_if_the_thrower_disconnects() {
    let (mut room, a, b) = live_room();
    let (ally, _) = join(&mut room, "Clara");
    let o = room.p(b).sim.origin;
    room.launch(a, HEGRENADE, o, 0.0, 0.0);
    let p = room.p(ally);
    (p.team, p.alive, p.sim.origin) = (T, true, o);
    room.p(b).armor = 100;
    room.remove_player(a, "leave");
    let time = room.time;
    let g = &mut room.grenades.active[0];
    (g.pos, g.rest, g.born) = (o, true, time - 1500.0);
    room.step_grenades();
    assert_eq!(room.p(b).health, 50);
    assert!(room.p(b).armor < 100);
    assert_eq!(room.p(ally).health, 100);
}

#[test]
fn a_flash_depends_on_facing_and_distance_and_walls_stop_it() {
    let (mut room, a, _) = live_room();
    room.put(a, [495.0, -628.0, 274.0]); // in the hall, in front of the shut door of the cafeteria
    let eye = room.p(a).sim.eye();
    let flash = |ahead: f64| {
        let blind = exposure(&room.world, [eye[0] + ahead, eye[1], eye[2]], &room.players[&a])?;
        Some(["alpha", "hold", "fade"].map(|k| blind[k].as_f64().unwrap()))
    };
    let (front, back, far) = (flash(20.0).unwrap(), flash(-20.0).unwrap(), flash(100.0).unwrap());
    assert_eq!(front[0], 1.0);
    assert!(back[1] < front[1]);
    assert!(far[2] < front[2]);
    assert_eq!(flash(1501.0), None);
    assert_eq!(flash(-100.0), None, "through the door");
}

#[test]
fn smoke_waits_for_rest_persists_for_late_viewers_expires_and_clears_at_the_next_round() {
    let (mut room, a, _) = live_room();
    let launch = |room: &mut Room| {
        let eye = room.p(a).sim.eye();
        room.launch(a, SMOKEGRENADE, eye, 65.0, 0.0);
    };
    launch(&mut room);
    room.steps(95);
    assert_eq!(room.grenades.active[0].smoke, None);
    while room.grenades.active[0].smoke.is_none() {
        room.step();
        assert!(room.time - room.grenades.active[0].born < 5000.0);
    }
    let since = room.grenades.active[0].smoke;
    assert!(room.grenades.active[0].rest);
    assert_eq!(room.grenades.snapshot()[0][6].as_f64(), since);
    room.steps((SMOKE_LIFE * TICK_RATE) as usize - 1);
    assert_eq!(room.grenades.active.len(), 1);
    room.step();
    assert!(room.grenades.active.is_empty());
    launch(&mut room);
    room.start_round();
    assert!(room.grenades.active.is_empty());
}

#[test]
fn the_shield_is_for_counter_terrorists_and_replaces_primary_weapons() {
    let (mut room, a, b) = live_room();
    (room.p(a).money, room.p(b).money) = (10000, 10000);
    room.buy(a, "shield");
    assert_eq!(room.p(a).money, 10000);
    room.buy(b, "shield");
    room.buy(b, "m4a1");
    assert_eq!(room.p(b).money, 7800);
}

#[test]
fn the_shield_stops_frontal_shots_using_the_pose_seen_by_the_shooter() {
    let (mut room, a, b) = live_room();
    let base = t_spawn(&room);
    room.put(a, [base[0], base[1], FLOOR]);
    room.put(b, [base[0] + 250.0, base[1] - 60.0, FLOOR]);
    let (_, yaw) = aim(room.p(b).sim.origin, room.p(a).sim.origin);
    room.p(b).sim.give_weapon(SHIELD);
    room.p(b).sim.deploy_end = 0.0;
    room.press(b, btn::ATTACK2, 0.0, yaw);
    (0..34).for_each(|_| room.press(b, 0, 0.0, yaw));
    room.steps(3);
    let seen = room.time;
    room.press(b, 0, 0.0, yaw + 180.0);
    room.steps(5);
    let eye = room.p(a).sim.eye();
    let d = sub(room.p(b).sim.origin, eye);
    let shot = shot(GLOCK, eye, d.map(|v| v / hypot(&d)));
    room.fire(a, &shot, seen);
    assert_eq!(room.p(b).health, 100);
    assert_eq!(room.happened("block").len(), 1);
    room.fire(a, &shot, room.time);
    assert!(room.p(b).health < 100);

    let plate = Target { id: 1, origin: [0.0; 3], yaw: 0.0, guarded: true, ducked: false };
    let hit = |z: f64, target: &Target, range: f64| shield_hit([50.0, 0.0, z], [-1.0, 0.0, 0.0], target, range).is_some();
    assert!(!hit(-26.0, &plate, 80.0) && !hit(4.0, &plate, 20.0));
    assert!(hit(-15.0, &Target { ducked: true, ..plate }, 80.0));
}

// ---------------------------------------------------------------- weapons between rounds and on the ground

#[test]
fn the_bomb_dropped_against_a_wall_stays_within_reach() {
    let (mut room, a, _) = live_room();
    let spawns: Vec<V3> = room.world.spawns(T).iter().map(|s| s.origin).collect();
    let mut walls = 0;
    for o in spawns {
        for yaw in (0..360).step_by(30).map(f64::from) {
            // walk up to whatever is there
            let (y, from) = (yaw.to_radians(), [o[0], o[1], o[2] + 1.0]);
            let tr = room.world.player_trace(from, [from[0] + y.cos() * 2000.0, from[1] + y.sin() * 2000.0, from[2]], 0, &[]);
            if tr.fraction == 1.0 || tr.startsolid {
                continue;
            }
            walls += 1;
            let mut s = Sim::default();
            (s.origin, s.weapon) = (tr.endpos, C4);
            s.give_weapon(C4);
            room.p(a).sim = s;
            room.bomb = Bomb::Carried(a);
            room.press(a, btn::DROP, 0.0, yaw);
            room.update_items();
            let Bomb::Dropped { pos, .. } = room.bomb else { panic!("picked up again at once") };
            let o = room.p(a).sim.origin;
            let eye = [o[0], o[1], o[2] + 16.0];
            let reach = room.world.trace_line(eye, [pos[0], pos[1], eye[2]]);
            assert_eq!(reach.fraction, 1.0, "behind a wall: {:?} yaw {yaw}", tr.endpos);
        }
    }
    assert!(walls > 20);
}

#[test]
fn buying_a_pistol_while_screwing_the_silencer_of_the_rifle_cancels_the_silencer_and_its_delay() {
    let (mut room, a, _) = live_room();
    room.p(a).money = 16000;
    give(room.p(a), M4A1);
    for _ in 0..80 {
        room.press(a, 0, 0.0, 0.0);
        room.step();
    }
    room.press(a, btn::ATTACK2, 0.0, 0.0);
    assert!(room.p(a).sim.sil_end > room.p(a).sim.time);
    room.buy(a, "deagle");
    let s = &room.p(a).sim;
    assert_eq!(s.weapon, DEAGLE);
    let rifle = s.slots[1].as_ref().unwrap();
    assert!(!rifle.is_silenced() && rifle.cooldown.is_none());
    assert!(s.next_attack <= s.time);
}

#[test]
fn what_is_kept_into_the_next_round_can_be_used_at_once() {
    let (mut room, a, _) = live_room();
    for weapon in [AWP, HEGRENADE] {
        room.p(a).sim.give_weapon(weapon);
    }
    let later = room.p(a).sim.time + 100.0;
    room.p(a).sim.slots.iter_mut().flatten().for_each(|i| i.cooldown = Some(later));
    room.start_round();
    let s = &mut room.p(a).sim;
    assert_eq!(s.weapon, AWP);
    assert!(s.next_attack <= s.time);
    for weapon in [KNIFE, HEGRENADE] {
        s.deploy(weapon);
        assert!(s.next_attack <= s.time, "{}", WEAPONS[weapon].id);
    }
}

// ---------------------------------------------------------------- what is sent

#[test]
fn values_of_the_wrong_type_in_a_message_are_ignored() {
    let (mut room, a, _) = live_room();
    let evil = json!({ "toString": 1, "valueOf": 1 });
    let id = room.add_player(Box::new(Ear::default()), None).unwrap();
    assert_eq!(room.p(id).name, "Joueur");
    room.say(a, json!({ "t": "chat", "m": evil }));
    let before = room.p(a).last_seq;
    for i in 0..6 {
        let mut c = vec![json!(before + 1), json!(0), json!(0), json!(0), json!(0), json!(0)];
        c[i] = evil.clone();
        room.say(a, json!({ "t": "c", "c": [c] }));
    }
    for m in [json!([]), json!(3), Value::Null, json!({ "t": 4 }), json!({ "t": "c", "c": 5 }), json!({ "t": "c", "c": [[1]] })] {
        room.say(a, m);
    }
    assert_eq!(room.p(a).last_seq, before);
}

#[test]
fn names_and_chat_are_cleaned_and_cut_never_through_a_character() {
    let mut room = room("ecole");
    let name = |room: &mut Room, raw: &str| {
        let (id, _) = join(room, raw);
        room.p(id).name.clone()
    };
    assert_eq!(name(&mut room, "  <b>Zoé\u{7}</b> "), "bZoé/b");
    assert_eq!(name(&mut room, "<>"), "Joueur");
    assert_eq!(name(&mut room, &"x".repeat(30)), "x".repeat(20));
    assert_eq!(name(&mut room, &format!("x{}", "🎓".repeat(12))), format!("x{}", "🎓".repeat(9)));
    let (a, ear) = join(&mut room, "Alice");
    room.say(a, json!({ "t": "chat", "m": format!(" \u{1}{}", "é".repeat(150)) }));
    assert_eq!(ear.of_type("chat")[0]["m"], "é".repeat(120));
    for _ in 0..9 {
        room.say(a, json!({ "t": "chat", "m": "flood" }));
    }
    assert_eq!(ear.of_type("chat").len(), 5);
}

#[test]
fn chat_to_the_team_stays_in_the_team() {
    let mut room = room("ecole");
    let ((a, ea), (b, eb), (c, ec)) = (join(&mut room, "A"), join(&mut room, "B"), join(&mut room, "C"));
    room.set_team(a, Some("T"));
    room.set_team(b, Some("T"));
    room.set_team(c, Some("CT"));
    room.say(a, json!({ "t": "chat", "m": "rush", "team": 1 }));
    room.say(a, json!({ "t": "chat", "m": "salut", "team": 0 }));
    assert_eq!([ea, eb, ec].map(|e| e.of_type("chat").len()), [2, 2, 1]);
}

#[test]
fn the_scoreboard_shows_the_bomb_carrier_to_terrorists_only() {
    let (room, ..) = live_room();
    let carriers = |show: bool| {
        let list: Value = serde_json::from_str(&room.roster_message(show)).unwrap();
        list["l"].as_array().unwrap().iter().filter(|r| r[7] == 1).count()
    };
    assert_eq!([carriers(true), carriers(false)], [1, 0]);
    let mut room = common::room("ecole");
    let ((a, ea), (b, eb)) = (join(&mut room, "A"), join(&mut room, "B"));
    room.set_team(a, Some("T"));
    room.set_team(b, Some("CT"));
    room.seconds(5.0);
    let shown = |ear: &Ear| ear.of_type("r").iter().any(|m| m["l"].as_array().unwrap().iter().any(|r| r[7] == 1));
    assert_eq!([shown(&ea), shown(&eb)], [true, false]);
}

#[test]
fn the_shooter_is_told_of_a_hit_on_an_enemy_and_whether_it_killed() {
    let (mut room, a, b) = live_room();
    room.p(a).events.clear();
    hurt(&mut room, b, a, 40.0, HitGroup::Chest);
    hurt(&mut room, b, a, 90.0, HitGroup::Head);
    let dealt = |e: &Value| (e["v"].as_u64(), e["hs"].as_i64(), e["k"].as_i64());
    let told: Vec<_> = room.p(a).events.iter().filter(|e| e["e"] == "dealt").map(dealt).collect();
    let bob = Some(u64::from(b));
    assert_eq!(told, [(bob, Some(0), Some(0)), (bob, Some(1), Some(1))]);
}

// ---------------------------------------------------------------- players who touch nothing

#[test]
fn away_after_a_minute_without_input_back_at_the_first_one_out_after_five() {
    for map in ["ecole", "campus"] {
        let mut room = room(map);
        let ((a, ea), (b, eb)) = (join(&mut room, "Alice"), join(&mut room, "Bob"));
        room.set_team(a, Some("T"));
        let touch = |room: &mut Room, id: u32| room.say(id, json!({ "t": "input" }));
        touch(&mut room, a);
        // Alice's page keeps sending commands and pings with nobody at the keyboard; Bob plays.
        let wait = |room: &mut Room, s: usize| {
            for _ in 0..s {
                touch(room, b);
                if room.players.contains_key(&a) {
                    room.press(a, 0, 0.0, 90.0);
                }
                room.say(a, json!({ "t": "ping", "c": 1, "rtt": 20 }));
                room.steps(64);
            }
        };
        let away = |id: u32| {
            let list = eb.of_type("r").pop().unwrap()["l"].clone();
            list.as_array().unwrap().iter().find(|r| r[0] == id).unwrap()[8] == 1
        };
        let limit = |s: f64| s as usize;
        wait(&mut room, limit(rules::AWAY_AFTER) - 2);
        assert!(!away(a));
        wait(&mut room, 3);
        assert!(away(a) && !away(b));
        touch(&mut room, a);
        wait(&mut room, 1);
        assert!(!away(a));

        wait(&mut room, limit(rules::IDLE_KICK) - 3);
        let warnings = |ear: &Ear| ear.events("pev", "idle").iter().map(|e| e["s"].as_i64().unwrap()).collect::<Vec<_>>();
        assert_eq!(warnings(&ea), [30, 20, 10]);
        assert_eq!(*ea.closed.lock().unwrap(), None);
        wait(&mut room, 4);
        assert_eq!(*ea.closed.lock().unwrap(), Some(CLOSE_IDLE));
        assert_eq!(room.ids(), [b]);
        assert!(eb.events("ev", "info").iter().any(|e| e["k"] == "idle" && e["n"] == "Alice"));
        assert!(warnings(&eb).is_empty());
        // what still arrives before the connection closes does nothing
        room.say(a, json!({ "t": "chat", "m": "fantôme" }));
        room.say(a, json!({ "t": "talk", "n": 1 }));
        assert!(room.remove_player(a, "leave").is_none());
        room.steps(64);
        assert!(eb.of_type("chat").is_empty());
        assert!(!eb.events("ev", "info").iter().any(|e| e["k"] == "leave"));
    }
}

#[test]
fn a_page_which_reports_no_input_is_never_taken_out() {
    let mut room = room("ecole");
    let (id, ear) = join(&mut room, "Alice");
    room.seconds(rules::IDLE_KICK + 5.0);
    assert_eq!(*ear.closed.lock().unwrap(), None);
    assert!(!room.p(id).away);
}
