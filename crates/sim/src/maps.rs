//! The maps of the game. The same as in `shared/maps.js`.

pub struct MapInfo {
    pub id: &'static str,
    pub file: &'static str,
    /// open world without rounds, everyone can walk around
    pub stroll: bool,
}

/// The first is the one played when none is asked for.
pub const MAPS: [MapInfo; 4] = [
    MapInfo { id: "ecole", file: "de_supelec", stroll: false },
    MapInfo { id: "residences", file: "residences", stroll: false },
    MapInfo { id: "campus", file: "campus", stroll: true },
    MapInfo { id: "rennes", file: "rennes", stroll: true },
];
pub const CAMPUS: usize = 2;

pub fn map_named(id: &str) -> Option<usize> {
    MAPS.iter().position(|m| m.id == id)
}
