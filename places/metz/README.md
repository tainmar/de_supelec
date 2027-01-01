# Metz

The campus of Supélec on the Technopôle of Metz, around 2010, between the road and the lac Symphonie. It is to scale: `places` are in metres on its plan, 40 units each. X = 0, Y = 0 is the middle of the Diamant, the glazed room in the middle of the hall; X goes to the forecourt (east-north-east), Y along the building (north-north-west). Floors at z = 17 (level -1: gym, restaurant, stage of the lecture theatre) and z = 185 (level 0: everything else). 120 is between the feet of the two.

The ground goes down by one storey from the forecourt (181) to the lawn in the west (13), then by a bank to the lake (-299).

## Where it comes from

| | |
|---|---|
| Walls, doors, stairs | the plans, [CentraleSupelec/maps](https://github.com/CentraleSupelec/maps) (MIT) |
| Roads, paths, trees, lake | © OpenStreetMap contributors (ODbL), as numbers in `maps/src/metz.map` |
| Heights of the ground | IGN, RGE ALTI (Licence Ouverte 2.0) |
| Colours and furniture | photos and films of 2004 to 2017, then 2025 for what had not changed. None is in the repository |

## What is guessed

Ask a former student before building on any of it:

- the restaurant and the reception: nobody has a picture of them, so plain furniture of the time;
- which classrooms are open (D021, D027, E004), and what is in them;
- the side of the staircase where the bar of the cafeteria stands, and its tables;
- what is on the floor of the hall, and its seats. The name « Diamant » is the one of the plan of 2023;
- the lobby of the gym, and its doors on the lawn;
- the number of steps of the lecture theatre (12), and how deep its stage is;
- the height of the upper storeys (3.50 m), and the number of them in the north-east block (3);
- the cars, the lamps, and the blue board on the front, whose text nobody could read;
- the fronts of the residence and of the two houses: seen from afar only, they are plain bands.

Of the trees of OpenStreetMap, a quarter of those far from the school are left out: a phone could not draw them all from the road (300 000 triangles at most).

La Coopé and the rooms of the associations are not placed: nobody knows yet where they were.

## Area

Its light is still that of `npm run map`, not of Blender: no `fine` in `place.js`, and `area` only says where that one would be computed. `cells`, `air` and `sight` are at the same heights as in Rennes, whose floors are the same.
