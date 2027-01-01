---
title: The fronts of the school, the same all around when seen from outdoors
status: in-progress
priority: P1
domain: graphics
gpu: no
assignee: JustinPar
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
- The light and what is seen from where are computed again (`npm run light`, `npm run sight`). Until then, the campus is drawn without its trims.

## Where it stands

Asked for on 1 January 2027 by a former student who walked around the school on a phone.

- **The windows.** `openRooms()` in `trim.js` finds, by rule, the upright panes that look at the open air from a room, and gives each the band of the front it belongs to. What is for outdoors only carries `before`, a plane: `walls.js` draws it when the eye is before that plane, and never for the shadows nor for the light computed ahead. There is no new pass and no new picture. A match has no trims, so no dark glass: nobody can hide behind it.
- **The concrete.** Around the library, the tutorial rooms, the clubs and the cafeteria, the map has bare concrete or white plaster in the plane of the front. It is now drawn in the same panels as the rest, and so is the whole patio.
- **The canopies.** That of the south-west corner of Mesny, that of the north-west corner and the ledge of Boucherot came from the old map. On the plan (`breguet1.svg`), there is nothing there. In a match, nobody could stand on them: invisible walls and shut doors keep everybody inside.
- **The other roofs over the open air**, found by rule and left alone: the porch of the south entrance (x -319 to 416, y -2047 to -1791, z 395); the storeys that come forward over the north doors, which are real, with their balcony (x 625 to 1729, y 3988 to 4200, z 526 and 345); the edge of the block north of the gym (x -1391 to -815, y 4033 to 4081, z 213); and the upper floors north of Boucherot (x 1632 to 3680, y -1103 to -415), over a lawn nobody can go to or see.

Left to do, for all the windows of the school and not only these:

- On photos of the north front, the thin rows above and under the pale rails are glass too, and reflect the sky: here they are dark panels. And the posts go by two, a wide one then a thin one: here they are all alike.
