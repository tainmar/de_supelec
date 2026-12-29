//! What doors, items and the people of the campus need to know about somebody in their way.
use crate::math::V3;

/// The middle of a body and its half size.
#[derive(Clone, Copy, Debug)]
pub struct Body {
    pub o: V3,
    pub ext: V3,
}

impl Body {
    pub fn touches(&self, min: V3, max: V3) -> bool {
        (0..3).all(|i| self.o[i] + self.ext[i] > min[i] && self.o[i] - self.ext[i] < max[i])
    }
}
