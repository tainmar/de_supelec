# The places

The engine knows how: walk, draw, open doors, talk, play. A place says what: a campus, a hospital, a family house. There is one folder per place, and a fork for another place should only have to write here. We are at the second step: what is still elsewhere is listed below.

- `index.js`: the places this site serves, one `import` line each. The first is where one arrives.
- `<place>/place.js`: everything about it that is a name, a number or a list. The page, the server and the tools read this same file. Nothing is copied anywhere else.
- `<place>/people.json`: who lives there, what they do at each hour, and the names of the files with what they say. Without it nobody lives there. Only the server reads it.
- `<place>/README.md`: why its numbers are what they are.
- `school-lines.json`: what anybody can say in any school.

## To add something

| | In `<place>/place.js` |
|---|---|
| A place with a name | a line in `places`. Before those that contain it: the first one that contains the player wins |
| ... whose walls do not follow the axes | its corners in `outlines` too, under the same name |
| A zone of the map | its file name, without `.map`, in the `zones` of each map that has it, or in `sets` for all those that use that set |
| A group of walls left out of the walk | its name in `drop.groups` of the map |
| A gate | a line in `gates`, and the one that leads back in the other place |

| | In the files of the people |
|---|---|
| Somebody who is always at the same place | an entry in `characters.json`, and what they say under the same name in `scenes.json`: see [Face to face](#face-to-face) |
| A line | in `lines.json`: the README of the project says who says what |
| A question with two or three answers | in `questions.json` |
| Another hour, or another use of a place | `day`, `tastes` and `habits` of `people.json` |
| People where nobody goes | a place in `spots` if it has no name, and a `group` who likes it |

Then `npm test`, and restart the server. After a change of zones, `npm run map` too. After a change of places, `node tools/map/paths.mjs`.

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
| `games` | where a mini-game is played, under the name it has in `client/games/index.js`. `tennis`: `at`, the middle and the ground of the court of the star, and `other`, the `x` of the court beside it |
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

## The people

`people.json`, strict JSON too. The server reads it before anything else, and the files it names. A key, a place, an hour or a name written wrong, a name written twice, a story without a line: it stops there and says which one (`crates/server/src/town.rs`). It does the same when the image of the website is built, so the one online stays. It does not count the chairs: more `seated` or more cooks than there is room for would be one inside the other. `crates/server/tests/town.rs` has a whole example, a house with three rooms.

| Key | What it holds |
|---|---|
| `people`, `cooks` | how many they are, without the characters; how many of them cook |
| `years` | what follows the first names of the students, one after the other. A pair when it is not the same for a man and for a woman |
| `teachers` | what they teach, one after the other: one person in eight is a teacher. Nobody is when there is no such list |
| `lines` | files of lines, by their name in `places/`. The lists of the second one come after those of the first |
| `characters`, `questions`, `scenes` | a file each, only if there are some. A character without a conversation in `scenes` needs lines under the same name in `characters` of a file of `lines`, one story per visit |
| `day` | the hours, in their order; then it starts again. `minutes`; `class`, the places where there is a lecture; `home`, one goes home however far it is, and stays there. Several hours may have the same `name` |
| `tastes` | by job (`student`, `teacher`, `cook`), then by name of the hour: how much they like each place then. `always` is added to it, whatever the hour. The place called `class` stands for those of the lecture. Nobody goes where it is 0 |
| `groups` | students who do not spend their day as the others do, over and above `people`. `students`: how many; `tastes`: theirs, as above. Those of Gif live outdoors: without them, the lawns and the residences were empty but in the morning |
| `spots` | `[name, x0, y0, x1, y1, lowest feet, highest feet]`, as the `places` of `place.js`: where people stop too, and that the plan does not name, like a lawn. When most of its floor is grass, they stop on the grass, not on the path that crosses it. After a change, `node tools/map/paths.mjs` |
| `arrival` | where visitors arrive: at least `least` people, whatever the hour, and the `last` ones wait for somebody else before they leave |
| `gatherings` | the same elsewhere, at some hours only. `when`: by name of the hour, from and until how many seconds after its beginning |
| `habits` | by place, what one does there. `sits`: how often one takes a chair; with 1, nobody comes when none is left. `teachers_sit`: the same for them. `ground`: of the places where one stops, how many (0 to 1) are for those who sit on the ground, where there is room. `lesson`: one stays until the end of the hour when there is a class. `stays`: for how many seconds. `night`: whoever comes at the hour when one goes home, or just before, stays until so many seconds after it. `queue`: one waits for their turn first. `only`: there they speak of nothing but the place |
| `seated` | the chairs of the map in that `box` (two corners) taken by `students` who never leave |
| `guide` | the one who shows a newcomer around. `from`: where they come from, the first place where nobody sees them appear; `meet`, `by`, `to`: the way; `remarks`: where they say something, in the order of the lines |

In `tastes` and `habits`, `Amphi*` stands for every place whose name begins with it. The closest to the name wins, and the rest stays: a place can have the `stays` of `Amphi*` and its own `sits`. In the files of lines, `Pelouse*` is what is said in all those that have no lines of their own.

The ways between the places are computed from the map: `node tools/map/paths.mjs`. It knows Gif and Rennes only until now.

## Face to face

`scenes.json` holds the conversations with the characters, and the stories that go from one to another. To write one, this file is enough: neither the page (`client/talk.js`) nor the server (`crates/server/src/scenes.rs`) knows a name.

```json
{
  "stories": [
    { "title": "Les chips", "steps": [
      { "if": "chips-wanted", "say": "Demander des chips à la barmaid" },
      { "if": "chips-bought", "say": "Apporter les chips à Paul" },
      { "if": "chips-eaten", "say": "Paul n’a plus faim", "done": true }
    ] }
  ],
  "people": {
    "Paul": {
      "starts": [
        { "if": "chips-eaten", "at": "full" },
        { "if": "chips-bought", "at": "eats" },
        { "if": "chips-wanted", "at": "waits" },
        { "at": "hello" }
      ],
      "steps": {
        "hello": { "say": ["J’ai faim."], "answers": [
          { "say": "Je te trouve des chips.", "to": "asks" },
          { "say": "Moi aussi.", "to": ["laughs", "sighs"] }
        ] },
        "asks": { "say": ["Au paprika, s’il te plaît."], "keep": "chips-wanted", "note": "Paul attend des chips" },
        "laughs": { "say": ["On est deux. Tu y vas ?"], "as": "laugh", "then": "asks" },
        "sighs": { "say": ["…"] },
        "waits": { "say": ["Alors, ces chips ?"] },
        "eats": { "say": ["Merci."], "keep": "chips-eaten" },
        "full": { "say": ["J’ai soif."] }
      }
    },
    "La barmaid": {
      "starts": [{ "at": "asks" }],
      "steps": {
        "asks": { "say": ["Je te sers quoi ?"], "answers": [
          { "say": "Des chips, pour Paul.", "if": "chips-wanted", "unless": "chips-bought", "to": "sells" },
          { "say": "Rien, merci.", "to": "bye" }
        ] },
        "sells": { "say": ["Il ne reste que nature."], "keep": "chips-bought" },
        "bye": { "say": ["À plus."] }
      }
    }
  }
}
```

| Key | What it holds |
|---|---|
| `people` | by the name of the character, as in `characters.json` |
| `starts` | where the conversation begins: the first line whose conditions are met. The last one has none, for whoever comes for the first time. Put the end of a story before its beginning |
| `steps` | `say`: the lines, one after the other. `as`: how they stand meanwhile (`talk2`, `talk3`, `laugh`…, the names of `ACTS` in `shared/campus.js`). Then either `answers`, or `then`, the step that follows at once, or nothing: it is over |
| `answers` | what one can say, and the step it leads `to`. Several steps: one of them by chance, as a throw of the dice. Three are shown at most, the first ones whose conditions are met, and one at least has none |
| `keep` | a fact, or several, that is remembered once this was said. It is a word of your own: no player reads it |
| `if`, `unless` | of a start or an answer: the facts one must have, and must not have. Any character may ask for what another one made one remember |
| `note` | a line shown at the end of the step: what one got, or what is left to do |
| `stories` | those of **Missions**, in this order. The last step whose fact is known is shown, `done` ends it. A story that has not begun is not shown: one finds it by talking |

To keep in mind:

- An answer must change something: what they say next, what one learns, or what somebody else will say. If all the answers lead to the same words, it is a line, not a question.
- One idea per conversation, and its end belongs to it: nobody goes on with an unrelated story.
- A line has 190 characters at most, an answer 60 and a note 90, so that all of it fits on the smallest phone. Much shorter is better.
- Facts are kept by the browser, and told to the server at each arrival. They change words only. Something that earns more than that must be known by the server.
- The server reads the file when it starts and stops at the first mistake: a step that nobody comes to, a fact that nothing makes one remember, a story without an end, two steps that follow each other for ever.

## What is still elsewhere

| | Where |
|---|---|
| The map, its light, what is seen, the ways of the people | `maps/`, `client/assets/light/`, `client/assets/sight*.bin.gz` |
| The jobs of the people, their bodies and their first names | `crates/server/src/people.rs` |
| The looks: which wall gets which material, window or skirting; signs and murals | `client/render/interior.js`, `trim.js`, `fronts.js`, `world.js`, `textures.js`, `boards.js` |
| Its own furniture | `client/objects/` |
| Quests, exams, student lists, where the mini-games are | `shared/quests.js`, `shared/lists.js`, `crates/server/data/exams.json`, `client/games/relais/index.js` |
| Lecture theatres that hold exams, known by their names | `amphiAction` in `shared/places.js`, `in_amphi` in `crates/sim/src/campus.rs` |
| The other texts of the home page | `client/lobby.js`, `client/index.html` |
| The two halves of the large plan | `EDGE` and `WING` in `client/plan.js` |
| Tools and checks | `tools/map/paths.mjs`, `tools/scene/`, `tools/check/`, `test/` |

`test/reuse.test.mjs` counts what is left of them in each file of the engine, and the number may only go down. Something new that only this place has, and no key for it above? Add a key to `place.js`, in each place that has one, a line in the table, and read it in `shared/places.js` or `crates/sim/src/site.rs`.

Next steps, one pull request each: the quests, the games and their texts; the looks and the furniture; the tools and the checks; then an example place, and a command that makes an empty one.

One limit to know: the server only knows the named places of the first one (`PLACES` in `crates/sim/src/campus.rs`): nothing asked it for the others until now. The page gets all these files as one (`joined` in `crates/server/src/files.rs`), so one more place is not one more download.
