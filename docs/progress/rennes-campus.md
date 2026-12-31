---
title: The campus of Rennes, and the teleporter that leads to it
status: done
priority: P1
domain: gameplay
gpu: no
assignee: tainmar
merged: 2026-12-31 22:35
files: maps/src/rennes.map, maps/rennes.dsm, maps/rennes.light, maps/rennes.paths.json, tools/map/paths.mjs, crates/server/src/people.rs, crates/server/src/day.rs, shared/maps.js, shared/places.js, shared/campus.js, crates/sim/src/maps.rs, crates/sim/src/campus.rs, crates/server/src/hub.rs, crates/server/src/campus.rs, client/render/gate.js
---

Asked by the person in charge of the project, on 31 December 2026.

**Which part of the goal it serves:** the campus comes first, true to the real school. Supélec had a campus in Rennes too, and those who studied there have nothing to recognise yet.

**What the player will see change:** a teleporter in front of the south entrance of Gif. One step and one press later, they stand on the covered forecourt of Rennes, among its white fronts, its dark bands of windows and its garden in terraces; another teleporter leads back.

## What the player will see

- A teleporter on the forecourt of Gif, beside the way to the doors, with the name of where it leads.
- The campus of Rennes: the main building and its tower, the covered way with its round openings, the garden in steps with its red schist rocks, the lecture theatre, the cafeteria and the restaurant under it, the gym, the library, the lawns, the car park and the telecom tower far away.
- About forty students and teachers who go to class, have lunch, sit in the cafeteria and talk, and the other visitors.

## Done when

- one goes from Gif to Rennes and back with the keyboard and with the thumb, and arrives in front of the teleporter, facing the place
- two players who take it meet on the other side
- Gif is as it was: its map, its light and its people do not move by a unit
- every place one can enter can be left: the bots of `npm run check` walk around Rennes too
- the budgets of `docs/ART.md` hold in Rennes in medium quality
- nobody who lives there says a line about a place of Gif, nor walks through a wall
- what no source shows is said below, and shown to the person who asked

## Where it stands

The map, the gates, the people, the tests and the documentation are written. What is left: the answers to the guesses below, `rennes-rooms` and `rennes-light`.

What comes from a source: the walls and the rooms of levels 1 and 2 (plans of 2023), the roads, the ways, the trees and the library (OpenStreetMap), the look of the fronts, of the covered forecourt with its three round openings, of the garden, its red schist and its standing stone, of the lecture theatre and of the room of the students (photos and videos of the school, listed nowhere here because they are not free; none is in the repository).

What is a guess, to be confirmed by somebody who studied there:

- the furniture and the colours of the cafeteria, the restaurant, the library, the classrooms and the hall
- the inside of the gym and its windows, among them those from its hall
- the slope of the ground between the car park side and the garden side (one storey), and the exact place of the rocks and of the tables
- the back of the lecture theatre, simplified
- the place of the two gates

The people of a campus are a `Town` in `people.rs`: its ways, its tastes hour by hour, its lines. Those of Rennes only say the lines of `lines.json` that hold for any campus. Memories of Rennes are for somebody who studied there to tell.

The first QA, on 31 December, refused: classroom 218 could not be entered, two names of the plan were wrong, the forecourt was nearly black, and nobody lived there. All of it was changed, and the test of the rooms walks around each one that is open.

The second refused too: people of Rennes looked for their seats among those of Gif, so nobody sat in the lecture theatre and some sat on air; four chairs of the library were reached through a wall; the car park behind the pillars of the forecourt drew 317 000 triangles. A test now follows them for a whole day, `paths.mjs` refuses a chair behind a wall, half of the cars are gone and that view is played by the check.

Shut: the tower above its second level, the laboratories, the offices.

## Proof

- `npm run check`: every step passes. Bots walk 39 493 places of Rennes, 17 km. The scenario `gates` goes there and back with the thumb and measures eight views: 249 draws and 244 000 triangles at most.
- Two players on the keyboard went through the gate, met on the other side and read each other.
- Independent review (31 December 2026), after two refusals: approved. Fun 4, readability 4, touch controls 4, graphics 4, fluidity 4, stability 4. 686 views at several hours: 257 000 triangles and 263 draws at most. A whole day with two seeds: nobody through a wall, 9 to 15 seated in the lecture theatre during class. The people of Gif were compared with those of before over 23 minutes: identical.
- What it found and what does not block is in `rennes-details`.

To be confirmed: a real phone, the sound, and the guesses above by somebody who studied there.
