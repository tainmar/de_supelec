---
title: The slide of the Janet theatre can be read to the end
status: done
priority: P3
domain: bugs
gpu: no
assignee: JustinPar
files: client/render/safety.js, test/pictures.test.mjs
merged: 2026-12-31 20:14
---

## What the player will see

On the safety slide of the Janet theatre, the title no longer runs into what follows, and the warning at the bottom is whole.

## Done when

- With a wide font, as on a computer under Linux, no sentence runs into another nor leaves the slide.
- With the usual Arial, nothing changes.

## Where it stands

Seen by the QA of `far-furniture` on 31 December 2026. The slide asks for Arial, and each computer answers with what it has: the letters of some are a fifth wider. Each sentence now says how much room it has, and the browser narrows it when it is too long.

## Proof

- `test/pictures.test.mjs` measures the four sentences with wide letters, three quarters of their height: it fails without the change.
- QA of 31 December 2026, approved. With DejaVu Sans, the title ended at 396 over a sentence that starts at 380, and the warning at 1,425 of the 1,280 there are: they now end at 345 and 1,262. With the widths of Arial (Liberation Sans), not one point of the picture changes. Read on a phone of 844 × 390, from the seats and enlarged.
