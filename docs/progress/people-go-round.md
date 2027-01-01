---
title: Nobody walks through somebody else
status: in-progress
priority: P3
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/server/src/people.rs, crates/server/src/guide.rs, crates/server/tests/day.rs, crates/server/tests/campus.rs, tools/map/paths.mjs, maps/campus.paths.json, maps/rennes.paths.json, test/people.test.mjs
---

**The goal it serves:** a living campus: one that holds when one stops and watches.

## What the player will see

People go round those who have stopped to talk at the south entrance or in the cafeteria, and round one another. They walked through them. In the evening, the residences fill up half a minute earlier.

## Done when

- At Gif as in Rennes, people are in the middle of somebody else (less than 10 units, 25 cm) at most half as long as before, over twelve days.
- They still walk as fast, turn no more sharply, never jump, and stay out of the walls.
- Friends who walk together do not lose each other more often.
- The newcomer's guide goes round people too.

## Where it stands

Everybody already stepped aside of whoever was in front of them, but measured the obstacle from where they had stepped to: they only did half of it, and nothing at a corner, where the body cuts inside the way. `go_round` in `crates/server/src/people.rs` now moves the body out of the others at each step: 22 units from somebody who stands still, 18 from somebody who walks, 12 from a friend. Never further out of the way than the room it has, nor faster than a step.

Tried and left: looking further along the way for obstacles, which did less for more code; pushing straight back as well, which held some behind a group while their way went on, until they jumped to their chair (one day in seven); pushing friends as far as the others, who then lost each other more often.

The QA refused that first version on 1 January 2027: between the doors of the south entrance, people still crossed those who had stopped. A spot where groups stop was right in the doorway, 2 units from 132 ways. `tools/map/paths.mjs` now moves such spots aside, when more ways go through them than lead to the place itself: 80 units at most, or 240 where one arrives, and there they stay in sight of whoever arrives. It moved 31 of them at Gif and 6 in Rennes; five that had no side were taken out (one in the club corridor, two at the doors of the cafeteria, one between the south doors, one at the door of the poly). Nobody stops against the characters who always stand at the same place any more: theirs is reserved. The tool keeps the seats that still hold as well: it drew them all again each time.

Seconds a day (22 minutes) that somebody is less than 10 units from the middle of somebody else, all of them together, over twelve days:

| | before | now |
|---|---|---|
| Gif, somebody who stands still | 56 | 22 |
| Gif, somebody who walks | 160 | 74 |
| Rennes, somebody who stands still | 36 | 17 |
| Rennes, somebody who walks | 66 | 14 |

The second QA, with its own recordings (ten days at Gif, six in Rennes), finds 37 then 17, 127 then 69, 32 then 15, 53 then 14: the second line is at 0.54, just above the half that was aimed at. What is left at Gif is mostly where the way has no room: two who meet in a doorway, or beside the queue of the restaurant.

Friends who walk together catch up with each other a little faster (1.8 times their pace, was 1.5): they are near each other 96 % of the time over sixteen days, as before.

**The evening.** The first nine to go home leave their clubs 30 seconds before it begins, as those who go to the party already do. The walk takes up to three minutes of the four: on the worst evenings, two or three people had arrived in the last minute. There are at least seven now, and sixteen on average, over 96 days. The first ones still arrive around the middle of the evening: they live far away.

Two tests judged a single day drawn at random, and could fail after any change of the ways: `friends_do_not_lose_each_other` looks at sixteen days, `friends_talk_while_they_walk` at eight, with the same limits.

**Left.** A few more small zigzags than before (41 in ten days, 31 before), and friends who run a little more often to catch up. Fewer people go through the south door and the one of the stairs: it was not explained, and may come from the spots taken out.
