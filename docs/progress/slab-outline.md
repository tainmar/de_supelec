---
title: The slab of the sports grounds without a dark outline, and grass with some grain beside the slabs
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: tainmar
files: client/render/trim.js, client/render/world.js, test/trim.test.mjs
after: earth-shoulder
---

## What the player will see

The slab of the sports grounds sits in its lawn, without a line drawn around it. Beside the paths, the grass that goes down to the lawn looks like the lawn, even from above.

## Done when

- From `-2500 -2480`, looking at the sports grounds with yaw 180, the edge of the slab is no darker than the lawn in the shade beside it.
- From `-130 -2850 201`, yaw 0, pitch 50, the face of grass (`turf`) has the tint of the lawn, and some grain.
- No more triangles than today in the worst outdoor view.

## Where it stands

Found by the QA of `earth-shoulder` on 31 December 2026. `creep` only works along `red_concrete`: the sports slab has another surface, and shows its bare side. From above, `turf` averages (160, 147, 53) against (159, 159, 74) for the lawn, and varies by 3 against 20 to 26: it is a plain colour of the palette, without a texture.
