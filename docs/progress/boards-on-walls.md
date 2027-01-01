---
title: At Rennes, the notice boards hang on walls
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: maps/src/rennes.map, maps/rennes.dsm, test/props.test.mjs
---

## What the player will see

In the hall of Rennes, no notice board floats in the air, or over an open door, or in front of the glass of the gym.

## Done when

- `the boards, the flyers and the extinguishers hang on a wall`, in `test/props.test.mjs`, also looks at `rennes`, and passes. Today it finds five of them.
- None of them is lost: each goes to the nearest free wall of the same room.

## Where it stands

Not started. Waits for `rennes-entrance` (#237), which changes the same map. Found by the test written for Gif and Metz, then looked at in the game:

| What | Where | What is wrong |
|---|---|---|
| board `150x44` | -29528 972 185 | across a passage, from a pillar: nothing behind |
| board `150x44` | -29700 684 185 | its left end over an open door |
| board `110x44` | -29928 972 185 | over the top of the stairs: nothing behind |
| board `172x44` | -29940 -1586 185 | in front of the window over the gym |
| trophies | -30120 -1586 185 | the same window: a shelf would need a wall, or feet |

`node tools/map/compile.mjs rennes` takes a minute. No light to compute again: no wall moves.
