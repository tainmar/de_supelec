---
title: Football one controls, in the manner of street football
status: done
priority: P1
domain: gameplay
gpu: no
assignee: Robirobz
files: crates/football/, client/football/, client/index.html, client/style.css, client/audio.js, tools/check/scenarios.mjs
merged: 2026-12-30 15:44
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

Done, in two pull requests: the first one was merged before the last faults found by the QA were repaired, the second repairs them. Levels of opponents, an immediate kick-off and the rematch stay in `football-flow`; the replay of the goals stays in `football-show`.

Left for `football-flow`: the computer is easy. A robot that runs, makes a move when somebody is near and shoots within 11 metres wins every match, though a robot that makes no move does nearly as well as it did before.

Seen on the way, older than this task: a match draws about 480,000 triangles, and the check only measures the campus, whose limit is 300,000; each return to a match leaves about ten geometries and ten textures in memory.

## Proof

- 19 tests in `crates/football`, nine of them new. The one where an opponent only stands there fails with the rules of before.
- Two players on a slow network, one with a keyboard, the other with thumbs: all the moves, the super shot, goals, the second half, the same score on both screens.
- Letting go of the stick kept the ball 94 % of the time in the first version, 53 % now that the computer slides at a protected ball.
- A match costs what it did: about 96 draw calls and 482,000 triangles, against 100 and 484,500.
- Not checked: a real phone, how it feels, the sound.
