---
title: Chairs and cars far away cost less
status: done
priority: P2
domain: performance
gpu: no
assignee: JustinPar
files: client/render/occlusion.js, client/render/world.js, client/render/lamps.js, client/render/trees.js, client/objects/, tools/check/scenarios.mjs
merged: 2026-12-31 20:14
---

## What the player will see

The same picture, and a smoother walk on the west lawn.

## Done when

- At (-2000, 3100), looking towards 270, fewer than 300,000 triangles in medium quality, seen from behind as one plays. There are 327,716.
- A sweep of the outside, 1,304 views in medium, stays under the limits of `tools/check/budgets.json`.
- Nothing appears or vanishes in a way one notices while walking.

## Where it stands

Measured over the whole campus, with the students of the day in it: 8,456 views in medium quality, on every way that people take and on the lawns, in eight directions, seen from behind. 27 were over the limits of a phone, all in triangles: 21 by the library, the others in the main hall and the cafeteria. 363,802 at worst.

- Library shelves were the heaviest: each of the books drawn whole, even the sides that its neighbours hide. These are left out.
- A box that is only turned (`bend`) was cut into small squares as if it were bent. It is not any more, in any quality. Same picture.
- `afar` in the card of an object says from how far a phone draws it with fewer triangles: 38 metres for cars, 6 for library shelves, 8 for the tables of the RU (seen through the stairs from the cafeteria) and the high tables, 13 for the tables of the clubs and the desks of the students, 8 for the trolleys of balls. Both versions are in the same buffers, and the page draws one part of them or the other (`near` and `beyond` in `client/objects/index.js`): no draw call more for that, and what stands beside is kept once. A first way kept a second copy of the whole batch: 124 MB of geometry with the desks, for a limit of 115.
- Rounded edges of less than 3 centimetres have half the points on a phone in high quality, the only one there that rounds them: a fifth fewer triangles for all the furniture.

- The shelves of the library are drawn in groups a fifth narrower (`part` in the card): only the nearest ones are whole. That is a few more draw calls in the south of the library.
- Just after a turn, the page draws what the walls hide too, until the graphics card has been asked. Each object waited for its turn, up to twelve pictures. The six heaviest that nobody has asked about yet are now asked about in each picture (`FRESH` in `client/render/occlusion.js`): 251,000 triangles instead of 297,000 on the way into the main hall.
- The handles of the doors, one or two draw calls for each leaf, are not drawn from further than 40 metres: twenty fewer in the library, whose windows look onto the doors of the poly.
- What nobody sees of the lamps is left out: the side against the ceiling, the inside of the domes. On a phone, what is round has fewer sides. Those of the whole school are drawn at once: 21,000 triangles in the main hall, 10,000 now.
- A hundred metres away, the limbs of a tree are straight: 376 triangles for the wood of a pine instead of 736.
- A shape turned around an axis had triangles without a surface where it closes: a tenth of a table of the RU.

`heaviest` in `npm run check` looks at nine of the worst views, `days` at the same ones on four different days, three times each, and `everywhere` in `npm run check:heavy` at 10,560 views.

The first QA (31 December 2026) refused it for the plants of the RU: they lost their leaves from afar, because what stood beside a table of the RU was simplified with it. Only what has `afar` in its card is now, and a test looks at every other object beside such a table. A scenario played alone (`--only scenarios:heaviest`) now fails when it goes over a limit.

The second QA (31 December 2026) refused it for the people: with a crowd at another place, 15 of 144 pictures were still over just after a turn, 316,757 triangles at worst. Hence the shelves in smaller groups, the lamps and the trees, and `days`, which finds 330,430 triangles without them.

The third (31 December 2026) approved it, and found four things that are repaired: with groups half as wide, up to 338 draw calls just after a turn in the south of the library, for a limit of 320 (that view is now one of those of `heaviest`); domes whose sides could be counted; a dotted white line along thin rounded edges on a phone in high quality, lit at both ends as corners are; and « no draw call more », which was not true of the shelves. The whole check then found 302,165 triangles in the main hall with one crowd: hence the heaviest asked about first.

The fourth (31 December 2026) refused that last change: after a fast turn, a machine of the weight room or the wood of a shelf was missing for three to five pictures. It had been asked about while the edge of the picture still cut it, and a wall hid that corner. Such an answer is not believed any more once one has turned by more than a degree (`cut` in `client/render/occlusion.js`). `dev` had the same fault, less often: ten places, twelve turns each, at 20, 8 and 3 degrees a picture, 53 pictures with something missing before, none now.

The fifth (31 December 2026) approved it. Turning, walking, sprinting and looking up and down in nine places, 8,424 pictures: something big is missing in 14, 120 on `dev`. Of 624 views just after a turn, none over the limits, 7 on `dev`. What is left comes from moving sideways, and is a task of its own: [after-a-sidestep](after-a-sidestep.md).

Known: 4.8 MB more geometry in medium quality, 108.5 MB of the 115 allowed. The test of the holes in a shelf aims at the rows of books, not at the gaps between them.

## Proof

| medium quality | before | now | limit |
|---|---|---|---|
| views of the campus over the limits | 27 of 8,456 | 0 of 10,560 | 0 |
| most triangles there | 363,802 | 260,411 | 300,000 |
| most triangles in the nine worst views, twelve crowds, six times each, just after a turn | 378,201 | 271,415, none of 648 over | 300,000 |
| the library from its south end, three crowds, 546 pictures just after a turn | not measured | 289,119 triangles and 310 draw calls at worst | 300,000 and 320 |
| something in plain sight missing while turning, 360 turns in ten places | 53 pictures | 0 | 0 |
| the west lawn, from (-2000, 3100) towards 270 | 332,070 | 210,177 | 300,000 |

- `npm run check` with the graphics card, against `dev`: 52 steps of 52. No more than 0.7 % of a picture changes in the eleven views.
- Pictures before and after, in eight places, of the lamps, the trees and the shelves: the same, enlarged too.
