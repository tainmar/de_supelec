# The places

The engine knows how: walk, draw, open doors, talk, play. A place says what: a campus, a hospital, a family house. There is one folder per place, and a fork for another place should only have to write here. We are at the first step: what is still elsewhere is listed below.

- `index.js`: the places this site serves, one `import` line each. The first is where one arrives.
- `<place>/place.js`: everything about it that is a name, a number or a list. The page, the server and the tools read this same file. Nothing is copied anywhere else.
- `<place>/README.md`: why its numbers are what they are.

## To add something

| | In `<place>/place.js` |
|---|---|
| A place with a name | a line in `places`. Before those that contain it: the first one that contains the player wins |
| ... whose walls do not follow the axes | its corners in `outlines` too, under the same name |
| A zone of the map | its file name, without `.map`, in the `zones` of each map that has it, or in `sets` for all those that use that set |
| A group of walls left out of the walk | its name in `drop.groups` of the map |
| A gate | a line in `gates`, and the one that leads back in the other place |

Then `npm test`. After a change of zones, `npm run map` too. After a change of places, `node tools/map/paths.mjs`.

## The file

`export default`, then strict JSON, then a semicolon: the page imports it as a module, even on an old iPhone, and the server takes those words off and reads the JSON (`crates/sim/build.rs` puts it in the program when it is compiled, so restart the server after a change). So no comment, no single quote, no comma at the end of a list. Say why in the README next to it. Units are those of the map, about an inch; `null` is no limit.

| Key | What it holds |
|---|---|
| `id`, `name` | the name of the folder, and the one people read |
| `space` | all the places lie in one space, far apart: this one is between these two `x`. They must not overlap |
| `plan` | only if `places` are written in the units of a plan: `x = scale * X + origin[0]`, the same for `y` |
| `floors` | height of the ground floor, and from one floor to the next |
| `sets` | lists of zones that several maps share. Where a map names the set, all its zones come |
| `maps` | in the order of the menu; the very first one is played when none is asked for. `id`; `name` and `about`, for the player; `file`, in `maps/`; `zones`, files of `maps/src/`: where two walls share a surface, the zone listed first draws it. `stroll`: open world without rounds, everyone walks around; one per place. `fine`: its light was computed by Blender, and what is seen from where is known (`npm run light`, `npm run sight`). `drop`: kinds of entities left out of some zones, and groups of walls left out of all |
| `gates` | `on`: the map where it stands. `to`: the one it leads to. `at`: its foot. `yaw`: where its front looks. `look`: where one looks on coming out of it. As many on a map as there are places to go to, 200 apart; each has one back. Coming back, one comes out of the one that leads where one was |
| `words` | what the page says of it: `sign`, over the gates that lead there; `tag` and `enter`, the line and the button of the home page; `go`, the button before such a gate; `welcome`, two lines on arrival, for the places where nothing else greets |
| `places` | `[name, x0, y0, x1, y1, lowest feet, highest feet]`. Shown under the small plan, and where the people go |
| `outlines` | `[name, corners]`, for the places whose walls do not follow the axes |
| `matches` | for each map without `stroll`. `shows`: the plan names the places that end between these two `x`. `sites`: the letter of each bomb site, and where |
| `quiet` | the places where the people of the campus are never sent |
| `shut` | the places that are closed in every match: the plan does not name them |
| `area` | what is computed ahead for the picture, and how closely |

And in `area`:

| Key | |
|---|---|
| `box`, `z`, `low` | the showcase, drawn better than the rest, and its heights. It has the finest light; less of it on walls that end under `low` |
| `faces` | a face whose middle is there gets the materials (`interior.js`) and the trims (`trim.js`), whole |
| `school` | the school is east of there, the homes west. `null`: nobody lives there |
| `air` | where the light in the air is known, along each axis: `[first point, last point, step]`, end to end. At most five parts from west to east, three from south to north, one upwards: see `fine.js` |
| `reflections` | where a panorama is always taken for what shines, at the height of the eyes: stairs, which have no floor large enough to be found, and where everybody arrives |
| `sunny` | walls and floors indoors where the sun draws the edge of a window, as fine as the showcase, or else it leaves pale stains: `x` and `y` of a box, then its heights |
| `sight` | the boxes of space for which one knows what is seen (`sight.js`): their sides, and the height where the second row begins. Two boxes per storey, the lower one from just under the floor |
| `soft` | the sun of the floors and walls comes from Blender, softer, and not from the picture of the shadows (`sun.js`) |
| `shade` | where that picture stops, for finer shadows |
| `cells` | where those of the reflections begin (`probes.js`), 55 high: one begins at each floor, and none holds two storeys |

`shared/places.js` turns these files into what the page and the tools use, `crates/sim/src/site.rs`, `maps.rs` and `campus.rs` into what the server uses. `crates/sim/tests/parity.rs` compares the two.

## What is still elsewhere

| | Where |
|---|---|
| The map, its light, what is seen, the ways of the people | `maps/`, `client/assets/light/`, `client/assets/sight*.bin.gz` |
| The people: who, how many, their hours and tastes, what they say | `crates/server/src/day.rs`, `people.rs`, `guide.rs`, `crates/server/data/` |
| The looks: which wall gets which material, window or skirting; signs and murals | `client/render/interior.js`, `trim.js`, `fronts.js`, `world.js`, `textures.js`, `boards.js` |
| Its own furniture | `client/objects/` |
| Quests, exams, student lists, where the mini-games are | `shared/quests.js`, `shared/lists.js`, `crates/server/data/exams.json`, `client/games/relais/index.js` |
| Lecture theatres that hold exams, known by their names | `amphiAction` in `shared/places.js`, `in_amphi` in `crates/sim/src/campus.rs` |
| The other texts of the home page | `client/lobby.js`, `client/index.html` |
| The two halves of the large plan | `EDGE` and `WING` in `client/plan.js` |
| Tools and checks | `tools/map/paths.mjs`, `tools/scene/`, `tools/check/`, `test/` |

`test/reuse.test.mjs` counts what is left of them in each file of the engine, and the number may only go down. Something new that only this place has, and no key for it above? Add a key to `place.js`, in each place that has one, a line in the table, and read it in `shared/places.js` or `crates/sim/src/site.rs`.

Next steps, one pull request each: the day and the people as data, the looks, the furniture, the quests and the games, the tools and the checks; then an example place, and a command that makes an empty one.

One limit to know: the server only knows the named places of the first one (`PLACES` in `crates/sim/src/campus.rs`): nothing asked it for the others until now. The page gets all these files as one (`joined` in `crates/server/src/files.rs`), so one more place is not one more download.
