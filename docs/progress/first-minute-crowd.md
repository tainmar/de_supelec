---
title: Several newcomers at the same door
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/server/src/guide.rs, crates/server/src/ways.rs, client/main.js, client/guide.js
---

## What the player will see

When several people arrive together, each guide has their own place, and the button under the thumb does what it said when the thumb went down.

## Done when

- Somebody else opens the door as one is about to press « Ouvrir la porte »: the press does not open the chat of a neighbour (« Écrire à ... » takes the place of the label at that moment).
- Guides who wait at the same door stand beside one another, not inside.
- The door that a newcomer is waiting for does not open by itself.
- The guide who has pushed the door that shuts again on whoever lags: the page asks to open it, not to run.
- « Parler » does not hide « Jouer au foot » while the guide leaves.
- Six newcomers who move all the time: no tick of the server spends more than 5 ms on looking for a way (7 to 10 at worst today, 0.15 on average).
- Tests on the server, and a scenario with two newcomers.

## Where it stands

Found by the QA of `first-minute`, which none of this prevents from being played to the end.
