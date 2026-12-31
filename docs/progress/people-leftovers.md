---
title: Clothes and arrival, the last details
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: client/render/looks.js, tools/characters/regions.mjs, client/assets/models/players/regions.webp, client/render/materials.js
---

## What the player will see

No colour that looks like a stain, and the ground of the forecourt in its own colour from the first picture.

## Done when

- The denim jacket never turns orange or pink: on denim, only blues, greys and black.
- Curly hair keeps to natural colours, no burgundy; the end of the ribbon in a ponytail does not stay purple.
- Boots are not dyed with the trousers.
- The two cooks of the cafeteria do not look like twins.
- On a slow 4G the red concrete of the forecourt is not grey while its picture comes: a plain colour close to the right one first (`docs/ART.md`).
- Before and after pictures of each body in six outfits; `test/looks.test.mjs` says which colours a piece of clothing refuses.

## Where it stands

Found by the QA of `people-looks`.

Its second review adds:

- 24 people placed by hand in the corridor of the clubs make 302,000 triangles, over the limit of 300,000. Seven people together is the most that was seen there: to be looked at before the campus gets more people.
- At 3 Mbit/s or less, a crowd already in sight on arrival comes as copies of one body in other colours, until one looks away. Take the stand-ins among several bodies.
- The campus has five teachers, and there are ten bodies for them: five are never seen.
- From the 25th person in sight on, the lightest body is used at any distance, and its eyes are hollow from eight metres.
- When `moves.glb` or `gestures.glb` fails to load once, nobody appears: it is not asked for again.
- Indoors, bodies are too bright until the file of the light is there.
- In the lecture theatres « Passer un examen » takes the place of « Parler » beside somebody seated: one can hardly speak to them.
- On a very slow network (1.6 Mbit/s) the first body comes 46 s after the start, against 28 s before the campus had its crowd.
