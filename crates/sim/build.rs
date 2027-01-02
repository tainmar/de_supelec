//! Puts the files of the places in the program: those that places/index.js names, in its order, as the page has them, and what is
//! for the server only, by name: every places/*.json and places/<folder>/*.json, the ways of the people, maps/*.paths.json, and those
//! of the players of the computer, maps/*.ways.json.
use std::path::{Path, PathBuf};
use std::{env, fs};

fn main() {
    let root = Path::new(&env::var("CARGO_MANIFEST_DIR").unwrap()).join("../..");
    let places = root.join("places");
    println!("cargo::rerun-if-changed={}", places.join("index.js").display());
    let index = fs::read_to_string(places.join("index.js")).expect("places/index.js");
    let list = index.split_once("export default [").and_then(|(_, rest)| rest.split_once(']')).expect("places/index.js: a list").0;
    let files = list.split(',').map(str::trim).filter(|name| !name.is_empty()).map(|name| {
        let file = index.lines().find_map(|l| l.strip_prefix(&format!("import {name} from './"))?.strip_suffix("';"));
        let file = places.join(file.unwrap_or_else(|| panic!("places/index.js: import {name} from './<place>/place.js';")));
        format!("include_str!({:?})", fs::canonicalize(&file).unwrap_or_else(|e| panic!("{}: {e}", file.display())))
    });
    let files = format!("[{}]", files.collect::<Vec<_>>().join(", "));
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    fs::write(out.join("places.rs"), files).unwrap();

    let mut data = named(&places, "", ".json");
    for folder in inside(&places).into_iter().filter(|f| f.is_dir()) {
        let name = folder.file_name().unwrap().to_string_lossy().into_owned();
        data.extend(named(&folder, &format!("{name}/"), ".json"));
    }
    data.extend([".paths.json", ".ways.json"].iter().flat_map(|end| named(&root.join("maps"), "maps/", end)));
    fs::write(out.join("data.rs"), format!("[{}]", data.join(", "))).unwrap();
}

// What a folder holds, always in the same order. Cargo looks at it again when a file comes or goes.
fn inside(folder: &Path) -> Vec<PathBuf> {
    println!("cargo::rerun-if-changed={}", folder.display());
    let mut all: Vec<_> = fs::read_dir(folder).unwrap().map(|e| e.unwrap().path()).collect();
    all.sort();
    all
}

// ("gif/people.json", include_str!("/…/places/gif/people.json"))
fn named(folder: &Path, within: &str, end: &str) -> Vec<String> {
    let all = inside(folder).into_iter().filter(|f| f.to_string_lossy().ends_with(end));
    all.map(|f| {
        let file = f.file_name().unwrap().to_string_lossy();
        format!("({:?}, include_str!({:?}))", format!("{within}{file}"), fs::canonicalize(&f).unwrap())
    })
    .collect()
}
