---
title: client/main.js in pieces
status: in-progress
priority: P2
domain: harness
gpu: no
assignee: tainmar
files: client/main.js, client/
after: new-version
---

## What the player will see

Nothing. Friends and their agents stop getting in each other's way: 2,500 lines in one file today.

## Done when

- `main.js` is under 600 lines: the start and the loop. The rest goes by subject, one pull request each: lobby and menus, network, input, chat, visitors, matches.
- No change of behaviour: `npm run check` passes, with the same pictures and budgets.
- No new global, no framework, no build step.

## Where it stands

`main.js` had 2,862 lines. **First piece** (January 2027): 2,400 left.

- `client/state.js`: `S` and the settings, which every piece reads. `S.look` (the character one has chosen) and `S.games` were variables of `main.js`.
- `client/stage.js`: the renderer, the scene, the cameras, the passes, and what sounds.
- `client/others.js`: the other players, the corpses, the bomb, and one's own body.

How the next ones go:

- A piece imports `state.js` and `stage.js`, never `main.js`. What `main.js` changes and a piece reads goes in `S`.
- No `await` outside a function in a piece: an old iPhone lets the files that import it start too early. That is why `main.js` calls `chooseQuality()`.
- Each file is one more to download, and the budget is at its limit: 206. The six footsteps are now one file, which pays for three pieces and leaves two. Before the sixth piece, find others to join.
- Left, with their lines today: lobby (330), screens (230), input (200), touch (400), network (280), events (270), prediction (90), camera and display (200). The campus of Metz (pull request 207) changes the lobby and the touch input: after it.

Nothing that one sees has changed. The bodies, the code of each function and their order are the same.
