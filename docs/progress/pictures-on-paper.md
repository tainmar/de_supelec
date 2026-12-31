---
title: The posters, the boards and the menus are never empty
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/render/props.js, client/render/lists.js, client/objects/cafe-print.js, client/objects/old-pc.js, tools/check/inject.js, tools/check/index.mjs, tools/check/views.mjs
merged: 2026-12-31 20:15
---

## What the player will see

Every poster, every notice board and every menu, each time they come.

## Done when

- Every picture that the page draws and sends once to the graphics card is drawn on `paper` (`client/render/memory.js`), as the mural and the logos are.
- The check reads the errors of the second pages too (`onABadNetwork` in `tools/check/scenarios.mjs`), and 300 arrivals on the campus report no empty picture.
- The arrival takes no longer than before on a slowed processor.

## Where it stands

Found by the QA of `black-mural` on 31 December 2026: in one arrival out of 354, the page said that two sheets had been sent empty, that of the posters and boards and that of the cafeteria. Both were sent at once, but drawn on ordinary canvases: sending at once is not enough. Never caught again, and there is no picture of it.

- Eight pictures were drawn that way: the sheet of the posters and boards, that of the cafeteria, the screen of the old computer and the five panels of the lists. All are on `paper` now. In `client/render/lists.js` it is one line, that `list-logos-after-cut` (#97) does not touch.
- The check now says so by itself: a canvas that the page empties once it is sent, without being on `paper`, is an error, as an empty one is.
- What the check says of a page goes through its console: it is read on the second pages as well, those of the scenarios with a bad network, and no longer on the first one only.

## Proof

The fault can now be seen at will: the browser empties an ordinary canvas when the graphics card is full. With 22 GB of its 24 taken by something else, the same nine steps of the check, played by turns:

| | steps where a picture was sent empty |
|---|---|
| before | 3 of 9, then 4 of 9 |
| now | 0 of 9, twice |

- 300 arrivals on the campus: no empty picture.
- The arrival on a processor made four times slower, four times each by turns: 14.86 s, 14.77 before. Within 1 %.
- `npm run check` with the graphics card: 53 steps of 53.
- QA of 31 December 2026, approved: in 14 views of the boards, the lists, the old computer, the cafeteria and the restaurant, 0.3 % of the picture changes at most, and the new error complains about nothing wrongly.
