---
title: The library windows and the ways to the residences draw too much for a phone
status: in-progress
priority: P2
domain: performance
gpu: no
assignee: JustinPar
files: client/render/world.js, client/render/walls.js, tools/map/sight.mjs, tools/check/scenarios.mjs
---

**The goal it serves:** a campus that stays fluid on a phone wherever one walks, not only on the eleven fixed views.

## What the player will see

The same places, without the picture that slows down when one looks through the windows of the library or walks from the school to the halls of residence.

## Done when

- From every spot of `maps/campus.paths.json` between the school and the residences, and before each window of the library, turning all round, a phone in medium quality stays under 320 draws and 300,000 triangles.
- The worst of these spots are part of the check, so that they stay under.
- Nothing disappears that one can see: pictures before and after, at the size of a phone.

## Where it stands

Measured on 31 December 2026 while judging `natural-sitting`, before `hidden-faces` was merged: up to 390,000 triangles and 348 draws from the windows of the library and on the ways to the residences, on `dev` too. Between 730,000 and 1.4 million for a few seconds while the campus loads. To be measured again first: `hidden-faces` takes 5 to 15 % away.
