---
title: Somebody on a chair outdoors has the shadow of somebody who sits
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: client/render/evening.js, client/render/players.js, test/shade.test.mjs
---

## What the player will see

On the chairs and the benches outdoors, the shadow on the ground is that of somebody who sits, not of somebody who stands.

## Done when

- In the sun, on the chairs of the terraces and on the benches, the shadow has the height and the legs of the pose, from the front and from the side.
- In a lecture theatre and under a table nothing changes, and no budget of a phone moves.

## Where it stands

Those who sit on the grass already have a shadow that follows nine of their joints (`poseShadow`, pull request 275, to be merged first). Chairs kept the other one because indoors nobody sees it. What is left is to choose which chairs are in the sun, and to lay the shadow on the ground under the seat rather than on it.
