---
title: Movement after a football connection comes back
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: tools/check/scenarios.mjs, client/football/index.js
---

## What the player will see

After a cut the player can keep running without lifting the thumb from the stick.

## Done when

- Record the stick, phase, speed and position before and after each kind of outage. Reproduce the failed check and distinguish a lost input from a player unable to move.
- Keep the one-second movement check and the checks for the same match, player and teammates. Run both kinds of cut repeatedly.

## Where it stands

On `09685a2` the speed was at most one a second after reconnection in `stoppage`. The same commit passed on its own and in the whole check. The failure picture shows the lobby of the first page, not the pitch of the second.

Seen again on `76d63b9` after 21 seconds, well before the 90-second deadline.
