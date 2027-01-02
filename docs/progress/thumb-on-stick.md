---
title: A thumb already on the stick walks, and does not get in the way of a menu
status: ready
priority: P2
domain: interface
gpu: no
assignee: none
files: client/controls.js, test/touch.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

On a phone, with the chat open, the left thumb comes down on the stick: the chat closes and one walks at once. Today it closes and nothing moves until the thumb is lifted and put down again. With the thumb resting on the stick, a menu scrolls under the other one.

## Done when

- The chat open, a thumb put on the stick and pushed walks without being lifted.
- A list of a menu scrolls while another finger stays on the stick.
- A finger that slides off a button and is lifted outside does not press it, with or without a thumb on the stick.
- One scenario plays the three, with real touches, and failed before.

## Where it stands

Found by the QA of `light-nearby` and `dialogues`, on 2 January 2027; none of the three comes from these changes. `clickAlways` in `client/controls.js` is what makes a button answer a second finger: the third point is there.
