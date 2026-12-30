---
title: « La fosse », the lab of power electronics (B1-57)
status: in-progress
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
files: maps/, client/objects/lab.js, client/objects/index.js, client/objects/colors.js, client/objects/shape.js, client/render/materials.js, client/render/textures.js, client/render/trim.js, client/assets/light/, client/assets/sight.bin.gz, shared/maps.js, shared/places.js, crates/sim/src/campus.rs, client/plan.js, client/radar.js, tools/map/settle.mjs, tools/map/paths.mjs, crates/server/src/people.rs, tools/check/known.json
---

Asked by Justin, a former student, who remembers it: room B1-57 on the plans, a large hall for the practical work in power electronics, that everybody called « la fosse ». He gave two photos, which are not in the repository, and approved the layout on 2026-12-30.

**The goal it serves:** a campus true to the real school, with places one remembers.

## What the player will see

A new place at the end of the north-east wing, from the main hall: a gallery that runs around a large room two storeys high, and below, rows of orange benches crammed with instruments, coupled machines, loads, converters, leads of every colour and old computers.

## Done when

- One goes there from the main hall, around the gallery, down the stairs and between the benches, without a trap or a hole.
- It is as dense as on the photos, and as untidy as the rest of the campus: nothing quite at a right angle.
- The offices around it stay shut. In a match, the wing is a front with nothing behind it.
- The light of the whole campus is computed again, and no other place changes.
- The budgets of a phone hold, seen from the gallery too.
- A former student recognises it.

## Where it stands

The map, the objects, the light and their tests are written. To be played, then judged by the QA.

Found on the way, and repaired here:

- **People stepped aside into walls.** The ways of the campus told the free room at their points only, not between them: at 5 % of the places looked at, a push of 34 units went into a wall. `tools/map/paths.mjs` now looks along each way with the body itself: 0.2 % left. The student who guides newcomers no longer cuts the corners of narrow ways.
- **The plan got 40 % smaller**, because the lab is far to the east. A place at the end of a wing now counts only for whoever is there; the others drag the plan to see it.
- **The light in the air stopped before the room**: its furniture took the light of the corridor.
- **Thin railings broke up from afar**: they are smoothed by the samples of each pixel (`VEIL` in `client/render/surface.js`). The other railings of the campus could have the same.
