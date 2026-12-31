---
title: Small things left at Rennes: the names on the plan, the neighbours, the lines
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: client/radar.js, crates/server/src/people.rs, crates/server/data/lines.json
after: rennes-campus
---

Found by the QA of `rennes-campus`, on 31 December 2026.

## What the player will see

The plan of Rennes names the room of the students and classroom 221. Two neighbours no longer say the same line together.

## Done when

- on the plan opened on arrival at Rennes, at 844x390, « Foyer des élèves » and « Salle 221 » come before « Couloir »; the plan of Gif loses no name
- two people within earshot never say the same line at the same time, at Gif and at Rennes, with a test
- nobody stands for long in the passage beside classroom 221, near (-28918, -434, 185), on the day of seed 1

## Where it stands

Not started. The plan writes the largest places first and leaves out a name that would cover another one (`placeNames`, in `client/radar.js`).
