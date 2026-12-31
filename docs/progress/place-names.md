---
title: The south doors are not « Extérieur »
status: done
priority: P3
domain: bugs
gpu: no
assignee: OrqueStoique21
merged: 2026-12-31 16:30
files: shared/places.js, test/campus.test.mjs
---

## What the player will see

The right name under the small plan, everywhere inside the school.

## Done when

- (-662, 822, 17) is no longer « Extérieur », nor (-512, 822, 17) « Cour intérieure », nor the doors of the south entrance « Extérieur ». The corridor and the stairs that lead to « La fosse » went to `la-fosse-way`.
- A test walks over the floors of the school every 100 units: none under a roof is « Extérieur ». What has no known name takes that of its wing. No name is invented.

## Where it stands

Serves: a campus true to the real school, where one knows where one is. The player will see, under the small plan, the name of the place they stand in, and never « Extérieur » under a roof.

Started on 31 December 2026. The names feed `crates/` too: run the parity test.

Every spot a player can reach in the school (east of `LIGHT.school`), every 32 units, was looked at: 886 of them were under a roof without a name, in four groups.

- **The south entrance**, its doors and the sides of its hall: « Entrée sud » now goes from Ferrié to Blondel (x from -320 to 418). Its middle, which `plan.test.mjs` uses, does not move.
- **Ground floor of wing E** (plan `E1-…`): the corridor to the gym room and the rooms of tutorials, and the ground floor under the gallery of the gym, which was « Cour intérieure ». No name of its own is known; it is the floor of the RU, which the game already calls « Sous-sol », so it takes that name, from the west wall (x = -1521) on: the lawn along the front stays outdoors.
- **The way to La fosse**, on both floors: left to `la-fosse-way`. Any place there stretches the large plan of the school, and its name is not known yet.
- **A corner between Mesny and the cafeteria**, around (-992, -1280 to -1344, 237): « Aile ouest » reaches it.

« Sous-sol » was already skipped by `tools/map/paths.mjs`, like « Aile ouest » and « Aile est », and `maps/campus.paths.json` comes out the same, so nobody walks to them. The Rust copy in `crates/sim/src/campus.rs` follows; the parity test passes. Two spots at the poly stay without a name, outside the school. The test leaves out the way to La fosse, which `la-fosse-way` will name.

The new test in `test/campus.test.mjs`, which walks every 48 units, failed on `dev` and passes now.

The QA refused a first version on 31 December 2026: its rectangle began west of the wall, and 102 spots on the lawn were named, which the test did not see as it only looked under a roof; and « Aile E », after the plan, read as « Aile est » on the same screen, for the west side. The test now also checks that nothing under the sky is « Sous-sol », and fails on the rectangle of before.

## Proof

- Every reachable spot of the school, every 32 units, from `dev` to this branch: 81 « Extérieur » → « Entrée sud », 408 « Extérieur » → « Sous-sol », 382 « Cour intérieure » → « Sous-sol », 7 « Extérieur » → « Aile ouest », all under a roof; no spot under the sky changed name.
- The new test of `test/campus.test.mjs` fails on `dev`, fails with the rectangle of the first version (the lawn), and passes. The parity test of `crates/sim` passes. `maps/campus.paths.json` comes out the same.
- `npm run check`: ✔ 48 steps, all is well (682 s), budgets unchanged (244/320 draws, 267,000/300,000 triangles).
- QA: refused once (the lawn, « Aile E » beside « Aile est », a criterion left open), then approved: lisibilité 4, fluidité 4, stabilité 4; plaisir, touch and graphics unchanged. Played at 844x390 and 915x412 against the version online.
- Not checked: a real phone. The way to La fosse waits in `la-fosse-way`.

