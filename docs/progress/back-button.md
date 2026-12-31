---
title: The back button of Android closes the menu
status: in-progress
priority: P3
domain: interface
gpu: no
assignee: JustinPar
files: client/back.js, client/main.js, client/football/index.js, client/games/README.md, test/back.test.mjs, tools/check/scenarios.mjs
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
