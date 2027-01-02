---
title: The dark windows of the fronts reflect the sky and the trees, never a room
status: done
priority: P2
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-02 07:51
files: client/render/evening.js, client/render/surface.js, client/render/world.js, tools/check/scenarios.mjs
---

## What the player will see

Beside the south doors, the small dark windows no longer show the lamps of a room, stretched like crumpled plastic: they show the evening sky. In front of the north entrance, the windows of the wing on the left catch the sky again.

## Done when

- From (700, 5400, 160) towards (1000, 4300, 400), in medium quality, the left wing is at least as bright as before.
- No dark window of a front takes its reflection from a panorama, and a test says so.
- The three qualities are better or the same, and it costs a phone nothing more.

## Where it stands

Found by the QA of `reflections-pushed-out` on the north front, then on 1 January 2027 beside the south doors, by playing the first minutes of a visitor.

- The windows that are painted on the fronts (`glazing` in `client/render/trim.js`) took their reflection from the nearest panoramas. Of the 4,781 of the campus, 2,962 took most of it from a room, 1,271 from a place that a wall hides from them, 548 from a place they see.
- They no longer use any panorama. They reflect the sky of the evening in the direction where one looks, and under it the lawn and the trees: `mirrored()` in `client/render/evening.js`, which the dark glass of the larger windows already did.
- Only the small panes of the school and of the residences are concerned. Rennes and Metz have none, and the maps of the matches do not change.
- The kitchen of the restaurant, which was also asked for here, has its own task: `kitchen-reflections`.

![Left, before; right, after: beside the south doors, then in front of the north entrance](img/north-front-panes.webp)

## Proof

- `npm run check -- --only scenarios:panes` paints all the panoramas white and looks at seven panes of three fronts: none changes. Before, the first one went from (67, 52, 39) to (125, 110, 98).
- Left wing of the north front, medium quality: 138 on average, 136 before.
- `npm run check -- --gpu`: 67 steps, all well. At most 313 draws, 250.9 MB of pictures, 52 programs: a phone draws nothing more.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
