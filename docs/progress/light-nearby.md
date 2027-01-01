---
title: A new room only has its own light computed
status: ready
priority: P3
domain: harness
gpu: yes
assignee: none
files: tools/scene/bake.mjs, tools/scene/bake.py, tools/scene/finish.py, client/render/fine-layout.js
---

## What the player will see

Nothing. New rooms arrive sooner: the light of the whole campus takes the RTX 4090 about twenty minutes, even when one room has changed.

## Done when

- `npm run light -- --near x0 y0 x1 y1` keeps the light of every face that has not changed and that is far enough from that box, and computes the others.
- The faces keep their light although their place in the picture has changed: they are recognised by where they stand and what covers them.
- No step of the light between the old and the new faces, by the measure of `light-joins` (`tools/scene/joins.mjs`).
- The same region computed both ways, alone and with the whole campus, differs by less than the noise.

## Where it stands

Asked by a collaborator on 31 December 2026, while the light of « la poly » was being computed. The whole light is in one picture where the faces are laid side by side: with a new building, all of them move.
