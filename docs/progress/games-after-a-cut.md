---
title: A mini-game missing after a cut on arrival comes back without reloading the page
status: ready
priority: P3
domain: bugs
gpu: no
assignee: none
files: client/games/index.js
---

## What the player will see

A phone that lost the network for a moment while the campus opened still finds the tennis court, the relay and football, without reloading the page.

## Done when

- a mini-game whose file could not come on arrival is asked for again, through `late()` of `client/page.js`, and only then
- on arrival nothing is downloaded twice: the campus stays within 206 files (`tools/check/budgets.json`)
- a scenario cuts one of them on arrival and finds it afterwards

## Where it stands

`client/games/index.js` loads each game once with `import()`, and `Games` leaves out one that failed: it never tries again. Routing it through `late()` as it is would ask for four files twice on arrival (205 → 210 files).
