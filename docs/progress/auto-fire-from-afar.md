---
title: On a phone, the automatic fire takes its time from afar
status: done
priority: P1
domain: gameplay
gpu: no
assignee: Straussette
merged: 2026-12-31 13:35
files: shared/touch-assist.js, test/touch.test.mjs
---

## What the player will see

With the automatic fire of a phone, passing the crosshair over somebody far away is no longer enough to shoot them: the thumb has to stay on them. From close, nothing changes, and neither does anything for those who press the trigger themselves.

Part of the goal: the match stays fair between a phone and a mouse. Asked in the review of the pull request 125, once the bullets went where the crosshair is.

## Done when

- Up to 250 units, the first shot still leaves after 0.13 s.
- The delay grows with the distance, to 0.35 s at 900 units and beyond, and to 0.5 s with a sniper rifle.
- A crosshair that passes over somebody at 900 units, at 4 degrees per second, does not shoot. It did.
- A thumb that follows somebody who strafes from afar, and slips off now and then, still shoots.
- The time spent on somebody does not count for another one far away.

## Where it stands

`reactionTime` in `shared/touch-assist.js`. Only the delay before the first shot changes: the pace and the bursts are the same. The values are a first guess, to be tried between a phone and a mouse.

The first version forgot somebody after 0.25 s beside them, whatever the delay. In a simulation, a thumb that followed a man who strafes at 120 units per second, at 900 units, then never shot in 68 % of the tries with an AK-47, and 98 % with an AWP. The time to forget is now twice the delay, and none is left without a shot: the first one leaves after 0.95 s and 1.4 s, for 0.4 s before this change.

To try first on a real phone: somebody who runs across at full speed from that far. A slow thumb (0.15 s late) then hardly ever gets the automatic fire, where it did before; the fire button still works.

## Proof

- `test/touch.test.mjs`: the delays from close and from afar, a crosshair that passes, a thumb that slips off, a second enemy, and the time to forget. The new tests fail with the rules before.
- `npm run check`: 48 steps of 48, budgets included.
- Played on a test page by an emulated phone against a mouse, 230 to 350 ms of delay: the automatic fire of a USP killed at 888 units, and the next round started.
- Independent review: refused once, for the thumb that lost everything when it slipped off, then approved: 4 for the fun, the readability and the touch controls, 5 for the stability.
- Not checked: a real phone, and a match between a phone and a mouse held by people. The figures come from a simplified thumb: trust their direction.
