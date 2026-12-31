---
title: Chairs and cars far away cost less
status: in-progress
priority: P2
domain: performance
gpu: no
assignee: JustinPar
files: client/render/world.js, client/render/props.js, client/objects/, tools/check/scenarios.mjs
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
- `afar` in the card of an object says from how far a phone draws it with fewer triangles: 38 metres for cars, 8 for library shelves, the tables of the RU (seen through the stairs from the cafeteria) and the high tables, 13 for the tables of the clubs and the desks of the students, 8 for the trolleys of balls. Both versions are in the same buffers, and the page draws one part of them or the other (`near` and `beyond` in `client/objects/index.js`): no draw call more, and what stands beside is kept once. A first way kept a second copy of the whole batch: 124 MB of geometry with the desks, for a limit of 115.
- Rounded edges of less than 3 centimetres have half the points on a phone in high quality, the only one there that rounds them: a fifth fewer triangles for all the furniture.

After, with the open hall of residence I: none of 10,560 views is over, 293,543 triangles at worst, 298 draws. The crowd is not the same each time: `heaviest` found 298,249 on another occasion, by the library. At (-2000, 3100) looking towards 270: about 230,000 instead of 332,070. `heaviest` in `npm run check` looks at eight of the worst views each time, `everywhere` in `npm run check:heavy` at all of them.

The first QA (31 December 2026) refused it for the plants of the RU: they lost their leaves from afar, because what stood beside a table of the RU was simplified with it. Only what has `afar` in its card is now, and a test looks at every other object beside such a table. A scenario played alone (`--only scenarios:heaviest`) now fails when it goes over a limit.

Known: 6.5 MB more geometry in medium quality, 110.2 MB of the 115 allowed. The test of the holes in a shelf aims at the rows of books, not at the gaps between them.
