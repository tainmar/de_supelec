---
title: The gesture shown to a newcomer lies on the button it speaks of
status: in-progress
priority: P2
domain: interface
gpu: no
assignee: JustinPar
files: client/style.css, client/guide.js, tools/check/scenarios.mjs
---

**The goal it serves:** someone who opens the link for the first time understands within ten seconds.

## What the player will see

"Parler" whole, and the gesture beside it. A thumb that lands on the lower edge of "Parler" talks, and never ends the visit.

## Done when

- On 667x375, 844x390 and 915x412, the line of the gesture (`#guideHint`) does not touch the button of the moment (`.t-action`), whatever the two say.
- "Passer", which ends the visit, is at least 12 points away from it.
- A scenario of the check says so. It failed before.

## Where it stands

Seen on 31 December 2026 on the pictures of the scenario `invitation`: the line covered the lower 16 points of the button, and "Passer" began right under it.

Done, to be read: the line stays between the stick and the button, however wide what the button says, and breaks in two when it has to. The scenario `newcomer` lays the ten gestures beside four labels at the three sizes. Without the change it fails: 16 points over the button, "Passer" 7 points under it.

On a phone 667 points wide, a long gesture beside a long label still covers the edge of the resting stick. It lets the thumb through.
