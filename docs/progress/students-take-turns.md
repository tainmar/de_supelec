---
title: The test of the students who talk in turns fails once in 250 runs
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2027-01-02 13:30
files: crates/server/tests/campus.rs, crates/server/src/people.rs
---

## What the player will see

Nothing, unless the cause is in the game: a student who falls silent when somebody speaks to them.

## Done when

- The cause is known: the test, or the rules.
- 2,000 runs in a row pass, and the test asks for as much as before.

## Where it stands

`students_take_turns_in_earshot_and_stop_when_addressed`, line 245: an `unwrap()` on a `None`, 2 runs of 500. It stops `npm run check` and can stop a pull request that has nothing to do with it.

## Proof

The cause was the test: it waited five seconds whatever the line, and three lines need a little more. It went away with what it checked, as nobody on the campus speaks by themselves any more (`dialogues`, #263). `two_friends_answer_together_and_take_turns` checks what took its place.
