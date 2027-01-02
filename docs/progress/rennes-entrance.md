---
title: The entrance of the site of Rennes, with its white wall and its gatehouse
status: done
priority: P2
domain: graphics
gpu: no
assignee: tainmar
merged: 2027-01-02 02:02
files: maps/src/rennes.map, maps/rennes.dsm, maps/rennes.light, maps/rennes.paths.json, places/rennes/place.js, client/objects/outdoors.js, client/render/textures.js, maps/textures.json, test/rennes.test.mjs
after: rennes-campus
---

## What the player will see

At the end of the avenue of Rennes, where the campus stopped at a wall of trees, the entrance of the school: a white wall on an island between two lanes, « ECOLE SUPERIEURE D'ELECTRICITE » on a brown band, the white gatehouse with its flat roof, the gates and the round lamps.

## Done when

- One walks from the forecourt to the entrance, through both gates, and to the street; nobody leaves the map.
- From the street, one sees what the photo shows, in the same order: the gate and the low wall on the left, the island, the tower of the school behind, the gatehouse on the right.
- The light computed with Blender for Rennes is still accepted, and the budgets hold.

## Where it stands

Taken out of `rennes-true-to-photos`, which waits for the inside of the lecture theatre and of the library. Here there is a source: [a photo of the entrance](https://commons.wikimedia.org/wiki/File:Supelec_a_cesson_sevigne_-_panoramio.jpg), put online in 2012. It is not in the repository. The lanes and the outline of the gatehouse are on OpenStreetMap.

- **On the photo, and here:** the white boarded wall on its island with the brown band, no entry on the left and keep right on the right, the low wall, its hedge and the open brown gate on the left, the gatehouse with its flat white roof on the right, the round lamps, the willow, the tower behind.
- **Guesses:** what the photo does not show. The back of the gatehouse is a plain wall, the street is a piece of asphalt between two woods, and the loop of the entrance is joined to the road of the site, where the map of the cadastre stops short. Sizes are judged by eye. One cannot go into the gatehouse.
- **The light of Blender was not computed again**, and did not have to be: everything new is a `func_wall` (docs/GRAPHICS.md). Four faces of the old road, which hesitated between lit by the sky and not, had turned over; `holdLight` in `tools/map/compile.mjs` keeps them, and a test holds it.
- The place has no name of its own (« Extérieur »): with one, the plan had to reach so far that three classrooms lost theirs.
- The asphalt of the loop is laid a second time over the old one: the light computed for the old one still had the shade of the trees that stood there, and a line crossed both lanes.

![From the street, and from the lane inside](img/rennes-entrance.webp)

## Proof

- `npm run check`: 65 steps, all well. From the street, 142 draws and 111 k triangles.
- The `qa` agent refused the first version (a broken arrow on the blue sign, gates too pale in the sun, a line across the lanes), then accepted (graphics 4) after 17 simulated hours of running and jumping: nobody out, nobody stuck.
- Left as it is, all small: now and then a pale line of one pixel on the blue sign, in line with its post; the end of the brown band is pale in the sun; a thin line where the new asphalt meets the old road; the joints of the boards break into dashes from far away.
- Not checked: a real phone, high quality, two players at the entrance.
