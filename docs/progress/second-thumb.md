---
title: The buttons of an announcement answer while one walks
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/touch.js, client/guide.js, client/main.js, tools/check/scenarios.mjs
---

**The goal it serves:** a game that is pleasant on a phone, where a press always does something.

## What the player will see

« Rejoindre » and the cross of an announcement work while the other thumb holds the stick. Until now one had to stop walking first.

## Done when

- One walks with the left thumb, and the right one closes the announcement or joins the game.
- A finger that slides off the button before it lifts presses nothing.
- A scenario plays it with two fingers on the screen.

## Where it stands

A phone makes no click as long as another finger is down. Found with « Passer », in `first-minute-crowd`. `onTap` in `client/touch.js` is for every button that shows while one walks.
