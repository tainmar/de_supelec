---
title: Two windows, the last cases of a false crash
status: done
priority: P3
domain: bugs
gpu: no
assignee: JustinPar
merged: 2027-01-01 13:08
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

- **Killed while it arrives:** told, in low quality. At Gif 8 times out of 8 when it loads again at once; at Rennes the one time it was tried.
- **Two windows hidden and back together:** no mark while they are hidden, both marks once they are back, 25 times out of 25. A third window opened at the end said nothing. Closed or loaded again by hand: nothing said.
- **Second window opened by a busy first one**, each browser on two cores with five endless loops: nothing wrong in 9 openings out of 9. The code before was wrong at its first opening.
- **Refused by the server:** QA refused the first version, where a game that fills up while its map loads left the mark. Repaired: a full room, and a reserved name (that answer was simulated), leave none; somebody refused who then enters and is killed is told.
- The scenario `quality` has such a refusal now: its author saw it fail without the repair and pass with it. `test/quality.test.mjs`: 25 tests.

Not checked: a real phone, and a name really reserved by an account.
