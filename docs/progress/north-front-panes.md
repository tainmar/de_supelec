---
title: The panes of the north front, left wing, reflect the sky again
status: ready
priority: P3
domain: graphics
gpu: yes
assignee: none
files: tools/scene/shines.mjs, client/render/probes.js, client/assets/light/shine.webp, client/render/fine-print.js, test/probes.test.mjs
---

## What the player will see

In front of the north entrance, the windows of the wing on the left catch the sky, as they did before `reflections-pushed-out`. In the kitchen of the restaurant, ranges and pots are steel with a highlight, no longer a flat violet grey.

## Done when

- From (700, 5400, 160) towards (1000, 4300, 400), in medium quality, the panes of the left wing are at least as bright as before (149 now, 164 before, on average over the wing).
- No pane outdoors takes its reflection from a panorama that a wall hides from it, and a test says so.
- Ranges and tray stand near (50, -257, 50) and (391, -440, 45) reflect a panorama of their own room.
- Still 144 panoramas, and the views that `reflections-pushed-out` made better do not change.

## Where it stands

Not started. Found by the QA of `reflections-pushed-out`. The panes of the wing take all of their reflection from the panorama at (2525, 5187, 202), behind the wall at x = 2000. Before, they took the one on the roof, at (-1173, 4286, 502), which sees them. The nearest panorama of the kitchen is now 337 units away instead of 149.

Ideas: refuse a panorama that does not see the pane, or place one on the side of the forecourt. The panoramas alone are taken again in a few seconds: `node tools/scene/probes.mjs`.
