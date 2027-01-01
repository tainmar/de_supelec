---
title: Small faults of the poly
status: done
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-01 17:40
files: maps/src/poly.map, maps/campus.*, client/assets/light/, shared/doors.js, crates/sim/src/doors.rs, test/poly.test.mjs, crates/sim/tests/
---

## What the player will see

No stain on the floor of the coopé, nothing to stand on in the air, and doors that shut from both sides alike.

## Done when

- No dark stain on the floor of the coopé near (-5757, 3258), nor straight-edged steps of light on the ceilings.
- Beside the stage, one stands on the loudspeakers or on the flight case, not above them. The invisible block that fills the pocket goes up to 150, and the loudspeakers to 124: from there one can jump to (-5235, 3981, 150) and stand in the air. Lowering the block to 124 should do, to be played; the pocket must stay filled.
- « Fermer la porte » is offered from 55 units on both sides of the eleven doors. Today, one side is missing for five of them.
- A test for the last two, which failed before.

## Where it stands

- **Floor of the coopé:** the stain was one sample of light, measured under the foot of the table. See `computed-light-stains.md`.
- **Ceiling:** the steps along the cuts are fainter; one can still be guessed close to the first lamp, where three faces meet aslant.
- **Beside the stage:** the invisible block goes up to 124, like the loudspeakers.
- **Doors:** an open door folds its leaves on one side only, out of reach from the other. One now reaches them through the doorway, up to 110 units. This holds for every door of the school.

## Proof

- `test/poly.test.mjs`: each door is offered from both sides, open or shut (20 sides were missing before); beside the stage, nobody ends up above 131.
- Browser and server agree: the parity test looks at doors 9,600 times, 2,080 of them meet one.
- Reviewed twice by the QA agent, by touch at 844x390 and 915x412. Refused first, for sky at both ends of the main road and bare glass on two walls in low quality; approved once both were repaired. Every walk, both gates and a cut of the network held, about 330 tries to get stuck failed, and low quality matches medium on the fronts.
