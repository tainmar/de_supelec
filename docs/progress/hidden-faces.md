---
title: What turns its back to the player is not drawn
status: in-progress
priority: P1
domain: performance
gpu: no
assignee: JustinPar
files: client/render/walls.js, client/render/world.js, test/sight.test.mjs
---

## What the player will see

Nothing: the same picture, for less work. On the forecourt and in the lobbies the phone has room for more people, and for « la poly ».

## Done when

- The eleven views are the same as on `dev`, to the noise of the picture, in medium and in high quality.
- Fewer triangles in each of them, and no more draws.
- A test looks at every triangle left out, from many places of the campus, and finds that it turns its back.

## Where it stands

The graphics card already throws away a triangle that turns its back, but after having placed its corners. In the walls and trims in sight, that was 40 to 48 % of them.

`client/render/walls.js` now groups triangles that are turned the same way as well, by the signs of their normal, and leaves out a group when the camera is behind all of it. The list is made again every four metres (`MOVE`), so a group must be more than five metres behind to be left out. For the mirror of the weight room, for shadows and for reflections, everything is there as before; panes, seen from both sides, are never left out.

The list is longer to make: 5.8 ms instead of 2.6 on a processor slowed down six times, once every four metres.

`npm run check -- --gpu --against origin/dev` on 31 December 2026: 8 to 12 % fewer triangles on average in the eleven views (parvis 173,910 to 154,116, residences 207,628 to 188,477, terrains 164,150 to 140,343), 0 to 10 draws fewer in ten of them, one more in front of Janet. The pictures are the same but for the people who walk there: 0.000 to 0.142 % of the pixels differ by more than 12. 44 steps of 45 pass; `slow-arrival` met two people where it wants four, as it does on `dev` now and then (`slow-arrival-crowd`).

The one more came from the sphere that three.js compares with the picture: around fewer triangles, it can stick out of that around all of them. It is now taken around all that is in sight, as before, so nothing is drawn that `dev` leaves out; the test compares the two. The room of each group is in one array of numbers rather than in 72,000 objects, which weighed 10 MB on a phone.
