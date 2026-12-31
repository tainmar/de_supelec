---
title: The back button of Android closes the menu
status: done
priority: P3
domain: interface
gpu: no
assignee: JustinPar
files: client/back.js, client/main.js, client/football/index.js, client/games/README.md, test/back.test.mjs, tools/check/scenarios.mjs
merged: 2026-12-31 05:40
---

## What the player will see

Back closes the plan, the chat or the menu, and only asks to leave when nothing is open.

## Done when

- True on the campus, at the old computer, in a match and in football, with a scenario for each.
- Closing with the button on screen leaves nothing in the history.

## Where it stands

B9 in `docs/AUDIT.md`. The goal it serves: a game that is pleasant on a phone. An iPhone has the same trap without a button: a thumb that starts at the edge of the screen goes back.

- `client/back.js` keeps one step ahead in the history. The button takes it back, what is in front closes, and the step is taken again. With nothing open, the pause menu asks; a second press leaves.
- A mini-game gets it as the Escape key: football opens and closes its pause.
- An exam that is being written is not closed: a word says why.
- The scenario `back` plays it on the campus, in football, at the old computer and in a match, and leaves at the end. It failed at its first press before the change. `test/back.test.mjs` covers the steps of the history.

## Not known

- The real button of an Android phone. Chrome passes over the steps that a page adds without having been touched; here one always touches the screen to come in.

## Proof

- The scenario `back` failed at its first press before and passes now; `test/back.test.mjs` covers the steps of the history.
- The QA (31 December 2026) approved it: controls 5, readability 5, stability 5, nothing else changes. About sixty presses, with the browser's own history: on the campus, in football, at the old computer and in a match, after a reload, during a cut of the network, twice in 10 to 120 ms. Never locked in, never out without being asked first.
- To be confirmed on a real phone: the button of an Android, the edge of the screen of an iPhone.
