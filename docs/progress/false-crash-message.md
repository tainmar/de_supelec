---
title: Two windows are not a crash
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/quality.js, client/main.js, test/quality.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

No more « Ton téléphone a coupé la dernière visite », nor low quality for a week, because the game was open in another tab.

## Done when

- Opening a second window while the first one arrives says nothing and lowers nothing.
- A real crash while the campus loads is still noticed.
- Tests of both in `test/quality.test.mjs`, the first of which failed before.

## Where it stands

The mark that a visit leaves while it arrives was one for the whole browser: a second window took that of the first one for a crash. Each window now writes its own, and holds a lock of the browser as long as it arrives. The browser gives the lock back when the page is gone, whatever took it. A mark whose lock is held is that of a visit going on.

Browsers only have these locks on a safe address (https, or this computer). Elsewhere, a mark means a crash, as before.

The page asks for the locks before anything else: it waits for the answer 300 ms at most, and does as before without one.

The scenario `quality` opens a second window while the first one arrives. With the code of before it fails: the second one says « Automatique (basse) ».
