---
title: « La poly », the party hall, with the coopé, the stu and the radio
status: in-progress
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
files: maps/, client/objects/poly.js, client/objects/index.js, client/objects/colors.js, client/render/world.js, client/render/walls.js, client/render/occlusion.js, client/render/interior.js, client/render/materials.js, client/render/textures.js, client/render/trim.js, client/render/details.js, client/render/props.js, client/radar.js, shared/maps.js, shared/places.js, crates/sim/src/campus.rs, shared/doors.js, crates/sim/src/doors.rs, tools/map/compile.mjs, tools/map/light.mjs, tools/map/paths.mjs, tools/map/settle.mjs, tools/map/sight.mjs, client/assets/light/, client/assets/sight.bin.gz
---

Asked by Justin, a former student, who drew it from memory, corrected the plans three times and approved the fourth version. He gave photos of the time, which are not in the repository. The building already stood on the map as a closed white box, between the school and the halls of residence A and B.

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
- Justin recognises it.

## Where it stands

Built: the volumes, the materials, the furniture, the names shown on arrival. They are in a zone of their own, `maps/src/poly.map`, that only the campus loads; the closed box is a group of `maps/src/residence-2.map`, which the campus leaves out. `test/poly.test.mjs` walks through it.

**Still to do**

- **The light is not computed.** Justin looks at pictures and approves the room first. Until then the campus falls back on the light of the compiler, everywhere, and one test says so on purpose: « the light of the campus was computed for the faces that the map has now ». Then `npm run light`, on the machine with the graphics card.
- With the light of the compiler, thin bright lines show in some corners: the live shadow of the sun leaks through walls of 12 units. The computed light says where the sun does not come, and they should go. To be looked at.
- The panels of the white fronts are drawn with the computed light only.
- Measure the budget of the phone again once the light is computed. With another computed light standing in for it, the worst of 840 views in and around the building are 262 draws out of 320, and 293,023 triangles out of 300,000, under the overhanging corner with the eyes on the school: as many as before there. With the light of the compiler there are some 21,000 triangles more outside, which is over: do not merge before the light is computed.
- The people of the campus do not sit there: nobody sits anywhere yet but in the lecture theatres.

**To be confirmed by Justin**, built as on the plan:

- A. The low seats around low tables, in the coopé.
- B. The double door to the outside, in its left wall.
- C. The cupboard under the left stairs: a door that stays shut.
- D. Upstairs, the video projector on the left and the sound on the right.

**Chosen here**, where neither the plan nor a photo answers:

- The roof is 352 high instead of 300: at 300, one bumped into the beams on the mezzanine.
- The doors, the stairs and the way along the mezzanine are wider than on the plan, so that two people pass. The columns and the wall behind them moved a little for that.
- The doors of the radio and of the sound storage are 1.3 m nearer to the stu than on the plan, and the two columns that stood right in front of them are a metre aside: one walked into them on the way out.
- One leaf of the white panel is pushed open: one goes from the coopé to the big room there too, or by the door beside it.
- The cabin is shut, and holds a table, chairs and cases.
- The toilets are one room for all: eight cubicles, four urinals, four basins, white tiles.
- A stage of six blocks at the tip of the big room, and three barriers before it.
- What stands in the stores, on the shelves of the bar and on the walls. The drinks are invented, no brand is shown, and the stores have no plate.
