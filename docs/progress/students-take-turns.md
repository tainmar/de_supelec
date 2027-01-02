---
title: The test of the students who talk in turns fails once in 250 runs
status: done
priority: P2
domain: bugs
gpu: no
assignee: OrqueStoique21
merged: 2027-01-02 15:51
files: crates/server/tests/campus.rs, crates/server/src/people.rs
---

## What the player will see

Nothing, unless the cause is in the game: a student who falls silent when somebody speaks to them.

## Done when

- The cause is known: the test, or the rules.
- 2,000 runs in a row pass, and the test asks for as much as before.

## Where it stands

Done without a change: the test is gone.

At first: `students_take_turns_in_earshot_and_stop_when_addressed`, line 245: an `unwrap()` on a `None`, 2 runs of 500. It stops `npm run check` and can stop a pull request that has nothing to do with it.

## Proof

- `git grep students_take_turns -- crates` finds nothing on `main` (2 January 2027, after #263).
- #263, « dialogues: nobody speaks unless one goes to them, and conversations whose answers matter », merged on 2 January 2027 at 12:30: students no longer talk among themselves, so there is no turn left to wait for. JustinPar closed #256 and #255 for that reason.
- What the player could have seen, a student who falls silent when spoken to, cannot come from turns that no longer exist.
