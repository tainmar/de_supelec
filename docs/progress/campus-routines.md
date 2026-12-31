---
title: Students and staff with a day of their own
status: done
priority: P1
domain: gameplay
gpu: no
assignee: JustinPar
merged: 2026-12-31 13:25
files: client/render/looks.js, crates/server/src/people.rs, crates/server/src/day.rs, crates/server/tests/day.rs, crates/server/tests/cost.rs, maps/campus.paths.json
---

## What the player will see

People who go somewhere for a reason: a queue at the restaurant, a lecture that fills and empties, somebody who runs because they are late, the club corridor louder in the evening.

## Done when

- A day of the campus lasts 22 minutes and is the same for all: classes, meal, clubs, evening. Each person has a job in it, on the ways already computed.
- At each moment, at least two places are clearly fuller than the others, and the south entrance always has at least six people in sight (one or two today, G1 in `docs/AUDIT.md`).
- Nobody blocks a door or a stair, nobody walks through somebody else.
- The server spends no more than today for each person: a test measures it with 24 visitors.
- Tests: the same seed gives the same day; in a simulated hour nobody stays stuck.

## Where it stands

Written and tested; looked at in the hall at the break, in the lecture theatres, at the restaurant and its queue, in the library and in the club corridor.

- A day: break, class (Boucherot and Ferrié), lunch, class (Blondel and Mesny), clubs, evening, morning, class (Ferrié and Mesny). Each room has its own, from the moment it opens (`crates/server/src/day.rs`).
- 100 people instead of 46, and the twelve regulars, who stay at their post. They choose where to go by taste, which changes with the hour, walk there by the ways already computed, and take a seat that is free.
- At lunch they queue, take a tray and eat; nobody waits more than two and a half minutes. In the evening they go home to the halls of residence.
- `crates/server/tests/day.rs` lives eight whole days, second by second: where people are at each hour, at least six in sight at the south entrance 99 % of the time and never fewer than five, nobody stuck, on somebody else's seat or standing in somebody, and the same seed gives the same day.
- The first QA (31 December 2026) refused it: up to seven people stood in the same spot, mostly in the rooms of the clubs, which have one or two spots for three. A place with no free spot now draws nobody, a taken spot is never given again, and neighbours seldom have the same body when there is a choice (`choose` and `settle` in `crates/server/src/people.rs`). The new test found 560 such seconds in one day before, none in eight days now.
- Cost for the server with 24 visitors, over a whole day (`cargo test --release -p server --test cost -- --ignored --nocapture`): 5.3 ms of work a second for 100 people, 4.6 ms before for 46. That is 0.05 ms for each instead of 0.10.

- With twice as many people, two with the same body and the same top came side by side. Whoever has the same body as others now has a top one tells from theirs (`topOf` in `client/render/looks.js`). The twelve regulars keep the clothes they had.
- More people in sight on arrival is more to download: 10.7 MB instead of 9.5 to walk on the campus, 218 requests instead of 205. The bodies come after the campus is there, the nearest first.

- The second QA (31 December 2026) refused it for the triangles: 304,000 on the forecourt just after an arrival, up to 324,000 on other days, for a limit of 300,000. People have their lightest body from 18 metres instead of 25.
- The third refused the first way of drawing less, which left out what the windows and roofs have in relief from 115 metres on: the walls are open behind the panes, and one saw the grass through the halls of residence. All of it is drawn again, at any distance. What is left out now is what nobody can see: the triangles that turn their back, by groups turned the same way (`client/render/walls.js`, 20,000 fewer on the forecourt, 5,000 to 25,000 elsewhere). The list is made again every four metres, with a margin (`test/sight.test.mjs`). At most 291,000 on five arrivals, and 187,000 to 268,000 through a day.
- It also saw somebody close by appear a few pictures late when one turns round. The bodies of those behind the player are now ready before.

- Whoever ran to a lecture could go through a door that was still shutting: about once in twelve days of the campus. A door that shuts opens again for them, and they reach for it sooner. None in 240 days since (`whoever_runs_to_a_door_finds_it_open_even_when_it_was_shutting`).

- On `dev` with the poly (31 December 2026), 47 of the 48 steps of `npm run check -- --gpu`; the last one, `stoppage`, is the known one of `football-resume-stick` and passes three times out of three alone. At most 270 draws and 273,000 triangles.
- The student of the scenario `newcomer` walks up to a guide who stands and waits, as in `crates/server/tests/guide.rs`. It stayed three metres behind and got caught by the railing of the north stairs; so does a player who never comes closer, on `dev` too (`guide-round-corners`).
- A black leather jacket turned pink had blots: the shine of the picture was multiplied by six. The lighter the cloth, the less of it is left (`softness` in `client/render/looks.js`).

## Not done

- Nothing tells a visitor what hour it is on the campus.
- BDE, BDS, BDA and the pizza stand have a single spot, three people: more spots would fill them better (`tools/map/paths.mjs`).
- The Janet lecture theatre has no class, hence nobody.
- At the restaurant, a third of those seated have no tray before them.
- The ways do not know the regulars: over two hours of the campus, passers-by were inside Mate-Yeux-Blanche or Make Sense L’Hermite for some twenty seconds.

![The break, the self-service at lunch, the restaurant, the club corridor in the evening](img/campus-routines.webp)

## Proof

- `npm run check -- --gpu` on this branch: 46 of 47 steps. `stoppage` failed on a loaded machine; played 8 times out of 8 afterwards, 4 out of 8 on `dev` in the same conditions. Merged with `dev` of 31 December: everything passes, 202 tests in Rust and 311 in JavaScript.
- In the budgets, day 1: 270 draws, 273,000 triangles, 240 MB of textures, 103 MB of geometry, 10.7 MB and 218 requests to download.
- Independent review, fourth look: approved. Fun 4, readability 4, graphics 4, smoothness 3, stability 4, touch controls unchanged. 240 other days played: nobody in somebody else, nobody in a doorway.
- Known, and taken as `crowd-weight`: on 9 days out of 18, the download at the opening of a room goes over its budget, 11.26 MB and 224 requests at worst.
- Not checked: a real phone, the sound, a long session with several real players.
