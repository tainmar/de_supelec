---
title: The light of Rennes by Blender, and what is seen from where
status: ready
priority: P2
domain: graphics
gpu: yes
assignee: none
files: tools/light/, tools/map/sight.mjs, client/render/fine.js, client/render/sight.js, client/assets/
after: rennes-campus
---

## What the player will see

Rennes with the soft light, the trims and the fine materials of Gif, and fewer things drawn behind the walls.

## Done when

- `npm run light` and `npm run sight` can work on a map that is not Gif, and Rennes has their results
- expected: the same files as Gif, for a map half its size; meanwhile the light is the one compiled by `tools/map/compile.mjs`, in `maps/rennes.light`
- pictures before and after of the seven views of the `gates` scenario, within the budgets of `docs/ART.md`

## Where it stands

Both tools read `MAPS.campus` and write files with fixed names. `fine` in `shared/maps.js` says which map has them: set it for Rennes at the end.
