---
title: Football: goals worth seeing
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: client/football/stage.js, client/football/index.js, client/audio.js
after: new-version, football-flow, football-graphics, football-gestures
---

## What the player will see

Goals that are celebrated, slowed down and shown again, a camera that stays on the action, players one can tell apart on a small screen.

## Done when

- Each goal has a replay of 4 seconds at most that one tap skips, a celebration, and the noise of the gym.
- The ball and one's own player are found in less than a second on a picture taken at random, at 844x390.
- The reflections of the gym floor have no dotted grain in high quality.
- The budgets of a phone hold during a match.

## Where it stands

Not started. After `new-version`, which changes the gym. Justin, a collaborator, on 2026-12-30: « en foot les graphismes sont vraiment pas beau ». The floor, its lines, the strips, the shadows and the paper thrown at a goal came with `football-graphics`. The gestures have their own task, `football-gestures`, which changes `client/football/stage.js` too: do it first.
