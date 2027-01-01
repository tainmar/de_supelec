---
title: The red A on most cars, and a finer Twingo, Golf and 206
status: in-progress
priority: P2
domain: graphics
gpu: no
assignee: Straussette
files: client/objects/car.js, test/objects.test.mjs
---

Asked for by Paul on 1 January 2027: put the red A of young drivers on many cars, and work on the finish of the three main models. It follows `student-cars.md`.

**The goal it serves:** a campus true to the school around 2010.

## What the player will see

Nine cars out of eleven carry the A, at the rear on the left, on the paint or on the rear window. The Twingo, the Golf and the 206 have wipers in front and behind, lamps with their bowls and coloured sections, door handles, indicators on the wings, a tank flap, strips along the roof, a bar above the plate. The Golf and the 206 have a black post between their side windows. Mirrors, tyres and the surround of the Twingo lamps are rounder.

## Done when

- Most cars carry the A, readable, at the rear on the left, at every level of detail.
- The details are there in medium quality, the one of phones, and no paint shows through them.
- Budgets hold, and no file more is downloaded.

## Where it stands

- `novice` in `CARS`, in `client/objects/car.js`, says where the A is: how far left, how high above the plate, how crooked, or `'pane'` for the rear window.
- The red Golf and the turquoise Super 5 have none: their owners passed the test long ago.
- The Super 5 gets the same details, since the models share their code.
- In medium quality a car has 3,510 to 3,950 triangles, for a limit of 4,872; before, 3,030 to 3,400. From afar, 1,470 to 1,610.
- The side window of the 206 sank into the paint at its rear tip. It is fixed, and the test that looks for paint above lamps now looks above the windows and the A too.
- The maps did not change. `npm run light` is still left to do from `student-cars.md`.

![Before on the left, after on the right, for each](img/student-cars-finish.webp)
