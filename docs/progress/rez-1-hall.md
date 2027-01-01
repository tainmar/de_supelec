---
title: The main hall of residence I is two storeys high, with a gallery
status: done
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
merged: 2026-12-31 16:40
files: maps/src/residence-1.map, maps/campus.*, maps/residences.*, client/render/probes.js, crates/server/src/people.rs
---

## What the player will see

One comes into residence I and looks up: the hall is open over two storeys, and a gallery runs around it on the first floor, towards the four wings. Until now the whole ground floor had a ceiling of three metres, under a flat roof.

Remembered by a collaborator (31 December 2026): "the main hall was open, with a gallery on the first floor that led to the wings, so the ceiling was very high". The roofs agree: the middle of the building, between the four wings, is two storeys high, and the wings four.

## Done when

- The middle of the building, between the wings, is open from the ground to a roof two storeys high, and the roof is seen from outside.
- The gallery goes around it, with its railing and an opening towards each wing. One does not go up there yet: no stairs that lead nowhere, and nobody gets stuck.
- A collaborator has seen pictures of it before the light is computed.
- The match in the residences is played as before: the same ways, and the same cover on the ground but for the pillar in the middle.
- The budgets of a phone hold inside and in front of the building.

## Asset

The light of `campus` and `residences`, computed on the machine with the graphics card.

## Where it stands

The walls are in `maps/src/residence-1.map`: the middle of the building, between the ends of the four wings, is open from the ground to a roof 6 m high; the gallery is 2 m wide, with a railing and a double door towards each wing. On the four sides without a wing, windows look over the low roofs. One does not go up there.

Validated by a collaborator on pictures (31 December 2026): the railing of thin bars, the closed roof, no stairs, and the doors of the wings closed. Supposed: the windows of the first floor. Seen again with the light, he had the pillar in the middle of the hall removed: the eight others, under the gallery, stay. It stood in the middle of the bomb site of the residences match, which has one cover less: he was told before it went.

The paths, what is seen from where and the light are computed (31 December 2026), without that pillar.

Two things came with the new ways through the hall:

- **The evening of the poly** (`crates/server/src/people.rs`) depended on luck: whoever came to the coopé left again after a minute, and on some evenings there was only one person. Six students now set off from their clubs every evening, and stay.
- **The reflections of the floors** (`client/render/probes.js`): each place chooses better the four panoramas it mixes. One place in five fewer misses one that counts.

## Proof

![The hall before and after](img/rez-1-hall.webp)

- `npm run check -- --gpu --against origin/dev`: everything passes but the evening of the poly, repaired since, with every Rust test. 256 draws, 281,000 triangles, 103.3 MB of geometry, 10.7 MB downloaded: within the budgets of a phone.
- In the hall, a phone in medium quality draws at most 204 meshes and 173,000 triangles, looking east through the windows; 210 and 148,000 before.
- On 48 days: at least 4.6 people at the coopé and the poly at the end of the evening, instead of 1.2.
- In the match of the residences, 24 bots walk 106 km and find no place without a way back.
- QA (31 December 2026): approved, 4 for the fun, the graphics and the fluidity, 5 for the stability. One neither gets stuck nor goes up: 16 spots by touch, 60 bots on each of the two maps, two players one on the other. On 96 other evenings, 4.7 people at least at the poly instead of 1.0. Its remarks are in `rez-1-hall-leftovers`.
