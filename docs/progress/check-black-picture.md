---
title: A black picture fails the check
status: ready
priority: P3
domain: harness
gpu: no
assignee: none
files: tools/check/views.mjs, tools/check/index.mjs, test/black-picture.test.mjs
---

## What the player will see

Nothing directly: a room or a lawn that comes out black no longer reaches them because a check said all was well.

## Done when

- A view with no draw at all, or a picture that is one colour all over, fails the step and says which view.
- The same goes for the pictures of the other commit in `--against`: a black « before » compares nothing.
- A test shows it with a picture made by hand.

## Where it stands

On 2 January 2027, the « before » picture of `terrains` was black, with 0 draws, and the step passed: the difference was only one more line to look at. Cause: `--against` serves the page of the other commit with the server of this one. This server said that people sit on the ground, which that page had never heard of: it stopped at the first one it had to draw, and nobody looked at its errors. So the errors of the page count too (`before.problems` in `against`, `tools/check/index.mjs`), and the other commit had better run its own server.
