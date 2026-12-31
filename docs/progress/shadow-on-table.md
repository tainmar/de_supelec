---
title: One's shadow falls on the table, not in the air
status: done
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
files: client/render/evening.js, client/render/players.js, client/people.js, client/main.js, test/shade.test.mjs
merged: 2026-12-31 22:46
---

## What the player will see

A shadow under the feet when one stands on a table or a step, instead of a patch that floats.

## Done when

- Right on a table of the cafeteria, on the steps of the south entrance and on a slope, in the three qualities.
- No more than one draw call for each body.

## Where it stands

The shadow is one mesh of 85 points, a disc at the feet and a strip that leads away from the sun. Each point is laid on what is under it (`lay` in `client/render/evening.js`), so the shadow folds on each step, lies along a slope, and stops at the edge of a table or in front of a wall. Still one draw call for each body.

- One's own shadow is laid again every 2 units, that of the others every 3, within 420 units (11 m) of the eye and two at most for each picture. Further away it lies flat under them, as before.
- Between two layings on steps, the mesh stays where it is and only the picture on it moves along: nothing trembles.
- What was found under a place is kept for 15 seconds: a staircase that everybody takes is looked at once.
- The first version sent to the middle of the map the shadow of whoever was more than 11 m away, and of every player of football. Seen on the pictures of the quality control, repaired, and held by a test.

Left as it is, all of it small: the light edge of each step stays lit across the shadow; in low quality, the shadow of a leg ends in a square at the heel; whoever runs down the steps leaves their shadow a little behind when they are in the air.

## Proof

- `test/shade.test.mjs`: nine tests, on made-up floors and on the real map: a floor, a table, stairs both ways, a slope, a wall, a jump, and whoever nobody lays a shadow for.
- [Before and after](img/shadow-steps.webp), on the steps of the south entrance.
- The quality control gave 4 out of 5 to the picture and to its steadiness, in the three qualities: up, down and along the steps, jumping, and with students on them. It came back after the repair: 9,391 checks on the people in sight at the south entrance, 7,896 of them beyond 11 m, all with their shadow under their feet, and football as before.
- Cost for one shadow on the steps, measured on a computer: 0.3 ms the first time, 0.03 ms after that. Not measured on a phone.
