---
title: Twelve steps in front of the south doors, and the red path in a slope
status: done
priority: P2
domain: gameplay
gpu: yes
assignee: JustinPar
merged: 2027-01-01 23:04
files: maps/src/sud.map, maps/src/nord.map, client/people.js, client/render/evening.js, client/render/world.js, maps/campus.dsm, maps/campus.light, maps/campus.paths.json, crates/server/data/characters.json, crates/server/src/day.rs, crates/server/src/guide.rs, crates/server/src/ways.rs, test/campus.test.mjs, test/shade.test.mjs, test/people.test.mjs, test/memory.test.mjs, test/trim.test.mjs
---

## What the player will see

A short flight of twelve steps before the south doors, where there were twenty-four. Below it the red path climbs gently between the two hedges, as in the aerial views, instead of stopping flat at the foot of a wall of steps. On every staircase of the campus, the people put their feet on the steps.

## Done when

- Twelve steps, as wide as before, on about three quarters of the recess between the two lecture theatres.
- The red path goes down in a gentle slope from the foot of the steps to the level of the two arms. The hedges follow it, and the lawns meet them without a gap.
- One walks up and down it with the feet on the ground, and so do the people of the campus.
- The match has not changed.
- A collaborator has agreed to the picture, before its light is computed.
- On each way of the people over stairs, nobody has their feet more than 8 units over the step under them, and a test measures it.
- With the same light: at the crossing of the north, no red beyond the white kerb and no stripe on the grass; no line of sky at the ends of the main road.
- The budgets of a phone hold.

## Where it stands

Asked by a former student, who found far too many steps. The plan (`docs/plans/breguet0.svg`) draws the stairs on 74 % of the depth of the recess and 60 % of its width, and the aerial views show a short flight, then a path that climbs between two planted banks.

- **`maps/src/sud.map`**, for the walk only: the steps, the two hedges, and the path with its kerbs.
- The slope is 15 %: a storey is higher in the game than it was, and the path starts where it did.
- Whoever runs on the path stands on the slope.
- **The feet on the steps** (`footing` in `client/people.js`). The server keeps a body over all that its box touches, so on stairs a step or two above what is under its middle: one point out of three, on the ways of the campus, was more than 8 units too high, and up to 21. The page now draws the nearest ones on what is under them. The other visitors are not concerned yet: see [`entrances-leftovers`](entrances-leftovers.md).
- **Two small things of the north** wait for the same light, from [`entrances-leftovers`](entrances-leftovers.md): at the crossing, the red slab stops at its kerb and the stripes follow the bend of the road; the trees at both ends of the main road go as far as those along it.
- **More people at the clubs at their hour** (`crates/server/src/day.rs`). The ways changed a little, and with them every draw of a day: `every_hour_has_its_places` counted 22.7 people there for 24 expected. Over 64 days it was 23.9 on average even before, so the test held by luck. It is now 26.
- **Room for it on a phone** (`showSeen` in `client/render/world.js`). What is seen from where is computed again with the map, and north of the school one view asked for 324 draws, over the limit of 320. Twenty of them were doors inside the poly, 120 m away behind its walls: on a turn, a phone drew every door until the card had said that it was hidden. Further than 60 m, it now waits for the answer, and keeps the last one until the next. That view: 291.
- **The guide comes straight to a newcomer** (`seek` in `crates/server/src/guide.rs`). The new ways gave some of them a bend at the end: half a second more, and `nobody_sees_the_guide_appear` failed one time in three. As soon as nothing stands between the two, they leave the way.
- **First review: refused.** Half of the ground-floor windows had gone from both lecture theatres, far beyond the hedges: bare concrete. The compiler cuts a wall by the sides of a brush in the order of the file, and each hedge began with its sloping top, which cut the whole wall at an angle; a window is only drawn on a wall that is whole. The upright sides now come first. Windows on these fronts: 1,536 units long online, 804 when refused, 1,536 now, and no other front of the campus has changed. A test looks at it.
- **With the same light**, its other remarks: the kerbs meet at their bends, where a hole showed the lawn; grass climbs from the lawn to the kerb up to the hedges, where a low wall stood in a dark corner; the slope starts in two halves, where a straight line crossed the path; no more seam of light on the wall above the hedge.
- **Second review: approved** (1 January 2027), every grade at 4. One thing left: on both sides, a dark pocket between the kerb and the hedge, where the lawn stayed below. It is filled with grass, and the light was computed again.

Not known: the exact number of steps. The plan does not draw them one by one.

![On arrival; from the foot of the slope; from the doors; from above](img/south-stairs.webp)

## Proof

- `npm run check -- --gpu` on the last map: 65 steps of 66. The last one, `who-won`, depended on how fast the network comes back after a cut: repaired here, it passes each time.
- At most, in the played scenarios: 294 draws, 277,000 triangles, 251 MB of pictures, 114 MB of geometry, 52 programs, 10.3 MB to download.
- 280 tests in Rust, 481 in JavaScript, among them the feet on each way over stairs.
- Third look of the QA: approved. The dark pocket is gone on both sides in low and medium quality; 16 walks along the kerbs and the hedges without getting stuck. Left: seen from close, a straight crease in the lawn at the outer corner of the left hedge.
- Not checked: a real phone.
