---
title: Small faults of the hall of residence I
status: in-progress
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
files: maps/src/residence-1.map, maps/campus.*, maps/residences.*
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

Found by the QA of `rez-1-hall` on 31 December 2026. Pictures are easy to take again from the places above.
