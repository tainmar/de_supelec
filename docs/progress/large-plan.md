---
title: The large plan shows the whole school
status: done
priority: P2
domain: interface
gpu: no
assignee: JustinPar
files: client/radar.js, client/plan.js, client/main.js, shared/quests.js, test/plan.test.mjs
merged: 2026-12-30 11:10
---

## What the player will see

The north of the school on the large plan too: the library, the Janet lecture theatre and the north entrance are cut off, while a third of the panel is empty.

## Done when

- From any place of the school, the whole school fits; from the halls of residence, the whole of them; a finger moves the plan and zooms.
- One finds oneself and the followed quest at a glance, at 844x390.
- Names do not overlap.
- A test of the frame for five positions.

## Where it stands

Serves the goal as follows: one finds one's way on a phone. What the player sees change: the whole school on the panel, a halo around oneself, and a yellow mark on each quest that is left.

Written in `client/plan.js` (the frame and the fingers, tested in Node) and drawn by `client/radar.js`. On a screen that is wider than high, the school lies on its side, its north to the right: twice as large as standing. In a match the plan keeps its frame around the sites, north up. A tap closes the plan; a finger moves it, two zoom up to 6 times.

`B6` in `docs/AUDIT.md`.

## Proof

- `test/plan.test.mjs`: the frame for five positions, the fingers, the limit between the school and the halls, the marks that make way for each other. All tests pass.
- The QA refused it once (corners that did not take the finger, 2.7 times the cost per frame, marks in a heap), then approved it: 4 everywhere. From 63 places on the plan, a finger that drags never turns the camera.
- Cost of a frame with the plan open, on a computer: 0.6 ms still (2.5 before this task), 7 ms while a finger moves it. After the QA, the two storeys were joined in one picture: from the restaurant, moving it went from 13.7 to 6.9 ms.
- Not checked: a real phone.

![The plan from the library, the halls of residence, the restaurant and the BDE, at 844x390](img/large-plan.webp)
