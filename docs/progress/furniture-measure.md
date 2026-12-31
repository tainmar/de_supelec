---
title: The measure of the furniture scenario gives the same numbers for the same code
status: blocked
priority: P3
domain: performance
gpu: no
assignee: none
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

Measured on 31 December 2026 (OrqueStoique21), `npm run check -- --only scenarios:furniture`, three runs of the same code each time, triangles:

| | cafeteria | forecourt | cafeteria over the shoulder | forecourt over the shoulder |
|---|---|---|---|---|
| drawn by the graphics chip of a Mac | 231 806 to 232 408 | 271 059 to 277 487 | 215 127 to 235 682 | 270 422 |
| by the processor (`--cpu`) | | 272 935 each time | 216 365 to 239 748 | |
| `--cpu`, every person dressed before the sprints | 232 408 | 272 935 | 235 144 to 239 147 | 284 562 each time |
| the same, again | | | 210 433 to 239 147 | |

What was learnt:
- The server of the check is seeded and its time only goes on when the page says so: the people stand in the same places in every run, to the unit. The player, the camera and the angle are the same too.
- What changes is **who has a body, and at which level**: with the same people around, 6 bodies in one run, 11 in another. Bodies and clothes come over the network (`askBody`) and are decoded one after the other (`wear` in `client/render/players.js`), outside the clock of the page.
- On the graphics chip, the answers of `occlusion.js` add to it: the forecourt only gives the same number every time with the processor.
- Tried, and taken out:
  1. counting each frame once no request is in flight (`phone.coming`): no change;
  2. the same, with a wait in the page: `setTimeout` there runs on the clock of the check, which stands still between frames, so the scenario stood still for 600 s. Use `__check.wait(ms)` for real time;
  3. dressing every person of the campus first (`personReady` for each, through `import('/client/render/players.js')`, the same module as the page's): three views out of four give the same number every time, but « cafeteria over the shoulder » still goes from 210 k to 239 k. Still, person 70 is drawn or not, and person 63 at level 1 or 2.

Blocked: what still depends on time is in `client/people.js` (`update`: `room.now`, `built` one body per frame, `p.waited`, the levels of `lighter`). It needs a look inside it, with its owner, before the measure can be trusted. Meanwhile, the worst number of a view is the one to compare with the budget: « forecourt over the shoulder » reaches 284 562 triangles of 300 000.
