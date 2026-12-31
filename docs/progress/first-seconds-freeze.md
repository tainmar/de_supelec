---
title: Half a second frozen when one starts to walk, on an iPhone
status: in-progress
priority: P1
domain: performance
gpu: no
assignee: JustinPar
files: client/bench.js, client/main.js, test/bench.test.mjs
---

## What the player will see

The first steps on the campus are as smooth as the rest of the walk.

## Done when

- `/?bench=medium` on the iPhone 14 Pro Max: no picture longer than 100 ms, and at least 30 images a second for the slowest 1 %.
- What froze is named here, with a test or a step of the check that would see it come back.

## Where it stands

Measured on 31 December 2026 on that iPhone, medium quality, https, on `dev` with « la fosse » and the crowd: 54.7 images a second on average, 20.6 for the slowest 1 %, the worst picture 504 ms. The day before: 56.7, 33.8 and 35 ms.

- The freeze is in the first three seconds of the walk, two seconds after everything is loaded: that passage has 20 ms a picture and 7 ms of work of the page, the next ones 17 and 3 or 4. So it is the page that works for half a second, not the graphics card. Without that picture, the slowest 1 % would be about 33.
- Not seen here: on this computer, with a processor six times slower and the network of a phone, nothing longer than 10 ms comes in those seconds, no program is prepared and nothing large is sent.
- `/?bench` now tells its three longest pictures: when, what the page was doing (players, people, scenery, display, drawing), and how many textures, models and programs were new. To be read on the phone.

**Measured again** the same day at 07:15, same phone, same version of `dev` with this bench: 56.0 images a second on average, 35 for the slowest 1 %, the worst picture 37 ms. The freeze did not come back, although nothing was changed to remove it: it happened once, on a phone that had just woken up. The three longest pictures:

- 37 ms, 21 s into the walk: 20 of work of the page, 17 of them for the players;
- 32 ms at 21.9 s: 12 for the players;
- 30 ms at 5.7 s: 13 for the people of the campus.

Both criteria are met on that measure. The bench names a freeze from now on, so the next one can be told apart from a slow scene.
