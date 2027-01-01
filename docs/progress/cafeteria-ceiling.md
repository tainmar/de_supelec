---
title: A white ceiling in the cafeteria
status: done
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
merged: 2027-01-01 05:12
files: client/render/materials.js, tools/check/scenarios.mjs
---

## What the player will see

A cafeteria with the white ceiling that `docs/ART.md` asks for, instead of a khaki one.

## Done when

- The ceiling of the cafeteria reads as white on the pictures, in daylight and near the lamps.
- The other ceilings do not change.

## Where it stands

Finished on 1 January 2027. The light is right: the floor is of wood colour and sends up a warm and weak light, so that a ceiling which the eye would call white was drawn khaki. `hall_tiles` (medium and high quality) and `hall_ceiling` (low quality) in `client/render/materials.js` now have a `lit` tint that makes up for it. It counts on the campus only: matches do not change, and the light computed by Blender stays as it is.

The grey pane against the blue wall was looked for in medium from fourteen places around the blue walls, by the author and by the QA: it is no longer there. The nearest thing is the grey reveal of the door « Personnel ».

![The cafeteria in medium quality, then the same ceiling in low quality: before on the left, after on the right](img/cafeteria-ceiling.webp)

Left as it is: the lamps now look creamier than the ceiling around them, and the ceiling above the south doors is a little pink, from the red ground outside.

## Proof

- The scenario `white` in `npm run check` measures the mean colour of the ceiling, in medium and in low quality. Before: 110, 92, 67 and 111, 89, 61 (red, green, blue): it fails. Now: 159, 153, 140 and 154, 147, 134, with and without a graphics card.
- The QA compared the same places before and after, in medium, high and low quality, near the lamps, far along the room and where this ceiling meets the others: 4 for graphics, no burnt or blue patch, no hard seam. The BDE, the clubs, the corridors, the main hall, the library, Janet, the gym and a match look as before. It first found that low quality was still khaki: it has another material, which got the same change.
- As many draw calls and triangles as before. The whole check with a graphics card passes, budgets included.
