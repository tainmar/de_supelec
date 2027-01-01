//! The places this site serves, as places/<place>/place.js describes them. The page reads the same files, through
//! `shared/places.js`: see places/README.md.
use serde_json::Value;
use std::sync::LazyLock;

/// In the order of places/index.js: the first is where one arrives.
pub static SITE: LazyLock<Vec<Value>> = LazyLock::new(|| {
    let files: &[&str] = &include!(concat!(env!("OUT_DIR"), "/places.rs"));
    files.iter().map(|file| read(file)).collect()
});

/// For the page such a file is a module: `export default`, JSON, a semicolon.
fn read(file: &str) -> Value {
    let json = file.trim().strip_prefix("export default").and_then(|f| f.strip_suffix(';'));
    let json = json.expect("a place.js is `export default`, JSON, and a semicolon");
    serde_json::from_str(json).unwrap_or_else(|e| {
        let line = json.lines().nth(e.line().saturating_sub(1)).unwrap_or_default();
        panic!("after `export default`, a place.js is strict JSON: {e}\n{line}")
    })
}

/// A file that only the server reads, as places/README.md names it: `gif/people.json`, `maps/campus.paths.json`.
pub fn data(name: &str) -> Option<&'static str> {
    let files: &'static [(&str, &str)] = &include!(concat!(env!("OUT_DIR"), "/data.rs"));
    files.iter().find(|(file, _)| *file == name).map(|(_, text)| *text)
}

/// What a list of a place holds: nothing when it has no such list.
pub fn list(of: &'static Value, key: &str) -> impl Iterator<Item = &'static Value> {
    of[key].as_array().into_iter().flatten()
}

pub fn text(value: &'static Value) -> &'static str {
    value.as_str().unwrap_or_else(|| panic!("a place.js has {value} where a text should be"))
}

pub fn number(value: &Value) -> f64 {
    value.as_f64().unwrap_or_else(|| panic!("a place.js has {value} where a number should be"))
}
