---
title: A new room no longer takes the reflections of another
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: client/render/probes.js, client/assets/light/shine.webp, test/probes.test.mjs
---

## What the player will see

The green floor under the stairs of the gym shines again, and no floor goes matt the day a room is added at the other end of the campus.

## Done when

- The floor around (120, 3240, 16) reflects as it did before the lab.
- What each room gets does not depend on the size of the others: those a player crosses come before the largest ones.
- A test names the places that must keep their reflections: the ways to the gym, to the cafeteria and to the BDE.
- The memory of textures and the download do not grow by more than 2 MB and 50 kB.

## Where it stands

Not started. Found by the QA of `power-lab`. `client/render/probes.js` keeps 110 panoramas for the rooms, the largest first. The lab and its corridors pushed out about a dozen: this one, and rooms of the residences where no difference was seen. The next large room will push out more.
