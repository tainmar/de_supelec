---
title: Rows of chairs that people have used
status: in-progress
priority: P2
domain: graphics
gpu: no
assignee: OrqueStoique21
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

Serves: a campus that looks lived in. The player will see, in the restaurant and the lecture theatres, chairs pushed back and tables a little askew.


Seen by the QA of the new version. The other rooms are done: see `natural-placement.md`.

Found: `settle` draws the disorder of each table without its neighbours, so two of them often came out at nearly the same angle. Measured on the compiled map, against the nearest table of the same kind: 60 tables of the lecture theatres out of 147 within 0.3 degrees of it, and two tables of the restaurant at 0.01 degrees, with the same look and the same draw of chairs.

Now `spread` in `tools/map/settle.mjs`, called by the compiler after `settle`, draws again a table of a row (`lecture`, `canteen`) that is within 0.35 degrees of a neighbour already placed, within 120: the best of twelve draws, by the same rule. Nothing turns further than before: 0.9 degrees at most in the lecture theatres.

## Proof

- Compiled map: 0 tables of the lecture theatres out of 147 within 0.3 degrees of their neighbour (60 before), 0 pairs in the restaurant (2 before).
- `test/settle.test.mjs`, « in a row of tables, no two neighbours line up again »: fails on the map of `dev`, passes on the new one.
- Only the entities differ between the maps of `dev` and the new ones, in `campus` and `de_supelec`: 67 tables of kind `lecture` or `canteen`. Planes, brushes and faces are the same: the light stays as it is.
- `npm run check`: 49 steps, all well (690 s). The bots still cross these rooms.
- The lecture theatre: [before](img/rows-amphi-before.webp), [after](img/rows-amphi-after.webp). The restaurant: [before](img/rows-ru-before.webp), [after](img/rows-ru-after.webp). Less than a degree: one sees it in the tables put end to end, which no longer make one straight line.
- What is fixed to the floor stays as it was: the seats and benches of the lecture theatres are not of these kinds, and those marked `still` are left alone.
