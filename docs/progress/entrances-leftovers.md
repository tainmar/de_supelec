---
title: What is left of the two entrances, the crossing and the feet on the stairs
status: ready
priority: P3
domain: graphics
gpu: yes
assignee: none
files: maps/src/nord.map, tools/map/paths.mjs, tools/check/, maps/campus.*, client/assets/light/
after: north-entrance
---

## What the player will see

At the foot of the third flight of the north, the red path stops at its kerb and the white stripes of the crossing are all on the tarmac. On the wide stairs of the south, students put their feet on the steps.

## Done when

- From (1400, 6620, 96), heading 220, no red beyond the white kerb; from (1181, 6170, 98), heading 60, no stripe on the grass.
- On the stairs of the south, nobody has their feet more than 8 units over the step under them, and a test measures it on each way of the people over stairs.
- From both barriers of the main road, in low and medium quality, no sky down to the ground, and a view of the check looks at it. Another one looks in low quality at a wall of the school that a slope cuts, from (-2150, -2000, 102), heading 20.
- The light is computed once, with whatever else waits for it: see `docs/GRAPHICS.md`.

## Where it stands

Found by the review of `north-entrance` and `south-entrance`, and left: the faces of the map change, so the whole light would have to be computed again.

- **The crossing.** The slab of red concrete goes on past the kerb and covers a corner of the road, with a dark slit at its edge.
- **The feet.** Up to 21 units too high, and a step is 7 high; on a staircase indoors, near (82, 3367, 102), up to 17. A way over the stairs is a straight line between two points: it begins to climb before the first step, or ends after the last one.
- **The ends of the main road.** Between the last trees and the hedge of the north side, a line of sky one or two pixels wide: from (-4130, 7060), heading 186, and a fainter one from (1956, 7084), heading 4.
- **Two tests see half of what they are about.** « At both ends of the main road » reads the leaves in the map, and the one on painted windows reads what the texture draws: if the page stopped using them, both would still pass. Hence the two views above.
