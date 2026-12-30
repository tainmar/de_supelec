---
title: A lost connection no longer throws the player out
status: ready
priority: P1
domain: bugs
gpu: no
assignee: none
files: client/main.js, client/football/match.js, crates/server/src/connection.rs, crates/server/src/room.rs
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

Not started. First in the audit: B1, B2, B3, B8.
