---
title: What turns its back to the player is not drawn
status: done
priority: P1
domain: performance
gpu: no
assignee: JustinPar
merged: 2026-12-31 08:39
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

## Proof

The QA refused it once, for the draw too many in front of Janet, then approved it on 31 December 2026:

- The eleven views in medium and in high quality: never more draws than `dev`, 0 to 10 fewer, and 3.6 to 14.4 % fewer triangles in medium.
- 200 places with the people hidden: 188 pictures are the same, the worst differs by 8 pixels. No hole through 19 doors, sprinting or turning round, nor along five walks (1,973 pictures).
- About 1 MB less memory than `dev` for the page.
- It found that the sphere could be that of the list before, for a step: repaired, with a test that failed. With it, 1,016 pictures of walks never draw more than `dev`.

Marks: smoothness 4 (on counts, no speed was judged), stability 4, the others unchanged. Making the list more often costs a phone a little: `/?bench` on the iPhone will tell.
