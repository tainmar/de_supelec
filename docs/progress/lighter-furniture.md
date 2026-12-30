---
title: The furniture takes a third less memory on phones
status: in-progress
priority: P1
domain: performance
gpu: no
assignee: JustinPar
files: client/render/world.js, client/render/surface.js, client/render/memory.js
after: new-version
---

## What the player will see

Nothing different, but fewer phones that run out of memory, and room for new places: the geometry was at 106 MB for a limit of 115.

## Done when

- The ten views and the played scenarios give the same pictures.
- The geometry of the campus loses at least 15 MB in medium quality.
- No new shader on phones.
- `npm run check -- --gpu` passes whole.

## Where it stands

Each corner of the furniture took 36 bytes, it takes 24. The two directions its relief is laid along are worked out from its normal by the graphics card instead of being stored, and its places in the textures are on 2 bytes each instead of 4. Positions still take 12 bytes: on 8, with a scale for each square of the map, another 8 MB would go.
