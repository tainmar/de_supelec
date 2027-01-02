# What the campus looks like

The aim: a former student who opens the link recognises the school, on a phone, late on a fine afternoon. True first, then natural, then beautiful. `docs/GRAPHICS.md` says how it is drawn; this page says what it must look like, and is what the QA compares pictures with.

## Who is right

1. A former student who remembers.
2. A photo or a video of around 2010. The lipdub of 2010 shows the halls, the corridors, the club rooms and the gym.
3. The plans of `docs/plans/`, for what is next to what.
4. Nobody: then ask, or stay plain. **A nicer material is not a reason.** Swapping one that was chosen to look like the building needs a source, written in the pull request.

The photos and videos stay out of the repository, and nothing is copied from them.

## Materials of the real building

Colours are sRGB, before the light. They are where to start from; the reference in the code is `client/render/campus.js` and `materials.js`.

| Where | What it is | Colour |
|---|---|---|
| Floors of the halls, corridors, cafeteria | long narrow strips of pale stone, 10 to 25 cm wide, laid end to end, with brown veins along the length. **Tones that vary a lot** from one strip to the next, joints that hardly show, satin and not a mirror | `#ccbea6` to `#d8c4a4`, veins `#9c886e` |
| Panels of the clubs corridor, hall | flat laminate, vivid **orange-red**, thin dark upright joints, pale skirting under them | `#b6421e` |
| Other panels | the same in ochre and olive | `#ce7624`, `#968a42` |
| Painted walls | plain off-white to cream, nearly smooth, a few marks low down. **The same on both sides of a corridor.** A few whole walls in ochre orange, near the lifts and stairs | `#e6e0d0` |
| Blue walls | matt blue with a pale rail at hip height | `#3e426e`, rail `#807861` |
| Doors | brown veneer with a brown frame that shows; double doors with two small panes | `#865236` |
| Ceilings | pale metal slats with dark gaps; white metal tiles in the corridors; white mineral tiles in the south hall | `#e5e0d3` |
| Lamps | white tubes along the slats, round lamps in the halls; warm, not yellow | |
| Raw concrete | **only** the sculpture and the wall around it in the great hall, and the fronts | `#beb7ab` |
| Gym, the Cratère | brown wood on the walls and slopes, ochre gallery fronts, pale rails, green floor with the lines of five sports (from a photo) | wood `#865236`, floor green |
| Path and forecourt | **red concrete**, one surface, cracked, worn paler where people walk. No slabs, no pale strips | `#84544d` |
| Fronts | pale precast concrete in large panels, streaked by the rain under the edges; bands of dark windows with bronze frames | `#cecbc2` |
| Halls of residence | off-white render, dark panels between the windows | `#dedacc`, to be confirmed: `docs/progress/former-students.md` |
| Grounds | lawn of several greens, drier in patches; grey asphalt in the car park | |

The gym and the lecture theatres looked red in the lipdub because of coloured lights that day.

## Light

- **Late afternoon, end of spring.** A low sun, warm but not orange, from the south-west; blue shade. White paint in the sun reads as white.
- Computed ahead by Blender on exactly what the game draws: soft shadows where things meet, the sun through the panes, the red ground that colours the canopy. Every object touches the ground by a shadow.
- Indoors, the lamps give the light and the floor gives it back in soft stains. **A room must not turn yellow**: a sheet of paper on a table looks white.
- The eye adapts: brighter when one enters, darker when one comes out. Outdoors in the shade it opens more than in a room with the same light (`letIn` in `client/render/evening.js`): under a sunny sky, a porch must look like day. Nothing is pitch black, nothing burnt out but the lamps.
- A match keeps the plain light of its map: an enemy must stay visible.

## Natural

Real places have no grid. Without this, the best materials still look like a plan.

- **Nothing is perfectly aligned.** A chair is turned by up to 25 degrees and pulled out by up to 30 cm, some are pushed against the table; a table by 2 or 3 degrees and a few centimetres; a poster by 1 or 2 degrees; a car by 2 degrees in its place. What is screwed to a wall stays straight.
- **Groups, not grids.** Two tables pushed together with six chairs, one left alone in a corner, three students around one screen.
- **Two neighbours are never the same**: another colour, another wear, another height of pile. Objects come in a few draws only (`DRAWS` in `client/objects/index.js`): two of the same must not stand side by side.
- **Clutter has a reason.** Trays where people ate, coats on the backs of chairs, bags against walls, cables near sockets, old staples around the notices. Ask who left it there. No reason, no object.
- **Wear goes where hands and feet go**: paler path in the middle of a corridor, dark marks around handles and along the foot of walls, dead grass on the short cut across a lawn.
- **Outside, nothing is planted in rows** unless the school did it: trees lean, vary in size, and grow in clumps.
- **Everybody sees the same disorder.** It is drawn from the position of the object, with a fixed seed: never `Math.random()`.
- **It never gets in the way.** Collisions of a match do not move by a unit. On the campus, 90 units stay free for people to pass, and the bots of `npm run check` still go everywhere.

## Proportions

- 1 unit is an inch. Eyes at 64 above the floor, doors 88 high, up to 118 at the entrances, tables 29, seats 17, floors 220 apart. The building is wider than the real one, on purpose: furniture keeps its true size and does not follow.
- Edges have a thickness: copings, sills, frames set back in the wall. No bare corner, but no rounding that costs triangles nobody sees.

