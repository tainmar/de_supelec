---
title: Smooth reflections on the cars
status: done
priority: P3
domain: graphics
gpu: no
assignee: tainmar
merged: 2027-01-01 22:56
files: client/objects/car.js, client/render/probes.js, test/objects.test.mjs
---

## What the player will see

Cars whose paint shines without jagged edges.

## Done when

- In the car park, medium quality, no stair steps in the reflections on doors and bonnets.
- No more than 5 more draw calls, no larger picture to download.

## Where it stands

Seen by the QA of the new version: the paint was then smooth enough to show the small size of the pictures of the surroundings.

- **Doors and bonnets were already repaired** when this task was taken: `student-cars` made the paint dull (0.68 and more), and under that a phone hardly reads the panorama at all. Looked at again from near, at Gif, Rennes and Metz: only soft patches of light.
- **The steps were still on the panes.** At a roughness of 0.09 half of what they reflect came from the sharp panorama, where a pixel covers almost 4 degrees: the trees in a windscreen were cut in stairs. `PANE` is now 0.21, just past the first blurred panorama. No picture, no draw and no triangle more.
- 0.18 left the stairs to be guessed, 0.26 left no tree to recognise.
- A test holds the roughness of the panes above that of the first blurred panorama.
- What stays: in a side window seen at a sharp angle, the line of the horizon is hard, one pixel of the screen at a time. It is no pixel of the panorama.

![Two windscreens, before and after](img/car-reflections.webp)

## Proof

- `npm run check`: 65 steps, all well, no budget moved. Same draws and triangles, view by view, as the version online.
- The `qa` agent accepted (graphics 4) after looking at 12 cars at Gif, Rennes and Metz, and saw the new test fail with the old value.
- What it costs, in its words: the small clouds are almost gone from the side windows, and a few windscreens turn milky. Not above 0.21.
- The light was not computed again: the roughness of a pane does not enter it in any way one could see. That is a guess, not a measure.
- Not checked: a real phone, and how the reflections move while walking.
