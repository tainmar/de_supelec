---
title: Old messages leave with the match
status: done
priority: P3
domain: interface
gpu: no
assignee: JustinPar
merged: 2026-12-31 01:42
files: client/hud.js, client/main.js, tools/check/scenarios.mjs
---

## What the player will see

The name of the campus alone on arrival, without the last messages of the match over it.

## Done when

- Coming back from a match or from football, and entering one, empty the messages of the place one leaves.
- A scenario plays the match, comes back and reads the screen. It failed before.

## Where it stands

The page empties the messages, the list of eliminations and the title in the middle of the screen when it leaves a room (`Hud.forget`), before the next one says anything, whether the player leaves, is put out for doing nothing or loses the connection for good, and when a match of football begins. What is said on the campus during the football is there when one comes back: it is said there.

The scenario `surprise` speaks on the campus, then in the match, then on the campus where the player is put out, and reads the screen each time. With the code of before it fails.

## Proof

- The scenario `surprise`, which failed before. By hand: the end of a match after 16 rounds, football, being put out of the match and of the campus, and the server restarted during a match. The screen is empty each time, and an invitation is still seen.
- Approved by the QA at its second look: the first version forgot whoever is put out.
