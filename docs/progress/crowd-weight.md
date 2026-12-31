---
title: The crowd of the campus weighs the same every day
status: ready
priority: P1
domain: performance
gpu: no
assignee: none
files: crates/server/src/people.rs, crates/server/src/day.rs, client/people.js, tools/check/scenarios.mjs
---

**The goal it serves:** one link and you are in. Keep loading short.

## What the player will see

Nothing. On a phone, the first people around come as soon as before, whatever the day.

## Done when

- At the opening of a room, on 20 different days, walking on the campus downloads less than 10.8 MB in less than 220 requests.
- The check plays several days, not only day 1, and fails if one of them is over.
- As many people as now near the south entrance, and no more twins.

## Where it stands

Not started. Found by the QA of `natural-sitting` on 31 December 2026: 9 days out of 18 are over at the opening, 11.26 MB and 224 requests on day 2; day 1, the only one that the check plays, is at 10.72 MB. Fourteen later arrivals stay at 10.5 MB or less. Nobody waits for it: one walks at 8.8 MB, and the bodies come after.

Idea: choose the people who stand near the south entrance at the opening among fewer bodies.
