//! What the browser calls. Plain functions on one match and one buffer: no binding generator needed.
use crate::*;
use std::cell::RefCell;

struct Page {
    m: Match,
    bytes: [u8; MAX_BYTES],
    view: Vec<f32>,
}

thread_local! {
    static PAGE: RefCell<Page> = RefCell::new(Page { m: Match::new(1), bytes: [0; MAX_BYTES], view: Vec::new() });
}

fn with<T>(f: impl FnOnce(&mut Page) -> T) -> T {
    PAGE.with(|p| f(&mut p.borrow_mut()))
}

/// Where to write the bytes of a snapshot before `load`. At most MAX_BYTES.
#[unsafe(no_mangle)]
pub extern "C" fn buffer() -> *const u8 {
    with(|p| p.bytes.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn load(len: usize) -> bool {
    with(|p| match p.bytes.get(..len).and_then(Match::read) {
        Some(m) => {
            p.m = m;
            true
        }
        None => false,
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn input(slot: usize, x: f32, y: f32, buttons: u8) {
    with(|p| {
        if slot < HUMANS {
            p.m.set_input(slot, Input { dir: V2(x, y), buttons });
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn step() {
    with(|p| p.m.step());
}

/// The state as numbers to draw: a head, then the players, then what happened in the last step. `slot`: who watches, or anything above 7.
/// The layout is read by client/football/match.js.
#[unsafe(no_mangle)]
pub extern "C" fn view(slot: usize) -> *const f32 {
    with(|p| {
        let m = &p.m;
        let me = m.humans.get(slot).filter(|h| h.used);
        let who = |o: Option<u8>| o.map_or(-1.0, |x| x as f32);
        let mark = me.and_then(|_| m.shot_mark(slot));
        let v = &mut p.view;
        v.clear();
        v.extend([
            m.tick as f32,
            m.phase as u8 as f32,
            m.phase_t,
            m.clock,
            m.half as f32,
            m.score[0] as f32,
            m.score[1] as f32,
            m.ball.pos.0,
            m.ball.pos.1,
            m.ball.z,
            who(m.ball.owner),
            m.ball.touched as f32,
            who(m.ball.target),
            me.map_or(-1.0, |h| h.player as f32),
            me.map_or(0.0, |_| m.charge(slot)),
            m.events.len() as f32,
            who(me.and_then(|_| m.pass_mate(slot))),
            mark.map_or(0.0, |a| a.0),
            mark.map_or(-1.0, |a| a.1),
            m.style[0],
            m.style[1],
            m.ball.fire as u8 as f32,
            me.map_or(0.0, |h| m.players[h.player as usize].rest.max(0.0)),
            m.level as f32,
        ]);
        for (i, pl) in m.players.iter().enumerate() {
            v.extend([
                pl.pos.0,
                pl.pos.1,
                pl.vel.0,
                pl.vel.1,
                pl.face,
                pl.act as u8 as f32,
                pl.act_t,
                // a dive or a move: to the right of the player, or to the left
                if pl.act == Act::Dive { pl.act_dir.0 * pl.face.sin() - pl.act_dir.1 * pl.face.cos() } else { -pl.act_z },
                if pl.act == Act::Dive { pl.act_z } else { pl.stamina },
                m.human_of(i).map_or(-1.0, |h| h as f32),
            ]);
        }
        for e in &m.events {
            v.extend(match *e {
                Event::Whistle => [0.0, 0.0, 0.0],
                Event::Kick { player, power } => [1.0, player as f32, power],
                Event::Bounce { speed } => [2.0, 0.0, speed],
                Event::Post { speed } => [3.0, 0.0, speed],
                Event::Net => [4.0, 0.0, 0.0],
                Event::Save { player } => [5.0, player as f32, 0.0],
                Event::Tackle { player, won } => [6.0, player as f32, won as u8 as f32],
                Event::Goal { team, scorer, .. } => [7.0, scorer as f32, team as f32],
                Event::HalfTime => [8.0, 0.0, 0.0],
                Event::End => [9.0, 0.0, 0.0],
                Event::Trick { player, act, beaten } => [10.0, player as f32, (act as u8 as f32) + 100.0 * beaten as f32],
                Event::Super { player } => [11.0, player as f32, 0.0],
            });
        }
        v.as_ptr()
    })
}
