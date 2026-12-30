---
title: Bring the new graphics and npm run check to dev
status: done
priority: P1
domain: harness
gpu: yes
assignee: JustinPar
files: client/render/, client/main.js, client/people.js, client/quality.js, client/bench.js, client/audio.js, client/index.html, client/style.css, client/football/, client/objects/, crates/server/, crates/football-server/, client/assets/, tools/check/, tools/scene/, tools/textures/, maps/, docs/GRAPHICS.md, AGENTS.md, README.md
merged: 2026-12-30 11:06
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

30 December 2026: finished, in `dev`. **To be confirmed** on a real phone: the last measure is older than the lighter shaders and the final light. The question is in `check-new-graphics.md`.

Lost on the way: nothing that was asked for. The sky and the sun changed: it is the end of the afternoon everywhere.

## Proof

- `npm run check -- --gpu`: 27 steps of 27. `npm run check:heavy`: 30 steps of 30, with 576 hours of walking by the bots, the ten views in high quality, a whole football match, 96 players at once and an evening of play.
- One trap is online today as well: the hollow of the sculpture of the hall. It is in `tools/check/known.json`, and its repair comes with the next maps. "Je suis coincé" frees whoever falls in it.
- The QA refused the first version (panels turned salmon in a match, stains on a floor, chairs through jackets, a sign cut in two), then approved it for `dev`: graphics 4, stability 4, fluidity 3 until the measure on a phone; fun, readability and touch unchanged. Without labels, it preferred the new version at 14 places out of 15, with one tie.
- Budgets of a phone, measured / limit: 195 / 320 draws, 220,000 / 300,000 triangles, 228 / 260 MB of textures, 106 / 115 MB of geometry, 10.4 / 10.8 MB to download, 209 / 220 requests.
- On an iPhone 14 Pro Max, medium quality, over https, before the last changes: 55.5 images a second, 33.6 for the slowest 1 %. Online at the same time: 59.2 and 24.7. A little less on average, clearly fewer jolts.

![Six places online and in the new version](img/new-version.webp)

![The ten fixed views, online and in the new version](img/new-version-ten-views.webp)
