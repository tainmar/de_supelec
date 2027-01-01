---
title: The north entrance as it was, with stairs from the road under the forecourt, three flights, the bus stop and the car park
status: done
priority: P1
domain: gameplay
gpu: yes
assignee: JustinPar
merged: 2027-01-01 17:35
files: maps/src/nord.map, maps/src/entree-nord.map, maps/src/exterieur.map, places/gif/place.js, client/render/trees.js, maps/campus.dsm, maps/campus.paths.json, client/assets/light/, client/assets/sight.bin.gz, test/campus.test.mjs
---

## What the player will see

They leave by the north doors. In front of them, a low wall on three sides and stairs that go down to the road under the forecourt: it comes out along the Janet theatre. Straight ahead, a first flight, a landing, a second flight, and a long forecourt of red concrete. To the right, a third flight goes down to the bus stop and the main road. To the left, the forecourt goes along to more stairs, and there is the car park, with its rows of old cars and its small trees.

## Done when

- one walks from the doors to the road by the stairs under the forecourt, to the bus stop, and to the car park and its cars, and back, and a test does it
- nobody can leave the map, nor get stuck, and the bots of the heavy check find no trap
- people of the campus use the new ways
- the match maps do not change
- every view stays within the budgets of a phone
- the light of Gif is computed again, after a former student has agreed to the pictures

## Where it stands

Asked by a former student, with an aerial view from the north: what looked like a bench in front of the doors is where the stairs from the road come up, the flights end at the car park, and the car park was not in the right place. Measured on the aerial photos of the IGN of 2006-2010 and 2011-2015 (open licence; not in the repository).

The game is not to scale: the school is where it was, and everything to the north of its front is at about its real size. The zone `nord` is for the campus walk only. What it replaces stays in `entree-nord` and `exterieur`, in groups named `nord-ferme`, for the match maps, where the north doors are shut.

Two photos taken from the ground (not in the repository) settle what the sky does not show:

- **The storeys over the doors do come forward**, over a glazed balcony and the band with « Supélec »: they stay. They are not a canopy.
- **Long rails of stone on short posts** go along the forecourt, down its first flight and along the long red forecourt. They replace full low walls and seven benches that nobody had ever seen.
- **The lamps:** two before the doors, two on both sides of the foot of the first flight, two on the landing. Those further away are a guess.

`env_shrub`, in the map: leaves that only the page draws, without a trunk, where nobody can go. At both ends of the main road, they close what is left between two rows of trees.

Not on the photos, to be confirmed by whoever remembers: the barriers across the main road, which are where the map ends, and the three lamps on the wall of the road under the forecourt. Without them, one went down into a black hole.

Left: see [`entrances-leftovers`](entrances-leftovers.md).

## Proof

![The north entrance](img/north-entrance.webp)

- `test/campus.test.mjs` walks from the doors to the road by the stairs under the forecourt, to the bus stop, to the car park and between its cars, and back; nobody leaves the map; rays from everywhere one walks outdoors find no hole.
- The maps of the matches have the same blocks as before, in the same order: `test/map.test.mjs` and `residences.test.mjs`.
- Budgets of a phone, in the heaviest view that one can reach: 314 draws (320 allowed), 272,000 triangles (300,000), 7 passes (8); in memory, 250.7 MB of pictures (260) and 113.7 MB of shapes (115); 10.2 MB to download (10.5) in 204 requests (206).
- The bots walked for 4 hours and 64 km over 70,937 places of the campus. They found one trap, a hole between two bushes, which is filled in.
- Reviewed twice by the QA agent, by touch at 844x390 and 915x412. Refused first, for sky at both ends of the main road and bare glass on two walls in low quality; approved once both were repaired. Every walk, both gates and a cut of the network held, about 330 tries to get stuck failed, and low quality matches medium on the fronts.
- To be confirmed: a real phone, and the guesses above.
