---
title: The glass doors of the corridors have a frame and a handle
status: done
priority: P2
domain: graphics
gpu: no
assignee: JustinPar
merged: 2027-01-02 07:51
files: client/render/details.js, client/render/world.js, client/render/materials.js, test/leaves.test.mjs
---

## What the player will see

The glass doors that stand open in the corridors look like doors: a frame of aluminium and a bar to pull. They were bare sheets of glass, like ghosts against the wall. And the handrail of the gallery of the gym is painted like its bars, no longer black and scratched.

## Done when

- The 28 doors of the seven passages have a frame, and a bar on each side that one can reach, in the three qualities.
- A door hangs from the side of its passage, and one pulls it by the other end.
- What one can walk through does not change, nor do the matches, but for the handrail.
- The budgets of a phone hold, and a test counts the doors.

## Where it stands

Found on 1 January 2027 by going round all the places of the school where people walk.

- `frameLeaves` in `client/render/details.js` finds the doors by their size among the glass of the map, and draws around them. They are in the same mesh as the handles of the other doors: nothing more to send to the card.
- The two sides of a passage are found by the ends that are the nearest to each other: that is where the doors hang from.
- The colour of the frames is a guess: no photo shows these doors.
- Seen on the same round, and left for the next time that the map is compiled: `panels-and-foam`.

![Left, before; right, after: the blue hall, then the gallery of the gym](img/glass-leaves.webp)

## Proof

- `test/leaves.test.mjs` counts the doors, their frames and their bars.
- Looked at from both sides in the three qualities.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
