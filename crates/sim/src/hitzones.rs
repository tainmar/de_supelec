//! Where a bullet hits a body. Boxes measured on the animated character: see `shared/hitzones.js`.
use crate::constants::HitGroup;
use crate::math::V3;

enum Shape {
    Sphere { cz: f64, r: f64 },
    Cylinder { z0: f64, z1: f64, r: f64 },
}

const STAND: [(HitGroup, Shape); 4] = [
    (HitGroup::Head, Shape::Sphere { cz: 29.5, r: 6.5 }),
    (HitGroup::Chest, Shape::Cylinder { z0: 8.0, z1: 23.0, r: 10.0 }),
    (HitGroup::Stomach, Shape::Cylinder { z0: -4.0, z1: 8.0, r: 10.0 }),
    (HitGroup::Legs, Shape::Cylinder { z0: -36.0, z1: -4.0, r: 8.5 }),
];
const DUCK: [(HitGroup, Shape); 4] = [
    (HitGroup::Head, Shape::Sphere { cz: 25.5, r: 7.0 }),
    (HitGroup::Chest, Shape::Cylinder { z0: 6.0, z1: 19.0, r: 11.0 }),
    (HitGroup::Stomach, Shape::Cylinder { z0: -2.0, z1: 6.0, r: 11.0 }),
    (HitGroup::Legs, Shape::Cylinder { z0: -18.0, z1: -2.0, r: 12.0 }),
];

fn ray_sphere(o: V3, d: V3, c: V3, r: f64) -> f64 {
    let (ox, oy, oz) = (o[0] - c[0], o[1] - c[1], o[2] - c[2]);
    let b = ox * d[0] + oy * d[1] + oz * d[2];
    let cc = ox * ox + oy * oy + oz * oz - r * r;
    let disc = b * b - cc;
    if disc < 0.0 {
        return f64::INFINITY;
    }
    let s = disc.sqrt();
    let (t0, t1) = (-b - s, -b + s);
    if t1 < 0.0 { f64::INFINITY } else { t0.max(0.0) }
}

// Vertical cylinder centred on c, z in [z0, z1]
fn ray_cylinder(o: V3, d: V3, c: [f64; 2], z0: f64, z1: f64, r: f64) -> f64 {
    let (mut t_in, mut t_out) = (f64::NEG_INFINITY, f64::INFINITY);
    let (ox, oy) = (o[0] - c[0], o[1] - c[1]);
    let a = d[0] * d[0] + d[1] * d[1];
    if a < 1e-12 {
        if ox * ox + oy * oy > r * r {
            return f64::INFINITY;
        }
    } else {
        let b = ox * d[0] + oy * d[1];
        let disc = b * b - a * (ox * ox + oy * oy - r * r);
        if disc < 0.0 {
            return f64::INFINITY;
        }
        let s = disc.sqrt();
        t_in = (-b - s) / a;
        t_out = (-b + s) / a;
    }
    if d[2].abs() < 1e-12 {
        if o[2] < z0 || o[2] > z1 {
            return f64::INFINITY;
        }
    } else {
        let (mut ta, mut tb) = ((z0 - o[2]) / d[2], (z1 - o[2]) / d[2]);
        if ta > tb {
            std::mem::swap(&mut ta, &mut tb);
        }
        t_in = t_in.max(ta);
        t_out = t_out.min(tb);
    }
    if t_in > t_out || t_out < 0.0 { f64::INFINITY } else { t_in.max(0.0) }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hit {
    pub t: f64,
    pub group: HitGroup,
}

/// o: start of the ray, d: its normalized direction.
pub fn ray_player(o: V3, d: V3, origin: V3, ducked: bool, max_dist: f64) -> Option<Hit> {
    // Broad phase: bounding sphere
    let [cx, cy, cz] = origin;
    let (bx, by, bz) = (o[0] - cx, o[1] - cy, o[2] - cz);
    let proj = -(bx * d[0] + by * d[1] + bz * d[2]);
    let (px, py, pz) = (bx + d[0] * proj, by + d[1] * proj, bz + d[2] * proj);
    if px * px + py * py + pz * pz > 48.0 * 48.0 && bx * bx + by * by + bz * bz > 48.0 * 48.0 {
        return None;
    }
    let mut best: Option<Hit> = None;
    for (group, shape) in if ducked { &DUCK } else { &STAND } {
        let t = match *shape {
            Shape::Sphere { cz: z, r } => ray_sphere(o, d, [cx, cy, cz + z], r),
            Shape::Cylinder { z0, z1, r } => ray_cylinder(o, d, [cx, cy], cz + z0, cz + z1, r),
        };
        if t <= max_dist && best.is_none_or(|b| t < b.t) {
            best = Some(Hit { t, group: *group });
        }
    }
    best
}
