---
title: Put out while writing, the keys walk again
status: done
merged: 2026-12-31 03:35
priority: P3
domain: bugs
gpu: no
assignee: JustinPar
files: client/main.js, tools/check/scenarios.mjs
---

## What the player will see

Back on the campus, the keys walk at once, even if the server put them out while they were writing.

## Done when

- Being put out, or losing the connection for good, closes the field of the chat. What was written is kept, as after a tap beside it.
- A scenario writes, is put out, comes back and walks. It failed before.

## Where it stands

Found by the QA of `messages-over-title`, on a computer: the field stays open, and the keys of movement do nothing until Enter or Escape. Leaving a place, in whatever way, now closes the field (`resetGameState`).

## Proof

- The scenario `surprise` is put out in the middle of a word, comes back and walks. It fails with the code of before.
- Played by the QA on 31 December 2026, with the server that puts out whoever does nothing: back on the campus one walks 147 units in a second on a computer and 153 on an emulated phone; on `dev`, none, with the field stuck open. Also put out of a match, and called to a football match, while writing. The keyboard of a real phone was not checked.
