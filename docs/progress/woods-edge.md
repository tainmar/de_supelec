---
title: No row of dots in the sky above the woods, and no line on the blue sign of Rennes
status: done
priority: P2
domain: bugs
gpu: no
assignee: tainmar
merged: 2027-01-02 03:24
files: client/render/world.js, client/render/materials.js, client/objects/outdoors.js, test/woods.test.mjs
after: rennes-entrance
---

## What the player will see

Outdoors, at Gif, Rennes and Metz, the sky is clean above the woods that close the campus: today a fine dotted line runs along them, from one end to the other, as if a wire hung there.

## Done when

- No dotted line above the woods, near or far, on the three campuses and in the match.
- The woods themselves look as before, foot and tops, and their shade on the ground too.
- No pale line crosses the blue sign at the entrance of Rennes.
- No more draws, triangles or files than today.

## Where it stands

Seen by the QA of `rennes-entrance`. The picture of the woods repeated upwards as well as sideways: at the very top of each panel, the browser mixed in the row below it, which is the foot of the trees.

- The picture now repeats sideways only (`loadWoods` in `client/render/materials.js`). A panel used the part of it just under the picture, which was the same thing while it repeated: `heightOn` brings it back within. Without that, every wood became a brown wall.
- The post of the signs stops under the disc.

![Before, and after](img/woods-edge.webp)

## Proof

- `npm run check`: all well, in two parts, for the machine restarted before the last steps. Same draws, view by view.
- The `qa` agent accepted (graphics 5) after more than 40 views at Gif, Rennes, Metz and in the matches, and saw the new tests fail without the change.
- Left, as before: a thin vertical line at the free end of some panels (Metz, from −59130, −1000), and a slit between two panels at the north-east corner of Gif, far from where one can stand.
- Not checked: a real phone, the woods while walking.
