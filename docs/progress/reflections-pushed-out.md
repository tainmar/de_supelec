---
title: A new room no longer takes the reflections of another
status: done
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
files: client/render/probes.js, client/render/surface.js, client/render/world.js, client/render/fine-print.js, client/assets/light/shine.webp, tools/scene/shines.mjs, tools/scene/probes.mjs, tools/scene/print.mjs, test/probes.test.mjs
merged: 2026-12-31 05:22
---

## What the player will see

The green floor under the stairs of the gym shines again, and no floor goes matt the day a room is added at the other end of the campus.

## Done when

- The floor around (120, 3240, 16) reflects as it did before the lab.
- What each room gets does not depend on the size of the others: those a player crosses come before the largest ones.
- A test names the places that must keep their reflections: the ways to the gym, to the cafeteria and to the BDE.
- The memory of textures and the download do not grow by more than 2 MB and 50 kB.

## Where it stands

Found by the QA of `power-lab`. `client/render/probes.js` kept 110 panoramas for the rooms, the largest first: the lab and its corridors pushed out about a dozen.

- There are as many panoramas as before, 144. Where they are taken is now chosen ahead, by `tools/scene/shines.mjs`: each one goes where it shows best the most places that people walk through (`maps/campus.paths.json`), then the floors. The size of a room only counts for its floor.
- The page reads the choice in `client/render/fine-print.js`, written by `npm run light` with the picture. The maps of the matches still choose by size, in the browser.
- 16 panoramas outdoors instead of 8: beside the doors of both entrances, the panes reflect the sky and the lawn, and no longer a room. The left wing of the north front lost its sky, see `north-front-panes`.
- Metal keeps the brightness of what it reflects and a quarter of its colour (`brushed` in `client/render/surface.js`). With panoramas taken closer, the oven of the pizzeria had turned burgundy and the counters of the self-service brown.

| On the ways and floors of the school | before | now |
|---|---|---|
| places of the ways where nothing is reflected, upper floor | 26 of 975 | 5 |
| the same, lower floor | 25 of 435 | 6 |
| floor of the lab without its reflection | 20 % | 0 % |

What one sees in some places is different, not only added: in the north hall a pink patch is gone, which came from a panorama taken 11 metres away in another part of the hall. The first metres of the corridor of the clubs shine less: they now have a panorama of their own, and the lamps at the other end are flat in it.

![Left, before; right, after: under the stairs of the gym, in the lab, at the south entrance](img/reflections-by-place.webp)

## Proof

- `npm run check -- --gpu --against origin/dev`: 43 steps, all well, by the author and by the QA. At worst 257 draws, 291,000 triangles, 236.2 MB of textures, 41 programs; the download grows by 3.9 kB. No budget was raised.
- The QA (31 December 2026) compared 119 pairs of pictures without knowing which was which: the new one was better 59 times, the old one 10 times, the others could not be told apart. Of 19 close views of metal, 17 were better. Grades: graphics 4, fluidity 4, stability 5; the rest does not change.
- `test/probes.test.mjs` fails with the old choice, at the stairs of the gym first.
- The matches are the same to the pixel in the three qualities. Low quality on the campus gets the new reflections too.
- To be confirmed on a real phone: the frame rate. The work for each pixel goes down a little.
