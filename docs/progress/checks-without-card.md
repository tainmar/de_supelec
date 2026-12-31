---
title: The check « meanwhile » passes without a graphics card
status: ready
priority: P2
domain: harness
gpu: no
assignee: none
files: tools/check/scenarios.mjs, client/render/
---

## What the player will see

Nothing. Whoever works without a graphics card can trust the check.

## Done when

- `node tools/check/index.mjs --only scenarios:meanwhile` passes five times in a row without `--gpu`. It waits a fixed half second where a slow computer needs more: wait for what is expected instead.
- `shine.webp` is asked for once in a visit, and not twice.

## Where it stands

Not started. Both seen on `dev` on 31 December 2026.
