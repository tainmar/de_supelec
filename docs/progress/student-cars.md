---
title: The car park of 2010, with the worn-out cars of students
status: in-progress
priority: P2
domain: graphics
gpu: no
assignee: Straussette
files: client/objects/car.js, client/objects/car-print.js, client/objects/index.js, client/render/world.js, client/objets.js, maps/src/sport.map, maps/campus.dsm, maps/residences.dsm, maps/src/rennes.map, maps/rennes.dsm
---

Asked for by Paul on 31 December 2026: fine cars of the 2000s, those of students, small ones, rather Twingo, Golf and 206, and in a sorry state.

**The goal it serves:** a campus true to the school around 2010.

## What the player will see

Eleven different cars in the car park of the halls of residence instead of the same shapeless one in five colours: three Twingo, three Golf, three 206 and two Super 5. Wings and doors from the scrapyard, dents, rust around the wheels, lost hubcaps, tape on a bumper, the red A of young drivers.

## Done when

- One recognises each model at a glance, on a phone, without a badge.
- No two cars are the same.
- No more triangles than before in medium quality, and no draw call more but one, in rare views: the cars have a picture of their own.
- The invisible blocks that stop people do not move: a match is played there.

## Where it stands

- `MODELS` in `client/objects/car.js` holds the shape of each model, from its real dimensions; `CARS` what life did to each one. A new car is one line there, and its name in `look` in the map.
- Lamps, panes, wheels, plates and dirt are one picture drawn by the code, `client/objects/car-print.js`: no download, nothing copied from a photo, no logo.
- Four cars hung over the slope to the south, one by up to 15 inches. The first of the `angles` of an object now leans it across, as the last one does along: their wheels touch the ground.
- The blocks are still those of the old car, 4 metres long: one is stopped 30 centimetres before the bumper of a Twingo.
- From 38 metres away a phone draws them simpler still, half the triangles: `afar` in `car.js`.
- The first QA refused: the 206 looked like the Golf from the side, tape hung across a wheel, and a car took four times longer to model. The 206 has its own profile, lamps and rear window now.
- The second QA refused: paint showed through the tail lamps of the 206 and through its black strip, and its rear window was in two halves. The strip is part of the body now, lamps and window are in one piece, and a test looks for paint above them at each level of detail.
- Modelling takes longer than with the old car: about 11 ms instead of 6 for one, and eleven are modelled instead of seven. It happens while the page loads, whose total time did not change measurably.
- The seventeen cars of Rennes are of the same eleven: each comes back there once or twice.
- `npm run light` is left to do: the cars stand where the old ones stood and the shadow on the ground differs by little.

![Before on the left, after on the right](img/student-cars.webp)
