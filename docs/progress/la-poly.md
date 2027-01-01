---
title: « La poly », the party hall, with the coopé, the stu and the radio
status: done
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2026-12-31 09:10
files: maps/, client/objects/poly.js, client/objects/index.js, client/objects/colors.js, client/render/world.js, client/render/walls.js, client/render/occlusion.js, client/render/interior.js, client/render/materials.js, client/render/textures.js, client/render/trim.js, client/render/details.js, client/render/props.js, client/radar.js, shared/maps.js, shared/places.js, crates/sim/src/campus.rs, shared/doors.js, crates/sim/src/doors.rs, tools/map/compile.mjs, tools/map/light.mjs, tools/map/paths.mjs, tools/map/settle.mjs, tools/map/sight.mjs, client/assets/light/, client/assets/sight.bin.gz, test/props.test.mjs
---

Asked by a former student, who drew it from memory, corrected the plans three times and approved the fourth version. He gave photos of the time, which are not in the repository. The building already stood on the map as a closed white box, between the school and the halls of residence A and B.

**The goal it serves:** a campus true to the real school, with places one remembers and where people meet.

## What the player will see

The white box opens. Under its overhanging corner, glass doors lead to an entrance hall: on the left the coopé, a bar that never closes; on the right the toilets; in front, on each side of a glazed cabin, the way to the big room, under its wooden ceiling, its round truss and its mirror ball. Two stairs climb to a mezzanine that looks down on the room, and to five rooms behind it: two stores of equipment, the radio, the stu, and the store of tables and chairs.

## Done when

- One goes everywhere from the path, up one stair and down the other, without a trap or a hole, seen from inside and from the lawns.
- Two people pass each other in every way, on the stairs and along the mezzanine.
- It is as dense as on the photos, and nothing is quite at a right angle. The big room keeps its free floor.
- The middle of the coopé stays free, for a table with three people on each side: a mini-game comes there later.
- In a match it is the closed box it was: those maps do not change by a byte.
- The light of the campus is computed again, and no other place changes.
- The budgets of a phone hold.
- A collaborator recognises it.

## Where it stands

Built: the volumes, the materials, the furniture, the names shown on arrival. They are in a zone of their own, `maps/src/poly.map`, that only the campus loads; the closed box is a group of `maps/src/residence-2.map`, which the campus leaves out. `test/poly.test.mjs` walks through it.

The light is computed, with the reflections of the new rooms: eight more panoramas, 152 in all. The bright lines in the corners are gone.

A collaborator walked through it on his phone on 31 December 2026 and liked it. He saw two faults, both repaired: the portholes slid from one leaf to the next, and lit exit signs hung over every shut door of the campus, 101 of them, and over none that opens. There are three now, where one really gets out: the two entrances of the school and the outer door of the coopé. A test goes under each and finds the open air.

The ways of the people had been drawn again everywhere: 210 of the 703 that were there had moved a little, for nothing. In the north stairs the guide of the newcomers then turned short on the landing, and whoever followed straight towards them stayed behind the railing, 7 times out of 9. `tools/map/paths.mjs` now keeps a way that still holds: 43 changed, all of them past the poly, and the newcomer gets to the pitch 8 times out of 8.

The QA refused it once, on 31 December 2026, for two things, both repaired:

- Between the stage, the loudspeakers and a flight case, one dropped into a pocket and could only jump out. An invisible block fills it, and a test looks for such pockets every 10 cm of both floors.
- On the doorstep, seen from behind as one plays, 350,000 triangles for a limit of 300,000 (300,000 on `dev`), most of them the furniture of the halls of residence behind their panes. From outside, it is now drawn from 23 metres rather than from 45: 217,000. The scenario `poly` stands there, then goes in to the bar, and counts for the budgets.

What is left for later is in `poly-leftovers`.

**Not certain, and kept as they are** until other former students have walked through it (a collaborator, 31 December 2026):

- A. The low seats around low tables, in the coopé.
- B. The double door to the outside, in its left wall.
- C. The cupboard under the left stairs: a door that stays shut.
- D. Upstairs, the video projector on the left and the sound on the right.

The people of the campus do not sit there: nobody sits anywhere yet but in the lecture theatres.

**Chosen here**, where neither the plan nor a photo answers:

- The roof is 352 high instead of 300: at 300, one bumped into the beams on the mezzanine.
- The doors, the stairs and the way along the mezzanine are wider than on the plan, so that two people pass. The columns and the wall behind them moved a little for that.
- The doors of the radio and of the sound storage are 1.3 m nearer to the stu than on the plan, and the two columns that stood right in front of them are a metre aside: one walked into them on the way out.
- One leaf of the white panel is pushed open: one goes from the coopé to the big room there too, or by the door beside it.
- The cabin is shut, and holds a table, chairs and cases.
- The toilets are one room for all: eight cubicles, four urinals, four basins, white tiles.
- A stage of six blocks at the tip of the big room, and three barriers before it.
- What stands in the stores, on the shelves of the bar and on the walls. The drinks are invented, no brand is shown, and the stores have no plate.

## Proof

`npm run check -- --gpu --against origin/dev` on 31 December 2026: 47 steps of 47. Worst of the views: 244 draws, 267,000 triangles, 238.5 MB of textures, 101.3 MB of geometry, 9.5 MB to download.

The QA approved it at its second reading, on the same day:

- Thirty walks off the stage with the stick, five starts and six directions: free again every time. A search of the whole building with its doors open finds no other pocket.
- Around the entrance, 728 views from behind the player: 251,302 triangles and 264 draws at worst, 93 views over the limit before. On the way to the halls of residence, 600 views: 267,930 and 261.
- Eight walks past the halls of residence: what appears or vanishes behind their panes changes 0.24 % of the picture at most.

Online since 31 December 2026, 09:13: walked from the forecourt to the poly in 45 s on the real address, without an error.
