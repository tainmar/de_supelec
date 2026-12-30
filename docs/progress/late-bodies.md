---
title: The picture no longer freezes when somebody is there before the bodies
status: done
merged: 2026-12-30 16:44
priority: P1
domain: bugs
gpu: no
assignee: JustinPar
files: client/main.js, tools/check/scenarios.mjs
---

## What the player will see

On a slow network, with somebody else already on the campus: the picture goes on. Until now it stopped as soon as one arrived, until the bodies had been downloaded.

## Done when

- One arrives and walks while no body has come yet, with another visitor near.
- The other visitor appears once the bodies are there.
- A scenario of `npm run check` plays it, and failed before.

## Where it stands

Whoever had no body yet was drawn with the simple soldier that stands in during a match. It does not know how to walk on the campus: an error at each picture, and nothing drawn any more. On the campus one now waits for a body.

`late-bodies` in `npm run check` holds the bodies back, walks for a second and a half with somebody else around, then lets them come. Before the repair: one error for each picture.

## Proof

`npm run check -- --gpu`: 36 steps out of 36. The QA, at 3 Mbit/s with 100 ms and another visitor at the entrance: before, the picture stood still for 19 seconds with 1181 errors; after, 60 pictures a second on its computer and none. Grades: fun 4, readability 4, stability 5, the rest unchanged.

Not checked: a real phone. Seen on the way: on a slow network the other visitor first has the body of somebody else, for some ten seconds.
