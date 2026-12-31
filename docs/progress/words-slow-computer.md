---
title: The words of a cut, checked on a slow computer too
status: in-progress
priority: P2
domain: harness
gpu: no
assignee: Straussette
files: tools/check/scenarios.mjs
---

## What the player will see

Nothing changes in the game: it was right. This serves the messages of the chat, which must survive a cut: the check that watches over them can be believed again on a computer without a graphics card, where it always failed.

## Done when

- `words` passes on a computer without a graphics card.
- It still writes three words before the banner and five under it, and says so when it did not.
- It still fails when the page forgets what was written during a cut.

## Where it stands

- The scenario was wrong, not the game. When nothing arrives any more, the banner comes after 3 s and leaves when the new connection answers, after 6 to 7 s. Writing three words with the finger took 9 s with four cores and no graphics card: the scenario began to wait for the banner when it had already gone, and waited in vain.
- The page now writes these eight words itself, with its keys: three at once, five at the moment the banner appears. The words held back by the network and those of the two cuts are still written with the finger.
