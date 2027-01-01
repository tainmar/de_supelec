---
title: The light of Rennes by Blender, and what is seen from where
status: done
priority: P2
domain: graphics
gpu: yes
assignee: JustinPar
files: tools/scene/, tools/map/sight.mjs, client/render/fine.js, client/render/sight.js, client/render/area.js, shared/maps.js, client/assets/
after: rennes-campus
merged: 2027-01-01 01:56
---

## What the player will see

Rennes with the soft light, the trims and the fine materials of Gif, and fewer things drawn behind the walls.

## Done when

- `npm run light` and `npm run sight` can work on a map that is not Gif, and Rennes has their results
- expected: the same files as Gif, for a map half its size; meanwhile the light is the one compiled by `tools/map/compile.mjs`, in `maps/rennes.light`
- pictures before and after of the seven views of the `gates` scenario, within the budgets of `docs/ART.md`

## Where it stands

- `MAP=rennes` before `npm run light` or `npm run sight` makes them work on Rennes. Its files are `client/assets/light/rennes/` and `client/assets/sight-rennes.bin.gz`; those of Gif do not change.
- What differs from one campus to the other is in one place, `AREAS` in `client/render/area.js`: the box that has the fine light, its height, the grids of the air, of the reflections and of the sight. The place where one stands tells which campus it is.
- The trims know the materials of Rennes: skirtings, cornices, casings, edges of the steps, copings.
- Changed in the map, so that the rooms look right in that light: the lamps of the lecture theatre are stronger, the back room of the restaurant, which had none, has four, and the classrooms have a lino of their own instead of the polished one of « La fosse ».
- In that light, the parquet turned red and dyed the ceilings, and the carpet of the lecture theatre lost its stripes: `lit` and `LIT` in `client/render/materials.js`.

- Indoors at Rennes, every shadow of the sun comes from the picture that Blender computed: the thin bars of the windows were broken into pieces by the real-time one.
- Orange and red furniture was taken for the red concrete path, and its tops turned pink. At Gif too: the sofa of the BDE is now red all over.

Left: [rennes-light-leftovers](rennes-light-leftovers.md). Whether the rooms look like the real ones is another matter: [rennes-true-to-photos](rennes-true-to-photos.md).

## Proof

![The lecture theatre, the library, the garden and the hall, before on the left and after on the right](img/rennes-light.webp)

- QA, by another agent: refused once (broken shadows, a dark lecture theatre, chairs with pink tops), then accepted. Readability 4, graphics 4, fluidity 4, stability 5.
- At most 131 draws and 210,000 triangles over the 47 views it looked at. Nobody has measured it on a real phone.
- `test/light.test.mjs` checks the shadows of the windows on the floors; it failed before.
