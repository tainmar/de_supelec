//! Numbers from 0 to 1 (excluded), drawn in secret by the server. Tests replace them by a list known in advance.
use rand::RngExt;
use std::sync::Arc;

pub type Random = Arc<dyn Fn() -> f64 + Send + Sync>;

pub fn secret() -> Random {
    Arc::new(|| rand::rng().random())
}

/// A whole number from 0 to `below`, excluded.
pub fn whole(random: &Random, below: usize) -> usize {
    (random() * below as f64) as usize
}

pub fn shuffle<V>(random: &Random, list: &mut [V]) {
    for i in (1..list.len()).rev() {
        list.swap(i, whole(random, i + 1));
    }
}
