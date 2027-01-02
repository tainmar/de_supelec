---
title: Casings for the wide passages, a view from the east wing
status: done
priority: P3
domain: graphics
gpu: no
assignee: tainmar
merged: 2027-01-02 07:59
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
- **A wall with no outside.** From those windows one saw through the wall of the room beside them. Two thin faces close it, as a `func_wall` of `balade.map`, so that the light computed with Blender still holds. Dark ones behind the walls of that corner stop the sky from showing through their joins. The light of the whole campus was computed again with Blender.

First review: refused, for two bright slits in that corner. They are closed, and a test looks for holes there.

![Before, and after](img/wide-passages.webp)

## Proof

- `npm run check`: 64 steps of 65 in one run, budgets included (294 draws, 280 k triangles, 113.9 MB of buffers). The Rust tests stopped there on `students_take_turns_in_earshot_and_stop_when_addressed`, which fails as rarely on `main` (2 runs of 500 on each side); the whole Rust suite passed when run again.
- The `qa` agent refused, then accepted (graphics 4): the corner closed in medium and low, nobody can walk anywhere new, 55 places of the campus compared with `main`.
- Left: a faint dotted line in the soffit across the lawn, which one has to look for.
- Not checked: a real phone.
- With the light computed, on top of the rugby pitch: `npm run check -- --gpu`, 73 steps of 73 (311 draws, 287 k triangles, 251.4 MB of textures, 114.5 MB of buffers), and the seven passages and the windows compared with `main`.
