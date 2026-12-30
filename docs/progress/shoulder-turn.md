---
title: Keep the camera behind the player within budget on a half turn
status: done
merged: 2026-12-30 23:41
priority: P2
domain: performance
gpu: no
assignee: jeremk
files: client/render/occlusion.js, test/memory.test.mjs, tools/check/furniture.mjs
---

## What the player will see

Turning back while sprinting through the cafeteria with the default camera should cost no more than a phone can draw. Keep the display boards, tables and trees in place.

## Done when

- Check the cafeteria and forecourt sprints in both camera modes in `npm run check`. Keep the first-person checks and compare the first picture after each turn with the settled one.
- Keep both routes within the existing phone budgets, including 300,000 triangles and 320 draw calls. Check 844×390 and 915×412.
- Verify that scenery is still drawn immediately on returning near it or after a long move.

## Where it stands

The aim is to keep the default camera smooth on a phone.
Players should see the same scenery as soon as they turn back, with fewer hidden objects sent to the graphics card.

Reserved at `2d9fd32`. The full check passed 37 of 39 steps together. Slow arrival and reconnection both passed on rerun without edits. The former met five people. The interrupted download was eleve17. Both are tracked on separate tasks.

QA played the furniture scenario with `firstPerson = false` on both `04f6a61` and `32dcef4`. At the second turn in the cafeteria, feet at (312, −293, 278), yaw 200, both commits reached 396,585 triangles and 222 draws at 844×390, and 396,621 triangles and 225 draws at 915×412. Six and five frames respectively were over budget. The board stayed visible.

The camera swings around the player during the first turn. Measuring how far it went while it was facing away discarded the answer for distant scenery behind walls. Measure the distance when the object re-enters the view. Keep showing nearby objects immediately, even if a test is still in flight.

The new unit test failed on the short return before the change. A first pass left eight objects hidden in the weight room after facing the mirror and turning back. Clear the answer for nearby objects as soon as they leave the view. The mirror test passes again.

The two sprints now run in both camera modes. With both modes in sequence the cafeteria peak in the default view went from 396,585 to 259,081 triangles at 844×390 and from 399,123 to 258,829 at 915×412. The forecourt costs more in first person in this run, 220,612 and 247,324 instead of 210,551 and 220,451. It costs less in the default view. All four routes are below the same limits.

## Proof

- Independent QA approved `6ffe07a` with a small visual reservation. Graphics, fluidity and stability scored 4/5. Fun, readability and touch controls are unchanged.
- `npm run check -- --against origin/main --gpu` passed 40/40 steps, 156 Rust and 219 JS tests, 11 views and the eight budgets. The highest counts were 244 draws and 293,724 triangles.
- [Before](img/shoulder-before.webp) and [after](img/shoulder-after.webp) at the second turn. The board and tables stay visible. A [distant tree](tree-through-window.md) fills in 48 pixels after three frames. The mirror worked at both sizes. All 14 old answers were discarded after a move of 260 units.
- Two visitors turned with the mouse while sprinting on the forecourt and in the cafeteria with about 100 ms of delay. Both players reached the next round in a private game. The existing [view after elimination](death-camera.md) still clips the body. Real phone speed, touch comfort and sound remain unverified.
