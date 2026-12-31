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

- **No other place meanwhile.** Until the campus is in place and the nine nearest are there, nobody else gets a place, and no body is asked for somebody out of sight. Then they come one by one, as before.
- **Nobody looks more like somebody else.** Fewer bodies near the entrance would have done it too, at the price of twins where everybody arrives.
- **The check plays the heaviest days** (`days`), not only the first one.

Measured on 24 days, in medium quality: 11.27 MB and 224 files at worst before, 10.71 MB and 218 files now, and none over. In sight on arrival: nine people instead of twelve, for the time that the campus takes to come.

This puts off what can wait, it does not spare it: standing still, a phone has downloaded 13.6 MB after thirty seconds instead of 13.8, and the same 14.8 after a minute.

After the first QA (31 December 2026): the hurry of the arrival ends for good once the campus and the nearest people are there, after a minute at most should something never come, and somebody whose body does not come within 8 seconds no longer holds back the others.
