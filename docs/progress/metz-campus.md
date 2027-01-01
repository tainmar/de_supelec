---
title: The campus of Metz, and the gate that leads to it
status: done
priority: P1
domain: gameplay
gpu: no
assignee: JustinPar
merged: 2027-01-01 16:46
files: places/metz/, maps/src/metz.map, maps/metz.dsm, maps/metz.light, test/metz.test.mjs, client/objects/, client/render/gate.js
---

Asked by a collaborator on 1 January 2027: the campus of Metz, made like that of Rennes, with a gate before the south entrance of Gif. A first version goes online early so that former students can walk around in it and say what is wrong.

## What the player will see

- A second gate before the south entrance of Gif, which leads to Metz; another one there leads back.
- The school of Metz to scale, between the road and the lake: the forecourt, the hall and its glazed room, the library, the lecture theatre, the cafeteria, the restaurant and the gym one level below, three classrooms, the lawn down to the water, the car park.

## Done when

- one goes from Gif to Metz and back with the thumb, and arrives in front of the gate
- every place one can enter can be left
- each view stays within the budgets of `docs/ART.md` in medium quality
- Gif and Rennes are as they were
- what no source shows is told in `places/metz/README.md`

## Where it stands

Online as a first version. `places/metz/README.md` says where each thing comes from and lists the guesses, for a former student of Metz to correct.

Left for what comes next, in `metz-second-version`: the people, the computed light, the lake and the floor of the library.

## Proof

- `test/metz.test.mjs`: the rooms one can enter, the stairs, the lawn and the lake, walked from the gate and back; no hole; the map is up to date.
- The scenario `metz` of `npm run check` goes there from Gif and back with the thumb of a phone, then straight by `/?metz`, and measures ten views in medium quality: 253 draws and 250,000 triangles at most, from the road.
- `npm run check -- --against origin/main`: the eleven views of Gif are the same, but for the gate (11 draws more). The budgets hold: 312 draws, 284,000 triangles, 10.2 MB.
- One scenario fails, `exam`, on a screen of 568 x 320; it fails the same on `main` without this campus.
- No independent review yet: those who studied in Metz are asked to walk around in it. Not measured on a real phone.
