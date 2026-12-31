---
title: When the guide waits, the way to them shows on the floor
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/server/src/guide.rs, crates/server/src/ways.rs, crates/server/tests/guide.rs, client/guide.js, client/render/trail.js, test/guide.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

A newcomer who stays far behind the guide, at the top of the stairs that turn, sees after some seconds a line of light on the floor, from their feet round the railing to the guide, and follows it.

## Done when

- `whoever_walks_towards_the_guide_gets_round_every_corner_to_the_pitch`, with a newcomer who never comes closer, holds at 160 behind and straight towards the guide: the test bot follows what is shown, as a player would.
- Nothing shows for whoever follows the guide: only after the guide has waited some seconds for somebody hidden.
- Readable on a phone of 844 × 390, and not over the budgets.

## Where it stands

From [guide-round-corners](guide-round-corners.md): up to 130 behind, everybody gets there; at 160, whoever heads straight for the guide stays against the railing near `27 3440 273`, and no way of waiting or going back changes it. The server knows the way (`back`, `towards` in `crates/server/src/ways.rs`): it could send its next points while the guide waits.

Now, once the guide has been out of sight for three and a half seconds, the server sends the way to them (`way_to_show`), and again twice a second as the newcomer walks, until they see each other. The page draws it (`client/render/trail.js`): golden strokes that run towards the guide, laid on every step of the stairs, one draw call. « Suis la lumière au sol » is written at the top of the screen and not at the bottom, where it would hide the floor.

## Proof

- `whoever_stays_behind_a_railing_finds_the_way_shown_on_the_floor`: a newcomer who goes straight towards the guide and never comes closer than 110, 130, 160 or 190. Before, all four stayed against a railing until the guide gave up; now they are at the pitch after 81 to 95 seconds.
- Nothing shows for whoever follows, from 60 to 160 behind: `whoever_walks_towards_the_guide_gets_round_every_corner_to_the_pitch` looks at it too.
- The scenario `newcomer` stops on those stairs, thumbs only, waits for the line and follows it.
- [On the stairs](img/guide-line.webp), on a phone.
- `npm run check` with the graphics card, against `dev`: 53 steps of 53, no more draw calls nor triangles than before, one more file.
- Laying the line on the floor takes 0.3 ms for 25 metres of it, twice a second.
