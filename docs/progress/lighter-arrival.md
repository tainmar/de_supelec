---
title: A walk on the campus loads neither the weapons nor the football match
status: done
priority: P2
domain: performance
gpu: no
assignee: JustinPar
files: client/main.js, client/football/index.js, client/render/models.js, client/render/character.js, client/render/effects.js
merged: 2027-01-01 01:43
---

**The goal it serves:** one link and you are in. Keep loading short.

## What the player will see

The same campus, with about fifteen files fewer to wait for. The weapons come with the match of the old computer, the football match when one gets near the Cratère or joins one.

## Done when

- On arrival on the campus, the page asks for none of `arsenal.js`, `rifles.js`, `sidearms.js`, `hands.js`, `equipment.js`, `studio.js`, nor for `match.js`, `stage.js`, `controls.js`, `flow.js`, `effects.js` of football. A scenario says so, and fails today.
- `requests` in `npm run check` goes from 219 to 206 or fewer; the limit of `tools/check/budgets.json` comes down with it. With the serves on the tennis court (#159) it is at 220 of 220 today.
- A match and a football match still start at once from their link (`/?cs`, `/?foot=CODE`), and a cut while the files come says so and lets one try again.

## Where it stands

Done. `client/render/weapons.js` gathers what is only for a match, and comes with the first one; the football match comes within 3000 units of the pitch, or when one plays. While it comes, the page says « Le match arrive… » and « Préparation des armes… ». Cut on the way, it says so, and one tries again.

Tried first, on the website with a network slowed down to 10 Mbit/s and 80 ms: asking for all the scripts together (`modulepreload`) brings the home page about 0.15 s sooner. Not enough for a list to keep up by hand.

Left: on an iPhone, Safari may keep in mind that a file failed until the page is loaded again. Nobody has tried.

## Proof

`npm run check --gpu` against `dev`, 58 steps of 58:

| To walk on the campus | before | after | limit |
|---|---|---|---|
| files | 219 | 201 | 206 (was 220) |

10.0 MB are downloaded in all.

- New scenario `when-needed`: none of these files on arrival, eight once in the Cratère, and what the page says when they do not come. It failed before.
- `match` tries again after a cut of the weapons, then of what they reflect.
- QA, by another agent: accepted. Readability 4, fluidity 4, stability 4; the rest does not change.
