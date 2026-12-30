---
title: Furniture is there before one sees it
status: ready
priority: P3
domain: bugs
gpu: no
assignee: none
files: client/render/occlusion.js, client/render/sight.js, client/render/props.js
---

## What the player will see

No more chair or tree that appears two pictures late when one turns while sprinting.

## Done when

- A sprint with half turns through the cafeteria and the forecourt, drawn picture by picture: nothing appears inside the view.
- The draw calls stay within `tools/check/budgets.json`.
- The scenario stays in `npm run check`.

## Where it stands

Not started. Seen once by the QA in high quality, and never again in nine more runs: the logo of the gym missing from the picture. Perhaps the same delay. What is hidden is asked to the graphics card, whose answer comes about two pictures late. Widen what is drawn on the side one turns to.
