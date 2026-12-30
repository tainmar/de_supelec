---
title: Counter-Supélec worth playing alone and in five minutes
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: crates/server/src/room.rs, crates/server/src/, crates/sim/
after: football-flow, football-show
---

## What the player will see

Opponents played by the computer until friends come, and a short match for the bus.

## Done when

- Bots fill the empty places: they walk the map on ways computed in advance, plant, defuse, and miss like humans. Three levels.
- A short match, 5 rounds won, chosen when creating the game. The 16 rounds stay the default, as in CS 1.6.
- The place of a bot goes to whoever joins.
- The quest and the leaderboards still count only matches against humans: a test says so.
- Weapons, their models, their sounds and their recoil are **not** part of this task: jeremk works on them.

## Where it stands

Not started. After the two football tasks, in the order the person in charge gave. G5 in `docs/AUDIT.md`.
