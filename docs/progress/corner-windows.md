---
title: The corner windows of Mesny and Boucherot with their bars
status: done
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
merged: 2027-01-01 11:25
files: client/render/fronts.js, client/render/trim.js
---

## What the player will see

The two lecture theatres with the same window frames as the rest of the front.

## Done when

- The corner windows of Mesny and Boucherot have posts and rails, inside and outside.
- `test/trim.test.mjs` covers them.

## Proof

Found on 1 January 2027 by a former student, who walked along the south side on a phone: see [first-remarks-on-rennes](first-remarks-on-rennes.md) and its picture. Nine large windows of the two pairs of lecture theatres had no bars, at their corners under the canopies and where a pier stands between two windows. `windows()` in `trim.js` now frames each opening between two piers, and follows a front into bare or painted concrete beside one of its piers. A test in `test/trim.test.mjs` measures the distance between two bars of the seventeen windows; it fails with the rule of before.

## Where it stands

Serves: a campus true to the real school, that looks natural. The player will see the two lecture theatres framed like the rest of the front, instead of two plain panes at their corners.


Seen by the QA of the new version: these two windows are plain panes. They turn a corner, which `fronts.js` does not handle.

Looked for on 31 December 2026, for an hour, without finding which two windows these are. Blocked until whoever saw them gives the place and the direction of the view, as in `tools/check/views.json`.

What was seen, drawn with the graphics chip at medium quality:

- **West front of Mesny** (x = -1856), from (-2150, -930, 237) looking east: the band of windows has its posts and rails up to the corner. The north-west corner is a solid pier (faces 3010 and 3022), and north of it the front is open under the canopy, with no glass to frame.
- **The corners on the forecourt**, from (-850, -2330, 205) at 130° and (950, -2330, 205) at 50°: the bands of Mesny and Boucherot have their bronze posts and their rails up to the corner, and the rails stop at it.
- **The panes of `glassblue`** in `maps/src/amphis.map` that turn a corner: the south front of the wings beside the theatres (y = -2107, x from -1059 to -719 and from 817 to 1157), against their sides (x = -1078 and 1176, y from -2091 to -1811). That may be them: their glass is a face of the map and not a window that `fronts.js` finds, so nothing frames it. Not confirmed by a picture.
- `windows()` in `trim.js` frames a true opening only between two `facade` walls of one plane, one under it and one over it, 88 units apart (`PAINTED.facade.high` of a tile of 200). An opening that turns a corner is in two planes, and none of its sides has that pair.

