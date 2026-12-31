---
title: Follow the guide without looking for them
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: OrqueStoique21
files: crates/server/src/guide.rs, crates/server/src/ways.rs, crates/server/tests/guide.rs, tools/map/paths.mjs
---

## What the player will see

A newcomer who only holds the stick towards the guide gets to the pitch, even from far behind, and nobody stays in a corner of the stairs.

## Done when

- `whoever_walks_towards_the_guide_gets_round_every_corner_to_the_pitch` holds for people who stay 60 to 160 units behind, straight towards the guide or in their steps, and also for those who never walk up to a guide who waits.

## Where it stands

Serves: a first minute where the newcomer is never lost. The player will see the guide take them to the pitch even when they stay far behind.


Repaired with the lab (`power-lab`), for whoever comes closer when the guide waits: 100 visits out of 100 get to the pitch, with 60 to 160 units in between, straight towards the guide or in their steps. Before, only those who stayed 60 units behind, or walked in the steps of the guide, did: 60 out of 100.

- The ways of the campus go straight on for a few steps past an opening before they turn (`straightOn` in `tools/map/paths.mjs`).
- The guide stops before a corner hides them, waits, then goes on slowly (`AHEAD`, `PATIENCE` in `crates/server/src/guide.rs`).

What is left:

- Somebody who stays 160 units behind and never comes closer is still caught by the railing of the stairs, as before.
- The guide takes 15 to 30 seconds more in all for somebody who follows straight towards them from afar.

Ideas: draw the way on the floor for a moment, or an arrow, when the guide has been waiting for some seconds.
