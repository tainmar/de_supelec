---
title: Nothing perfectly aligned: a campus that looks lived in
status: done
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
files: client/objects/, client/render/props.js, maps/src/, client/assets/light/
merged: 2026-12-30 11:06
---

## What the player will see

Chairs pushed back, tables a little askew, posters that do not hang straight, coats, bags and cups where somebody was. Today every object is at a right angle, and it looks like a plan.

## Done when

- The rules of « Natural » in `docs/ART.md` hold in the cafeteria, the corridors, the club rooms, the library, the restaurant, the classrooms and outdoors.
- Two neighbours of the same kind never have the same angle, look and wear. Everybody sees the same thing: the disorder comes from the position of the object, not from chance.
- Nothing blocks a way: the bots of `npm run check` still go everywhere, and no collision of a match has moved.
- The budgets of a phone hold.
- On pictures before and after of the ten views, the QA finds the new ones more natural without being told which are which.

## Where it stands

30 December 2026: finished, in `dev` with `new-version`. `tools/map/settle.mjs` moves things by little when the maps are compiled, by an amount drawn from their position: everybody sees the same mess. Jackets, bags and cups were added where people sit.

## Proof

- `test/settle.test.mjs`: always the same mess, nothing goes through a wall, seats can still be used, and rooms no longer look drawn with a ruler.
- Only what stands there moved, not the blocks one bumps into: the collisions of the matches are the same. The bots of `npm run check` still go everywhere.
- Budgets: `new-version`.
