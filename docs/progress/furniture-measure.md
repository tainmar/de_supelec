---
title: The measure of the furniture scenario gives the same numbers for the same code
status: in-progress
priority: P3
domain: performance
gpu: no
assignee: OrqueStoique21
files: tools/check/furniture.mjs
---

## What the player will see

Nothing directly: a check that says over budget only when the game is over budget.

## Done when

- Three runs of `npm run check -- --only scenarios:furniture` on the same commit give the same draws and triangles in each view, within 1 %.
- A test or the check itself says when they do not.

## Where it stands

Serves: a phone that stays fluid, by budgets one can trust. The player will see nothing directly; whoever changes the graphics is no longer stopped, or let through, by chance.


Found by the QA of #146: on the same code, the draws of the parvis view went 246 → 255 between runs, and the triangles over the shoulder ranged from 274 k to 285 k over three runs, for a budget of 300 k. The worst number can reach the budget by chance. First find what moves: the moment of the picture, the crowd, the loading of the far furniture.
