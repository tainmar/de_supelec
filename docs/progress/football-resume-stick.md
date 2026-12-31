---
title: Movement after a football connection comes back
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: tools/check/scenarios.mjs
---

## What the player will see

After a cut the player can keep running without lifting the thumb from the stick.

## Done when

- Record the stick, phase, speed and position before and after each kind of outage. Reproduce the failed check and distinguish a lost input from a player unable to move.
- Keep the one-second movement check and the checks for the same match, player and teammates. Run both kinds of cut repeatedly.

## Where it stands

On `09685a2` the speed was at most one a second after reconnection in `stoppage`. The same commit passed on its own and in the whole check. The failure picture shows the lobby of the first page, not the pitch of the second.

Seen again on `76d63b9` after 21 seconds, well before the 90-second deadline.

Two different things, and the game is right in both.

- **The speed.** `09685a2` measured it at one instant, when a shot or a shove may hold the player back for half a second. Since `c778f43`, half an hour later, the scenario looks at where the player runs, for three seconds at most. It was not seen again.
- **The last step.** What failed on 31 December 2026, in two full checks out of two, is another line: "without news, everybody stands still". A body takes a fraction of a second to end its step, and the scenario left 0.7 s of the clock for it. A page on a busy computer may draw nothing for most of that time. The time is now counted in what the page draws, a quarter of a second at most for each picture, as the game does.

A page stopped on purpose for 0.6 s fails the scenario of before, and passes this one. Players who run on the spot during a cut still fail it. Five times out of five with sixteen other programs at full speed on the machine, for both kinds of cut.
