---
title: The gesture shown to a newcomer lies on the button it speaks of
status: done
priority: P2
domain: interface
gpu: no
assignee: JustinPar
merged: 2026-12-31 14:10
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

The line now stays between the stick and the button, however wide what the button says, and breaks in two when it has to. The scenario `newcomer` lays the ten gestures beside four labels at the three sizes. Without the change it fails: 16 points over the button, "Passer" 7 points under it.

On a phone 667 points wide, a long gesture beside a long label still covers the edge of the resting stick. It lets the thumb through.

## Proof

- Approved by the QA on 31 December 2026: the first visit played up to "À toi de jouer" at 667x375, 844x390 with a notch, 915x412, 640x360, 1024x768 and 768x1024. On the real clock, no picture has the line on the button any more; it lay 16 points over it before.
- A touch on the lower edge of "Parler" talks; it did nothing before. "Passer" is at least 21 points away from the button.
- On a computer of 1366x768 the line is where it was, to the point.
- `newcomer`, `invitation` and `screens` pass; `newcomer` fails without the change.
- What is left: the line slides by about 80 points when the button goes away (667x375); at 640x360, with a teacher who has a long name, it takes three rows and "Passer" comes within 8 points of the stick.
