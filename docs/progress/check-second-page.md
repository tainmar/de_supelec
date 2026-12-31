---
title: The check watches the page where the game is played
status: done
priority: P2
domain: harness
gpu: no
assignee: JustinPar
merged: 2026-12-31 01:27
files: tools/check/index.mjs, tools/check/inject.js, tools/check/progress.mjs, test/check-progress.test.mjs
---

## What the player will see

Nothing. The scenarios of the network no longer fail because the computer is busy.

## Done when

- A scenario that plays in a second page is not stopped while that page moves forward. If it is stuck, the message says where each page stood.

## Where it stands

`check-under-load` stops a scenario when the game has not moved for 90 seconds. It looked at the first page only, and the scenarios of the network play in a second one while the first stays at the door: seven of them failed together with « tick 0, frame 0 » on a computer with other work to do, each past its 90 seconds and still moving. The clock now looks at every open page. Those of the network are in real time and count no ticks (`tools/check/inject.js`): that they answer gives the scenario more time, up to four times the 90 seconds, because such a game moves by itself even if the scenario is stuck.

## Proof

- `test/check-progress.test.mjs`: two new tests, which fail with the code of before.
- On real pages with a limit of 5 seconds, by the QA: a page in real time where one walks for 13 seconds is not stopped; a scenario that waits for ever is, after 19 seconds; so is a page that no longer answers, after 5. Approved at the second attempt: the first one counted ticks that pages in real time do not have.
- Left as it is: without a graphics card the limit is 600 seconds, so that a stuck scenario of the network is only reported after 40 minutes, and the message tells the limit, not the whole time.
