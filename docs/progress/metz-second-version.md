---
title: Metz, the second version: people, computed light, lake and library
status: blocked
priority: P2
domain: graphics
gpu: yes
assignee: JustinPar
files: places/metz/, maps/src/metz.map, maps/metz.dsm, maps/metz.light, maps/metz.paths.json, tools/map/paths.mjs, crates/server/src/people.rs, client/assets/light/
---

The first version of Metz is online so that former students can correct it (`metz-campus`). Blocked until they have: the light is computed once the walls and the furniture no longer move.

## What the player will see

- Students and teachers who live there, as in Rennes, with lines that hold for any campus. Memories of Metz are for somebody who studied there to tell.
- The light of Blender instead of that of the compiler.
- A lake that is not empty: the other bank nearer, with its trees, as on the photos.
- No leaves that seem to lie on the roof: from the arrival, only the very top of a tree of the patio shows above the right wing.
- A shiny floor in the library, a canopy that stands out from the sky, the windows of the gym as on the photos.

## Done when

- what the former students said is done, or answered
- the people walk their ways for a whole day without going through a wall (the test of Rennes, for Metz too)
- the bots of `npm run check` walk around Metz
- every view stays within the budgets, people included: the road already draws 250 000 triangles without anybody, and the limit is 300 000
- the light is computed by `tools/scene/bake.mjs` and fits under the size of the download

## Where it stands

Not started. Expected from the graphics card: `walls`, `sun`, `air` and `shine` in WebP for `MAP=metz`, of the sizes of those of Rennes. Until then the light of `npm run map` stands in for it.

To mend when the map is compiled again: in the library, a pillar stands in the middle of a row of shelves (-65256, 836, 185).
