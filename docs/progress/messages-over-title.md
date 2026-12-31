---
title: Old messages leave with the match
status: in-progress
priority: P3
domain: interface
gpu: no
assignee: JustinPar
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
