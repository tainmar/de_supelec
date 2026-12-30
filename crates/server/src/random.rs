//! Numbers from 0 to 1 (excluded), drawn in secret by the server. Tests replace them by a list known in advance.
use rand::RngExt;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};

pub type Random = Arc<dyn Fn() -> f64 + Send + Sync>;

pub fn secret() -> Random {
    Arc::new(|| rand::rng().random())
}

/// The same numbers each time for the same seed (splitmix64).
pub fn seeded(seed: u64) -> Random {
    let state = AtomicU64::new(seed);
    Arc::new(move || {
        const STEP: u64 = 0x9e37_79b9_7f4a_7c15;
        let mut z = state.fetch_add(STEP, Relaxed).wrapping_add(STEP);
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        ((z ^ (z >> 31)) >> 11) as f64 / (1_u64 << 53) as f64
    })
}

/// What only one visitor knows, to come back in their own place.
pub fn key() -> String {
    rand::rng().random::<[u8; 16]>().iter().map(|b| format!("{b:02x}")).collect()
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
