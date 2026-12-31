---
title: The crowd of the campus weighs the same every day
status: done
priority: P1
domain: performance
gpu: no
assignee: JustinPar
merged: 2026-12-31 18:38
files: client/people.js, client/main.js, client/render/world.js, tools/check/scenarios.mjs, tools/check/index.mjs, test/crowd.test.mjs
---

**The goal it serves:** one link and you are in. Keep loading short.

## What the player will see

Nothing. On a phone, the first people around come as soon as before, whatever the day.

## Done when

- At the opening of a room, on 20 different days, walking on the campus stays under the limits of `tools/check/budgets.json`: 10.8 MB when this was written, 10.5 since `smaller-files`, and 220 files.
- The check plays several days, not only day 1, and fails if one of them is over.
- As many people as now near the south entrance, and no more twins.

## Where it stands

Found by the QA of `natural-sitting` on 31 December 2026: 9 days out of 18 are over at the opening, 11.26 MB and 224 requests on day 2.

A phone starts with nine people and gives a place to one more every half second. It did so while the photos and the furniture of the campus were still coming, and while those who had a place waited for their body: up to fourteen different bodies at once, 0.17 MB and two files each, that slowed each other down.

- **The nearest first.** While the campus is coming, the network only brings the bodies of the nine nearest people in sight. Whoever has one of these bodies comes too, the others wait until the campus is there, for 20 seconds at most should something never come.
- **Nobody looks more like somebody else.** Fewer bodies near the entrance would have done it too, at the price of twins where everybody arrives.
- **The picture of the reflections was asked for twice** on a phone, and read twice: once when the quality is chosen, once with the map.
- **The check plays the heaviest days** (`days`), not only the first one, and refuses a picture asked for twice.

- **What nobody has opened yet is not asked for:** what weapons reflect comes with a match, the leaderboards when one opens them.

On a slow network (5 Mb/s, 100 ms, day 2), the nine nearest are there as soon as before, twelve to fifteen people about one second later. A first version held back everybody else, twins included: up to three seconds, so it was dropped.

This puts off what can wait, it does not spare it: after a minute, a phone has downloaded all its bodies, as before.

## Proof

| 24 days, medium quality | before | with `smaller-files` alone | now |
|---|---|---|---|
| heaviest arrival | 11.27 MB | 10.42 MB | 10.26 MB |
| most files | 224 | 224 | 219 |

- Limits: 10.5 MB, 220 files. `days` plays the four heaviest, one after the other: 9.85 to 10.26 MB and 215 to 219 files from one time to the next.
- Without the rule of the nearest nine, day 2 goes back to 222 files: it stays.
- `exam` opens the leaderboards and waits for what they show. `match` starts without network, reads « Pas de réseau pour le moment », and starts again.
- QA of 31 December 2026: approved, fluidity 4, stability 4. As many people as before from 8 seconds on, on networks of 5 and 1.5 Mb/s. Repaired since: an arrival that never ended kept people away for a minute, 20 seconds now; a match that could not start said why in English.
- `test/crowd.test.mjs`: who waits, who comes, and that an arrival ends whatever happens.
