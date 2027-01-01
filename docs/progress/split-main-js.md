---
title: client/main.js in pieces
status: in-progress
priority: P2
domain: harness
gpu: no
assignee: tainmar
files: client/main.js, client/
after: new-version
---

## What the player will see

Nothing. Friends and their agents stop getting in each other's way: 2,500 lines in one file today.

## Done when

- `main.js` is under 600 lines: the start and the loop. The rest goes by subject, one pull request each: lobby and menus, network, input, chat, visitors, matches.
- No change of behaviour: `npm run check` passes, with the same pictures and budgets.
- No new global, no framework, no build step.

## Where it stands

Not started. Begin right after `new-version` is merged, never at the same time. Announce each piece with its draft pull request.
