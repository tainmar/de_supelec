---
title: The real-time socket test under load
status: done
priority: P3
domain: harness
gpu: no
assignee: jeremk
files: tools/check/index.mjs, package.json, test/e2e.test.mjs
merged: 2026-12-31 07:55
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

At `5df52cc` one client received 64 snapshots with several test processes competing for time. All eight socket tests passed in isolation and the full suite passed with Node test concurrency set to one.

At `cc2c6de` both `npm test` and `npm run check` pass `--test-concurrency=1` to Node. The socket test prints each player's snapshot count and last acknowledgement. Its four players, ten seconds and assertions are unchanged.

Both entry points ran all 40 JavaScript test files exactly once with no overlap, measured at process start and exit without the local Node wrapper. The 156 Rust tests and 219 JavaScript tests passed, including all eight socket tests. The four players received 322, 322, 321 and 321 snapshots in ten seconds. Each reached acknowledgement 610.

The two full checks on `cc2c6de` passed 38 of 39 steps each, including the eight budgets. The first met five people but the network cut interrupted eleve9. Independent QA saw reconnection succeed but met only two people during slow arrival despite 793 frames with the guide. QA rated socket test stability 4/5, other areas unchanged, and withheld overall approval.

In a separate local combination with #76 at `c8579b4`, the reconnection and message checks passed. The two returns took 8.9 and 6.7 seconds and all 18 messages arrived once. The combined check did not change either branch.

An isolated diagnostic for [slow-arrival-crowd](slow-arrival-crowd.md) used the existing `fastServer` clock at speed 1 for the second phone. With server seeds 1 and 2, the visitor met only two people. With seed 2010, ten consecutive visits met four people each and saw the guide for 809 to 813 frames. The 4G settings and every assertion were unchanged. This experiment ran outside the regular check. Keep other scenarios on their own seed and retest after any change to the population.

With #91 applied to `e0041d8`, `npm test` passed 158 Rust and 233 JavaScript tests. All 42 JavaScript files ran once, peak concurrency one. Players received 321, 321, 320 and 320 snapshots and all reached acknowledgement 609.

On `d3ff181`, an isolated replay of [football-resume-stick](football-resume-stick.md) caught a fall at the one-second sample. The thumb was down, the client had sent direction (90, -90) in packet 428 and the server acknowledged 426. Speed went from zero to 2.7 in 400 ms without lifting the thumb. The subsequent repair in #76 checks the direction after a fall. Both football and campus reconnections passed on `e881ea2`. Only [slow arrival](slow-arrival-crowd.md) failed on that base, with three people in 733 frames with the guide.

Independent QA on #91 combined with `e881ea2` passed 40/41 steps, 166 Rust and 236 JavaScript tests. All 42 files ran once, peak one. The socket file ran alone for 12.7 s. Stability 4/5, other areas unchanged. Slow arrival met five people. The score appeared once as expected in `last-whistle`, but a list logo failed to decode during the cut. This second QA refusal leaves #91 in draft.

#104 changed the loader on dev. The final whistle passed after that change. Late logos and the number of people on the forecourt have their own tasks, `list-logos-after-cut` and [slow arrival](slow-arrival-crowd.md).

## Proof

Independent QA approved #91 combined with dev at `12922e2`. The full check passed 44/44 steps in 578 s with one browser. Both commands passed 179 Rust and 273 JavaScript tests, including all eight socket tests.

The start and exit times of the 47 JavaScript test files showed that each ran once, with no overlap, under both commands. The socket file ran alone for 12.549 s under `npm test` and 12.504 s under `npm run check`. The four players received 321, 321, 320 and 320 snapshots in ten seconds. Each reached acknowledgement 608. The requirements remain above 250 and above 400 respectively.

Test stability 4/5. Reconnection took 9.4 and 6.7 s. Slow arrival met five people on this run. The population still varies. Fun, readability, touch controls, graphics and fluidity unchanged. The score was visible after the cut and on return. The eight phone budgets passed with 257 draws, 291,202 triangles, 8.45 MB downloaded and 192 requests. No game code changed.
