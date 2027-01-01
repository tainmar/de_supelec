---
title: The trees of the long forecourt, in the shape they had
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: client/render/trees.js, maps/src/nord.map
after: north-entrance
---

## What the player will see

Along the long red forecourt of the north, dense evergreens in the shape of an egg, close to the ground, as on the photos, and not small trees on a trunk.

## Done when

- A kind of tree of its own in `env_tree`, drawn in at most as many triangles as the pine.
- Those of `nord.map` along the forecourt have it, none like the next one in height and in width.
- The views of the north in `npm run check` stay within the budgets. Trees have no part in the light computed ahead: nothing to compute again, which is to be checked.

## Where it stands

Seen on a photo taken from the ground while doing `north-entrance`. That photo is not free and is not in the repository.
