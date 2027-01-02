---
title: The rugby pitch behind residence I
status: done
priority: P2
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2027-01-02 07:52
files: maps/src/rugby.map, maps/src/exterieur.map, client/objects/outdoors.js, places/gif/place.js, tools/map/paths.mjs
---

## What the player will see

Behind residence I, along the chemin de Moulon, the rugby pitch that former students knew: two pairs of H posts, worn lines of chalk, and the two small football goals that stood across its south half. Today it is gone.

Serves: a campus that a former student recognises.

## Done when

- The pitch is where the photos from above show it: its long side along the hedge, west of the south wing of residence I.
- One walks to it and everywhere on it; the posts and the goals, with the stays behind them, stop whoever walks into them; no tree stands on it.
- The small plan says « Terrain de rugby ».
- The light of the campus is computed again (`npm run light`).

## Where it stands

**Source**: the photos from above of the IGN (Géoplateforme, layers `ORTHOIMAGERY.ORTHOPHOTOS2000-2005`, `2006-2010` and `2011-2015`), looked at and not copied here. They show the posts 96 m apart, a mown rectangle about 64 m wide, and a goal of about 6 m on each touchline, a quarter of the length from the south posts. The lines themselves do not show on them: they follow the rules of rugby (goal, dead-ball, touch, 22 m and halfway lines, 10 m dashed).

**In the game**: 64 m wide, 95.5 m between the posts. In the real place the north posts are level with the middle of the south wing; here they are 27 m further north, because the lawn ends sooner in the south.

- The lawn stopped 50 m from the building. The hedge of the west, its sky and its line of trees are 900 units (23 m) further west, from x = -12200 to -13100. The match in the halls of residence has its own hedge, at -10340, and does not change.
- Eleven trees that stood on the pitch moved, most to its south and east, where the photos have trees.
- Posts, goals and lines are objects (`rugbyPosts`, `smallGoal`, `pitchLine`). Nobody is sent there by the timetable of the campus: the place is in `quiet`, in `places/gif/place.js`, with « Terrain de sport ».

**The light** was computed once, with the [evergreens of the long forecourt](north-thujas.md) and what hung beside its wall, which change the same map:

- Boards, flyers, posters and extinguishers hang on their walls, on the three campuses: see [`boards-on-walls`](boards-on-walls.md).
- In the Mesny lecture theatre, an orange panel was missing beside the door.
- The kitchen of the restaurant reflects itself, and no longer the room beside it (`reflections` in `places/gif/place.js`).

**The shadows of the sun** come from a map of 11 units per point: what is thinner, like a lamp post, a rugby post or the needles of a pine, had a shadow or not according to where it stood. `client/render/sun.js` draws them several times, a fraction of a point aside. The scenario `shade` of `npm run check` looks for the shadow of each post and of each tree.

## Proof

- `test/campus.test.mjs` walks to the pitch and between its posts, and is stopped by the posts, the goals and their stays.
- The scenario `shade` finds the shadow of each post and of each tree. It fails on the code of before.
- The `qa` agent refused a first version, then accepted this one (graphics 4).
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
