---
title: The windows of the school with their thin rows of glass, and their posts by two
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: client/render/trim.js, client/render/fronts.js, client/render/textures.js, test/trim.test.mjs
after: school-fronts
---

## What the player will see

From outdoors, bands of windows closer to the real ones: thin rows of glass that take the sky above and under the two pale rails, and posts that go by two, a wide one and a thin one.

## Done when

- On every front of the school, the rows above and under the rails are glass and reflect like the panes do; on photos taken from the ground, they do.
- The posts go by two, a wide one then a thin one, at the same pace on the closed fronts and before the open rooms.
- No more draws than today, and the views of `npm run check` stay within the budgets.

## Where it stands

Seen on photos of the north front while doing `school-fronts`: in the game these rows are dark panels, and all the posts are alike. `FRONT` and `openRooms()` in `trim.js` draw them, over the texture `facade`.
