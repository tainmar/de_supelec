---
title: Furniture is there before one sees it
status: done
merged: 2026-12-30 22:23
priority: P3
domain: bugs
gpu: no
assignee: jeremk
files: client/render/occlusion.js, test/memory.test.mjs, tools/check/index.mjs, tools/check/furniture.mjs, docs/progress/img/late-furniture-before.webp, docs/progress/img/late-furniture-after.webp
---

## What the player will see

No more chair or tree that appears two pictures late when one turns while sprinting.

## Done when

- A sprint with half turns through the cafeteria and the forecourt, drawn picture by picture: nothing appears inside the view.
- The draw calls stay within `tools/check/budgets.json`.
- The scenario stays in `npm run check`.

## Where it stands

The aim is to keep the campus steady when a visitor turns quickly on a phone.
Chairs and trees should already be in the first picture that shows their place.

Reserved from `04f6a61`. The whole check passed 36/38 together. Reconnection and the slow arrival passed separately on the same commit, with six people in the last arrival. See `load-after-cut` and `slow-arrival-crowd` for the intermittent failures.

Sprint diagonally by the cafeteria display boards. The papers and pins used to float in mid-air on turning back.
On the first frame back, both `dev` and `origin/main` lose the board. A full query cycle later, 33.52% of the view changes.
The [before](img/late-furniture-before.webp) and [after](img/late-furniture-after.webp) pictures show that first frame.

Discard an old answer, even a pending one, when a nearby object leaves the view. Keep the distance test for far scenery.
Invalidating everything at once reached 396,029 triangles. Limiting immediate redrawing to the nearest 512 units keeps
both sprints under budget. The unit test covers both an answer in flight and one already read before turning.
The phone check renders 48 frames per route. On both turns it compares the first frame with the same view 12 draws later
with the clock nearly stopped. A full cycle keeps the next turn on the same query schedule.

The default camera's extra cost on the same turn is tracked in [shoulder-turn](shoulder-turn.md). QA measured the same peak on both commits.

## Proof

- Independent QA approved `32dcef4`. Readability, graphics, fluidity and stability scored 4/5. Fun and touch controls are unchanged.
- `npm run check -- --against origin/main --gpu` passed 40/40 steps, 156 Rust and 216 JavaScript tests, and all eight budgets. Across the suite, the peak was 244 draws and 296,943 triangles.
- In the first-person sprint, 0.14% of the cafeteria view changed at 844×390 and 0.23% at 915×412. The forecourt measured 0.00% on both phones. At most 242 draws and 247,607 triangles across these runs. QA also played at low quality, tried nearby angles, and saw the logo on the far wall of the gym in high quality.
- Two visitors walked and turned with keyboard and mouse under about 100 ms of latency. The display boards stayed visible. The private match reached round two on both screens. The existing [view after elimination](death-camera.md) still clips the body. No physical phone measurement.
