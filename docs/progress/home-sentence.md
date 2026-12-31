---
title: The sentence under « Un lieu te manque ? » is on every screen
status: in-progress
priority: P1
domain: interface
gpu: no
assignee: JustinPar
files: client/style.css, tools/check/scenarios.mjs
---

## What the player will see

On the home page, « Maison de famille, domaine, école, village : on les reconstruit, et tu y invites les tiens. » on phones and small computers too. It was hidden on every screen less than 800 points high, so on nearly all of them.

Asked by Justin (31 December 2026), who looked for it on the site.

## Done when

- The sentence is whole and in sight on arrival, on phones held sideways or upright and on computers.
- "Entrer sur le campus" and the characters are no less in sight than before.
- The scenario `screens` fails when the sentence is hidden.

## Where it stands

- On a phone held sideways, the sentence takes one line below the address. The box is tighter by a few points, and the subtitle holds on one line on a phone held upright.
- Measured on 13 sizes, from 568x320 to 1920x950: the sentence is whole on arrival on all of them, and the button higher than before or at the same place.
- `screens` passes, and fails with the style of before on every screen where the sentence was hidden.
