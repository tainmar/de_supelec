//! The whole state of a match in a few hundred bytes, little endian. The two ends run the same version of this file.
use crate::*;

pub const MAX_BYTES: usize = 2048;

pub struct Reader<'a>(&'a [u8]);

trait Field: Sized {
    fn put(&self, out: &mut Vec<u8>);
    fn take(r: &mut Reader) -> Option<Self>;
}

macro_rules! numbers { ($($t:ty),*) => { $(impl Field for $t {
    fn put(&self, out: &mut Vec<u8>) { out.extend_from_slice(&self.to_le_bytes()); }
    fn take(r: &mut Reader) -> Option<Self> {
        let (head, rest) = r.0.split_first_chunk()?;
        r.0 = rest;
        Some(<$t>::from_le_bytes(*head))
    }
})* } }
numbers!(u8, u32, f32);

impl Field for bool {
    fn put(&self, out: &mut Vec<u8>) {
        out.push(*self as u8);
    }
    fn take(r: &mut Reader) -> Option<Self> {
        Some(u8::take(r)? != 0)
    }
}
impl Field for V2 {
    fn put(&self, out: &mut Vec<u8>) {
        self.0.put(out);
        self.1.put(out);
    }
    fn take(r: &mut Reader) -> Option<Self> {
        Some(V2(f32::take(r)?, f32::take(r)?))
    }
}
/// A player, or 255 for nobody.
impl Field for Option<u8> {
    fn put(&self, out: &mut Vec<u8>) {
        out.push(self.unwrap_or(255));
    }
    fn take(r: &mut Reader) -> Option<Self> {
        let v = u8::take(r)?;
        match v {
            255 => Some(None),
            v if (v as usize) < PLAYERS => Some(Some(v)),
            _ => None,
        }
    }
}
impl<A: Field, B: Field> Field for (A, B) {
    fn put(&self, out: &mut Vec<u8>) {
        self.0.put(out);
        self.1.put(out);
    }
    fn take(r: &mut Reader) -> Option<Self> {
        Some((A::take(r)?, B::take(r)?))
    }
}
impl<A: Field, B: Field, C: Field> Field for (A, B, C) {
    fn put(&self, out: &mut Vec<u8>) {
        self.0.put(out);
        self.1.put(out);
        self.2.put(out);
    }
    fn take(r: &mut Reader) -> Option<Self> {
        Some((A::take(r)?, B::take(r)?, C::take(r)?))
    }
}
impl<T: Field + Copy, const N: usize> Field for [T; N] {
    fn put(&self, out: &mut Vec<u8>) {
        self.iter().for_each(|x| x.put(out));
    }
    fn take(r: &mut Reader) -> Option<Self> {
        let first = T::take(r)?;
        let mut all = [first; N];
        for x in &mut all[1..] {
            *x = T::take(r)?;
        }
        Some(all)
    }
}

macro_rules! kinds { ($t:ty: $($v:ident),*) => { impl Field for $t {
    fn put(&self, out: &mut Vec<u8>) { out.push(*self as u8); }
    fn take(r: &mut Reader) -> Option<Self> {
        let v = u8::take(r)?;
        $(if v == <$t>::$v as u8 { return Some(<$t>::$v); })*
        None
    }
} } }
kinds!(Phase: Kickoff, Play, Goal, HalfTime, End, Warmup);
kinds!(Act: None, Kick, Tackle, Slide, Stumble, Fall, Dive, Hold, Nutmeg, Elastico, Roulette, Flick, Beaten);
kinds!(Kick: None, Pass, Shoot, Through);

macro_rules! fields { ($t:ty: $($f:ident),*; $($rest:tt)*) => { impl Field for $t {
    fn put(&self, out: &mut Vec<u8>) { $(self.$f.put(out);)* }
    fn take(r: &mut Reader) -> Option<Self> { $(let $f = Field::take(r)?;)* Some(Self { $($f,)* $($rest)* }) }
} } }
fields!(Input: dir, buttons;);
fields!(Player: pos, vel, face, act, act_t, act_dir, act_z, hands_off, stamina, winded, held, safe, rest, last, think, goal, fast;);
fields!(Human: used, team, player, away, input, was, charge, charge_t;);
fields!(Ball: pos, z, vel, vz, owner, touched, assist, target, loose, shot, fire;);
fields!(Match: tick, phase, phase_t, clock, half, score, kicking, level, style, ball, players, humans, wants, call, rng; events: Vec::new());

impl Match {
    pub fn write(&self, out: &mut Vec<u8>) {
        self.put(out);
    }

    /// None when the bytes are not a match, or one that could not exist.
    pub fn read(bytes: &[u8]) -> Option<Match> {
        let mut r = Reader(bytes);
        let m = Match::take(&mut r)?;
        let known = m.humans.iter().all(|h| (h.player as usize) < PLAYERS && h.team < 2) && (m.ball.touched as usize) < PLAYERS;
        (r.0.is_empty() && known && m.kicking < 2 && (1..=3).contains(&m.level) && m.call.iter().all(|c| (c.0 as usize) < PLAYERS))
            .then_some(m)
    }
}
