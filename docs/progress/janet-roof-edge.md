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

Older than « La fosse », and seen while testing its front: one ray out of 60,000, from (864, 5088) to (-860, 3988, 395), past the end of the parapet.

The QA of the lab sent 3 million rays over the campus: seven holes in all, twelve before the lab. The others are points in the same front, around x = -1280, -1200 and -760, y = 4000, z = 210.
