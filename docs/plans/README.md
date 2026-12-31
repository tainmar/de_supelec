# Plans of the real building

The old building of Supélec at Gif, called Breguet today. To check the map against, not to load in the game: the server does not serve this folder.

| File | Level | In the game |
|---|---|---|
| `breguet0.svg` | gym, RU, foot of the lecture theatres | floor at z = 17 |
| `breguet1.svg` | great hall, cafeteria, clubs, lecture theatres, library | floor at z = 237 |
| `breguet2.svg` to `breguet4.svg` | upper floors | closed, only seen from outside |
| `rooms.json` | number, type and position of each room, by file | `x`, `y` in units of the game |

They come from [CentraleSupelec/maps](https://github.com/CentraleSupelec/maps) (MIT, see `LICENSE.md`). The SVG files are untouched; `rooms.json` is derived from its data. The halls of residence, the grounds and Metz are not here. Those of Rennes come from the same place and are not copied: the map (`maps/src/rennes.map`) follows its levels 1 and 2 to scale, see [the README](../../README.md#editing-the-map).

## What they are worth

- **They date from 2023, the game shows the school around 2010.** Walls and stairs hardly moved; partitions, uses and numbers did. When a plan and a former student disagree, the former student is right.
- **The game is not to scale, on purpose.** It comes from an older map, about 20% wider from west to east than from south to north. Take from the plans what is next to what, the number of rooms and the side of a door. Do not take lengths, and do not move walls that exist to fit them.

## From the plan to the game

Fitted on 16 corners, which it misses by 10 to 270 units, the most along the inner corridors: enough to find the area, not to place a wall. The nearest room of `rooms.json` may be the next door one: count the rooms from a corner. `u`, `v` are the coordinates of the SVG (6000 x 5000), `x`, `y` those of the game:

```
u = 0.5134 x + 0.0140 y + 2762.6
v = 0.0079 x - 0.6278 y + 3580.7
```

## Rooms we know

| Game | Plan | | Game | Plan |
|---|---|---|---|---|
| BDE | F2-13 | | Amphi Mesny | F2.10 |
| J2S | F2-12 | | Amphi Ferrié | F2.09 |
| Court-Circuit | F2-14 | | Amphi Blondel | F2.08 ("Blonde" in the data) |
| BDS | F2-15 | | Amphi Boucherot | F2.07 |
| BDA | F2-16 | | Bibliothèque | E2-14a |
| CESAL | E2-06a | | Forum | E2-08b |
| Salle de muscu | E1-27 | | La fosse | B1-57 |

La fosse is the hall of the practical work in power electronics, two storeys high with a gallery around it. The offices around it stay shut.

La poly, the party hall between the school and the halls of residence, is not on these plans: it is built from what a former student remembers and from photos of the time, which are not in the repository.

Use around 2010 still unknown, so no plate: F2-11, the offices E2-09 to E2-13, and the rooms E2-07a, E2-07b and E2-08a.
