---
title: Each place in one file, read by the page and by the server
status: done
priority: P2
domain: harness
gpu: no
assignee: JustinPar
merged: 2027-01-01 15:40
files: places/, shared/places.js, shared/maps.js, shared/campus.js, shared/mapdata.js, client/render/area.js, client/radar.js, crates/sim/, crates/server/src/files.rs, test/places.test.mjs, test/reuse.test.mjs, test/reuse.json
---

First step towards an engine that can run in any place: another campus, a hospital, a family house. `places/README.md` says what a place is, and what comes next.

## What the player will see

Nothing. The friends write the name of a room, a zone or a gate once instead of twice, and another place will no longer need a branch in each file that knows where things are.

## Done when

- `places/gif/place.js` and `places/rennes/place.js` are the only source of their maps, zones, named places, gates, areas and floors, for JavaScript and for Rust; `places/index.js` says which places the site serves.
- The modules that gave them before give the same values, in the same order.
- Nothing finds the place from a number written in the code: the limits come from the files.
- A phone downloads as many files as before.
- A test counts the names and coordinates of the school left in the engine, and refuses one more.

## Where it stands

**The file** is `export default`, strict JSON and a semicolon. The page imports it as any module: no JSON module, which an old iPhone does not know, no `fetch` before the start, no build step. `crates/sim/build.rs` reads the list of `places/index.js` and puts the files in the program; `crates/sim/src/site.rs` takes off the two words and reads the JSON. What has an order (maps, gates, outlines) is a list and not an object: `serde_json` sorts the keys of an object.

**Where the values come out.** `shared/places.js` turns the files into what the code used already: `MAPS`, `DEFAULT_MAP`, `GATES`, `PLACES`, `RENNES`, `OUTLINES`, `AREAS`, and now `placeOf(map)` and `placesOf(map)`, for code that should not name a place. `shared/maps.js`, `shared/campus.js` and `client/render/area.js` export what they did. In Rust, `MAPS`, `CAMPUS`, `GATES`, `PLACES` and `OUTLINES` are read when they are first used: `*CAMPUS` where it was `CAMPUS`, `MAPS.iter()` where it was `&MAPS`.

**The number of files.** Three more came, and `tools/check/budgets.json` had no room. So the page takes the maps from `shared/places.js` (`shared/maps.js` stays for the tools and the tests), and two files of 500 bytes went into a neighbour: `shared/trees.js` into `shared/mapdata.js`, `client/render/numbers.js` into `client/render/memory.js`. A third place will be one file more: to solve then, for instance by letting the server send all the places in one.

**Found on the way.** The lowest feet of « La coopé » and « Toilettes » were minus infinity in Rust and -1e9 in JavaScript: now -1e9 in both, which nobody will ever stand below.

## Proof

Measured against `dev` at e2be556f.

- **Same values.** The exports of the four modules, and the place found at 55,630 points at 8 heights: the same bytes. In Rust, 45,103 lines: the same, except the two lowest feet above.
- **Same maps.** `compile.mjs rennes --fast` gives the same files; the shapes of the four maps are the same before the light. The light of `ecole`, `residences` and `campus` was not computed again.
- **Same download.** To walk on the campus: 201 requests before and after, 10,562,246 bytes before, 10,562,091 after.
- **Same pictures.** Eleven views: ten unchanged, `cafeteria` 0.95 %, where two pictures of `dev` already differ by 0.75 %: the people walk.
- **Played** with the keyboard: home, Gif, the gate, Rennes, its large plan, the gate, Gif. The played scenarios `gates`, `deployment`, `match`, `surprise` and `screens` pass.
- **The counter**: 819 names and coordinates in 46 files before, 406 in 42 files after. It says 398 since it leaves out comments at the end of a line, round numbers, and ordinary words (« Parking ») that are not between quotes.
- **An independent QA** found no difference for a player: both campuses, the gate, the plans, 21 named spots and two matches at the size of a phone, 46 strange messages to both servers, and the same name at 33,810 points on the edges of the zones. It asked for clearer messages when a place file has a mistake, and for fewer false alarms of the counter: both done.
- Not checked: an old iPhone (the files use nothing new), and a deployment while somebody plays.
