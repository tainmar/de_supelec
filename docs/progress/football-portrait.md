---
title: Football held upright asks to turn the phone
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/style.css, client/games/README.md, tools/check/scenarios.mjs
---

## What the player will see

The « Tournez votre téléphone » screen in football too, instead of a narrow slice of the pitch.

## Done when

- Entering football upright, or turning the phone during a match, shows it; turning back resumes at once.
- A scenario of `npm run check` plays both, and failed before.

## Where it stands

B5 in `docs/AUDIT.md`. The goal it serves: a game that is pleasant on a phone.

The campus and the match asked to turn the phone, but whoever plays football is in neither: the class `playing` is gone, and the screen with it. It now shows for every mini-game that takes the screen (class `minigame`), so the next ones have it without asking. The scenario `upright` enters football upright, turns the phone, runs, turns it again in the middle of the match and runs again. It failed on the way in before the change.
