---
title: People outdoors at every hour, and not in the morning only
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: places/gif/people.json, places/gif/lines.json, places/README.md, maps/campus.paths.json, tools/map/paths.mjs, tools/map/lawn.mjs, test/people.test.mjs, crates/server/src/people.rs, crates/server/src/town.rs, crates/server/tests/day.rs, crates/server/tests/town.rs
after: dialogues
---

## What the player will see

Students on the lawns, before the halls of residence, by the courts and on the car park, whatever the hour. One walks from the school to the residences and meets people on the way, and two friends on the grass have something to say about the weather.

![Before the residence A, behind the residence C and on the road to the school, at the hour of the classes: nobody before, students on the lawns after](img/life-outside.webp)

## Done when

- From six places where one walks outdoors, at each hour of the day, there is somebody in sight more than 80 % of the time (`there_is_life_outdoors_at_every_hour` in `crates/server/tests/day.rs`, sixteen days).
- The school is not emptier for it: `every_hour_has_its_places` holds with the same numbers.
- On the lawns they speak of the lawn.
- Any other place can do the same without a line of code: `spots` and `groups` in its `people.json`, described in `places/README.md`.
- A phone keeps its budgets: it is told of the 32 nearest and draws 24 of them at most, as before.

## Where it stands

**Where it came from.** 72 views taken at random on the campus: outdoors, most of them showed nobody. Counted over sixteen days, at the hours of class and of lunch:

| Nobody in sight | before | after |
|---|---|---|
| between the residences A and B | 82 to 86 % of the time | 0 to 4 % |
| west of the residence A | 89 to 92 % | 0 to 9 % |
| behind the residence C | 87 to 95 % | 0 to 2 % |
| the road to the school | 84 to 87 % | 0 to 2 % |

Everybody had the same tastes, and a place where few people go was nearly always empty.

- **36 more students**, a group with tastes of its own: the lawns, the courts, the car park, the residences; the cafeteria at the break, the clubs at their hour.
- **Seven lawns** where people stop. The plan does not name them, so the visitor sees no new name. They stop on the grass only: a first version had some of them standing on the road of the car park (`on a lawn one stops on the grass` in `test/people.test.mjs`).
- The same test of six pairs of friends met on their way asked the same pair twice, who then only said so. It now takes six different ones, and asks for more: 22 answers by both out of 48, where it was 12.

Left for `on-the-grass`: everybody stands. The library of movements has no pose on the ground, it has to be made.
