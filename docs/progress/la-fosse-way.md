---
title: The way to La fosse has its name under the small plan
status: blocked
priority: P3
domain: bugs
gpu: no
assignee: none
files: shared/places.js, crates/sim/src/campus.rs, client/plan.js, test/plan.test.mjs, test/campus.test.mjs
---

## What the player will see

Under the small plan, the name of the corridor and the stairs that lead from the great hall to « La fosse », instead of « Extérieur ».

## Done when

- The corridor and the stairs that lead to « La fosse » (2300, 3580, 237) are no longer « Extérieur »: from (1619, 3400) to (3800, 3990), at every height, the small plan gives a name, and `test/campus.test.mjs` no longer leaves that rectangle out.
- The large plan of the school keeps its size: `test/plan.test.mjs` passes unchanged, or its owner agrees with what changes.

## Where it stands

Split from `place-names` on 31 December 2026, with its last criterion. Two things block it:

- **The name.** The plan only says wing B (`B1-…`, `B2-…`), and a letter reads badly beside « Aile est » (the QA of `place-names`). Asked to Justin in #138: what did people call it?
- **The large plan.** `areaOf()` in `client/plan.js` frames the school on every place that begins west of `WING` (3000). A place for this corridor reaches 3800: the frame grows east and the school gets smaller. Named « Aile B », after the plan, from 1619 to 3800, four tests of `test/plan.test.mjs` failed (« the north to the right, over half of the panel », among them). Cut in two at 3000, they still failed. Counting a place that *reaches* east of `WING` as the end of a wing made three others fail, which hold that La fosse is the only one. Somebody who owns the plan has to say which way to go.
