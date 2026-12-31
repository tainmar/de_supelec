---
title: Football held upright asks to turn the phone
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/style.css, client/games/README.md, tools/check/scenarios.mjs
merged: 2026-12-31 05:40
---

## What the player will see

The « Tournez votre téléphone » screen in football too, instead of a narrow slice of the pitch.

## Done when

- Entering football upright, or turning the phone during a match, shows it; turning back resumes at once.
- A scenario of `npm run check` plays both, and failed before.

## Where it stands

B5 in `docs/AUDIT.md`. The goal it serves: a game that is pleasant on a phone.

The campus and the match asked to turn the phone, but whoever plays football is in neither: the class `playing` is gone, and the screen with it. It now shows for every mini-game that takes the screen (class `minigame`), so the next ones have it without asking. The scenario `upright` enters football upright, turns the phone, runs, turns it again in the middle of the match and runs again. It failed on the way in before the change.

## Proof

- The scenario `upright` failed before and passes now.
- The QA (31 December 2026) approved it: controls 5, readability 5, stability 5, nothing else changes. Entering upright, turning in the middle of a match and at the end screen all ask to turn the phone; turned back, the player ran 3.7 metres within a second.
