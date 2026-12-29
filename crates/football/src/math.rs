use core::ops::{Add, AddAssign, Mul, Neg, Sub};

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct V2(pub f32, pub f32);

impl V2 {
    pub const ZERO: V2 = V2(0.0, 0.0);
    pub fn angle(a: f32) -> V2 {
        V2(a.cos(), a.sin())
    }
    pub fn len(self) -> f32 {
        self.dot(self).sqrt()
    }
    pub fn dot(self, o: V2) -> f32 {
        self.0 * o.0 + self.1 * o.1
    }
    pub fn dist(self, o: V2) -> f32 {
        (self - o).len()
    }
    /// Direction, or zero when there is none.
    pub fn unit(self) -> V2 {
        let l = self.len();
        if l < 1e-4 { V2::ZERO } else { self * (1.0 / l) }
    }
    pub fn cap(self, max: f32) -> V2 {
        let l = self.len();
        if l > max { self * (max / l) } else { self }
    }
    pub fn to_angle(self) -> f32 {
        self.1.atan2(self.0)
    }
    pub fn mix(self, o: V2, k: f32) -> V2 {
        self + (o - self) * k
    }
    /// A quarter turn to the left.
    pub fn left(self) -> V2 {
        V2(-self.1, self.0)
    }
}

impl Add for V2 {
    type Output = V2;
    fn add(self, o: V2) -> V2 {
        V2(self.0 + o.0, self.1 + o.1)
    }
}
impl AddAssign for V2 {
    fn add_assign(&mut self, o: V2) {
        *self = *self + o;
    }
}
impl Sub for V2 {
    type Output = V2;
    fn sub(self, o: V2) -> V2 {
        V2(self.0 - o.0, self.1 - o.1)
    }
}
impl Mul<f32> for V2 {
    type Output = V2;
    fn mul(self, k: f32) -> V2 {
        V2(self.0 * k, self.1 * k)
    }
}
impl Neg for V2 {
    type Output = V2;
    fn neg(self) -> V2 {
        V2(-self.0, -self.1)
    }
}

/// `to - from` brought between -π and π.
pub fn turn(from: f32, to: f32) -> f32 {
    use core::f32::consts::{PI, TAU};
    (to - from + PI).rem_euclid(TAU) - PI
}

/// Distance from `p` to the segment `a`-`b`, and how far along it, from 0 to 1.
pub fn to_segment(p: V2, a: V2, b: V2) -> (f32, f32) {
    let ab = b - a;
    let k = ((p - a).dot(ab) / ab.dot(ab).max(1e-6)).clamp(0.0, 1.0);
    (p.dist(a + ab * k), k)
}
