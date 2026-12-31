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

Not started. Found by the QA of `la-poly`. From there one sees the chairs of the classrooms through their windows, and parked cars drawn whole from afar, 4,872 triangles each. For the halls of residence, `HOMES` in `client/render/world.js` already draws the furniture from outside only at 23 metres: the same may do for the classrooms.
