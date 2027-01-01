---
title: An invitation that cannot be followed says so
status: in-progress
priority: P3
domain: harness
gpu: no
assignee: JustinPar
files: client/games/index.js, client/main.js, test/games.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

Somebody who follows an invitation always learns what happened: the game, or a sentence that says why not.

## Done when

- `/?game=football&code=ABCDE` whose `client/football/index.js` cannot be downloaded says « Impossible de jouer pour le moment. », and one walks on the campus. Today, nothing happens and nothing is said.
- The chat opened while a football match is loading is put away when the match begins. Today the hidden field stays open under the match, takes the keys, and is still open afterwards.
- A test for each, which failed before.

## Where it stands

Not started. Found by the QA of #100 on 31 December 2026: the first by reading the code, the second by playing; both are the same on `dev` before that work.
