---
title: Give the new version the real materials of the school back
status: in-progress
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
files: client/render/materials.js, client/render/interior.js, client/render/campus.js, client/render/trim.js, client/assets/tex/, client/assets/light/
---

## What the player will see

The red concrete path again, instead of brown slabs with white bars. Floors in long veined strips. Corridors whose two walls have the same colour.

## Done when

- The red path, south and north, is one cracked red surface: no slab, no pale strip.
- The floors of the halls, corridors and cafeteria are the narrow strips of stone of `docs/ART.md`, not large shiny tiles.
- No corridor has two colours of the same plaster: every painted wall texture (`fifties_wall03`, `generic99`, `murblanc`) gets the same paint.
- Panels are bright orange-red, wood keeps its brown, the halls of residence are off-white again, rooms are no longer yellow.
- The fifteen places of `docs/ART.md` were compared with the version online, side by side, and the QA grades the graphics 4 or more.
- `npm run check` passes, budgets included, and the light was computed again (`npm run light`).

## Where it stands

30 December 2026. The person in charge saw the new version: much better overall, but materials chosen to look like the building were lost. The comparison is done, the 2010 lipdub confirms the floors, panels and walls. The materials are being put back on the branch of the new version. To keep from it: the light, the reflections of the lamps, the contact shadows, the rain streaks, the handrails and the window frames.
