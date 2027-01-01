---
title: Small faults of the light
status: in-progress
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
files: tools/scene/, client/assets/light/, client/render/trim.js
---

## What the player will see

No more bright patch without a reason on a floor, nor a cornice that glows in a dark hall.

## Done when

- The cornice of the north hall is as dark as its wall.
- No patch left at (-1600, -800, 239) and (-450, 500, 239), nor spots of sun on the wooden slopes of the gym.
- The ten views show nothing worse elsewhere.
- Asset: `client/assets/light/*.webp`, same dimensions, no more than 1.6 MB in all. Meanwhile, the present light stays.

## Where it stands

Not started. Do it with the next computation of the light rather than alone.

Added by the QA of `light-joins`:

- Some plain ceilings have soft grey-green clouds, which the stronger compression used to hide: under the gallery of the gym (422, 3125, 16), east gallery (1046, 2520, 237), under the stairs (-120, 3315, 16). Clean the noise after `join`, in `tools/scene/finish.py`.
- Faint lines still radiate from the columns under the canopy of the south entrance (-83, -1949, 237), where everybody arrives.
- Dark halos around sockets and switches, for example at (-612, 3202, 237).
- Not the light: in the office at (-728, 289, 237) the wall changes texture along a vertical line, `fifties_wall03` beside `flat_wall`. It is repaired in the map.
