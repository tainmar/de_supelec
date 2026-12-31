---
title: The car park of 2010, with the worn-out cars of students
status: done
priority: P2
domain: graphics
gpu: no
assignee: Straussette
merged: 2027-01-01 00:16
files: client/objects/car.js, client/objects/index.js, client/render/world.js, client/objets.js, maps/src/sport.map, maps/campus.dsm, maps/residences.dsm, maps/src/rennes.map, maps/rennes.dsm
---

Asked for by Paul on 31 December 2026: fine cars of the 2000s, those of students, small ones, rather Twingo, Golf and 206, and in a sorry state.

**The goal it serves:** a campus true to the school around 2010.

## What the player will see

Eleven different cars in the car park of the halls of residence instead of the same shapeless one in five colours: three Twingo, three Golf, three 206 and two Super 5. Wings and doors from the scrapyard, dents, rust around the wheels, lost hubcaps, tape on a bumper, the red A of young drivers.

## Done when

- One recognises each model at a glance, on a phone, without a badge.
- No two cars are the same at Gif.
- No more triangles than before in medium quality, and no draw call more but one, in rare views: the cars have a picture of their own.
- The invisible blocks that stop people do not move: a match is played there.

## Where it stands

- `MODELS` in `client/objects/car.js` holds the shape of each model, from its real dimensions; `CARS` what life did to each one. A new car is one line there, and its name in `look` in the map.
- Lamps, panes, wheels, plates and dirt are one picture drawn by the code, in the same file: no download, nothing copied from a photo, no logo.
- Four cars hung over the slope to the south, one by up to 15 inches. The first of the `angles` of an object now leans it across, as the last one does along: their wheels touch the ground.
- The blocks are still those of the old car, 4 metres long: one is stopped 30 centimetres before the bumper of a Twingo.
- From 38 metres away a phone draws them simpler still, half the triangles: `afar` in `car.js`.
- Paul found that they shone too much: the paint is dull now, faded by the sun, and only the panes and the lamps still reflect the sky.
- The first QA refused: the 206 looked like the Golf from the side, tape hung across a wheel, and a car took four times longer to model. The 206 has its own profile, lamps and rear window now.
- The second QA refused: paint showed through the tail lamps of the 206 and through its black strip, and its rear window was in two halves. The strip is part of the body now, lamps and window are in one piece, and a test looks for paint above them at each level of detail.
- The third QA accepted: 4 everywhere. Left as they are: the line of the rear bumper of the 206 shows in high quality only, and the lower lid of the Twingo lamps is a little angular from very close.
- Modelling takes longer than with the old car: about 11 ms instead of 6 for one, and eleven are modelled instead of seven. It happens while the page loads, whose total time did not change measurably.
- The seventeen cars of Rennes are of the same eleven: six of them stand there twice, far from each other.
- `npm run light` is left to do: the cars stand where the old ones stood and the shadow on the ground differs by little.

## Proof

- `npm run check` without a graphics card: 56 steps of 56, budgets included, 219 files and 10.1 MB at most for a limit of 220 and 10.5.
- The third QA: 4 for pleasure, legibility, graphics, fluidity and stability, at Gif and at Rennes, in medium and high quality, with a second player.
- On a trial page at Railway, an emulated phone walked from the entrance to the car park: no error. A second one met it at the entrance.
- Not checked: a real phone.

![Before on the left, after on the right](img/student-cars.webp)
