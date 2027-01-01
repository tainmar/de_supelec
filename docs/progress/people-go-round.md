---
title: Nobody walks through somebody else
status: in-progress
priority: P3
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/server/src/people.rs, crates/server/src/guide.rs, crates/server/tests/day.rs, crates/server/tests/campus.rs
---

**The goal it serves:** a living campus: one that holds when one stops and watches.

## What the player will see

People go round those who have stopped to talk at the south entrance or in the cafeteria, and round one another. They walked through them.

## Done when

- At Gif as in Rennes, people are in the middle of somebody else (less than 10 units, 25 cm) at most half as long as before, over twelve days.
- They still walk as fast, turn no more sharply, never jump, and stay out of the walls.
- Friends who walk together do not lose each other more often.
- The newcomer's guide goes round people too.

## Where it stands

Everybody already stepped aside of whoever was in front of them, but measured the obstacle from where they had stepped to: they only did half of it, and nothing at a corner, where the body cuts inside the way. `go_round` in `crates/server/src/people.rs` now moves the body out of the others at each step: 22 units from somebody who stands still, 18 from somebody who walks, 12 from a friend. Never further out of the way than the room it has, nor faster than a step.

Tried and left: looking further along the way for obstacles, which did less for more code; pushing straight back as well, which held some behind a group while their way went on, until they jumped to their chair (one day in seven); pushing friends as far as the others, who then lost each other more often.

Seconds a day (22 minutes) that somebody is less than 10 units from the middle of somebody else, all of them together, over twelve days:

| | before | now |
|---|---|---|
| Gif, somebody who stands still | 56 | 26 |
| Gif, somebody who walks | 160 | 82 |
| Rennes, somebody who stands still | 36 | 17 |
| Rennes, somebody who walks | 66 | 14 |

What is left at Gif is mostly where the way has no room: two who meet in a doorway, or beside the queue of the restaurant.

On the way, `students_take_turns_in_earshot_and_stop_when_addressed` failed four times in a hundred, before this change as after: friends who pass by and talk have their turn first. It waits for them: once in 600 runs now.
