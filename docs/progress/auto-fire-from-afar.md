---
title: On a phone, the automatic fire takes its time from afar
status: in-progress
priority: P1
domain: gameplay
gpu: no
assignee: Straussette
files: shared/touch-assist.js, test/touch.test.mjs
---

## What the player will see

With the automatic fire of a phone, passing the crosshair over somebody far away is no longer enough to shoot them: the thumb has to stay on them. From close, nothing changes, and neither does anything for those who press the trigger themselves.

Part of the goal: the match stays fair between a phone and a mouse. Asked in the review of the pull request 125, once the bullets went where the crosshair is.

## Done when

- Up to 250 units, the first shot still leaves after 0.13 s.
- The delay grows with the distance, to 0.35 s at 900 units and beyond, and to 0.5 s with a sniper rifle.
- A crosshair that passes over somebody at 900 units, at 10 degrees per second, does not shoot.

## Where it stands

`reactionTime` in `shared/touch-assist.js`. Only the delay before the first shot changes: the pace and the bursts are the same. The values are a first guess, to be tried between a phone and a mouse.
