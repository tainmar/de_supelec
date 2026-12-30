---
title: As many people as the phone can stand
status: ready
priority: P1
domain: performance
gpu: no
assignee: none
files: client/people.js, client/render/players.js, tools/characters/
after: new-version
---

## What the player will see

Fifteen to thirty people in sight on a phone, instead of nine at most.

## Done when

- People have two lighter versions: about 2,500 triangles past 10 metres, 600 past 25. They have 7,000 to 10,000 at any distance today (V6 in `docs/AUDIT.md`).
- Those far away move at a lower rate, and nobody sees them change version from 25 metres on.
- The number adapts to how fast the pictures come, without anybody vanishing in full view.
- 24 people in the cafeteria stay within `tools/check/budgets.json`.
- Measured with `/?bench=medium` on a real phone before it is called done.

## Where it stands

Not started. Wait for `new-version`, which already changes how bodies are drawn and their memory.
