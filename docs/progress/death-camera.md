---
title: The view after elimination in a private match
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: client/main.js, tools/playtest/play.cjs
---

## What the player will see

The eliminated player can see the room during the end of the round without dark triangles across the screen.

## Done when

- Play a private match with delay, from both spawn routes. Check both players' pictures at elimination and in the next round.
- Keep the fallen body visible to the other player. Check the view near a wall too.

## Where it stands

In two high-quality playtests, before and after the new crowd, the picture `2-kill-Bob` showed large dark triangles across the room. They were gone at the next freeze time. Check the position of the camera relative to the body.
