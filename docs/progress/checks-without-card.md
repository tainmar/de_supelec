---
title: The check « meanwhile » passes without a graphics card
status: done
priority: P2
domain: harness
gpu: no
assignee: JustinPar
merged: 2027-01-01 04:45
files: tools/check/scenarios.mjs, client/render/
---

## What the player will see

Nothing. Whoever works without a graphics card can trust the check.

## Done when

- `node tools/check/index.mjs --only scenarios:meanwhile` passes five times in a row without `--gpu`. It waits a fixed half second where a slow computer needs more: wait for what is expected instead.
- `shine.webp` is asked for once in a visit, and not twice.

## Where it stands

- The scenario pressed « Passer un examen » half a second after it had stood the player in front of the desk. Without a graphics card, a picture takes longer than that and the button was not there yet: three failures out of three on `dev`. It now waits for the button to say so, before both exams.
- `shine.webp` was measured again on `dev`: it is asked for once in a visit, in medium and automatic quality, and not at all in high. Only whoever changes the quality during the visit has it asked for again, and the server answers that nothing changed (304). Nothing to repair.

## Proof

- `node tools/check/index.mjs --only scenarios:meanwhile`, without `--gpu`, five times in a row on the same computer: passed each time, in 118, 219, 206, 121 and 111 s, with other programs running beside it.
