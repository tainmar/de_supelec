---
title: Small faults of the light
status: ready
priority: P3
domain: graphics
gpu: yes
assignee: none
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
