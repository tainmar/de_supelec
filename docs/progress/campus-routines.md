---
title: Students and staff with a day of their own
status: ready
priority: P1
domain: gameplay
gpu: no
assignee: none
files: crates/server/src/people.rs, crates/server/data/, maps/campus.paths.json
---

## What the player will see

People who go somewhere for a reason: a queue at the restaurant, a lecture that fills and empties, somebody who runs because they are late, the club corridor louder in the evening.

## Done when

- A day of the campus lasts about 20 minutes and is the same for all: classes, meal, clubs, evening. Each person has a job in it, on the ways already computed.
- At each moment, at least two places are clearly fuller than the others, and the south entrance always has at least six people in sight (one or two today, G1 in `docs/AUDIT.md`).
- Nobody blocks a door or a stair, nobody walks through somebody else.
- The server spends no more than today for each person: a test measures it with 24 visitors.
- Tests: the same seed gives the same day; in a simulated hour nobody stays stuck.

## Where it stands

Not started. 46 people today, 19 of whom never leave their seat. How many a phone draws is `campus-crowd`.
