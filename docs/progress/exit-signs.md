---
title: Exit signs only where one gets out
status: in-progress
priority: P2
domain: graphics
gpu: no
assignee: JustinPar
files: client/render/props.js, test/props.test.mjs
---

## What the player will see

The lit exit signs show the way out: at the north entrance, at the south entrance, and over a door that opens on the outside. None is left over a door that stays shut.

## Done when

- No sign over a door that does not open, nor over one that leads to another room.
- A sign over each entrance of the school, seen from inside.
- A test goes under each sign and finds the open air behind it. It failed before.

## Where it stands

Asked by Justin on 31 December 2026, in the corridor that leads to the fosse: a sign over each of its shut doors. The rule looked for a wall behind the leaf and so chose the doors that lead nowhere: 101 signs, all of them over a shut door, none over one that opens. There are two now. The arrow of the sign points down, at the way out, and no longer to the left.
