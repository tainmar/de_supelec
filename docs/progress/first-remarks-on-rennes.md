---
title: The hoops of Rennes at their height, a plain wall under the stairs of the basement, and bars in all the windows of the lecture theatres
status: done
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-01 11:36
files: maps/src/rennes.map, maps/src/cafeteria.map, maps/*.dsm, client/assets/light/rennes/, client/render/textures.js, client/render/marks.js, maps/textures.json, client/render/trim.js, test/rennes.test.mjs, test/trim.test.mjs
---

## What the player will see

In the gym of Rennes, the two hoops hang on the wall with their rim at 3.05 m. They were on the floor. Under the stairs of the basement at Gif, the sign of a club is gone: there is a plain wall. The large windows of the Mesny lecture theatre, and those under the canopies, have the same bars as those of Ferrié.

## Done when

- a test measures the height of the rims above the floor, and fails with the map of before
- no shadow is left on the wall where the hoops were
- every large window of the lecture theatres has a bar every two metres at most: a test measures it, and fails with the rule of before
- the sign is in neither the walk nor the match, and its texture is out of the game

## Where it stands

Asked by a collaborator, who tried the version about to go online on a phone. The origin of a `hoop` is its rim (`client/objects/hall.js`), at 137 in the gym of Gif; in `rennes.map` it was at 17, the height of the floor. All the other objects that hang on a wall have their origin where it should be, in both campuses.

The wall keeps the faces and the grid of light of the sign: `maps/campus.light` and the light by Blender are those of before. The light of Rennes is computed again, since the hoops cast a shadow.

The bars of the windows are found by rule (`client/render/trim.js`): where the front stops under an opening and starts again over it. The rule gave up as soon as a pier stood between the two, and did not know the bare or painted concrete under the canopies. Nine windows of seventeen had none. The version online has the same fault. The light by Blender was computed without these bars: they will cast their shadow when the light of Gif is next computed, for the north entrance.

![The Mesny lecture theatre from the south, before and after](img/mesny-windows.webp)

![The two hoops of Rennes, from close and from the middle of the gym](img/hoops-of-rennes.webp)

## Proof

An independent QA looked at both campuses: the hoops and the plain wall (4, 5 and 5 out of 5), then the bars, once those of the last window were there. 421 tests of the browser side. The tests of the hoops and of the bars failed with the map and the rule of before.
