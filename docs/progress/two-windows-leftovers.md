---
title: Two windows, the last cases of a false crash
status: in-progress
priority: P3
domain: bugs
gpu: no
assignee: JustinPar
files: client/quality.js, client/main.js, test/quality.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

Low quality only when their phone really stopped the last visit, even when the computer is very busy or two windows are hidden together.

## Done when

- A second window opened by the first one, while that one is busy, says nothing: the locks are waited for longer, but only when there is a mark to judge.
- Two windows side by side, both arriving and hidden at the same instant, leave no mark once they are back.
- Real crashes are told as before.

- The page put out of the campus leaves no mark: a phone that stops it in the entrance screen did not stop an arrival.

## Where it stands

Found by the QA of `false-crash-message`. On an overloaded computer, a second window opened by a busy first one took it for a crash 23 times out of 32, never once the computer was quiet: the answer of the locks took more than the 300 ms that the page waited. Two windows hidden together in their first 25 seconds left a mark 17 times out of 40.

- **Each window has its own key** in the storage of the browser (`desupelec.arriving` and a number) instead of a list that both rewrite: what one writes no longer brings back what the other has just taken away.
- **The locks are only asked for when there is a mark to judge**, and then waited for up to three seconds. Most visits find no mark and no longer wait at all.
- **Only the marks seen before the question are judged**, and only if they are still there after the answer: a window that arrives, or has arrived, meanwhile is not a crash. Found while writing the tests.
- **Put out of the campus, or refused by the server:** the mark goes. It stays when the graphics card was taken back, whatever the page does before it loads again.
