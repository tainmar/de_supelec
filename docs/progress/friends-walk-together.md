---
title: Friends who walk together
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: crates/server/src/people.rs, crates/server/tests/campus.rs, crates/server/tests/day.rs
---

## What the player will see

Two or three students who leave a place together, side by side, and stay together where they arrive. Today everybody walks alone, and those who stand in the main hall are nearly always alone there: one hears a conversation in it 6 % of the time, over twelve days.

## Done when

- When somebody who stands with others leaves, one of them often goes along, at the same pace, beside them where the way is wide and behind them at a door.
- They stop at the same spot, or sit at the same table, and talk there.
- In the main hall one hears people talk a fifth of the time at least, measured beside the largest group over a day.
- No place is emptier at its hour than now: `crates/server/tests/day.rs` stays as it is.

## Where it stands

Written on 31 December 2026, after the quality control of `campus-dialogues`. Nobody has begun.
