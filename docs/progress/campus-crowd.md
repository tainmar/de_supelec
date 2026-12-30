---
title: As many people as the phone can stand
status: check-utilisateur
priority: P1
domain: performance
gpu: no
assignee: JustinPar
files: client/people.js, client/render/players.js, client/main.js, tools/characters/lighter.mjs, tools/check/scenarios.mjs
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

- `tools/characters/lighter.mjs` takes edges away one by one, those that change the shape, the clothes and the face least, and first the triangles that nobody can see. For each body: the head whole and the rest in 1,500 triangles, 2,500 in all, and 600, over the same vertices, in its own file. The head is looked at from nearby on its own, or the eyes would go.
- On a phone, 2,500 triangles from 10 metres on and 600 from 25; twice as far on a computer. On a phone only the two nearest have the whole body, and the eight after them a whole head.
- `Room` in `client/people.js`: 9 people at first, one more every half second as long as the pictures come at 57 a second or more, up to 24; one less every second under 52. People behind a wall or behind the player no longer count. Whoever is in sight stays, even when the pictures become slow: they then move at one picture in four. Six more at most when nearer ones arrive.
- The scenario `crowd` puts 24 people in the cafeteria, all in sight: 244 draws, 297,000 triangles. With thirty, 254 and 297,000.

Still 46 people on the whole campus: how many there are and where they gather is `campus-routines`.
