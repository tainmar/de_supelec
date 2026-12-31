---
title: On the large plan, what is out of the frame says so
status: in-progress
priority: P3
domain: interface
gpu: no
assignee: JustinPar
files: client/radar.js, client/plan.js, test/plan.test.mjs
---

## What the player will see

After moving the plan, one can tell a quest that is really there from one that is farther, and each keeps its name.

## Done when

- A mark, or oneself, held at the edge of the plan has its own look: an arrow towards the place, for instance.
- Three quests held in the same corner are all named, or counted.
- Oneself is never under the crouch button (south-west corner, 844x390).
- In a match on a phone, Gymnase, Entrée sud, Couloir des assos and Aile ouest have a name again.

## Where it stands

Seen by the QA of `large-plan`. `apart()` in `client/plan.js` keeps the marks inside the frame and spreads them; `placeNames` in `client/radar.js` leaves out the names that have no room.
