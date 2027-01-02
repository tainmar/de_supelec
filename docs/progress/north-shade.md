---
title: In the shade of the school, in full daylight, it looks like night
status: ready
priority: P2
domain: graphics
gpu: no
assignee: none
files: client/render/world.js, client/render/surface.js, client/main.js, tools/check/views.json
after: light-nearby
---

## What the player will see

The north entrance, its stairs and the east inner court as one sees them on a fine day, standing in the shade: a little blue, and bright enough to read the concrete, the red path and the plants. The sunny side does not become paler, and the lit hall stays brighter than the porch.

![The east inner court, the north entrance, and its stairs from below and half-way up: grey and dark under a sunny sky](img/north-shade.webp)

## Done when

- From these four places, one would not say it is night: shown before and after, side by side, to the collaborator who asked for the entrances.
- The ten fixed views and the south forecourt are not paler than before.
- Going in and out of the shade is not seen as a jump of the picture.
- No budget of a phone moves.

The four views: `[1440, 4345, 237, -22]`, `[913, 4294, 237, -90]`, `[1170, 4407, 80, -89]` and `[1164, 4262, 173, -87]` (x, y, floor, direction).

## Where it stands

Found among 72 views taken at random. The light is right in itself: the sun never comes there, and what is left is the sky. What is missing is the eye, which gets used to the shade. A way to try first: the exposure follows, slowly, how light the air is around the camera, which the page already knows for the people (`light-nearby`). It is one number for the whole picture, worked out once per picture.
