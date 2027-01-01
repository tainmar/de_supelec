---
title: client/main.js in pieces
status: done
priority: P2
domain: harness
gpu: no
assignee: tainmar
merged: 2027-01-01 21:50
files: client/main.js, client/state.js, client/stage.js, client/others.js
after: new-version
---

## What the player will see

Nothing. Friends and their agents stop getting in each other's way: 2,500 lines in one file today.

## Done when

- `main.js` is under 600 lines: the start and the loop. The rest goes by subject, one pull request each: lobby and menus, network, input, chat, visitors, matches.
- No change of behaviour: `npm run check` passes, with the same pictures and budgets.
- No new global, no framework, no build step.

## Where it stands

`main.js` had 2,862 lines and has 521: the start, the loading of a map, the camera, what is written on the screen and the loop. Two pieces, in January 2027:

- `client/state.js`: `S` and the settings, which every piece reads.
- `client/stage.js`: the renderer, the scene, the cameras, the passes, what sounds, the panels drawn over the picture.
- `client/others.js`: the other players, the corpses, the bomb, and one's own body.
- `client/lobby.js`: the lobby, going in and out, the menus and the settings.
- `client/controls.js`: the keyboard, the mouse, the fingers, the button of the moment, the chat.
- `client/network.js`: the messages of the server, the events, the prediction.

What to keep in mind there:

- Nothing imports `main.js`. What several pieces change goes in `S`, or in an object one of them exports (`held`).
- `lobby.js`, `controls.js` and `network.js` call one another. None may use the other two while it loads: what it does at once is in `startLobby()`, `startControls()` and `startNetwork()`, which `main.js` calls in that order.
- No `await` outside a function in a piece: an old iPhone lets the files that import it start too early. That is why `main.js` calls `chooseQuality()`.
- Each file is one more to download. The six footsteps are now one file, and `back.js` and `version.js` are `page.js`: a phone asks for 205 at most, for a limit of 206. The next new file has to find another one to join.

The chat is with the controls and the visitors were already in `people.js`: a file each would have cost two more requests for a hundred lines.

## Proof

- Every line of the old `main.js`, `back.js` and `version.js` was compared with the new files: besides the imports and the start functions, only names differ. Two other agents did it again, each on its own.
- `npm run check`: 65 steps out of 65, 205 requests, no budget raised.
- The eleven views drawn from both commits: the same draws, triangles, passes and memory. Seven are the same to the pixel, the others differ where people walk.
- Played on both commits with the same result: an early tap with each file held back, `/?cs`, `/?r=`, `/?game=football`, a key held when the chat opens, touch then mouse, the pizza through the gate.
- Not checked: a real phone, an old iPhone above all.
