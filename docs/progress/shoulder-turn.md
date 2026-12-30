---
title: Keep the camera behind the player within budget on a half turn
status: in-progress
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

The camera swings around the player during the first turn. Compare its position when the object comes back with where it was tested. Check whether the temporary excursion makes distant objects behind walls lose their answers too soon.
