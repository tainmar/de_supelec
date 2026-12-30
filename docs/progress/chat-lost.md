---
title: A message is no longer lost when one taps beside it
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: client/main.js, client/index.html, client/style.css
---

## What the player will see

A button to send, and a text that is still there after a tap in the wrong place.

## Done when

- A tap outside closes the chat and keeps the text for the next time. « Envoyer » is within reach of the thumb.
- The keyboard of the phone covers neither the field nor the button.
- A scenario of `npm run check` writes, taps beside, opens again and sends. It failed before.

## Where it stands

Not started. B4 in `docs/AUDIT.md`.
