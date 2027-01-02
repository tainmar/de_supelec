---
title: A missing panel in the Mesny lecture theatre, and foam over the door of the radio
status: done
priority: P3
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-02 07:52
files: maps/src/amphis.map, maps/src/poly.map, maps/campus.dsm, maps/campus.light
---

## What the player will see

In the Mesny lecture theatre, the orange panels go down to the floor on both sides of the door. At the radio, upstairs at the poly, the foam on the wall stops before the frame of the door.

## Done when

- From (-1216, -1696, 237) towards the door, no bare concrete under the orange panels.
- From (-5664, 2976, 200) towards the door, the foam touches neither the frame nor the tiles.
- A test says that nothing that hangs on a wall of the campus covers a door, and it fails today.
- The light is computed again, with that of another change of the map if there is one.

## Where it stands

Done with the [rugby pitch](rugby-pitch.md), which compiled the map and computed its light.

- The wall is in `maps/src/amphis.map`: between the door and the corner (x = -1100, y from -1806 to -1736), its face is `c1a4_silo2b` where its neighbours are `murorange`.
- The foam is the `env_prop` of `maps/src/poly.map` at (-5592.5, 3039.5, 200), look `4x3`, 62 units wide.

## Proof

- Both places looked at in pictures with the new light.
- `test/props.test.mjs`: nothing that hangs on a wall covers a door, on the three campuses.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
