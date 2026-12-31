---
title: On the large plan, what is out of the frame says so
status: done
priority: P3
domain: interface
gpu: no
assignee: JustinPar
files: client/radar.js, client/plan.js, client/style.css, test/plan.test.mjs
merged: 2026-12-31 22:32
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

Now a quest that is really there is a full yellow disc, as before. One that is out of the plan is dark, with a yellow rim and a tip towards its place; oneself, the same in blue. In a corner the marks stand one below the other, with their names beside them; where there is no room for each name, they become one mark with their number: « 3 quêtes ».

While the plan is open, the buttons that lay on it are gone: the stick, jump and crouch, and on the campus all of them. The fingers are on the plan, and one tap closes it.

## Proof

- `test/plan.test.mjs`: marks held at the edge, their tips, three quests in the same corner, and the names of a match on a phone.
- The quality control followed the marks to the four corners: the tips show the right way and three quests in one corner keep their names. Stick, jump and crouch go away with the plan and come back after it; pinching, dragging and closing work. 4 out of 5 for the controls, 5 for steadiness.
- Not seen by the quality control: the single mark « 3 quêtes ». A test holds it.
