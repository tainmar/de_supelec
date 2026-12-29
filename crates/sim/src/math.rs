//! Arithmetic that gives the same bits as the browser's.

pub type V3 = [f64; 3];

pub const DEG: f64 = std::f64::consts::PI / 180.0;

pub fn sin(x: f64) -> f64 {
    libm::sin(x)
}
pub fn cos(x: f64) -> f64 {
    libm::cos(x)
}
pub fn atan2(y: f64, x: f64) -> f64 {
    libm::atan2(y, x)
}
pub fn exp(x: f64) -> f64 {
    libm::exp(x)
}
pub fn pow(x: f64, y: f64) -> f64 {
    libm::pow(x, y)
}

/// `Math.hypot`: scaled by the largest, with a compensated sum. `sqrt(x² + y²)` differs in the last digit.
pub fn hypot(v: &[f64]) -> f64 {
    let max = v.iter().fold(0f64, |m, x| m.max(x.abs()));
    if max == 0.0 || !max.is_finite() {
        return max;
    }
    let (mut sum, mut lost) = (0f64, 0f64);
    for x in v {
        let n = x.abs() / max;
        let y = n * n - lost;
        let t = sum + y;
        lost = (t - sum) - y;
        sum = t;
    }
    sum.sqrt() * max
}

/// `Math.round`: halves go up, also below zero.
pub fn round(v: f64) -> f64 {
    let f = v.floor();
    if v - f >= 0.5 { f + 1.0 } else { f }
}
pub fn r2(v: f64) -> f64 {
    round(v * 100.0) / 100.0
}
pub fn r1(v: f64) -> f64 {
    round(v * 10.0) / 10.0
}
pub fn rv2(v: V3) -> V3 {
    v.map(r2)
}

pub fn dot(a: V3, b: V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
pub fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
pub fn sub(a: V3, b: V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
/// a + b * t
pub fn along(a: V3, b: V3, t: f64) -> V3 {
    [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t]
}
pub fn dist(a: V3, b: V3) -> f64 {
    hypot(&sub(a, b))
}

/// Forward, right and up of a view. Angles in degrees.
pub struct Axes {
    pub forward: V3,
    pub right: V3,
    pub up: V3,
}

pub fn angle_vectors(pitch: f64, yaw: f64) -> Axes {
    let (sy, cy) = (sin(yaw * DEG), cos(yaw * DEG));
    let (sp, cp) = (sin(pitch * DEG), cos(pitch * DEG));
    Axes { forward: [cp * cy, cp * sy, -sp], right: [sy, -cy, 0.0], up: [sp * cy, sp * sy, cp] }
}

/// Pitch and yaw of the eyes at `from` that look at `to`.
pub fn aim(from: V3, to: V3) -> (f64, f64) {
    let d = sub(to, from);
    let yaw = (atan2(d[1], d[0]) * 180.0 / std::f64::consts::PI + 360.0) % 360.0;
    (-atan2(d[2], hypot(&[d[0], d[1]])) * 180.0 / std::f64::consts::PI, yaw)
}

/// The random numbers shared with the browser: the spread of a bullet is drawn from the seed of the player and the
/// number of the command.
#[derive(Clone)]
pub struct Mulberry32(u32);

impl Mulberry32 {
    pub fn new(seed: u32) -> Self {
        Self(seed)
    }
    pub fn random(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6D2B_79F5);
        let a = self.0;
        let mut t = (a ^ (a >> 15)).wrapping_mul(1 | a);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        f64::from(t ^ (t >> 14)) / 4_294_967_296.0
    }
}

pub fn shot_rng(seed: u32, seq: i32) -> Mulberry32 {
    Mulberry32::new(seed ^ (seq as u32).wrapping_mul(0x9E37_79B1))
}
