---
title: Put out while writing, the keys walk again
status: ready
priority: P3
domain: bugs
gpu: no
assignee: none
files: client/main.js, tools/check/scenarios.mjs
---

## What the player will see

Back on the campus, the keys walk at once, even if the server put them out while they were writing.

## Done when

- Being put out, or losing the connection for good, closes the field of the chat. What was written is kept, as after a tap beside it.
- A scenario writes, is put out, comes back and walks. It failed before.

## Where it stands

Found by the QA of `messages-over-title`, on a computer: the field stays open, and the keys of movement do nothing until Enter or Escape.
