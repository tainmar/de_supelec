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

Measured first, over the whole campus: 8,264 views in medium quality, on every way that people take and on the lawns, in eight directions, seen from behind. 25 were over the limits of a phone, all in triangles, all but one in the corridor of the library: 371,261 at worst.

- Library shelves were the heaviest: each of the books drawn whole, even the sides that its neighbours hide. These are left out.
- A box that is only turned (`bend`) was cut into small squares as if it were bent. It is not any more, in any quality. Same picture.
- `afar` in the card of an object says from how far a phone draws it with fewer triangles: 38 metres for cars, 8 for library shelves. Both versions share one mesh (`twin` in `client/render/world.js`): no draw call more.
- Rounded edges of less than 3 centimetres have half the points on a phone in high quality, the only one there that rounds them: a fifth fewer triangles for all the furniture.

After: none of the 8,264 views is over, 285,259 triangles at worst, 277 draws. At (-2000, 3100) looking towards 270: 225,000 instead of 332,070. `heaviest` in `npm run check` looks at six of the worst views each time, `everywhere` in `npm run check:heavy` at all of them.
