---
title: The real-time socket test under load
status: in-progress
priority: P3
domain: harness
gpu: no
assignee: jeremk
files: tools/check/index.mjs, package.json, test/e2e.test.mjs
---

## What the player will see

Contributors can tell a busy test machine from a server that sends too few updates to players.

## Done when

- Keep the ten-second test, the requirement for more than 250 snapshots and the acknowledgement threshold.
- Schedule the timing-sensitive test so it has enough CPU time on a four-core machine. Verify the whole suite, including the other JavaScript tests.

## Where it stands

The aim is to measure the updates a player receives during a match on a busy machine.
Players keep the same game. Contributors should get a failure only when the server cannot keep up with the four players in the test.

Reserved at `9cf3b1e`. The full check passed 37/39 steps, 156 Rust and 219 JavaScript tests and the eight phone budgets, with Node tests run one file at a time outside the repository. Slow arrival met two people, then four on rerun. The reconnection scenario finished playing but the deliberate outage interrupted the body and texture of eleve1, then eleve14 and eleve15 in two focused runs. See `slow-arrival-crowd` and `load-after-cut`. Other open pull requests touch their files.

Run the socket suite without other test files competing with its ten seconds of play. Check both npm entry points without an external concurrency override. Keep the existing snapshot and acknowledgement assertions and check the number of JavaScript tests.

At `5df52cc` one client received 64 snapshots with several test processes competing for time. All eight socket tests passed in isolation and the full suite passed with Node test concurrency set to one.
