---
title: The crowd of the campus weighs the same every day
status: in-progress
priority: P1
domain: performance
gpu: no
assignee: JustinPar
files: client/people.js, client/main.js, tools/check/scenarios.mjs, tools/check/index.mjs, test/crowd.test.mjs
---

**The goal it serves:** one link and you are in. Keep loading short.

## What the player will see

Nothing. On a phone, the first people around come as soon as before, whatever the day.

## Done when

- At the opening of a room, on 20 different days, walking on the campus downloads less than 10.8 MB in less than 220 requests.
- The check plays several days, not only day 1, and fails if one of them is over.
- As many people as now near the south entrance, and no more twins.

## Where it stands

Found by the QA of `natural-sitting` on 31 December 2026: 9 days out of 18 are over at the opening, 11.26 MB and 224 requests on day 2.

A phone starts with nine people and gives a place to one more every half second. It did so while the photos and the furniture of the campus were still coming, and while those who had a place waited for their body: up to fourteen different bodies at once, 0.17 MB and two files each, that slowed each other down.

- **The nearest first.** While the campus is coming, the network only brings the bodies of the nine nearest people in sight. Whoever has one of these bodies comes too, the others wait until the campus is there, for a minute at most should something never come.
- **Nobody looks more like somebody else.** Fewer bodies near the entrance would have done it too, at the price of twins where everybody arrives.
- **The picture of the reflections was asked for twice** on a phone, and read twice: once when the quality is chosen, once with the map.
- **The check plays the heaviest days** (`days`), not only the first one, and refuses a picture asked for twice.

On a slow network (5 Mb/s, 100 ms, day 2), the nine nearest are there as soon as before, twelve to fifteen people about one second later. A first version held back everybody else, twins included: up to three seconds, so it was dropped.

This puts off what can wait, it does not spare it: after a minute, a phone has downloaded the same 14.8 MB.

**Not enough yet:** 11.09 MB and 222 files at worst, instead of 11.27 and 224. What is missing is in `smaller-files`.
