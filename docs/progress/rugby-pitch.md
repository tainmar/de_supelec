---
title: The rugby pitch behind residence I
status: ready
priority: P2
domain: graphics
gpu: yes
assignee: none
files: maps/src/rugby.map, maps/src/exterieur.map, maps/src/nord.map, client/objects/outdoors.js, client/render/materials.js, places/gif/place.js, tools/map/paths.mjs
---

## What the player will see

Behind residence I, along the chemin de Moulon, the rugby pitch that former students knew: two pairs of H posts, worn lines of chalk, and the two small football goals that stood across its south half. Today it is gone.

Serves: a campus that a former student recognises.

## Done when

- The pitch is where the photos from above show it: its long side along the hedge, west of the south wing of residence I.
- One walks to it and everywhere on it; the posts stop whoever walks into them; no tree stands on it.
- The small plan says « Terrain de rugby ».
- The light of the campus is computed again (`npm run light`).

## Where it stands

**Source**: the photos from above of the IGN (Géoplateforme, layers `ORTHOIMAGERY.ORTHOPHOTOS2000-2005`, `2006-2010` and `2011-2015`), looked at and not copied here. They show the posts 96 m apart, a mown rectangle about 64 m wide, and a goal of about 6 m on each touchline, a quarter of the length from the south posts. The lines themselves do not show on them: they follow the rules of rugby (goal, dead-ball, touch, 22 m and halfway lines, 10 m dashed).

**In the game**: 64 m wide, 95.5 m between the posts. In the real place the north posts are level with the middle of the south wing; here they are 27 m further north, because the lawn ends sooner in the south.

- The lawn stopped 50 m from the building. The hedge of the west, its sky and its line of trees are 900 units (23 m) further west, from x = -12200 to -13100. The match in the halls of residence has its own hedge, at -10340, and does not change.
- Eleven trees that stood on the pitch moved, most to its south and east, where the photos have trees.
- Posts, goals and lines are objects (`rugbyPosts`, `smallGoal`, `pitchLine`). Nobody is sent there by the timetable of the campus: the place is in `quiet`, in `places/gif/place.js`, with « Terrain de sport ».

- The chalk is a veil that multiplies the light of the grass (`chalk`, `client/render/materials.js`): worn from near, and it fades from afar.

**Proof**: two players on an emulated phone walked there, read the name of the place and were stopped by a post. Five views of the pitch take 161 draws and 137,071 triangles at most. Judged by another agent: interest 4, readability 4, graphics 4, stability 5, fluidity 4, to be confirmed on a real phone.

**Left**: `npm run light`, on a computer with a graphics card. Until then the walls are not those of the light by Blender, `test/light.test.mjs` fails, and the campus is drawn like a match: not to be merged before.
