---
title: The last dark lines beside the lawns, and two slits in a path
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: tainmar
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

## Where it stands

Found by the QA of `slab-outline` on 1 January 2027; all older than that task. `bank()` in `trim.js` makes the lawn climb to an edge: `SPORTS` lists the surfaces it follows. The slits are perhaps in the map itself. The strip of earth along some paths is still straight and even, at `-5480 2300` too.
