---
title: Ranges and pots of the kitchen shine like steel again
status: ready
priority: P3
domain: graphics
gpu: yes
assignee: none
files: places/gif/place.js, tools/scene/shines.mjs, client/assets/light/shine.webp, client/render/fine-print.js
---

## What the player will see

In the kitchen of the restaurant, ranges and pots are steel with a highlight, no longer a flat violet grey.

## Done when

- The ranges and the tray stand near (50, -257, 50) and (391, -440, 45) reflect a panorama of their own room.
- Still 144 panoramas for the school, and the views that `reflections-pushed-out` made better do not change.

## Where it stands

Not started. To take once the new steps of the south entrance (#221) are on `main`: they take the panoramas again. Was part of `north-front-panes`. Since `reflections-pushed-out`, the nearest panorama of the kitchen is 337 units away, instead of 149.

A place can be asked for by hand: `reflections` of an area, in `places/gif/place.js`. The panoramas alone are taken again in a few seconds: `node tools/scene/probes.mjs`. Nobody walks in the kitchen: one sees it from the counter, which is the view to compare.
