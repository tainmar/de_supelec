---
title: A thumb already on the stick walks, and does not get in the way of a menu
status: ready
priority: P2
domain: interface
gpu: no
assignee: none
files: client/controls.js, client/touch.js, client/style.css, tools/check/scenarios.mjs
---

## What the player will see

On a phone, with the chat open, the left thumb comes down on the stick: the chat closes and one walks at once. Today it closes and nothing moves until the thumb is lifted and put down again. With the thumb resting on the stick, a menu scrolls under the other one.

## Done when

- The chat open, a thumb put on the stick and pushed walks without being lifted.
- A list of a menu scrolls while another finger stays on the stick.
- A finger that slides away from a button and comes back does not press it, with a thumb on the stick as without.
- One scenario plays the three, with real touches, and failed before (`held-stick`).

## Where it stands

Found by playing `light-nearby` and `dialogues`, on 2 January 2027; none of the three comes from these changes.

While one writes, the zones of the touch controls were taken off the screen: the thumb came down on nothing, and the browser took it for somebody who scrolls the page. They now stay under the chat.

No browser scrolls a list nor presses a button for a second finger while the first one holds the stick. `clickAlways` in `client/touch.js` already pressed the buttons; it now scrolls the lists too, and forgets a finger that slid by more than 15 pixels, as browsers do for a finger alone.
