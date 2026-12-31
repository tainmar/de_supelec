---
title: The posters, the boards and the menus are never empty
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: client/render/world.js, client/render/props.js, client/render/cafe-print.js, client/render/lists.js, tools/check/scenarios.mjs
---

## What the player will see

Every poster, every notice board and every menu, each time they come.

## Done when

- Every picture that the page draws and sends once to the graphics card is drawn on `paper` (`client/render/memory.js`), as the mural and the logos are.
- The check reads the errors of the second pages too (`onABadNetwork` in `tools/check/scenarios.mjs`), and 300 arrivals on the campus report no empty picture.
- The arrival takes no longer than before on a slowed processor.

## Where it stands

Not started. Found by the QA of `black-mural` on 31 December 2026: in one arrival out of 354, the page said that two sheets had been sent empty, that of the posters and boards and that of the cafeteria. Both are sent at once, but drawn on ordinary canvases: sending at once is not enough. Never caught again, and there is no picture of it.

The panels of the lists (`client/render/lists.js`) wait for `list-logos-after-cut` (#97), which changes that file.
