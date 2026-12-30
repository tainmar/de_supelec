---
title: The corner windows of Mesny and Boucherot with their bars
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: client/render/fronts.js, client/render/trim.js
---

## What the player will see

The two lecture theatres with the same window frames as the rest of the front.

## Done when

- The corner windows of Mesny and Boucherot have posts and rails, inside and outside.
- `test/trim.test.mjs` covers them.

## Where it stands

Seen by the QA of the new version: these two windows are plain panes. They turn a corner, which `fronts.js` does not handle.
