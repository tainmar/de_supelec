---
title: The slide of the Janet theatre can be read to the end
status: in-progress
priority: P3
domain: bugs
gpu: no
assignee: JustinPar
files: client/render/safety.js, test/pictures.test.mjs
---

## What the player will see

On the safety slide of the Janet theatre, the title no longer runs into what follows, and the warning at the bottom is whole.

## Done when

- With a wide font, as on a computer under Linux, no sentence runs into another nor leaves the slide.
- With the usual Arial, nothing changes.

## Where it stands

Seen by the QA of `far-furniture` on 31 December 2026. The slide asks for Arial, and each computer answers with what it has: the letters of some are a fifth wider. Each sentence now says how much room it has, and the browser narrows it when it is too long.
