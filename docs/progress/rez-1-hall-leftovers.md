---
title: Small faults of the hall of residence I
status: done
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-01 17:40
files: maps/src/residence-1.map, maps/campus.*, maps/residences.*, client/render/materials.js, client/assets/light/
---

## What the player will see

Nothing strange when looking closely at the ceiling and the windows of the hall.

## Done when

- **Lamps past the edge.** Two lamps under the west gallery, at (-9618, -970) and (-9618, -1270), stick out by 5 units over the void, and their halo by 13. Seen from (-9480, -1270, 64), yaw 180, looking up by 42°. Moving them 15 units west is enough.
- **Windows of the first floor.** They are painted grey-blue, dull in full daylight, while those of the ground floor show the garden. Close up, a line crosses the glass.
- **Whitish stain** on the floor in the south-east, stronger than before: from (-9100, -1560, 64), yaw 320, looking down by 10°.
- **Faint straight seam** in the light of the ceiling under the west gallery, along x = -9672, where two slabs meet.

## Asset

The light of `campus` and `residences`, computed again: better done together with another change of the map.

## Where it stands

- **Lamps:** the whole row moved 15 units west, back under its gallery.
- **Windows of the first floor:** glass, like those of the ground floor. They show the sky and the garden, and let some sun in.
- **Whitish stain:** neither the light nor the wear, but the shine of the floor, that reflected by patches. It is duller now.
- **Seam along x = -9672:** gone, see the third cause in `computed-light-stains.md`.

## Proof

- Pictures from the four places, before and after: see `computed-light-stains.md`.
- Reviewed twice by the QA agent, by touch at 844x390 and 915x412. Refused first, for sky at both ends of the main road and bare glass on two walls in low quality; approved once both were repaired. Every walk, both gates and a cut of the network held, about 330 tries to get stuck failed, and low quality matches medium on the fronts.
