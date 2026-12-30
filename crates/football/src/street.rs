//! Street football: the moves that leave an opponent behind, and the gauge of style they fill.
use crate::math::turn;
use crate::*;

const NEAR: f32 = 2.0; // a move only surprises somebody that close
const REST: f32 = 2.4; // after a move, before the next one: they are for the right moment, not for the whole way to the goal

/// How long a move lasts.
pub(crate) fn lasts(trick: Act) -> f32 {
    match trick {
        Act::Elastico => 0.36,
        Act::Nutmeg => 0.5,
        Act::Roulette => 0.55,
        _ => 0.62,
    }
}

pub(crate) fn speed(trick: Act) -> f32 {
    match trick {
        Act::Elastico => 7.2,
        Act::Nutmeg => 6.4,
        Act::Roulette => 4.6,
        _ => 5.8,
    }
}

impl Match {
    /// The move depends on where the stick is pushed, seen from the closest opponent: at them, the ball goes between their
    /// legs; to the side, past them; let go of or pulled back, a turn on the ball. Sprinting, it goes over their head.
    /// False when it is not possible now.
    pub(crate) fn trick(&mut self, p: usize, stick: V2, sprint: bool) -> bool {
        let pl = self.players[p];
        if self.ball.owner != Some(p as u8) || pl.rest > 0.0 || !matches!(pl.act, Act::None | Act::Kick) {
            return false;
        }
        let pushed = stick.len() > 0.3;
        let foe = self.closest_foe(p, 3.5);
        let ahead = if pushed { stick.unit() } else { V2::angle(pl.face) };
        let to_foe = foe.map_or(ahead, |q| (self.players[q].pos - pl.pos).unit());
        let off = turn(to_foe.to_angle(), ahead.to_angle());
        let trick = if sprint {
            Act::Flick
        } else if !pushed || (foe.is_some() && off.abs() > 2.1) {
            Act::Roulette
        } else if foe.is_some() && off.abs() < 0.6 {
            Act::Nutmeg
        } else {
            Act::Elastico
        };
        // the body goes round whoever is in the way, on the side the stick leans to, or on the one with more room
        let hand = if off.abs() > 0.05 { off.signum() } else { -(pl.pos.1 * to_foe.0).signum() };
        let round = |angle: f32| V2::angle(to_foe.to_angle() + hand * angle);
        let dir = match trick {
            Act::Nutmeg => round(0.5),
            Act::Flick if foe.is_some() && off.abs() < 0.9 => round(0.5),
            Act::Roulette if !pushed && foe.is_some() => round(0.95),
            _ => ahead,
        };
        self.act(p, trick, dir);
        self.players[p].act_z = hand;

        let again = pl.last == trick;
        let close = foe.filter(|&q| self.players[q].pos.dist(pl.pos) < NEAR);
        let me = &mut self.players[p];
        (me.last, me.rest) = (trick, lasts(trick) + REST);
        let mut beaten = 0;
        if let Some(q) = close {
            // the same one twice in a row: they have seen it coming
            me.safe = lasts(trick) * if again { 0.35 } else { 0.9 };
            if !again && matches!(self.players[q].act, Act::None | Act::Kick | Act::Tackle | Act::Stumble) {
                self.leave_behind(q);
                beaten = 1;
                self.add_style(p, if matches!(trick, Act::Nutmeg | Act::Flick) { 0.22 } else { 0.16 });
            }
        }
        self.events.push(Event::Trick { player: p as u8, act: trick, beaten });
        true
    }

    pub(crate) fn leave_behind(&mut self, q: usize) {
        self.act(q, Act::Beaten, V2::ZERO);
        self.players[q].hands_off = 0.6;
    }

    pub(crate) fn add_style(&mut self, p: usize, more: f32) {
        let gauge = &mut self.style[team_of(p)];
        *gauge = (*gauge + more).min(1.0);
    }

    /// Where the ball is during a move, and how high. None when its owner only runs with it.
    pub(crate) fn trick_ball(&self, p: usize) -> Option<(V2, f32)> {
        let pl = &self.players[p];
        let k = (pl.act_t / lasts(pl.act)).min(1.0);
        let arch = (k * core::f32::consts::PI).sin();
        let face = pl.act_dir.to_angle();
        // straight on while the body goes round, then they meet again
        let straight = V2::angle(face - pl.act_z * 0.5 * (1.0 - k));
        Some(match pl.act {
            Act::Nutmeg => (pl.pos + straight * (0.45 + 1.5 * arch), BALL_R),
            Act::Flick => (pl.pos + straight * (0.45 + 1.0 * arch), BALL_R + 2.2 * arch),
            Act::Elastico => (pl.pos + V2::angle(face - pl.act_z * 1.3 * arch) * 0.5, BALL_R),
            Act::Roulette => (pl.pos + V2::angle(face + pl.act_z * core::f32::consts::TAU * k) * 0.42, BALL_R),
            _ => return None,
        })
    }
}
