//! The maps of the game, those of places/<place>/place.js. The same as in `shared/places.js`.
use crate::site::{SITE, list, text};
use std::sync::LazyLock;

pub struct MapInfo {
    pub id: &'static str,
    /// the place it is a map of: gif, rennes...
    pub place: &'static str,
    pub file: &'static str,
    /// open world without rounds, everyone can walk around
    pub stroll: bool,
}

/// The first is the one played when none is asked for.
pub static MAPS: LazyLock<Vec<MapInfo>> = LazyLock::new(|| {
    let all = SITE.iter().flat_map(|place| list(place, "maps").map(|m| (text(&place["id"]), m)));
    all.map(|(place, m)| MapInfo { id: text(&m["id"]), place, file: text(&m["file"]), stroll: m["stroll"] == true }).collect()
});
/// Where one arrives.
pub static CAMPUS: LazyLock<usize> = LazyLock::new(|| MAPS.iter().position(|m| m.stroll).expect("a map to walk around in"));

pub fn map_named(id: &str) -> Option<usize> {
    MAPS.iter().position(|m| m.id == id)
}
