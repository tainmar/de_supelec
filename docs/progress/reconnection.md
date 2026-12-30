---
title: A lost connection no longer throws the player out
status: in-progress
priority: P1
domain: bugs
gpu: no
assignee: JustinPar
files: client/link.js, client/main.js, client/football/match.js, client/football/index.js, crates/server/src/connection.rs, crates/server/src/hub.rs, crates/server/src/room.rs, crates/football-server/src/lib.rs, crates/football-server/src/room.rs, tools/check/scenarios.mjs, tools/check/wire.mjs
---

## What the player will see

Lock the phone, take the lift, change network: « Reconnexion… » for a moment, then the same place, the same match, the same score.

## Done when

- After a cut of up to 60 seconds, the player is back where they were on the campus, in their team in a match, on the pitch in football.
- When nothing has arrived for 3 seconds, the screen says so.
- One never meets one's own body left behind (B8 in `docs/AUDIT.md`).
- Two on a match, one drops for 10 seconds: the score stays (B2).
- Nobody can take the place of somebody else: the server gives each visit a key of its own, that is not shown anywhere.
- `npm run check` cuts the network in all three cases, in a scenario that failed before.

## Where it stands

Written and played; waits for the QA.

- The welcome brings a key of 128 random bits. A connection that ends without a goodbye leaves the player in their place for 60 seconds; another connection with the key takes over. The old one has no say any more, even if it still works.
- Whoever is cut off presses nothing: they fall if they were in the air, stop, and are shown as absent. In football the computer plays for them. As in CS 1.6, their body stays in the round and can be shot.
- After 3 seconds without news the screen says « Reconnexion… » and the player no longer walks on alone among frozen people; after 6, another connection is tried, then again after 1, 2 and 4 seconds, for a minute and a half.
- Coming in anew takes away the body that the last visit of this page left behind.
- A lost place counts among the 100 connections of its address: breaking connections on purpose does not fill the campus.

Played by the robot in real time, through a network that is cut (`tools/check/wire.mjs`): scenarios `reconnection` (campus and football, network cut then silent) and `dropped` (two in a match, 10 seconds). Without a browser: `test/link.test.mjs`, `crates/server/tests/come_back.rs`, and on real sockets `crates/server/tests/slow.rs`.

Not done: a page that the phone closed and that is opened again starts from the entrance. Its key is still in the tab, so it could come back too.
