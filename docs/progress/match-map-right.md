---
title: On a phone, the map is away from the thumb in a match too
status: done
priority: P1
domain: interface
gpu: no
assignee: JustinPar
files: client/style.css, client/hud.js, client/controls.js, client/radar.js, tools/check/scenarios.mjs, test/plan.test.mjs, README.md
merged: 2027-01-01 21:59
---

## What the player will see

In a match on a phone, the small map is in the top right corner, as on the campus. It was over the stick, and a thumb that walks forward climbs to where it was.

## Done when

- On a phone held sideways, the map of a match is not over the stick.
- The deaths, which were written there, are beside it: they hide neither the score, nor the money, nor what is said in the middle of the screen, and nothing hides them, with names of twenty letters too.
- The scenario `thumb` checks it at five sizes of screen, and failed before.
- On a computer nothing moves: the map stays top left, as in CS 1.6.

## Where it stands

Asked by a collaborator, after [`map-away-from-thumb`](map-away-from-thumb.md), which had moved it on the campus only.

- The code of the game, the money and the chat go to the left edge, in the room that the map leaves.
- The deaths are written below the score, up to the map. Three at most, two while something is said in the middle or somebody invites to a game; there were six, over the score as soon as the names were long.
- What is said in the middle and the invitations are a little lower, not to touch the second death, and lower still during a cut of the network.
- The chat shows the last messages that have room above the stick (`fitChat` in `client/hud.js`), and the last four once open: on a small phone, four long ones covered the health.
- First review: refused, for that, and for a message over the deaths on the smallest phone and during a cut. The scenario now looks at all three.
- When the phone is turned, the bubbles leave free the new place of the map at once (`corner` in `client/radar.js`). They kept the old one for up to a second, and one of them went under the map: the scenario `screens` missed it by luck, and found it 40 frames later.

![Before; after](img/match-map-right.webp)

## Proof

- Online at both addresses since the evening of 1 January 2027, and three campuses load there without an error.
- `npm run check`: the scenarios `thumb`, `screens` and `match` pass, `screens` 40 frames later too, where it failed before. The 478 tests in JavaScript pass.
- Not checked: a real phone.
