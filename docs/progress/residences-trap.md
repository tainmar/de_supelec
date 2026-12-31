---
title: The gap one hangs in, at the edge of the halls of residence
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 16:45
files: maps/src/match-residences.map, maps/residences.dsm, tools/check/known.json, tools/map/compile.mjs
---

## What the player will see

Nobody hangs crouched between a block and the invisible wall any more, at x ≈ -3246, y from -1000 to 2000.

## Done when

- The gap is closed with a `clip` brush, without moving anything one sees.
- Its line leaves `tools/check/known.json`, and the bots find nothing there.
- The maps were compiled again, ways and tests included.

## Where it stands

In the same pull request as `rez-1-hall`, which compiles the same map. One hung beside two of the parked cars, at y = 261 and 961: crouched, on the slanted flank of the car, held by the invisible wall 25 units further. An invisible block fills each gap up to the height of the bonnet: one stands there now, and gets down.

`node tools/map/compile.mjs residences --light=kept` now accepts that invisible walls change, since they stop no light: 7 seconds instead of 13 minutes.

## Proof

`node tools/check/explore.mjs residences --bots 24 --minutes 20`: 13,124 places, none without an obvious way back, with no exception left in `tools/check/known.json`.
