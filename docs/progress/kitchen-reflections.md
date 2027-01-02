---
title: Ranges and pots of the kitchen shine like steel again
status: done
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-02 07:52
files: places/gif/place.js, tools/scene/shines.mjs, client/assets/light/shine.webp, client/render/fine-print.js
---

## What the player will see

In the kitchen of the restaurant, ranges and pots are steel with a highlight, no longer a flat violet grey.

## Done when

- The ranges and the tray stand near (50, -257, 50) and (391, -440, 45) reflect a panorama of their own room.
- Still 144 panoramas for the school, and the views that `reflections-pushed-out` made better do not change.

## Where it stands

Done with the [rugby pitch](rugby-pitch.md): `reflections` asks for a panorama in the kitchen. Was part of `north-front-panes`. Since `reflections-pushed-out`, the nearest panorama of the kitchen is 337 units away, instead of 149.

A place can be asked for by hand: `reflections` of an area, in `places/gif/place.js`. The panoramas alone are taken again in a few seconds: `node tools/scene/probes.mjs`. Nobody walks in the kitchen: one sees it from the counter, which is the view to compare.

## Proof

- Looked at from the counter, before and after: the steel shows the kitchen.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
