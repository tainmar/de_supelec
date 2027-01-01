//! Puts the files of the places in the program: those that places/index.js names, in its order, as the page has them.
use std::path::Path;
use std::{env, fs};

fn main() {
    let places = Path::new(&env::var("CARGO_MANIFEST_DIR").unwrap()).join("../../places");
    println!("cargo::rerun-if-changed={}", places.join("index.js").display());
    let index = fs::read_to_string(places.join("index.js")).expect("places/index.js");
    let list = index.split_once("export default [").and_then(|(_, rest)| rest.split_once(']')).expect("places/index.js: a list").0;
    let files = list.split(',').map(str::trim).filter(|name| !name.is_empty()).map(|name| {
        let file = index.lines().find_map(|l| l.strip_prefix(&format!("import {name} from './"))?.strip_suffix("';"));
        let file = places.join(file.unwrap_or_else(|| panic!("places/index.js: import {name} from './<place>/place.js';")));
        format!("include_str!({:?})", fs::canonicalize(&file).unwrap_or_else(|e| panic!("{}: {e}", file.display())))
    });
    let files = format!("[{}]", files.collect::<Vec<_>>().join(", "));
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("places.rs"), files).unwrap();
}
