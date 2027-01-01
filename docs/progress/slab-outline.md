---
title: The slab of the sports grounds without a dark outline, and grass with some grain beside the slabs
status: done
priority: P3
domain: graphics
gpu: no
assignee: tainmar
files: client/render/trim.js, client/render/world.js, test/trim.test.mjs
after: earth-shoulder
merged: 2027-01-01 10:20
---

## What the player will see

The slab of the sports grounds sits in its lawn, without a line drawn around it. Beside the paths, the grass that goes down to the lawn looks like the lawn, even from above.

## Done when

- From `-2500 -2480`, looking at the sports grounds with yaw 180, the edge of the slab is no darker than the lawn in the shade beside it.
- From `-130 -2850 201`, yaw 0, pitch 50, the face of grass (`turf`) has the tint of the lawn, and some grain.
- No more triangles than today in the worst outdoor view.

## Where it stands

Found by the QA of `earth-shoulder` on 31 December 2026. `creep` only works along `red_concrete`: the sports slab has another surface, and shows its bare side. From above, `turf` averages (160, 147, 53) against (159, 159, 74) for the lawn, and varies by 3 against 20 to 26: it is a plain colour of the palette, without a texture.

Now the lawn itself climbs to the edge: `bank()` in `trim.js` gives four corners for each piece of slope to the face of lawn beside it, and `world.js` draws them with that face, so with its photo and its light, in the same draw. It does so along `red_concrete` where the lawn is lower, and around the track and the courts. The colour `turf` is gone.

## Proof

Measured on an emulated phone, medium quality:

- From `-2500 -2480`, yaw 180: the darkest pixel of the edge averages 176 in luminance, against 66 before; the darkest of the lawn beside it, 167.
- From `-130 -2850 201`, yaw 0, pitch 50: the face of grass averages (154, 153, 70) and varies by 21 to 27; the lawn beside it, (154, 153, 68) and 20 to 26.
- Triangles, before then after: 140 865 and 136 211 from `-2500 -2480`; 186 147 and 182 370 from `-307 -3050`; 166 334 and 163 323 from `-7100 -2500`. Draws do not change. Several steps of the slope are one face wherever the lawn is straight.

![The running track and the forecourt: before on the left, after on the right](img/slab-outline.webp)

A new test follows the edges of the sports grounds and fails where the grass does not reach them. Rennes has none of these surfaces.

Left to do on a machine with a big graphics card: nothing urgent. The baked light does not know of the grass that climbs; it takes the light of the lawn it comes from.

Judged by the QA on 1 January 2027: approved, graphics 4, fluidity 5, stability 5. What it saw beside this task is in `more-edges`. `npm run check`: 64 steps, all well; 301 draws and 284 k triangles at worst. Not measured on a real phone.
