---
title: Follow the guide without looking for them
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: crates/server/src/guide.rs, crates/server/src/ways.rs, crates/server/tests/guide.rs, tools/map/paths.mjs
---

## What the player will see

A newcomer who only holds the stick towards the guide gets to the pitch, even from far behind, and nobody stays in a corner of the stairs.

## Done when

- `whoever_walks_straight_towards_the_guide_gets_round_the_railing_of_the_stairs` goes all the way to the pitch, for newcomers who stay 60 to 160 units behind.
- Whoever follows in the steps of the guide still gets there in less than a minute.

## Where it stands

Found while the lab (`power-lab`) was checked. A bot that holds the stick straight towards the guide stayed behind the railing at the top of the stairs of the north hall, with the guide on the stairs below it: 27 times out of 56 on `dev`. The ways now go through the middle of narrow passages, and the guide waits past a corner: up to 110 units behind, everybody gets down these stairs.

What is left:

- 130 units behind and more, some are still caught by one of the railings of these stairs.
- At the bottom, one enters the corner at (-138, 3400) while the guide waits further on, at (-170, 3472), and does not get out of it straight ahead: about half of the bots. One step to the right is enough for a person.
- The guide waits about ten seconds more in all for somebody who follows that way.

Ideas: wait where the newcomer has a straight way, and not only behind the corner; draw the way on the floor for a moment, or an arrow, when the guide has been waiting for some seconds.
