---
title: The last dark lines beside the lawns, and two slits in a path
status: done
priority: P3
domain: graphics
gpu: no
assignee: tainmar
merged: 2027-01-01 15:45
files: client/render/trim.js, maps/src/, test/trim.test.mjs
after: slab-outline
---

## What the player will see

Serves the look of the grounds, which every visitor crosses on the way to the residences and the sports grounds.

The asphalt road, the sand court and the basket court sit in their ground like the running track does, and the paths have no open slit.

## Done when

- From `-5480 2300`, yaw 135, the edge of the asphalt road is no darker than the lawn in the shade beside it.
- The sand court has no brown outline, and the basket court no dark one against the green.
- No grass or dark side shows between two slabs of a path at `-5439 762` and `-2603 5465`.
- No more triangles than today in the worst outdoor view.

## Proof

Ten outdoor views, medium quality, before and after, same camera (`img/more-edges.webp` shows the road, the slit and the wedge).

- **Road**: the black line between the asphalt and the lawn in the shade is gone. Across the edge at `-5480 2300`, yaw 135, the darkest dip in brightness went from 33 to 42, with the lawn at 44 to 54 beside it.
- **Sand and courts**: the lawn climbs to the sand (`-4060 -3920`), the green to the basket and tennis courts, which stood 0.6 over it.
- **Slits**: where two slabs at one height leave 6 units or less of lawn between them, one goes on to the other: `-5439 762`, `-2603 5465`, and a hair at `-7420 -2810`.
- **Triangles**: fewer in each of the ten views, the worst from 164 159 to 163 717, same draws. The thin strip of earth along a raised path is now made of pieces of 24 units instead of 13.
- **Rennes**, same code: the grass climbs to its roads and car parks too, where the black line was thicker. It has up to 1 100 triangles more per view there, its heaviest measured view going from 188 504 to 188 722.
- Found on the way: a dead leaf fallen on the next slab was placed at the height of the first one.
- Tests: four in `test/trim.test.mjs` (the grass all around the sand and the roads too, the two slits, the green of the courts, no bank higher than 13 on either campus).

Judged by `qa`: approved, 4 for graphics, fluidity and stability; its remarks on two hidden banks as high as a wall at Rennes are repaired.

Not checked: a real phone.

## Where it stands

`SLABS` in `trim.js` lists the surfaces the lawn climbs to, `mend()` closes the slits; the map did not change. Some strips of earth along the paths are still straight: a wider one would stand over a low lawn like a brown wall.
