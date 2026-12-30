---
title: Bring the new graphics and npm run check to dev
status: in-progress
priority: P1
domain: harness
gpu: yes
assignee: JustinPar
files: client/render/, client/main.js, client/people.js, client/quality.js, client/bench.js, client/audio.js, client/index.html, client/style.css, client/football/, client/objects/, crates/server/, crates/football-server/, client/assets/, tools/check/, tools/scene/, tools/textures/, maps/, docs/GRAPHICS.md, AGENTS.md, README.md
---

## What the player will see

The campus with its new light, on the real site, once the person in charge has merged `dev` into `main`.

## Done when

- The branch is on top of the open weight room and its mirror (`8f627f2`), and the light, what is seen from where and the reflections were computed again for this map.
- `npm run check -- --gpu` passes whole, and `npm run check:heavy` once.
- Measured on a real phone with `/?bench=medium`: 30 images a second at the very least in the slowest 1 %. Until then, the change stays to be confirmed.
- The pull request to `dev` shows the ten views before and after, and says what is lost, if anything.
- `docs/GRAPHICS.md` agrees with `docs/ART.md`: it still praises the brown tarmac and the large travertine.

## Where it stands

Written, on a branch nobody else can see yet. Waits for `true-materials` and `natural-placement`. Last measure on a phone, before the picture could lower its sharpness for a moment: 55 images a second, 34 for the slowest 1 %. Online today: 59 and 25.
