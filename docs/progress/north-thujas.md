---
title: The trees of the long forecourt, in the shape they had
status: done
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
merged: 2027-01-02 07:52
files: client/render/trees.js, maps/src/nord.map
after: north-entrance
---

## What the player will see

Along the long red forecourt of the north, dense evergreens in the shape of an egg, close to the ground, as on the photos, and not small trees on a trunk.

## Done when

- A kind of tree of its own in `env_tree`, drawn in at most as many triangles as the pine.
- Those of `nord.map` along the forecourt have it, none like the next one in height and in width.
- The views of the north in `npm run check` stay within the budgets. Trees have no part in the light computed ahead: nothing to compute again, which is to be checked.

## Where it stands

`thuja`, a kind of `env_tree`: an egg closed down to the ground, its fans upright, more of them at the foot, which hide its trunk (`test/trees.test.mjs` looks for it from all around). Four of them stand along the forecourt, 118 to 152 units high, none like the next one. A phone draws each in 1,030 triangles, against 2,082 for a pine; in high quality, 23,848 against 24,408.

The trees do have a part in the light computed ahead: they give shade in the scene that Blender lights. It is computed once for these, for the [rugby pitch](rugby-pitch.md) and for what hangs on the walls.

Seen on a photo taken from the ground while doing `north-entrance`. That photo is not free and is not in the repository. Their height and their number are a guess: to be confirmed by whoever remembers.

## Proof

- `test/trees.test.mjs`: closed down to the ground, its trunk hidden from all around, and no more triangles than a pine.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
