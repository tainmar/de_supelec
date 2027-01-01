---
title: Nothing is missing for a moment when one steps aside
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
files: client/render/occlusion.js, test/memory.test.mjs
---

## What the player will see

A shelf or a table that comes out from behind a corner is whole at once, when one walks past it or steps aside as when one turns.

## Done when

- In medium and low quality, walking past and stepping aside in the main hall, the cafeteria and the library, no picture misses more than 400 points out of 82,290 that a picture without `Occlusion` has.
- Just after a turn, the nine heaviest views stay under the limits (`heaviest` and `days` in `npm run check`).
- A test in `test/memory.test.mjs` fails without the change.

## Where it stands

Found by the QA of `far-furniture` on 31 December 2026, on `dev` as well. A hidden object is asked about every third picture, and the answer comes one or two pictures later: what a corner uncovers is missing for that long. An answer given while the edge of the picture cut the object is no longer believed once one has turned (`cut`, `STILL`), but nothing looks at how far the eye has moved since.

- Main hall, sidestepping to the right while looking to 0: the shelves behind the coffee counter, one to five pictures, nearly each time.
- Cafeteria, from (700, -500, 238) looking to 270, the same way.
- Library, from (-900, 2750, 239) looking to 180, to the left: a piece of the leftmost shelves, 70 to 180 points.
- Main hall, from (80, -464, 238), walking while turning: a table and the feet of a board, two to four pictures.
