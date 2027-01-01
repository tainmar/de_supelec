---
title: Small faults of the poly
status: in-progress
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
files: maps/src/poly.map, maps/campus.dsm, client/assets/light/, client/doors.js, shared/doors.js, crates/sim/src/doors.rs, test/poly.test.mjs
---

## What the player will see

No stain on the floor of the coopé, nothing to stand on in the air, and doors that shut from both sides alike.

## Done when

- No dark stain on the floor of the coopé near (-5757, 3258), nor straight-edged steps of light on the ceilings.
- Beside the stage, one stands on the loudspeakers or on the flight case, not above them. The invisible block that fills the pocket goes up to 150, and the loudspeakers to 124: from there one can jump to (-5235, 3981, 150) and stand in the air. Lowering the block to 124 should do, to be played; the pocket must stay filled.
- « Fermer la porte » is offered from 55 units on both sides of the eleven doors. Today, one side is missing for five of them.
- A test for the last two, which failed before.

## Where it stands

Not started. Found by the QA of `la-poly`. The light needs the graphics card; the rest does not, and can be done alone.
