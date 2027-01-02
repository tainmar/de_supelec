---
title: The questions scenario finds somebody to talk to every time
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: tools/check/scenarios.mjs
---

## What the player will see

Nothing: `npm run check` stops failing at random, so what it says about the students who answer can be trusted.

## Done when

- `npm run check -- --only scenarios:questions --cpu` passes 5 times out of 5 on the same code
- if a student really is missing from where the scenario looks, that is told, not hidden

## Where it stands

On 2 January 2027, on `main` without any change, it failed once out of two runs: « nobody to talk to ». In a full check it failed once out of three.
