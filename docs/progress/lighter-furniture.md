---
title: The furniture takes a third less memory on phones
status: done
priority: P1
domain: performance
gpu: no
assignee: JustinPar
files: client/render/world.js, client/render/surface.js, client/render/memory.js
after: new-version
merged: 2026-12-30 12:20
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

The export for the light (`tools/scene/export.mjs`) reads the furniture too, and got the bits of the smaller numbers instead of the numbers: the QA found it before any light was computed on it. A test reads them in every way.

## Proof

- Geometry of the campus in medium quality: 104.4 to 83.9 MB, 36 programs before and after.
- Ten views: 0.0000 % changed. Of 555 close pictures in medium quality, 5 have a pixel off by more than 12 levels of 255.
- Export around the BDE: the places in the pictures are those of before to 0.04 unit, and the mean colours too.
- `test/memory.test.mjs` fails without the repair.
