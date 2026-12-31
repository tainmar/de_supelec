---
title: The chairs of a table of the restaurant never go into each other
status: done
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
files: test/objects.test.mjs
merged: 2026-12-31 22:46
---

## What the player will see

Around the tables of the restaurant, chairs pushed back or left askew, but never two of them in the same place.

## Done when

- For each look (`servie`, `finie`, `vide`) and each of the four draws of `canteen`, no two chairs drawn by the table go into each other, and none goes into the chairs of the table put end to end with it: a test.
- From the entrance of the restaurant and along its tables, nothing seen goes through anything else.

## Where it stands

Reported by the QA of #152 (`rows-less-straight`): along the tables, front left and bottom right of its picture `ru-joint`, two chairs overlap. They are drawn with their table by `canteen()` in `client/objects/canteen.js`: pushed back by up to 9 and turned, without looking at their neighbours.

Measured since, on the shapes as they are drawn: they never meet. Two neighbours are 26.5 apart and 15.6 wide, and the most a chair turns takes 2 more on each side. In the 20 tables of the map (160 chairs), the outlines of seat and back were compared two by two, then with the other tables, the walls and pillars, and the furniture around: no contact. Nothing had to be moved, so nothing was: what was seen on the picture is one chair in front of another.

The first criterion is now a test, `test/objects.test.mjs`: each look, each draw, then the 160 chairs of the restaurant, at least one unit apart. It fails when the chairs of a table are drawn closer together (17.5 instead of 26.5), and when they spread into the next table (34).

## Proof

- `test/objects.test.mjs`: the chairs of each table, then the 160 of the restaurant. The closest two are 9.36 apart.
- The quality control, which did not write it, played from the entrance along the tables and looked at the pictures: no chair goes into anything.