## People and animations

- Adults, students and staff of around 2010: jeans, polo shirts, hoodies. No brand, no real person.
- Weight before speed: a body leans when it starts and when it turns, and its feet do not slide. People close by are never in step.
- Hands and heads live when somebody talks. Something always moves in a view: a passer-by, leaves, a door that closes.
- What the player does answers within a tenth of a second, on screen and in sound.

## Interface

- Little text, in French, with the humour of the campus. « Tu », everywhere on the campus.
- Dark translucent panels, text `#ecebe6`, amber `#f0b93a` for the one thing to do next. Text over the picture has a shadow or a panel: walls are pale.
- For thumbs: 44 points at least, in the lower corners, never over the middle, clear of the notch. One action button that changes with the place.
- It must work at 844x390 and 915x412, held sideways.

## Do and do not

| Do | Do not |
|---|---|
| The red path, cracked and worn | Slabs with white bars because they catch the light well |
| Both walls of a corridor in the same paint | Two textures of the same plaster with two tints |
| Stone strips of many tones, satin | Large even tiles that shine like a bathroom |
| A soft stain of light under a lamp | A floor like a mirror |
| Six chairs around a table, none at the same angle | Forty chairs on a grid |
| Rain streaks under a coping | Dirt spread evenly to look realistic |
| One strong colour, the panels, against pale walls | A yellow filter over everything |
| A plain wall where nobody knows | A made-up room, plate or name |

## The eleven views

Taken by `npm run check` at each change one can see, in medium quality on an emulated phone. `at` is where the feet are; `tools/check/views.json` is the reference.

| View | What | `at` | yaw, pitch |
|---|---|---|---|
| `parvis` | the forecourt and the south entrance | 49, -2500, 201 | 90, -4 |
| `pizzeria` | the pizza stand and the sculpture, from the south entrance | 49, -1420, 237 | 80, 0 |
| `cafeteria` | the cafeteria, looking at its tables | 780, -420, 237 | 195, 4 |
| `hall` | the main hall and its sculpture, from the north | 1100, 3900, 237 | -95, 5 |
| `assos` | the corridor of the clubs, its lists on both walls | -1060, -215, 237 | 88, 0 |
| `bde` | the office of the BDE | -1215, 300, 237 | 155, 6 |
| `janet` | the Janet lecture theatre, from the top | -1123, 4180, 237 | 90, 12 |
| `cratere` | the gym, on the court | 300, 1400, 16 | 110, 0 |
| `entree-nord` | the north entrance and its stairs | 1180, 5200, 98 | -90, -6 |
| `residences` | residence B, from the path | -5350, 560, 62 | 12, -4 |
| `terrains` | trees, tennis and basketball courts, far away | -2500, -2480, 201 | 180, 4 |

To compare materials with the version online, these places show the most:

| Place | `at` | yaw, pitch | Place | `at` | yaw, pitch |
|---|---|---|---|---|---|
| forecourt | 49, -2500, 201 | 90, -8 | end of the east corridor | 1070, 2900, 237 | 90, 0 |
| path to the school | 96, -3300, 201 | 90, -12 | north hall | -880, 3728, 237 | 0, 0 |
| east side | 1200, -2750, 201 | 120, -12 | library | -1123, 2400, 237 | 90, 0 |
| clubs | -1060, -215, 237 | 88, 0 | lower floor | -600, 600, 18 | 90, 0 |
| clubs, from the blue hall | -1060, 700, 237 | -92, 0 | north entrance | 976, 5300, 111 | -90, -8 |
| blue corridor | -501, 843, 237 | -1, 0 | halls of residence | -3900, 560, 62 | 180, -8 |
| blue corridor, from the east | 900, 850, 237 | 180, 0 | cafeteria | 480, -1232, 237 | 150, 0 |
| east corridor | 1088, 1300, 237 | 90, 0 | | | |

## What a phone can stand

`tools/check/budgets.json` holds the limits, and `npm run check` fails above them. In medium quality, for the worst of the eleven views and of the tour of the campus:

| | Limit | Goal |
|---|---|---|
| Draw calls in a picture | 320 | 300 |
| Triangles in a picture | 300,000 | 300,000 |
| Textures in memory | 260 MB | 128 MB |
| Geometry in memory | 115 MB | 80 MB |
| Shader programs | 54 | 40 |
| Download to walk on the campus | 10.5 MB, 206 files | 6 MB, 100 files |

What costs most now is the work for each pixel, not the number of objects: prefer something computed ahead to an effect. Fluidity is only proven by a real phone: 60 images a second is the aim, 30 the floor, slowest 1 % included.

**These numbers are an alarm, not a method.** They come from the way the game is drawn today. They are there so that nobody makes it heavier without noticing. What has to hold is what they stand for: fluid on a real phone, no crash, a short loading, and a school that one recognises.

So a better way to draw may go over them, or make them pointless:

1. Show it first on one place, beside the game: the same pictures before and after, and `/?bench=medium` on a real phone, at least as fluid as the version online.
2. Say in the pull request which limits no longer make sense, and what should be watched instead. They change in that same pull request.
3. A collaborator agrees. Another engine, or a dependency that the page downloads, is asked before the work and not after.
