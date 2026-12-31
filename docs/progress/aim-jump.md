---
title: The view no longer jumps when a thumb rolls on the fire button and another finger taps
status: done
priority: P1
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 11:42
files: client/touch.js, test/fingers.test.mjs
---

## What the player will see

In a match on a phone, the aim stays where it is when the thumb rolls a little on the fire button while another finger touches the screen.

## Done when

- A button held by a thumb that has moved by less than 8 pixels does not turn the view, whatever the other fingers do. A test fails without the change.
- Two fingers at once, while somebody else is followed, are still one touch.

## Where it stands

Since `spectator-touch`, a touch marks all the other fingers as having moved, so that two fingers count as one touch. The thumb on a button was marked too, and its next move turned the view by all it had rolled since it landed: up to 2.2 degrees, enough to miss. Found by the second reading of that change, before it went online.

Only the fingers that look around are marked now.

`test/fingers.test.mjs` moves fingers on `client/touch.js` without a browser: the view jumped by 7 pixels before the change, and does not move after it. A second test holds that two fingers are one touch while somebody else is followed.

## Proof

- Approved by the QA on 31 December 2026, with real touches in a match: up to 2.24 degrees on `dev` when a thumb rolls on a button and another finger taps, 0.00 now, on fire, jump, crouch, reload and the second action.
- While somebody else is followed, two or three fingers at once are still one step, as before.
