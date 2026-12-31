---
title: The names of the large plan stand on their place, not on a neighbour
status: done
priority: P3
domain: interface
gpu: no
assignee: JustinPar
files: client/radar.js, client/plan.js, client/style.css, test/plan.test.mjs
merged: 2026-12-31 22:32
---

## What the player will see

On the large plan, each name written over the rooms it names: « Sous-sol » over the corridor, not over the gym.

## Done when

- A name stands on a part of the floor where `placeAt` gives that very name, on every storey of the large plan.
- `test/plan.test.mjs` checks it for every place, at 844x390 and 915x412.

## Where it stands

Seen by the QA of `place-names` on 31 December 2026: `client/radar.js` writes each name at the middle of its rectangle. When rectangles overlap, the first that holds a point wins, and the middle of a later one may lie in an earlier one: the second « Sous-sol » (x from -1521 to 671, y from 640 to 2336) is written over the gym.

Done with `plan-far-marks`, in the same files. `spotOf` in `client/plan.js` looks for a wide part of the place that is really read there (`placeAt`), as near its middle as it can: « Sous-sol » goes from the gym to the corridor, « Cafétéria » off the pizza stand, « Terrain de sport » off the tennis court, and the rooms of the poly inside their walls, which do not stand along the axes.

A name that finds its spot taken moves by one or two lines, still over its own place, and an earlier one makes way for it when it has another place to go. The entrances choose first: one finds one's way from them.

## Proof

- `test/plan.test.mjs`: each name of the campus stands where `placeAt` gives that name, on every storey, at 844x390 and 915x412.
- The quality control read the names on 28 views, at 844x390, 667x375 and 1440x900, zoomed, dragged to the four corners and in a match: none over another, cut by the frame or outside its place. 4 out of 5 for legibility and for the picture.
- [Before and after](img/plan-names.webp).

Left as it is: after a zoom, a name at the top left can go partly under the row of buttons. In a match, « La fosse » is written east of the school, where that map has no floor; it was so before.
