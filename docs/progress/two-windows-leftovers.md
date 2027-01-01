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

## Where it stands

Found by the QA of `false-crash-message`. On an overloaded computer, a second window opened by a busy first one took it for a crash 23 times out of 32, never once the computer was quiet: the answer of the locks takes more than the 300 ms that the page waits. Two windows hidden together in their first 25 seconds left a mark 17 times out of 40, none with the code of before.

Seen on the way, close to these: the page put out of the campus keeps its mark of « arriving » in the lobby, and would take a phone that stops it there for a crash.
