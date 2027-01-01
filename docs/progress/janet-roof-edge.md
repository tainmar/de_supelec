---
title: A strip of wall that is not drawn behind the edge of the roof of Janet
status: done
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-01 17:40
files: maps/src/janet.map, maps/campus.*, client/assets/light/, client/assets/sight.bin.gz, test/campus.test.mjs
---

## What the player will see

Nothing any more: today, from far away and aslant, one sees through a strip of wall above the roof of the Janet theatre.

## Done when

- The wall of the north front is drawn down to the roof, at x from -1489 to -60, y = 3988, z from 369 to 395. It is solid already.
- A test sends rays there from the car park, and failed before.
- The map, the ways, what is seen from where and the light are computed again: to be done together with another change of the map.

## Where it stands

- The strip over the second door of Janet was there, from x = -941 to -831 and z = 369 to 395, with the texture that is not drawn (`NULL`). It has that of the wall around it.
- The points further down in the same front were a slit of three units, and of eight under that door: z = 205 to 213, from x = -1480 to -941. Three thin blocks close it.
- `test/campus.test.mjs`, « no hole outdoors », sends 60,000 rays to each of the two from the car park. It failed before each repair.

## Proof

- « No hole outdoors », in `test/campus.test.mjs`, sends 60,000 rays to each of the two from the car park. It failed with the map of before.
- Map, ways, what is seen from where and light computed again with the two entrances: see `computed-light-stains.md`.
- Reviewed twice by the QA agent, by touch at 844x390 and 915x412. Refused first, for sky at both ends of the main road and bare glass on two walls in low quality; approved once both were repaired. Every walk, both gates and a cut of the network held, about 330 tries to get stuck failed, and low quality matches medium on the fronts.
