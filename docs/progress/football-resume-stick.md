---
title: Movement after a football connection comes back
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 15:25
files: tools/check/scenarios.mjs, tools/check/wire.mjs, tools/check/index.mjs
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

The first QA refused it: when the network goes silent, the page calls again after six seconds. On a page that draws a picture every half second, the look lasted longer than that, and found people who rightly ran again. The test network now keeps the new calls waiting until the look is over (`hush(true)` and `open()` in `tools/check/wire.mjs`), and the scenario says so if the cut has ended meanwhile.

The look also compares where everybody is: a player who slides without a stride nor a sound fails it, which passed before. And `stoppage` writes in the report, before, during and after each cut, where the thumb is, the phase of the match, the speed and the place of the player: a thumb that no longer counts and a player held back by the match can be told apart.

The second QA (31 December 2026) found everything repaired but one line: what `stoppage` notes was lost when it failed, the only time one needs it. A scenario that fails now says what it had noted until then. The inhabitants of the campus too are compared: one who slides during a cut fails `reconnection`.

Without a graphics card, `reconnection` failed at "the others walk", its two looks falling on the same picture. They are now half a second of drawn pictures apart, and it passes.

## Proof

- The QA (31 December 2026): 32 plays out of 32 pass on pages that draw a picture every 150 to 1000 milliseconds, and `stoppage` 4 of 4 without a graphics card on a busy computer, where it was 0 of 4. Clients broken on purpose are caught: a movement that does not stop, sounds that go on, people who slide.
- With a page that drops the thumb during a cut, `stoppage` fails and says `before: thumb 0.7 -0.7 … after: thumb 0.0 0.0`.
- `stoppage` and `reconnection` pass without a graphics card, on a computer that computed the light at the same time.
