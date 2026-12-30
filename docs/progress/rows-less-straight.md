---
title: Rows of chairs that people have used
status: ready
priority: P2
domain: graphics
gpu: no
assignee: none
files: maps/src/, tools/map/settle.mjs
---

## What the player will see

In the restaurant and the lecture theatres, chairs pushed back, tables a little askew: a room people have just left.

## Done when

- In the restaurant, no two neighbouring tables have both the same angle and the same chairs.
- Of the 147 tables of the lecture theatres, fewer than 20 have the angle of their neighbour (60 today).
- What is fixed to the floor in the real rooms stays straight.
- Bots still cross these rooms, and no light has to be computed again: only objects move.

## Where it stands

Seen by the QA of the new version. The other rooms are done: see `natural-placement.md`.
