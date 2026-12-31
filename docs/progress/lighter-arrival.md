---
title: A walk on the campus loads neither the weapons nor the football match
status: in-progress
priority: P2
domain: performance
gpu: no
assignee: JustinPar
files: client/main.js, client/football/index.js, client/render/models.js, client/render/character.js, client/render/effects.js
---

**The goal it serves:** one link and you are in. Keep loading short.

## What the player will see

The same campus, with about fifteen files fewer to wait for. The weapons come with the match of the old computer, the football match when one gets near the Cratère or joins one.

## Done when

- On arrival on the campus, the page asks for none of `arsenal.js`, `rifles.js`, `sidearms.js`, `hands.js`, `equipment.js`, `studio.js`, nor for `match.js`, `stage.js`, `controls.js`, `flow.js`, `effects.js` of football. A scenario says so, and fails today.
- `requests` in `npm run check` goes from 219 to 206 or fewer; the limit of `tools/check/budgets.json` comes down with it. With the serves on the tennis court (#159) it is at 220 of 220 today.
- A match and a football match still start at once from their link (`/?cs`, `/?foot=CODE`), and a cut while the files come says so and lets one try again.

## Where it stands

Counted on 1 January 2027: 219 files to walk on the campus, 19 of which are only for a match. The rest is mostly needed: 33 pictures of surfaces, 28 for the bodies, 59 scripts for the drawing.

Tried first, on the website with a network slowed down to 10 Mbit/s and 80 ms: asking for all the scripts together (`modulepreload`) brings the home page about 0.15 s sooner. Not enough for a list to keep up by hand.
