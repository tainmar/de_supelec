---
title: The gap one hangs in, at the edge of the halls of residence
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: maps/src/, maps/residences.dsm, maps/campus.dsm, tools/check/known.json
---

## What the player will see

Nobody hangs crouched between a block and the invisible wall any more, at x ≈ -3246, y from -1000 to 2000.

## Done when

- The gap is closed with a `clip` brush, without moving anything one sees.
- Its line leaves `tools/check/known.json`, and the bots find nothing there.
- The maps were compiled again, ways and tests included.

## Where it stands

Not started. Found by the bots on 29 December 2026. Compiling the maps changes files that others change too: look at the open pull requests first.
