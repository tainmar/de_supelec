---
title: Small things left at Rennes: the names on the plan, the neighbours, the lines
status: done
priority: P2
domain: gameplay
gpu: no
assignee: tainmar
merged: 2027-01-01 03:57
files: test/plan.test.mjs, tools/map/paths.mjs, maps/rennes.paths.json, crates/server/tests/gates.rs, crates/server/src/people.rs, crates/server/data/lines.json
after: rennes-campus
---

Found by the QA of `rennes-campus`, on 31 December 2026.

## What the player will see

The plan of Rennes names the room of the students and classroom 221. Two neighbours no longer say the same line together.

## Done when

- on the plan opened on arrival at Rennes, at 844x390, « Foyer des élèves » and « Salle 221 » come before « Couloir »; the plan of Gif loses no name
- two people within earshot never say the same line at the same time, at Gif and at Rennes, with a test
- nobody stands for long in the passage beside classroom 221, near (-28918, -434, 185), on the day of seed 1

## Where it stands

- **The names.** `plan-name-spots`, merged since, moves a name aside instead of leaving it out: the fourteen names of the upper storey and the ten of the lower one are all written. A test keeps it so (`test/plan.test.mjs`, « at Rennes every room has its name on the plan »).
- **The lines.** `campus-dialogues`, merged since, keeps a line from coming back as long as there is another one. Rennes had too few of them: 7 for whoever speaks to a student, 3 between students. It has 11 and 5, and those of the hour, but the ones about the RU. All come from the lines of Gif that hold for any campus: nothing about Rennes is made up. Two students who have nothing to tell each other but what was heard in the last three minutes keep quiet, on both campuses, and so does whoever is late and runs past a player.
- **The passage beside 221.** One of the spots where people stop was in the doorway itself, where a body has barely the room to pass: somebody could stand there for a minute and a half. `tools/map/paths.mjs` no longer puts a spot at Rennes within a step of a doorway. The spots of Gif are those it had.

## Proof

- `crates/server/tests/gates.rs` listens for a whole day beside the students of a campus, speaking to one every five seconds. On 200 days of each campus (seeds 0 to 199), no line comes back within 20 seconds. Without the silence of those who have nothing new to say, one does on 2 of these days at Gif and on more than half of them at Rennes, after 1 second at worst. Five of these days are played by the test.
- The same file follows the day of seed 1 at Rennes: nobody stands for 15 seconds in the doorway beside 221. With the former spots, somebody stood there for 41.
- The `qa` agent refused it once, for the doorway and for tests that did not hold, then approved it: fun 4, legibility 4, stability 4. On 290 days of Rennes and 180 of Gif with other seeds, no quick repeat for a player who walks and talks, and nobody standing in the doorway beside 221.

## Left

- Somebody who only listens at Rennes can wait nearly three minutes between two conversations: more lines are needed, from people who studied there.
- At Gif, a list heard whole lately can give a line of less than three minutes ago again: `fresh()` only leaves out the last five. No test there tells whether two students keep quiet.
