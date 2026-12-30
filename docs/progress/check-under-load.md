---
title: The check does not fail because the computer is busy, nor wait for ever
status: in-progress
priority: P2
domain: harness
gpu: no
assignee: jeremk
files: tools/check/index.mjs, tools/check/progress.mjs, test/check-progress.test.mjs, test/quests.test.mjs, test/server.mjs
---

## What the player will see

Nothing. Those who work on the game no longer play again, one at a time, scenarios that were right.

## Done when

- With the graphics card, a scenario that still moves forward is not stopped after 90 seconds because other programs use the computer: `football`, `places` and `quality` pass while two other checks run. One that is stuck is still stopped, and says where.
- `node --test test/quests.test.mjs` without `target/debug/server` says at once that the server must be built, instead of waiting for ever.
- No scenario and no test is left out or made easier.

## Where it stands

The aim is to keep phone checks dependable on a busy computer.
Players see no change. Contributors will see where a scenario stopped or which server to build.

Reserved after checking dev at `4c1c250`. 37 of 38 steps passed together. The slow arrival met three people, then four on a successful isolated run. Track that separately from a timeout.

The old check stopped the whole scenario after 90 seconds, even if it was moving. The new one watches the game clock. A hung page cannot delay the deadline, even when reading the final errors or taking a picture of the failure. The quest tests report a missing executable or a silent server.

Ready for independent verification. Under load, football finished after 154 seconds with Chrome slowed 20 times and two bot checks sharing one core. At 8 times slower, football, places and quality took 71, 43 and 44 seconds with the same two checks. All passed. Check the full suite before marking ready.
