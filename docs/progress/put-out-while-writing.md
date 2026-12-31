---
title: Put out while writing, the keys walk again
status: in-progress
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

- The scenario `surprise` is put out in the middle of a word. It fails with the code of before.
