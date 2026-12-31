---
title: The names of the large plan stand on their place, not on a neighbour
status: in-progress
priority: P3
domain: interface
gpu: no
assignee: JustinPar
files: client/radar.js, client/plan.js, client/style.css, test/plan.test.mjs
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
