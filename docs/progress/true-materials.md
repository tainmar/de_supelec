---
title: Give the new version the real materials of the school back
status: done
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
files: client/render/materials.js, client/render/interior.js, client/render/campus.js, client/render/trim.js, client/assets/tex/, client/assets/light/
merged: 2026-12-30 11:06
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

30 December 2026: finished, in `dev` with `new-version`. The 2010 lipdub settled what was in doubt: narrow pale strips of stone on the floors, cream walls on both sides, vivid orange-red panels, brown doors. Bare concrete is only on the sculpture of the hall.

## Proof

- Fifteen places compared side by side with the version online, by eye and by their mean colours: close everywhere. The red panels are slightly darker than online.
- `test/interior.test.mjs`: both sides of a corridor have the same plaster, the path is of red concrete, the floors of pale stone.
- The light was computed again, `test/light.test.mjs` passes. Pictures: `new-version`.
