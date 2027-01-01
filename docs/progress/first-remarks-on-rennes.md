---
title: The basketball hoops of Rennes at their height, and a plain wall under the stairs of the basement
status: in-progress
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
files: maps/src/rennes.map, maps/src/cafeteria.map, maps/*.dsm, client/assets/light/rennes/, client/render/textures.js, client/render/marks.js, maps/textures.json, test/rennes.test.mjs
---

## What the player will see

In the gym of Rennes, the two hoops hang on the wall with their rim at 3.05 m. They were on the floor. Under the stairs of the basement at Gif, the sign of a club is gone: there is a plain wall.

## Done when

- a test measures the height of the rims above the floor, and fails with the map of before
- no shadow is left on the wall where the hoops were
- the sign is in neither the walk nor the match, and its texture is out of the game

## Where it stands

Asked by a collaborator, who tried the version about to go online on a phone. The origin of a `hoop` is its rim (`client/objects/hall.js`), at 137 in the gym of Gif; in `rennes.map` it was at 17, the height of the floor. All the other objects that hang on a wall have their origin where it should be, in both campuses.

The wall keeps the faces and the grid of light of the sign: `maps/campus.light` and the light by Blender are those of before. The light of Rennes is computed again, since the hoops cast a shadow.

![The two hoops of Rennes, from close and from the middle of the gym](img/hoops-of-rennes.webp)
