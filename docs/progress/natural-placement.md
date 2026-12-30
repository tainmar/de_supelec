---
title: Nothing perfectly aligned: a campus that looks lived in
status: in-progress
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
files: client/objects/, client/render/props.js, maps/src/, client/assets/light/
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

Asked for on 30 December 2026: « les objets sont tous placés à angle droit, ça fait vraiment pas naturel, il faut rajouter de l'entropie ». Comes right after `true-materials`. The light has to be computed again at the end, once for both.
