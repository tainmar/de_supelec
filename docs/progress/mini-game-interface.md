---
title: One interface for every mini-game
status: in-progress
priority: P1
domain: harness
gpu: no
assignee: JustinPar
files: client/games/, client/football/index.js, client/main.js
---

## What the player will see

Nothing yet: the next mini-games come faster, start and end the same way, and always bring one back where one was.

## Done when

- Each mini-game is a folder with one entry: `init(game)`, `update(dt)`, `end(reason)`, `score()`, `dispose()`. A page in that folder says what each may expect.
- Football goes through it, without a change for the player. It is the model: `client/football/index.js` already takes everything from one `game` object.
- Adding a game changes its own folder and one line in a list. Today it touches about ten places of `main.js` (H2 in `docs/AUDIT.md`).
- A test enters and leaves each game twenty times and finds neither a listener, nor a mesh, nor a picture left behind.
- `/?game=<name>` starts one directly, for the tests and the invitations.

## Where it stands

Not started. Comes before `relay-mini-game`. If `split-main-js` is under way, agree on the order: both change `main.js`.
