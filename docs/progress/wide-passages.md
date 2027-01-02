---
title: Casings for the wide passages, a view from the east wing
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: tainmar
files: client/render/trim.js, client/render/world.js, shared/mapdata.js, tools/map/sight.mjs, maps/src/balade.map, test/trim.test.mjs, test/sight.test.mjs
after: new-version, true-materials
---

## What the player will see

A frame around the openings between two halls, like the other doors, and something else than sky behind the windows of the east wing.

## Done when

- Passages 166 to 189 units wide have their casing.
- From (1488, -720, 237), looking at 73 degrees, one sees the ground and the trees.
- The budgets hold. The light has to be computed again: say it in the pull request if your machine cannot.

## Where it stands

- **The passages.** Seven openings, 166 to 189 units wide, now have the casing of the other doors on both sides (`trim.js`). Boards on a wall and windows have a lintel of the same size: what has a wall under it gets none.
- **The windows.** The map closes them with sky, for its light and for the matches. On the campus that sky is no longer drawn (`isPane` in `shared/mapdata.js`), and what is seen from there was computed again with them open: the lawn, the woods, and the front of the building across, which nobody had seen.
- **A wall with no outside.** From those windows one saw through the wall of the room beside them. Two thin faces close it, as a `func_wall` of `balade.map`, so that the light computed with Blender still holds. Dark ones behind the walls of that corner stop the sky from showing through their joins. `npm run light` is left to do on the machine with the graphics card: until then, these faces have the light of the map.

First review: refused, for two bright slits in that corner. They are closed, and a test looks for holes there.

![Before, and after](img/wide-passages.webp)
