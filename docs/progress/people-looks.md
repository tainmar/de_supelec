---
title: Nobody meets the same person twice in a corridor
status: check-utilisateur
priority: P1
domain: graphics
gpu: no
assignee: JustinPar
files: client/render/looks.js, client/render/evening.js, client/render/players.js, client/render/folded.js, client/people.js, client/guide.js, client/main.js, client/football/stage.js, client/assets/models/players/, tools/characters/build.mjs, tools/characters/regions.mjs, tools/characters/fold.mjs, crates/server/src/people.rs
---

## What the player will see

Different people: other faces, other clothes, other hair. « C'est toujours les mêmes personnages, ça fait un peu cheap. »

## Done when

- A hundred people on the campus, and no two of them the same.
- 24 people in the cafeteria stay within `tools/check/budgets.json`, and what is downloaded before one can walk stays under its limit.
- Everybody sees the same person in the same clothes.
- The fifteen characters one can choose do not change: the menu says what they wear.
- Measured with `/?bench=medium` on a real phone before it is called done.

## Where it stands

- **Bodies**: 22 students and 10 teachers instead of 10 and 5, all from the same library (MIT, Microsoft). Adults only, in clothes of every day.
- **Colours**: `tools/characters/regions.mjs` finds in the picture of each body what is worn above the belt, below, and the hair, by the bones that carry each triangle and by its colour. `client/render/looks.js` draws from the number of each person a colour for each of the three, out of the wardrobe of a campus around 2010, or keeps that of the picture; and a build. Teachers dress in quieter colours, and some have grey hair. The folds, the prints and the stripes of the picture stay.
- What it never does: black made white (six times lighter at most, or the grain of the picture shows), another colour of skin. Faces and skins vary with the bodies only.
- **Loading**: one's own body first, with the movements and the colours, then those of the people one meets, three at a time for those about to be drawn, whoever comes to meet a newcomer before everybody else; on a phone the others wait for a pause of two seconds after each. Whoever should be seen is awaited in their own body for eight seconds (the guide for twenty), then seen in that of another, and becomes themselves only when nobody is looking or from far away. Nobody is seen, spoken to or announced before their body and its colours are there. A phone that cannot keep pictures compressed stops at ten bodies.
- **Lighter files**: the bodies and the movements travel folded (`client/render/folded.js`, `tools/characters/fold.mjs`): a third less for a body, a third less for the movements, the shape the same to a tenth of a millimetre. The fifteen faces of the menu are one picture instead of fifteen. Arriving on a phone takes 7.8 MB and 182 files, instead of 10.4 MB and 213 with half as many bodies: the six bodies of a match no longer come with the campus.
- Each `.glb` holds its own lighter triangles (`campus-crowd`, in the same pull request).

The first review of the QA refused it: on a slow 4G people changed body under one's eyes and lacked their colours, some had lost their eyes from the sixth nearest on, and people vanished when the pictures became slow. The scenario `slow-arrival` and three tests now watch over that. What is left of its list is in `people-leftovers`.

![The same 24 people in the cafeteria, before and after](img/people-looks.webp)

## Proof

Second review of the QA, on `c1c3cf3`, against `dev`: accepted, 4 out of 5 in everything it could judge.

- 29 bodies for the 46 people of the campus instead of 17, none more than twice instead of four times. Nobody changed nor vanished in sight, from 1 to 10 Mbit/s and with a processor twelve times slower.
- `npm run check -- --gpu`: 38 steps out of 38. 244 draws, 294,000 triangles, 233 MB of textures, 7.8 MB and 182 files to download.
- Processor slowed six times, 24 people drawn at 60 pictures a second.

**Still to be confirmed** by `/?bench=medium` on a real phone: that is the only thing this task waits for. What the review found besides is in `people-leftovers`.
