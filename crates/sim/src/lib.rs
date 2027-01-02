//! The rules both sides must agree on: map, collisions, movement, weapons, doors.
//! A port of `shared/*.js`, which the browser still runs to predict its own player. Change both together:
//! `tests/parity.rs` replays the same inputs through the two and compares every result.

pub mod benchpress;
pub mod cafeteria;
pub mod campus;
pub mod collision;
pub mod constants;
pub mod doors;
pub mod hitzones;
pub mod mapdata;
pub mod maps;
pub mod math;
pub mod player;
pub mod pmove;
pub mod sim;
pub mod site;
