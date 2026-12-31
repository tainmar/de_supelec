---
title: The check watches the page where the game is played
status: in-progress
priority: P2
domain: harness
gpu: no
assignee: JustinPar
files: tools/check/index.mjs, tools/check/progress.mjs, test/check-progress.test.mjs
---

## What the player will see

Nothing. The scenarios of the network no longer fail because the computer is busy.

## Done when

- A scenario that plays in a second page is not stopped while that page moves forward. If it is stuck, the message says where each page stood.

## Where it stands

`check-under-load` stops a scenario when the game has not moved for 90 seconds. It looked at the first page only, and the scenarios of the network play in a second one while the first stays at the door: seven of them failed together with « tick 0, frame 0 » on a computer with other work to do, each past its 90 seconds and still moving. The clock now looks at every open page.
