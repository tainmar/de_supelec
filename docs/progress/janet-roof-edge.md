---
title: A strip of wall that is not drawn behind the edge of the roof of Janet
status: in-progress
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
files: maps/src/, maps/campus.dsm, client/assets/light/, client/assets/sight.bin.gz, test/campus.test.mjs
---

## What the player will see

Nothing any more: today, from far away and aslant, one sees through a strip of wall above the roof of the Janet theatre.

## Done when

- The wall of the north front is drawn down to the roof, at x from -1489 to -60, y = 3988, z from 369 to 395. It is solid already.
- A test sends rays there from the car park, and failed before.
- The map, the ways, what is seen from where and the light are computed again: to be done together with another change of the map.

## Where it stands

- The strip over the second door of Janet was there, from x = -941 to -831 and z = 369 to 395, with the texture that is not drawn (`NULL`). It has that of the wall around it.
- The points further down in the same front were a slit of three units, and of eight under that door: z = 205 to 213. Two thin blocks close it.
- `test/campus.test.mjs`, « no hole outdoors », sends 60,000 rays to each of the two from the car park. It failed before each repair.

Left: the light and what is seen from where are computed again with the two entrances, in the same pull request.
