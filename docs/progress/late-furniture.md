---
title: Furniture is there before one sees it
status: in-progress
priority: P3
domain: bugs
gpu: no
assignee: jeremk
files: client/render/occlusion.js, client/render/sight.js, client/render/props.js, test/memory.test.mjs, tools/check/index.mjs, tools/check/furniture.mjs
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

Start with a delayed answer in the mock graphics card in `test/memory.test.mjs`, then reproduce on the two routes before changing the renderer. The camera can move while a question is pending in `Occlusion.update`. Check the first frame back in view before trusting the old answer. Keep the route test separate from the network and football changes in open pull requests.

QA once saw the gym logo missing in high quality, then could not reproduce it in nine runs. High quality bypasses the occlusion queries. Check it separately before attributing that report to the same cause.
