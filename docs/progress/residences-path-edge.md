---
title: The path of the residences without its saw-tooth edge
status: done
priority: P3
domain: graphics
gpu: no
assignee: OrqueStoique21
merged: 2026-12-31 16:08
files: client/render/grass.js, client/render/trim.js
---

## What the player will see

A path whose edge goes smoothly into the grass, on the way to the halls of residence.

## Done when

- From `-5350 560 62`, no brown strip in saw teeth along the path, near or far.
- The path stays the red concrete one, at the same width.

## Where it stands

Serves: a campus that looks natural. The player will see, on the way to the halls of residence, the path meet the grass without a brown strip in saw teeth.


Seen by the QA of the new version: `-5350 560 62`, looking along the path. First find which layer draws the strip: the kerb, the worn grass or the light.

Found: the bank of earth that creeps over the concrete (`creep` in `client/render/trim.js`) rose 0.9 over the concrete. Most paths stand 1.4 over the lawn, so its outer edge stood 2.3 over the grass: a brown wall, and its inner edge, up to 13 wide in straight steps, made the teeth. With the bank turned off, the strip went away: neither the light nor the worn grass drew it.

Now the bank rises at most 0.9 out of the lawn, stays on the concrete up to its edge, then goes down to the grass, and climbs at most 3 up a raised path. Where the lawn is level with the concrete, it is the same as before.

## Proof

- [Before](img/residences-path-before.webp) and [after](img/residences-path-after.webp), from `-5350 560 62` towards Résidence B.
- `test/trim.test.mjs`, « the earth along a path lies on the lawn »: no corner of the earth stands 1 or more over the floor under it, unless a floor covers it. It fails before the change (2.70 at `-307 -2704`), passes after.
- `npm run check`: 49 steps, all well (679 s). Trims: 543 321 → 561 589 vertices.
- QA (#146): approved, graphics 4, fluidity 4, stability 5; `npm run check` 49/49 again (628 s). Left for later: [earth-shoulder](earth-shoulder.md).
- Seen also on the slope by the gym, on the forecourt (the teeth there went too) and by the poly.
