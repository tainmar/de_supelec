---
title: Back from a cut, the end of the match and the last words
status: in-progress
priority: P3
domain: bugs
gpu: no
assignee: JustinPar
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

Found by the second QA of `reconnection-leftovers`; none of it prevents from playing on.
