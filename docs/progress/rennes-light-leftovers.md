---
title: Small faults in the light of Rennes
status: ready
priority: P3
domain: graphics
gpu: yes
assignee: none
files: maps/src/rennes.map, client/render/area.js, client/render/world.js, client/assets/light/rennes/
after: rennes-light, rennes-details
---

## What the player will see

Nothing that catches the eye in the rooms of Rennes: no lawn along a wall, no black stain, no shadow cut square.

## Done when

- seen on a phone and from the same places, none of the faults below is left
- `npm run check` passes, and the budgets do not move

## Where it stands

Found by the QA of `rennes-light`. Feet, then which way one looks:

- A strip of grass between the parquet and the wall of the hall of the gym, (-30640, -1419, 60) yaw 0. It is in the map.
- A shadow black as soot beside the board of classroom 221, (-28560, -224, 185) yaw 180.
- The lamps burn the ceiling of the gym, (-31360, -1760, 18) yaw -35.
- The shadow of the player starts with a square corner on the floor of the library, (-31800, -1040, 187) yaw -60 pitch 40. There too, the shadows of the bars look like beads from very near.
- In the cafeteria, those shadows are blurred, (-28900, -1700, 185) yaw 30 pitch 30.
- 2 places in a hundred have no room of their own to reflect, and take the nearest one (1 at Gif).
