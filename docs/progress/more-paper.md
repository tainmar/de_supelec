---
title: The lamps, the leaves and the shadows on the ground are never empty either
status: ready
priority: P3
domain: bugs
gpu: no
assignee: none
files: client/render/lamps.js, client/render/trees.js, client/render/materials.js, client/render/world.js, client/render/cafeteria.js, client/render/marks.js, client/render/players.js
---

## What the player will see

A lamp that always shines, leaves that are always there, whatever else the computer has open.

## Done when

- The small pictures that the page draws once and keeps are drawn on `paper` (`client/render/memory.js`), or it is said here why one cannot be.
- With the memory of the graphics card nearly full, nine steps of `npm run check -- --gpu` report no empty picture, twice.
- The arrival takes no longer than before on a slowed processor.

## Where it stands

Read by the QA of `pictures-on-paper` on 31 December 2026, never seen in the game. The browser empties an ordinary canvas when the graphics card runs short. The posters, the boards and the lists are on `paper` since then, and the check complains about any other picture that is emptied once sent. These are not emptied, so nothing says it: the lamps, the leaves of the trees, the shadows under the furniture, the pizza oven, the marks of the bullets.
