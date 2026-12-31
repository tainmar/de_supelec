---
title: Along a slab high over the lawn, a grassy shoulder rather than a ribbon of earth
status: done
priority: P3
domain: graphics
gpu: no
assignee: tainmar
merged: 2027-01-01 00:15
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

Done: the earth stops at the edge of a raised slab, and a narrow face of grass (`turf`, 2 wide instead of 4) goes down from there to the lawn. The earth that stays on top wanders between 0.3 and 3 instead of nearly always 3. On the campus the lawn is never more than 2.5 under the concrete; `top()` looks for it as far as 60 down.

Tried and left out: no face at all, which leaves the side of the slab nearly black in the shade, drawn with a pen from afar (first QA, refused); tufts of grass along the foot, which hardly show and add 13 000 triangles to the first view.

## Proof

- [Before](img/earth-shoulder-before.webp) and [after](img/earth-shoulder-after.webp): from `-307 -2760 262`, from the lawn of the forecourt at `-307 -3050 235`, and at the bend `-7100 -2500 96` near the halls of residence.
- The same number of triangles as before: 195 848 then 195 846 from the first place, 191 933 both times from the second. The darkest point across the edge of the forecourt seen from its lawn: 63 before, 64 after.
- `test/trim.test.mjs`, « along a slab, earth neither goes down its side nor stands over a lawn well below it »: on the campus, and on the same campus with its lawns 1.5 lower. It fails with the old `creep` (earth 1.10 down the side at `1496 -2131`) and with the old `top()` alone (earth 4.17 over the lawn at `-2747 -1553`).
- `npm run check`: 54 steps, all well. QA (second judgement, 31 December 2026): approved, graphics 4, fluidity 4 (counts only), stability 5. In 36 views before and after, the same draws and 3 triangles more at most. Seen from above and close by, the face of grass has no grain: left for later, with the dark outline of the sports slab, in [slab-outline](slab-outline.md).
