---
title: The test of the students who talk in turns no longer fails by chance
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: crates/server/tests/campus.rs, crates/server/src/people.rs
---

## What the player will see

Nothing: the cause is in the test.

## Done when

- The cause is known: the test, or the rules.
- 2,000 runs in a row pass, and the test asks for as much as before.

## Where it stands

The test was wrong, not the rules. Whoever answers leaves the line the time to be read: 2.3 s, and 40 ms for each letter. The test waited 5 s for every answer, and three lines need 5.1 or 5.2 s, such as « Tu lui laisses ton lit pour la Semaine Européenne ? Et toi, tu dors où ? ». It failed when one of them was drawn and said at the end of the second that the test looks at.

It now waits for the time that the line it heard needs, and no longer: an answer that comes half a second late fails.

## Proof

- Before: 1 failure in 400 runs of `students_take_turns_in_earshot_and_stop_when_addressed`, always on one of the three longest lines.
- After: 2,000 runs, 12 at a time, no failure.
