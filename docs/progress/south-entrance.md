---
title: The south entrance as it was
status: in-progress
priority: P1
domain: gameplay
gpu: yes
assignee: JustinPar
files: maps/src/sud.map, maps/src/exterieur.map, maps/src/facades.map, maps/src/sport.map, shared/maps.js, shared/places.js, shared/campus.js, crates/sim/src/campus.rs, client/render/area.js
---

## What the player will see

They arrive on the red path, one floor lower than the doors: the lecture theatres stand on both sides with their two strips of windows, wide white stairs go up between two sloping hedges, and the name of the school is over the doors. No porch and no columns. Behind them the path opens into two curved arms, with a white kerb along the lawns and a ring of trees in circles of white stone.

## Done when

- Seen from the same side as the aerial views, the stairs, the hedges, the two arms and the circles are where they were.
- One walks from where one arrives to the doors, along both arms, to the running track and to the halls of residence, and back.
- The people of the campus use the stairs and the paths; nobody walks in the air or in the ground.
- The match has not changed: its south is the same as before.
- The budgets of a phone hold.

## Where it stands

Justin asked for « une meilleure vue de l'entrée sud » and sent an aerial view. The photos of the IGN (Licence Ouverte, kept out of the repository) give the same plan: stairs about 10 m wide and 4 m deep between the theatres, path, kerbs, and twelve circles of stone.

- **`maps/src/sud.map`**, for the walk only. What stood there is in the groups `sud-ferme` of `exterieur`, `facades` and `sport`: the match keeps it.
- **The ground goes down by 3.4 m** in front of the theatres, which shows their lower floor. To the west it is now flat as far as the running track, which used to climb a slope.
- **No canopy**: those of the two corners of Mesny go with [`school-fronts`](school-fronts.md), which is part of the same pull request, and the lower floor follows the bare corners.
- **The porch and its two columns are gone**, and so are the two storeys over the cafeteria: no view shows them.
- The gate to Rennes stands on the path, and one arrives on it.

Not known: the kind of each tree, and what stood at the end of the east arm, which stops at the hedge as before.
