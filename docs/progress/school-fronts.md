---
title: The fronts of the school, the same all around when seen from outdoors
status: done
priority: P1
domain: graphics
gpu: no
assignee: JustinPar
merged: 2027-01-01 17:40
files: client/render/trim.js, client/render/world.js, client/render/walls.js, client/render/interior.js, client/render/evening.js, maps/src/amphis.map, maps/src/ailes-ouest.map, maps/src/facades.map
---

## What the player will see

From the lawns and the patio, one building: the same dark bands of windows all along, with their bronze posts and their two pale rails, also where there is a room one can go into. Behind the dark glass, one guesses the lamps, the shelves and the boards. From the library and the tutorial rooms, nothing changes: red wood and a clear view.

Around the Mesny lecture theatre, lawn up to the wall. There is neither a canopy nor a terrace any more.

![The west front, the two corners of Mesny and the patio, before and after](img/school-fronts.webp)

## Done when

- Every window of an open room that looks outdoors has the glass and the bars of the front, at the height of the windows beside it, and keeps its own frame from indoors.
- The two corners of Mesny and the one of Boucherot are bare, on the campus and in a match.
- `test/trim.test.mjs`, `test/campus.test.mjs` and `test/map.test.mjs` cover them.
- The light and what is seen from where are computed again (`npm run light`, `npm run sight`).

## Where it stands

Asked for on 1 January 2027 by a former student who walked around the school on a phone.

- **The windows.** `openRooms()` in `trim.js` finds, by rule, the upright panes that look at the open air from a room, and gives each the band of the front it belongs to. What is for outdoors only carries `before`, a plane: `walls.js` draws it when the eye is before that plane, and never for the shadows nor for the light computed ahead. There is no new pass and no new picture. A match has no trims, so no dark glass: nobody can hide behind it.
- **The concrete.** Around the library, the tutorial rooms, the clubs and the cafeteria, the map has bare concrete or white plaster in the plane of the front. It is now drawn in the same panels as the rest, and so is the whole patio.
- **The canopies.** That of the south-west corner of Mesny, that of the north-west corner and the ledge of Boucherot came from the old map. On the plan (`breguet1.svg`), there is nothing there. In a match, nobody could stand on them: invisible walls and shut doors keep everybody inside.
- **The other roofs over the open air**, found by rule: the porch of the south entrance is gone too (see `south-entrance.md`). Left alone: the storeys that come forward over the north doors, which are real, with their balcony (x 625 to 1729, y 3988 to 4200, z 526 and 345); the edge of the block north of the gym (x -1391 to -815, y 4033 to 4081, z 213); and the upper floors north of Boucherot (x 1632 to 3680, y -1103 to -415), over a lawn nobody can go to or see.

- **In low quality**, the walls of the school had their windows painted under the true ones. Where a slope cuts a wall, no true window fits, and the painted ones showed, without posts nor rails: `facade_bare` in `textures.js` has none.

Left to do, for all the windows of the school and not only these:

- On photos of the north front, the thin rows above and under the pale rails are glass too, and reflect the sky: here they are dark panels. And the posts go by two, a wide one then a thin one: here they are all alike.

## Proof

- `test/trim.test.mjs` finds the windows of the open rooms and their band of the front; `test/campus.test.mjs` and `test/map.test.mjs` look for the canopies that are gone.
- Budgets of a phone, in the heaviest view that one can reach: 314 draws (320 allowed), 272,000 triangles (300,000), 7 passes (8); in memory, 250.7 MB of pictures (260) and 113.7 MB of shapes (115); 10.2 MB to download (10.5) in 204 requests (206).
- Reviewed twice by the QA agent, by touch at 844x390 and 915x412. Refused first, for sky at both ends of the main road and bare glass on two walls in low quality; approved once both were repaired. Every walk, both gates and a cut of the network held, about 330 tries to get stuck failed, and low quality matches medium on the fronts.
