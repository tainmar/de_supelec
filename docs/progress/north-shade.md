---
title: In the shade of the school, in full daylight, it looks like night
status: ready
priority: P2
domain: graphics
gpu: no
assignee: none
files: client/render/evening.js, client/render/fine.js, test/shade.test.mjs, docs/ART.md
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

Found among 72 views taken at random. The light is right in itself: the sun never comes there, and what is left is the sky. What was missing is the eye, which gets used to the shade.

The camera already let in more light where the air is dim, by the same amount in a corridor and under a porch. But in a corridor one expects lamps, and outdoors the day. The light computed for the campus also says how much of the sky is seen from each point: where there is sky and the air is darker than in the open, the eye now opens more (`letIn` in `client/render/evening.js`). It is still one number for the whole picture, worked out five times a second, and it moves slowly.

![The same four places, before on the left, now on the right](img/north-shade-after.webp)

| Place | Air | Sky seen | Eye before | Eye now |
|---|---|---|---|---|
| Porch of the north entrance | 0.181 | 0.454 | 1.57 | 2.70 |
| East inner court | 0.186 | 0.437 | 1.54 | 2.70 |
| Half-way up the stairs of the north | 0.156 | 0.303 | 1.70 | 2.70 |
| Bottom of these stairs | 0.091 | 0.01 | 2.00 | 2.29 |
| South forecourt | 0.436 | 0.784 | 0.97 | 0.97 |
| North path | 0.33 | 0.754 | 1.13 | 1.13 |
| Grand hall | 0.181 | 0.018 | 1.57 | 1.57 |
| Cafeteria | 0.291 | 0.003 | 1.21 | 1.21 |
