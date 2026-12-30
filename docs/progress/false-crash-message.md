---
title: Two windows are not a crash
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: client/quality.js, client/main.js, test/quality.test.mjs
---

## What the player will see

No more « Ton téléphone a coupé la dernière visite », nor low quality for a week, because the game was open in another tab.

## Done when

- Opening a second window while the first one arrives says nothing and lowers nothing.
- A real crash while the campus loads is still noticed.
- Tests of both in `test/quality.test.mjs`, the first of which failed before.

## Where it stands

Not started. The mark a visit leaves while it arrives is shared by all the windows of a browser: it has to say whose it is, and whether that one is still alive.
