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

Done with `far-furniture`, in the same pull request: see there. `hidden-faces` had already taken the ways to the residences under the limits; 21 of the 27 views still over were by the windows of the library.
