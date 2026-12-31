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
- On a very slow network (1.6 Mbit/s) the first body comes 29 s after the start (31 December 2026, one run; 37 s on `dev` before `campus-routines`).
- Four of the twelve regulars have a passer-by with the same body and the same top: Dan l'éclair and passer-by 13 are within ten metres of each other for a minute or two on most days, in the Hall bleu. « Yo ! La laine » and passer-by 45 meet one day in two.
- « Réponds-lui » can answer a passer-by who is nearer than the guide.
- Clothes: the very light jeans of `prof1` are a little flat, white parts inside a coloured garment take its tint, the pale lining of the orange hoodie turns orange.
- On the way out of the Ferrié theatre, two walkers can stay merged for some seconds.

The QA of `friends-walk-together` adds:

- Somebody who walks goes through somebody who stands still, for 127 s of a day of 22 minutes, all of them together: 13 s in the hall of the south entrance, around (0, -1600), and 5 s around (-200, -400). See `mind_the_others` in `crates/server/src/people.rs`.
- They turn sharply 222 times a day, against 199 before that task.
