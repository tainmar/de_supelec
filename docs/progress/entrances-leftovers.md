---
title: The feet of the visitors on the steps, and the ends of the main road seen by the check
status: done
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
merged: 2027-01-02 07:51
files: client/others.js, client/people.js, test/campus.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

On stairs, one's own body, seen from behind, and those of the other visitors have their feet on the step under them. They stood on the highest step that the box of their body touches: up to 17 units in the air, 43 cm, and went up and down by jerks.

## Done when

- On five staircases of the campus, at a walk, at a run and in a sprint, up and down, the feet are on the step under them, and the body goes up and down without a jerk. A test measures both.
- In a jump, the body is where it was.
- From both barriers of the main road, in low and medium quality, the check looks for sky down to the ground.
- The match has not changed.

## Where it stands

Found by the review of `north-entrance` and `south-entrance`. The crossing, the line of sky at the ends of the main road and the feet of the people on the stairs are done with [`south-stairs`](south-stairs.md).

- **The feet** (`stepped` in `client/people.js`). The people slide along a line, and [`footing`](south-stairs.md) lowers them. The box of a visitor goes up and down by whole steps: lowered the same way, they still jerked. Their feet follow the ground itself. On the stairs of the RU, two points out of three were more than 8 units too high; at a walk and at a run it is now less than 3 in 100 for the others, and their jerks are three to four times smaller.
- **One's own body** is drawn from the height of the camera, which already glides over the steps. Lowered step by step like the others, it hopped in the middle of the picture, by more than 3 units at a walk. It comes down to the steps more slowly (`view`): at most 1.5 units in a 64th of a second at a run. The feet are more than 8 units too high for 4 % of the way at a run, 17 % in a sprint; they go into a step by 8 units at a run, 11 at most.
- **The ends of the road** (`road` in `tools/check/scenarios.mjs`). The unit test only reads the leaves in the map: if the page stopped drawing them, it would still pass. Seen from the pavement, where the line was: on the map of before, the sky came down to 2.5 and 3 degrees above the eyes, and the scenario fails; now it stays above 7.
- **Not done: a view of the painted windows** of a wall that a slope cuts, in low quality, from (-2150, -2000, 102), heading 20. What the texture draws is tested, and a wall is not told from another in a picture.

![The feet of a visitor on the steps in front of the south doors: before, then after](img/entrances-leftovers.webp)

## Proof

- `test/campus.test.mjs` goes over five staircases, at a walk, at a run and in a sprint, up and down, and measures the feet and the jerks.
- The scenarios `road` and `stairs` pass with the graphics card.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
