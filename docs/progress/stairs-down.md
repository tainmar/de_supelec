---
title: Going down the stairs, one walks down each step instead of jumping over them
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 19:42
files: shared/pmove.js, shared/sim.js, crates/sim/, test/campus.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

Going down a flight of stairs, the view goes down smoothly, step by step, as when one goes up: no little jumps from one step to the next.

## Done when

- Walking and sprinting down a flight of stairs of the campus, the player stays on the ground on every step: a test that walks down a real flight of the map says so, step by step.
- The view goes down without a jump, on a phone of 844 × 390 as on a computer.
- Going up, jumping and falling off a ledge are as before; `crates/sim` stays the twin of `shared/` (`crates/sim/tests/parity.rs`).

## Where it stands

Seen by a collaborator on a phone, on 31 December 2026: « quand on descend les escaliers il saute des marches ».

As in CS 1.6, nothing kept the feet on the ground on the way down: one fell from each step to the next, more than half of the time in the air. `StepSmoother` (`client/feel.js`), which smooths the view on the way up, only works with the feet on the ground.

- On the campus, after each move, the feet go down to the step below when it is no lower than a step can be (`stepDown` in `shared/pmove.js`, `step_down` in `crates/sim/src/pmove.rs`). The view then goes down as gently as it goes up, without any other change.
- In a match nothing changes: one falls from each step to the next, as in CS 1.6. One still jumps and falls off a ledge everywhere.
- `crates/sim/tests/parity.rs` did not go down any stairs: it said nothing when only the browser kept the feet on the steps. It now walks down those of the RU at three speeds, with and without a weapon.

## Proof

Down the stairs of the RU, on a phone of 844 × 390 (`npm run check -- --gpu --only scenarios:stairs`):

| | before | now |
|---|---|---|
| in the air, at a walk | 110 of 182 ticks | 0 of 182 |
| in the air, in a sprint | 66 of 91 ticks | 0 of 85 |
| largest move of the view in a tick, at a walk | 5.6 units | 3.0 (3.1 on the way up) |
| the same in a sprint | 8.3 units | 5.6 (5.8 on the way up) |

- `test/campus.test.mjs` walks, runs and sprints down three flights of the map, the RU, the north entrance and the fosse, and counts the ticks in the air: 208 of 421 without this change.
- Judged by another agent on 31 December 2026: approved, no defect found. Four flights and the bank of the wood, forwards, backwards, sideways, crouched: no tick in the air. 2,113 random walks over the campus: nobody stuck. 72,000 armed ticks on two maps: none differs from before. With 60 to 100 ms of delay each way, the server pulls the player back by 7 to 15 units at most, 4 to 18 before.
- Not checked: a real phone.
