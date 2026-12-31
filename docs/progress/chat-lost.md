---
title: A message is no longer lost when one taps beside it
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 01:25
files: client/main.js, client/index.html, client/style.css, tools/check/scenarios.mjs
---

## What the player will see

A button to send, and a text that is still there after a tap in the wrong place.

## Done when

- A tap outside closes the chat and keeps the text for the next time. « Envoyer » is within reach of the thumb.
- The keyboard of the phone covers neither the field nor the button.
- A scenario of `npm run check` writes, taps beside, opens again and sends. It failed before.

## Where it stands

- A tap beside the field closes the chat, and what was written is there when it opens again. Not for others than those it was meant for: a message to the team is not left in the chat of everybody. Escape, on a computer, throws it away.
- « Envoyer » is beside the field, which is at the top of the screen, above the keyboard.
- The letters of the field are 16 px high on a phone: an iPhone zooms on smaller ones, and does not come back.

The scenario `arrival` writes, taps beside, opens again and sends with the button.

The keyboard of a real phone is still to be seen: the browser of the tests has none.

## Proof

- The scenario `arrival`, and by hand at 568x320, 667x375, 844x390 and 932x430, on the campus and in a match, with a network cut, a turned phone and a very long text.
- Approved by the QA. Not checked: the keyboard of a real phone.
