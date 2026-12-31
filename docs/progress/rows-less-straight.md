---
title: Rows of chairs that people have used
status: done
priority: P2
domain: graphics
gpu: no
assignee: OrqueStoique21
merged: 2026-12-31 19:51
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

Found: `settle` draws the disorder of each table without its neighbours, so two of them often came out at nearly the same angle. Measured on the compiled map, against the nearest table of the same kind: 60 tables of the lecture theatres out of 147 within 0.3 degrees of it, and two tables of the restaurant at 0.01 degrees, with the same look and the same draw of chairs. And they hardly turned: 0.9 degrees at most in the lecture theatres, most of them under 0.5, where `docs/ART.md` asks 2 or 3.

First attempt, refused by the QA: drawing again those alike their neighbour. Counted right, but nobody could see it.

Now:
- A table of a row (`lecture`, `canteen`) turns by 1.5 to 3 degrees (`least` in `LOOSE`, `tools/map/settle.mjs`).
- `spread`, called by the compiler after `settle`, draws again, up to 48 times, a table within 0.35 degrees of a neighbour already placed within 120, and never keeps a draw that goes into one of them. Failing that, it only turns it where the sources put it.
- The restaurant had 5 pairs of tables going into each other, by up to 3.2: none left.

## Proof

- Compiled map: 0 tables of the lecture theatres out of 147 within 0.3 degrees of their nearest neighbour (60 before). In the restaurant, one pair remains parallel, at `-177 -740` and `-67 -740`: put end to end, two turned tables would go into each other. Their chairs differ, which the criterion allows.
- `test/settle.test.mjs`: « in a row of tables, no two neighbours line up again » fails on the map of `dev`; « the tables drawn again stay within their rule, out of the walls and out of each other » fails on the first attempt (1.98 into each other). Both pass now.
- Only the entities differ between the maps of `dev` and the new ones, in `campus` and `de_supelec`: 167 tables of kind `lecture` or `canteen`. Planes, brushes and faces are the same. The light was not computed again: from where it was baked on `dev`, a table moves by 4.5 at most, and a corner by about 7.8, under one luxel of 16; its old shadow stays under it.
- `npm run check`: 49 steps, all well (636 s). The bots still cross these rooms.
- The first row of a lecture theatre, from above: [before](img/rows-amphi-before.webp), [after](img/rows-amphi-after.webp). The restaurant: [before](img/rows-ru-before.webp), [after](img/rows-ru-after.webp). It shows from near, and where tables stand side by side; from the back of a room, little.
- QA (#152), second review: approved, graphics 4, stability 4, `npm run check` 49/49 again (631 s). It shows from near: the front rows, along a row of tables, the TD rooms; from the back of a room or the entrance of the restaurant, hardly. The collision boxes of the tables stay straight, as before: a top passes over its box by about 3, which nobody sees.
- What is fixed to the floor: these tables stand on feet, on a flat floor. Nothing in `amphis.map` or `ru.map` is marked `still`.
