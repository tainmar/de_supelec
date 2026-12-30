---
title: Football one controls, in the manner of street football
status: in-progress
priority: P1
domain: gameplay
gpu: no
assignee: Robirobz
files: crates/football/, client/football/, client/index.html, client/style.css, client/audio.js, tools/check/scenarios.mjs
---

**The goal it serves:** a campus that is pleasant on a phone, with things to do together. Robin, a collaborator, finds the football unplayable: one does not control what happens.

## What the player will see

A closer camera, a player who keeps the ball until somebody really takes it, the mate and the corner one aims at shown on the pitch, and skill moves that leave an opponent behind. Each one fills a gauge of style; full, it gives a super shot.

## Done when

- An opponent who only stands or runs near the ball does not take it: they have to tackle, and a body in between protects from a standing tackle.
- One button makes four moves, chosen with the stick: between the legs, to the side, the roulette, over the head. A well-timed one leaves the opponent behind, a repeated one can be punished.
- Before a pass, the mate who would get it is marked; while a shot is held, so is the place it aims at.
- The gauge fills with moves and good tackles, not by waiting, and the super shot empties it.
- The computer uses the moves too, and still leaves somebody new a chance.
- It is played with thumbs, keyboard and gamepad, with no button that covers another at 844x390.
- `npm run football` was run and the file committed; tests cover the moves, the protection, the gauge and the shot.
- The budgets of a phone hold.

## Where it stands

In progress. Levels of opponents, an immediate kick-off and the rematch stay in `football-flow`; the replay of the goals stays in `football-show`.
