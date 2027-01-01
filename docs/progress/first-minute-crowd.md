---
title: Several newcomers at the same door
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/server/src/guide.rs, crates/server/src/ways.rs, client/main.js, client/guide.js, client/press.js, tools/check/scenarios.mjs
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

- `client/press.js`: a press that comes less than 350 ms after the label has changed does nothing when it would open the chat, shut a door or open a screen. A door, a word to somebody and a coffee are granted at once: whoever runs to a door presses before they have read.
- Each guide has a rank, hence a side of the way and a place in front of a door. They reach for a door at the last moment, and do not push the one that another newcomer is about to open.
- One way is looked for at a time, by turns, and it costs three times less: the nearest place of each way is found with squares only.
- Left: when six come out at the same instant, two who share a side walk through one another for a moment.
