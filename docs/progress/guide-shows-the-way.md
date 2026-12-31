---
title: When the guide waits, the way to them shows on the floor
status: done
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/server/src/guide.rs, crates/server/src/ways.rs, crates/server/tests/guide.rs, client/guide.js, client/render/trail.js, test/guide.test.mjs, tools/check/scenarios.mjs
merged: 2026-12-31 21:17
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

The mark over the head of the guide moves over the line meanwhile: towards the guide, it led against the wall in between. Where no way starts, against the wall of a class for instance, the line first goes back by the newcomer's own steps, to the last place beside one of the ways of the campus. The strokes stay where they are on the floor while the guide walks on.

The first QA (31 December 2026) refused it. Where no way led, the server looked for one at each step, forty times the work of a visit: now four seconds later at the soonest, and a test counts. In the classes beside the way, whoever walked against the wall had no line: hence their own steps. The strokes jumped twice a second, the words lay on the invitation to a match, and the line showed with the guide in plain sight.

The second one refused it too: once moved up, « Passer » was under the zone of the thumb that turns the view, and did nothing while the line showed. The scenario `newcomer` now looks, at each step, at what a finger meets there. The third one approved it.

Left as it is: more than 900 units away while the guide waits at the door, the visit ends (`LET_GO`, older than this).

## Proof

- `whoever_stays_behind_a_railing_finds_the_way_shown_on_the_floor`: a newcomer who goes straight towards the guide and never comes closer than 110, 130, 160 or 190. Before, all four stayed against a railing until the guide gave up; now they are at the pitch after 81 to 95 seconds.
- `from_the_wall_of_a_room_beside_the_way_the_line_goes_back_by_their_own_steps`, in two rooms: at the pitch after 91 and 96 seconds. `where_no_way_leads_it_is_not_looked_for_all_the_time`.
- Nothing shows for whoever follows, from 60 to 160 behind: `whoever_walks_towards_the_guide_gets_round_every_corner_to_the_pitch` looks at it too.
- The scenario `newcomer` stops on those stairs, thumbs only, waits for the line and follows it.
- [On the stairs](img/guide-line.webp), on a phone.
- `npm run check` with the graphics card, against `dev`: 53 steps of 53, no more draw calls nor triangles than before. The line is one more file, for newcomers only.
- Laying the line on the floor takes 0.3 ms for 25 metres of it, twice a second.
- QA, third pass: approved, 4 everywhere, at 667x375, 844x390 and 915x412, and on a computer without touch. Three visits of three found the line again after walking off while the guide waited at the door; nothing showed in two normal visits.
- Not checked: a real phone, the sound, two newcomers whose lines show at the same moment.
