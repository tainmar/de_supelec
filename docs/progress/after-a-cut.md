---
title: Back from a cut, the end of the match and the last words
status: done
priority: P3
domain: bugs
gpu: no
assignee: tainmar
merged: 2027-01-01 08:58
files: crates/server/src/room.rs, client/link.js, client/main.js, tools/check/scenarios.mjs
---

## What the player will see

Somebody who comes back late from a cut is told who won, and hears the words that were for them, and only those.

## Done when

- A Counter-Strike match that ended during the cut says who won to whoever comes back within a minute, winner or loser, as football does. Today the winner sees their quest, nobody reads the result, and the next match already shows 0-0.
- Somebody who changed teams is not told, when they come back, what the team they left said meanwhile, nor the other team before they joined it.
- Words waiting for their turn are still said if their author leaves the room.
- Beyond 300 messages at once, the page is told which numbered ones were not heard.
- `cutOrWrong` (`client/render/players.js`) tells a network that fails from a file that cannot be read: a damaged model that raises a `TypeError` still fails the check.
- What was on its way when the connection broke is told again: a slice of pizza won, somebody killed. `come_back` in `room.rs` goes on from `last_snapshot`, which counts what was sent, not what arrived.
- Each of them has a test, or a scenario that cuts the network.

## Where it stands

Found by the second QA of `reconnection-leftovers`; none of it prevented from playing on.

- **Who won** is kept for a minute and told to whoever comes back, whatever their side, with how long the next match still waits, or that it has begun. It stays in the chat too, since the next round calls at once.
- **The words** are kept with the list of those who heard them. The page says in its first message (`back`) which team was chosen during the cut, so that the team one leaves keeps its secrets.
- **Last words** go on after their author has left, one a second for all those who left together and thirty at most, so that leaving is no way to write faster.
- **Beyond 300 messages at once**, the server answers « heard: no » to those that carry a number. Football and the relay have a loop of their own, and no numbered message.
- **A file that did not come**: only the promises of the network go through `arrived()` (`client/render/packed.js`). A `TypeError` from anywhere else is a mistake again.
- **What was on its way**: a quest, a return to life, a question are told again for a minute, everybody's events for as long as they were already (5 s, 10 for a slice of pizza, which is the time to eat it), each with its tick. The page leaves out what it had.

## Proof

- `crates/server/tests/come_back.rs` (seven more tests), `flood.rs` on a real socket, `test/link.test.mjs` and `test/pictures.test.mjs`.
- The scenario `who-won` plays two whole matches on an emulated phone, cut before the last round: [back before the next match, and after it began](img/who-won.webp). With the code of before, it waits in vain.
- The QA refused it once: the tick of an event took the place of where a grenade goes off, for a browser on a slow network, and a team chosen while the page was already calling came too late to keep the secrets of the other. Both repaired, each with a test that failed.
- `npm run check`: 63 steps, all well, budgets included. After it, one line of the server changed, which leaves out the death of somebody who is up again: its test, all those of the server and the scenarios `who-won`, `dropped`, `rounds` and `reconnection` were played again, not the rest.

Left, found by the QA: the thirty last words are first come, first served, so somebody who floods and leaves may silence another who leaves just after. « Mission accomplie » covers the line of the chat for a moment; the title above stays in sight.

Not checked: a real phone.
