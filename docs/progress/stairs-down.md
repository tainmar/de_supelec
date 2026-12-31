---
title: Going down the stairs, one walks down each step instead of jumping over them
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: shared/pmove.js, crates/sim/, client/feel.js, client/main.js, test/
---

## What the player will see

Going down a flight of stairs, the view goes down smoothly, step by step, as when one goes up: no little jumps from one step to the next.

## Done when

- Walking and sprinting down a flight of stairs of the campus, the player stays on the ground on every step: a test that walks down a real flight of the map says so, step by step.
- The view goes down without a jump, on a phone of 844 × 390 as on a computer.
- Going up, jumping and falling off a ledge are as before; `crates/sim` stays the twin of `shared/` (`crates/sim/tests/parity.rs`).

## Where it stands

Seen by a collaborator on a phone, on 31 December 2026: « quand on descend les escaliers il saute des marches ».

A lead, not checked: in `stepSlideMove` of `shared/pmove.js`, going up a step is handled, but going down nothing keeps the feet on the ground, so one falls from each step to the next. `StepSmoother` in `client/feel.js` smooths the view only while on the ground (`client/main.js`, `stairs.tick`), so the falls show.
