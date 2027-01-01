---
title: No soot on the pale walls, no burnt stairwell, no bright dots
status: done
priority: P2
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-01 17:40
files: tools/scene/, test/cover.test.mjs, test/walls.test.mjs, tools/check/scenarios.mjs, client/assets/light/, client/render/fine-print.js, maps/src/gymnase.map, maps/campus.*
---

## What the player will see

Pale walls that stay clean, a stairwell to the weight room where the steps can be told apart, and a gym beam without bright dots.

## Done when

- At `1400 1400 237`, no dark smear on the pale walls that no object explains.
- The stairwell to the weight room shows its steps and its walls: no large area at full white.
- No isolated bright dot on the beams of the gym.
- No shadow of a door under the signs of the four lecture theatres (two dark upright lines, clearest at Blondel: `950 -1210 237`): the false casings that cast it are gone since.
- The same ten views as before, compared side by side, have lost nothing.

## Where it stands

Three causes, each repaired where the light is computed:

- **Measured in the dark.** Blender sees a wall behind a poster, a socket, a plinth or a cupboard, and finds it black; compression and the space between two samples bring that black out around the object. `tools/scene/cover.mjs` tells which samples lie behind something that is against the wall: nothing is measured there, they take after the rest of the wall.
- **One sample alone.** A sample is one point: under the foot of a table it is black in the middle of a light floor. `specks`, in `finish.py`, gives it what is around when it has nothing in common with any of its eight neighbours.
- **At the edge of a face**, a sample was measured where the wall is seen, up to half a step from its pixel: two faces that agree showed a seam where the light changes fast. When the wall goes on with another face, `walls.mjs` lets it be measured at its own place, on that other face.

The dots on the beams of the gym were none of these: six slopes of the roof stopped short of the wall, and the sun came in through the slit. Repaired in the map.

`node tools/scene/bake.mjs <folder> --finish` does the last step alone, in one minute, from what Blender has already computed.

## Proof

![Before, and after](img/map-repairs.webp)

- The scenario `stripes` now reads the light on both sides of each cut at the very same place, as the screen shows it: 1,164 walls cut into narrow faces; from one to the next, their tint changes by 1.9 % and their light by 12.8 %; at 344,564 places of the cuts, the light has a step of 2.4, 5.2 and 13.8 % (half, three quarters and nine tenths of them).
- It also counts the samples that have nothing in common with those around: 490 in the whole school. Both limits fail with the light of before.
- Reviewed twice by the QA agent, by touch at 844x390 and 915x412. Refused first, for sky at both ends of the main road and bare glass on two walls in low quality; approved once both were repaired. Every walk, both gates and a cut of the network held, about 330 tries to get stuck failed, and low quality matches medium on the fronts.
- To be confirmed on a real phone, with the next benchmark.
