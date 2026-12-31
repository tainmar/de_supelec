---
title: When the guide waits, the way to them shows on the floor
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/server/src/guide.rs, crates/server/tests/guide.rs, client/
---

## What the player will see

A newcomer who stays far behind the guide, at the top of the stairs that turn, sees after some seconds a line of light on the floor, from their feet round the railing to the guide, and follows it.

## Done when

- `whoever_walks_towards_the_guide_gets_round_every_corner_to_the_pitch`, with a newcomer who never comes closer, holds at 160 behind and straight towards the guide: the test bot follows what is shown, as a player would.
- Nothing shows for whoever follows the guide: only after the guide has waited some seconds for somebody hidden.
- Readable on a phone of 844 × 390, and not over the budgets.

## Where it stands

From [guide-round-corners](guide-round-corners.md): up to 130 behind, everybody gets there; at 160, whoever heads straight for the guide stays against the railing near `27 3440 273`, and no way of waiting or going back changes it. The server knows the way (`back`, `towards` in `crates/server/src/ways.rs`): it could send its next points while the guide waits.
