---
title: The check passes on a Mac without a graphics card
status: done
priority: P2
domain: harness
gpu: no
assignee: OrqueStoique21
files: tools/check/index.mjs, docs/CONTRIBUTING.md
merged: 2026-12-31 12:45
---

## What the player will see

Nothing directly: this is a repair for the friends. `docs/CONTRIBUTING.md` says Linux or a Mac is enough, but on a Mac `npm run check` fails six played scenarios on a clean `dev`, so a friend on a Mac is told to repair `dev` before anything else, when `dev` is fine.

Part of the goal it serves: more people able to work on the campus, each with a check they can trust.

## Done when

- On a Mac (Apple chip), `npm run check` on a clean `dev` passes, without `--gpu`.
- Nothing changes on Linux: the same pictures and the same results as before.
- A scenario that fails on a Mac fails on Linux too, or the reason is written next to it.

## Where it stands

Found on 31 December 2026, on `dev` at b3601b2, on a Mac with an Apple chip, macOS 26, Node 26, Chrome Headless Shell 153.

Without `--gpu`, the browser draws with SwiftShader (`--use-angle=swiftshader`). Six scenarios fail, and fail again when run alone:

| Scenario | What it says |
|---|---|
| `slow-arrival`, `watching`, `rounds` | `the picture is never finished`, after about 340 s: in `check.finish()`, the fence or an occlusion query never becomes ready, and the 60,000 waits of 1 ms run out |
| `reconnection` | after the cut, the walkers go from 14 to 0 |
| `meanwhile` | `nothing to touch: .t-action` |
| `words` | waited in vain for `#cut` to be visible |

With `--gpu` (ANGLE on Metal) all six pass: `slow-arrival` 32 s, `watching` 28 s, `rounds` 26 s, `meanwhile` 24 s, `reconnection` 30 s, `words` 46 s. The other 41 steps pass without it.

Tried: adding `--use-gl=angle` before `--use-angle=swiftshader`. `meanwhile` still fails.

The picture of `meanwhile` at its failure says why: 3 pictures a second, and « Reconnexion… » shown while the network is up. The page, busy drawing with the processor, misses the server. The six are played in real time (`seed: null`, behind `wire.mjs`); the scenarios played in the time of the page are not hurt by a slow picture. The QA ran `watching` alone on `dev` without `--gpu` and it passed once in 53 s: on a Mac with SwiftShader, some of the six fail every time (`meanwhile`), others now and then.

Done: on a Mac, `tools/check/index.mjs` plays the scenarios with the graphics chip, and `--cpu` goes back to the processor for a Mac without Metal (a virtual machine). The views stay drawn by the processor, and so does the number of browsers open together. A stuck scenario waits 90 s, as with `--gpu`. Off a Mac, every argument is the one of before.

`words` fails on any computer without a graphics card for its own reason: #121 repairs it in the scenario.

## Proof

- Before, on `dev` at b3601b2, without `--gpu`: 6 of 47 steps failed, and the six again when run alone (`target/check`, 31 December 2026).
- After, on this branch rebased on `dev` at fb012c5, without any option: **✔ 48 steps, all is well (620 s)**, against 1,977 s before. Header of the report: « the views drawn by the processor, the scenarios by the graphics chip ».
- Budgets unchanged and met: 242/320 draws, 267,000/300,000 triangles, 41/54 programs. No test touched.
- QA: approved. Plaisir, lisibilité, contrôles mobiles and graphismes unchanged, after a look; fluidité 5 and stabilité 4 for the check. QA reproduced `meanwhile` failing on `dev` without the chip. Its four remarks were applied: the comment, `--cpu`, 90 s for a stuck scenario, the rebase.
- Not checked here: Linux, where the code passes the same arguments as before and the CI runs; an Intel Mac; a Mac without Metal, for which `--cpu` exists but was not run on such a machine.
