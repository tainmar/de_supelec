---
title: The chairs of a table of the restaurant never go into each other
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
files: client/objects/canteen.js, test/
---

## What the player will see

Around the tables of the restaurant, chairs pushed back or left askew, but never two of them in the same place.

## Done when

- For each look (`servie`, `finie`, `vide`) and each of the four draws of `canteen`, no two chairs drawn by the table go into each other, and none goes into the chairs of the table put end to end with it: a test.
- From the entrance of the restaurant and along its tables, nothing seen goes through anything else.

## Where it stands

Seen by the QA of #152 (`rows-less-straight`): along the tables, front left and bottom right of its picture `ru-joint`, two chairs overlap. They are drawn with their table by `canteen()` in `client/objects/canteen.js`: pushed back by up to 9 and turned, without looking at their neighbours. It was there before #152.
