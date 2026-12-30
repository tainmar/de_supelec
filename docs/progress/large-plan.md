---
title: The large plan shows the whole school
status: in-progress
priority: P2
domain: interface
gpu: no
assignee: JustinPar
files: client/radar.js, client/plan.js, client/main.js, shared/quests.js, test/plan.test.mjs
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

`B6` in `docs/AUDIT.md`. Before a merge: the pictures below, looked at by the QA.

![The plan from the library and from the halls of residence, at 844x390](img/large-plan.webp)
