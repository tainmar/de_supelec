---
title: Read the 2010 list names when someone is close enough to talk to
status: ready
priority: P3
domain: interface
gpu: no
assignee: none
files: client/style.css, client/main.js, tools/check/scenarios.mjs
---

## What the player will see

The names under the BDE and BDL logos stay legible while a student is within speaking distance.

## Done when

- Face the 2003–2010 panel in the clubs' corridor with a student nearby. Check at 844 × 390 and 915 × 412 that the player can read both 2010 captions.
- Tap the button to talk, then look at the panel again. The action offered must match what a tap does. Check that the button stays within thumb reach and clear of the other controls.

## Where it stands

Independent QA of the logo repair on dev at `2e29c9b` found that the [talk button covers the captions](img/list-action-overlap.webp) at 915 × 412 even though both logos have finished loading. The labels under Dix’It and Insomnia are behind the top edge of the button.

QA on `4fb6587` reproduced this at both sizes. Stand at `[-1045, -44, 237]` in first person, yaw 180°, pitch −15°, with a student in reach.
