---
title: The test of the students who talk in turns fails once in 250 runs
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: crates/server/tests/campus.rs, crates/server/src/people.rs
---

## What the player will see

Nothing, unless the cause is in the game: a student who falls silent when somebody speaks to them.

## Done when

- The cause is known: the test, or the rules.
- 2,000 runs in a row pass, and the test asks for as much as before.

## Where it stands

Not started. `students_take_turns_in_earshot_and_stop_when_addressed`, line 245: an `unwrap()` on a `None`, 2 runs of 500. It stops `npm run check` and can stop a pull request that has nothing to do with it.
