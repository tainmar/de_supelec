---
title: The real-time socket test under load
status: ready
priority: P3
domain: harness
gpu: no
assignee: none
files: tools/check/index.mjs, test/e2e.test.mjs
---

## What the player will see

Contributors can tell a busy test machine from a server that sends too few updates to players.

## Done when

- Keep the ten-second test, the requirement for more than 250 snapshots and the acknowledgement threshold.
- Schedule the timing-sensitive test so it has enough CPU time on a four-core machine. Verify the whole suite, including the other JavaScript tests.

## Where it stands

At `5df52cc` one client received 64 snapshots with several test processes competing for time. All eight socket tests passed in isolation and the full suite passed with Node test concurrency set to one.
