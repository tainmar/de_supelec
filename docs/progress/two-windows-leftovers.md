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
- **Football:** nobody has an empty label over the head while their name is on its way.

Known and left: for the few minutes after a deployment, a window of the version before that is still arriving is taken for a crash by a new one. Its lock has another name, and code for that would be dead an hour later.

## Proof

An independent QA closed and killed real pages of Chromium, with up to twelve players on sockets:

- Killed while it arrives: told, in low quality, at Gif and at Rennes, 8 times out of 8 when it loads again at once.
- Two windows hidden and back together: no false word, 25 times out of 25. Closed or loaded again by hand: nothing said.
- It refused the first version: a game that fills up while its map loads left the mark. Repaired, and the scenario `quality` has a refusal of the server now: it fails without the line and passes with it.
- `test/quality.test.mjs`: 25 tests.

Not proven: the second window opened by a very busy first one. The false word came at the second opening with the code before, and never with this one, but the script stopped before counting them.
