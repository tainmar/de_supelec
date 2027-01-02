---
title: On the lawns one sits in the grass
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: client/seated.js, client/people.js, client/chase.js, client/main.js, test/chase.test.mjs, client/render/memory.js, client/render/surface.js, client/render/world.js, test/memory.test.mjs, client/render/players.js, client/render/evening.js, test/shade.test.mjs, client/assets/models/players/gestures.glb, shared/campus.js, crates/sim/src/campus.rs, crates/server/src/people.rs, crates/server/src/town.rs, crates/server/src/ways.rs, crates/server/tests/day.rs, places/gif/people.json, places/README.md, tools/characters/build.mjs, tools/characters/seated.mjs, test/seated.test.mjs
after: life-outside
---

## What the player will see

On the lawns, most of the students sit in the grass: cross-legged, the arms round the knees, leaning back on their hands, or on their back with the hands under the head. Alone, by two or by three in a ring. One of them tells something with a hand, and sits up first if they were lying. Spoken to, they stay where they are and turn the head.

![Three who talk on a lawn, from four sides: cross-legged, leaning back, the arms round the knees, and on their back](img/on-the-grass.webp)

## Done when

- More than half of those on the lawns sit, and the three of a ring have room for their legs (`on_the_lawns_one_sits_in_the_grass` in `crates/server/tests/day.rs`, `test/seated.test.mjs`).
- Seen from two steps away, nothing goes through the ground or through another limb, on the smallest and on the tallest.
- Nobody jumps from one pose to another: they turn, squat, sit down, change, and squat again to get up. Nobody walks before they stand (`one_gets_up_from_the_grass_before_one_walks`).
- Spoken to, the face of somebody who sits is not behind the back of the player (`test/chase.test.mjs`).
- Their shadow is that of the pose they have, not of somebody who stands.
- The speech bubble and the name are over the head, not where it would be if they stood.
- Another place only needs `ground` in the `habits` of its `people.json`.

## Where it stands

The library of movements has nobody on the ground. The five poses are made in `tools/characters/seated.mjs` (`GROUND`), as those of the chairs: one writes where the hands, the knees and the feet go, and the limbs follow. They weigh 30 KB.

From a pose on the ground straight to standing, the whole body went up like a plank. In between there is now a squat (`squat`, half a second), and whoever arrives sits first and only lies down later. The server keeps them where they are meanwhile (`TURNS`, `GETS_UP` in `crates/server/src/people.rs`).

Seen from behind the player, somebody who sits was hidden by the player's back. While one speaks to them, on the ground or on a chair, the camera comes beside the shoulder and looks a little down (`client/chase.js`). It goes by where the player looks, never by what the camera sees: the first version came closer, lost sight of whoever sat, stepped back, saw them, and trembled. Whoever goes round them gets the other shoulder (« the camera makes up its mind once » in `test/chase.test.mjs`).

The shadow on the ground was drawn for somebody who stands: two legs and seventy units high, behind people who sat. For those on the ground it now follows nine of their joints (`poseShadow` in `client/render/evening.js`), for the same shader and no more triangles. Chairs keep the other one: under a table, or in the steps of a lecture theatre, nobody sees it.

The whole check passes (79 steps). On a phone: 310 draws and 284,000 triangles at most; the buffers are at 113.0 MB of 115. They had reached the limit: the walls sent two directions of their texture for each point, and the card now works out the second one from the first and the normal (`tangents` in `client/render/memory.js`), for 1.85 MB.
