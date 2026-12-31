---
title: One wall, one light: the cuts of the map no longer show
status: done
merged: 2026-12-31 04:45
priority: P2
domain: graphics
gpu: yes
assignee: JustinPar
files: tools/scene/joins.mjs, tools/scene/finish.py, tools/scene/bake.mjs, client/assets/light/walls.webp, test/joins.test.mjs, tools/check/scenarios.mjs
---

**The goal it serves:** a beautiful campus. A plain wall crossed by straight lines of another shade looks cheap, and tells how the map is built.

## What the player will see

Walls lit in one go, from one end to the other. Until now the light had a small step wherever two blocks of the map meet: rectangles, slightly lighter or yellower than what is beside them.

## Done when

- At three quarters of the cuts in the walls, the light is the same on both sides, to 1 %, before compression.
- A real shadow along a cut stays where it is: a partition, the edge of a roof.
- A phone downloads half a megabyte more at most.
- The check measures it, and failed with the light of before.

## Where it stands

- The map cuts a wall wherever another block touches it, and each piece was cleaned of its noise alone. `tools/scene/joins.mjs` finds the samples that lie side by side on both sides of a cut, with nothing between them. `join`, in `finish.py`, makes each side go half of the way, less and less over some samples.
- Compression put a part of the steps back: `walls.webp` is saved with a quality of 93 instead of 85, 1.14 MB instead of 0.74.
- Measured in the browser by the scenario `stripes`, after compression, at 256,742 places along the cuts: half of them have a step under 3.2 % (4.6 % before), three quarters under 8.2 % (11.9 % before). It fails with the light of before.
- On its own, from what Blender has already computed: `node tools/scene/bake.mjs` does all, `finish.py` alone takes 25 seconds.

## Proof

- QA of 31 December 2026: approved. 54 places in medium quality and 26 in high, before and after. Blind, 32 pictures: the new light chosen 14 times out of 17, no preference for the others.
- Real shadows stay where they were. The other pictures of the light, the draws, triangles and textures do not change; 8.43 MB to arrive instead of 8.03.
- To be confirmed on a real phone, with the next benchmark.

## Not done

- Faces of the same wall could share one place in the picture of the light: no join to make, and a smaller file. It changes `client/render/fine-layout.js`, and needs the whole light again.
