---
title: A phone on a slow network is no longer cut off
status: ready
priority: P1
domain: bugs
gpu: no
assignee: none
files: crates/server/src/connection.rs, crates/server/src/room.rs
---

## What the player will see

On a poor network, a picture that jumps a little, but a visit that goes on.

## Done when

- A phone that reads at a third of what the server sends stays connected for 5 minutes, and is never more than 2 seconds late: old positions are dropped rather than kept waiting.
- A phone busy loading the campus for 40 seconds is still there when it is done.
- What protects the server stays, and its tests pass unchanged.
- Tests with a slow reader, for the campus, a match and football.

## Where it stands

Not started. Limits on what a connection may leave waiting are right for the server, but honest phones reach them too.
