---
title: On a phone, a touch anywhere follows the next player
status: done
priority: P1
domain: bugs
gpu: no
assignee: Straussette
merged: 2026-12-31 09:03
files: client/touch.js, client/main.js, client/style.css, tools/check/scenarios.mjs
---

## What the player will see

Once out of the round, « touchez l’écran pour changer » does what it says, wherever one touches. The stick, which moves nobody then, is gone. When there is nobody else to follow, the screen does not promise it.

Part of the goal: controls that answer on a phone. Told by a player, with a picture.

## Done when

- A touch on the left half, on the right half, and a slow one all follow the next player.
- With a single player to follow, the text gives the name only.
- A thumb that waits on the left for the next round walks as soon as it pushes; two fingers at once count as one touch.
- Nothing changes while one plays, nor for the free camera when nobody can be followed.

## Where it stands

The left half belonged to the stick even when out of the round, and a touch longer than 250 ms was taken for a look around. The scenario `watching` plays it and failed before the change.

## Proof

- The scenario `watching` fails without the change, and passes with it: left, right, a slow touch, two fingers, and a thumb kept for the next round.
- Played on the test page by a robot with the size of a phone: the same touches, and the thumb that was kept walks in the next round.
- `npm run check` with two other changes on `dev`: 42 of 45 steps. `newcomer` passed when run again, `words` also fails on `dev` without them, and the third came from the change of the pizza, where it was repaired. Not run again whole on the last `dev`: `watching` was.
- Independent review: refused once for the thumb that did not walk, then approved, 4 or 5 everywhere.
- Not checked: a real phone.
