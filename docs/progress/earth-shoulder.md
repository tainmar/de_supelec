---
title: Along a slab high over the lawn, a grassy shoulder rather than a ribbon of earth
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: client/render/trim.js, test/trim.test.mjs
---

## What the player will see

Where a slab of concrete stands well over the lawn, grass that meets its edge, not a straight brown ribbon down its side.

## Done when

- From `-307 -2760 262`, looking at the slab with yaw 90 and pitch 30, no brown strip down the side of the slab.
- Along the path to the halls of residence, the edge of the earth still wanders a little, and the saw teeth of [residences-path-edge](residences-path-edge.md) do not come back.
- Where the lawn is more than 3 under the concrete, the outer edge of the earth still lies on the lawn (`top()` in `creep` falls back to 0.9 over the concrete when `ground.over` finds nothing within 3): a test for it.
- The triangles of the worst outdoor view do not grow: the earth along raised paths already costs about 4.7 k.

## Where it stands

Found by the QA of #146. In `creep`, the face from the edge of the slab down to the lawn is drawn in soil; along raised paths, the wander is capped at 3, so the edge reads as ruled. Maybe a grass colour for the face that goes down, or no face at all where the kerb of the slab already shows.
