---
title: Nothing is missing for a moment when one steps aside
status: blocked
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

Measured again on 1 January 2027, on `dev`, in medium quality on an emulated phone: each picture was drawn a second time with nothing hidden, and the two compared, with answers that come two pictures late as on a phone. 200 walks of 48 pictures from places all over the campus, aside or ahead, walking or sprinting.

- **14 pictures of 9,600** miss more than 400 points of 82,290: four places, one to three pictures in a row each, so 50 ms at most. The worst misses 3,633 points, for three pictures, going through a door of the coopé in a sprint.
- What is missing is right behind a corner that the camera passes at arm's length, or comes with a camera that a wall pushes forward by 90 units in two pictures (main hall).
- **Tried, and taken out**: testing each hidden object with a wider box, on the side one walks to, by what a corner 150 units away uncovers in five pictures. 13 pictures instead of 14, for 1.3 % more triangles on average and 12 % more in the cafeteria. The corners that matter are nearer than that, and nothing says where they are.

Blocked: asking the graphics card about hidden objects at every picture would do it, and would cost a phone more than these 50 ms are worth. To take up again if somebody sees it on a phone.
