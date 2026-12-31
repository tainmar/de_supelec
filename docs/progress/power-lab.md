---
title: « La fosse », the lab of power electronics (B1-57)
status: check-utilisateur
asked: 2026-12-31 03:07
priority: P1
domain: graphics
gpu: yes
assignee: JustinPar
files: maps/, client/objects/lab.js, client/objects/index.js, client/objects/colors.js, client/objects/shape.js, client/render/materials.js, client/render/textures.js, client/render/trim.js, client/render/trees.js, client/render/lamps.js, tools/map/sight.mjs, tools/check/explore.mjs, crates/server/src/guide.rs, crates/server/src/ways.rs, client/assets/light/, client/assets/sight.bin.gz, shared/maps.js, shared/places.js, crates/sim/src/campus.rs, client/plan.js, client/radar.js, tools/map/settle.mjs, tools/map/paths.mjs, crates/server/src/people.rs, tools/check/known.json
---

Asked by Justin, a former student, who remembers it: room B1-57 on the plans, a large hall for the practical work in power electronics, that everybody called « la fosse ». He gave two photos, which are not in the repository, and approved the layout on 2026-12-30.

**The goal it serves:** a campus true to the real school, with places one remembers.

## What the player will see

A new place at the end of the north-east wing, from the main hall: a gallery that runs around a large room two storeys high, and below, rows of orange benches crammed with instruments, coupled machines, loads, converters, leads of every colour and old computers.

## Done when

- One goes there from the main hall, around the gallery, down the stairs and between the benches, without a trap or a hole.
- It is as dense as on the photos, and as untidy as the rest of the campus: nothing quite at a right angle.
- The offices around it stay shut. In a match, the wing is a front with nothing behind it.
- The light of the whole campus is computed again, and no other place changes.
- The budgets of a phone hold, seen from the gallery too.
- A former student recognises it.

## Where it stands

The map, the objects, the light and their tests are written, and played. Two reviews refused it on 30 December 2026; the third approved it on the 31st, every grade at 4. It waits for a former student, and for a real phone.

The third review found one place that changed: the green floor under the stairs of the gym lost its reflections. The lab took their place, see `reflections-pushed-out`.

What the second review found, and what became of it:

- **The front of the north entrance was torn open**, in the corner where two wings meet: closing the corridor had filled the recess of the band of windows, and the walls behind it were no longer drawn. The recess is back, on both corners; a test now looks at that front from outside. It found an older hole on the way, far to the west: `janet-roof-edge`.
- **Two people could not pass each other on the stairs**: each flight is 90 wide instead of 64, tested step by step.

What the first review found, and what became of it:

- **The corridor was torn open** where the wings cross: one saw the garden through 13 units of missing wall. Closed; a test looks to the sides and up from the whole corridor, and another checks that everything one looks at on the stairs is drawn: the edge of the floor upstairs was not.
- **The guide and the newcomer waited for each other** behind a corner. That is told in `guide-round-corners`: 100 visits out of 100 arrive now.
- **The bots no longer saw a pit whose wall leans.** Their smaller steps climbed it. Nobody climbs what is too steep to stand on: tested at 40, 55 and 75 degrees.
- **One could not pass anybody between the benches**: the lane from one side of the lab to the other is 94 wide instead of 48, tested.
- **Seen from above, the benches were a drawing repeated four times.** Each group now stands a little its own way, with all that is on it.
- **Bands of light on the walls of the stairs, and a line along the yellow partitions**: each step, and each block one bumps into, cut the wall behind it into pieces with their own light. They no longer do.
- **The gallery was pink and its floor brown**, dyed by the orange beams under the skylights. Blender now sends back less of their colour (`bounce` in `client/render/materials.js`), and the gallery has lamps.
- **A dark rectangle in the main hall, in the matches**: the block that fills a hollow at the foot of the sculpture was cut out of its face. It is not drawn, and bullets go through it.

Found on the way, and repaired here:

- **People stepped aside into walls.** The ways of the campus told the free room at their points only, not between them: at 5 % of the places looked at, a push of 34 units went into a wall. `tools/map/paths.mjs` now looks along each way with the body itself, and tells where a leg is narrower than its ends: 0.2 % left. The student who guides newcomers no longer cuts the corners of narrow ways.
- **The plan got 40 % smaller**, because the lab is far to the east. A place at the end of a wing now counts only for whoever is there; the others drag the plan to see it.
- **The light in the air stopped before the room**: its furniture took the light of the corridor.
- **Thin railings broke up from afar**: they are smoothed by the samples of each pixel (`VEIL` in `client/render/surface.js`). The other railings of the campus could have the same.
- **A newcomer stayed behind a railing**: whoever only held the stick towards the guide was stopped at the top of the stairs of the north hall, 27 times out of 56 before this branch. The ways go through the middle of narrow passages. The rest is in `guide-round-corners`.
- **The bots called the lab a trap**: their steps of 48 units missed its stairs, 48 wide. They look closer before they say so.
- **Somebody held the door of the gym open** in front of the newcomer who had to open it: the two doors are side by side, and whoever had come up to the first waited because of the second. Only the nearest counts.
- **Trees 180 metres away** took a thousand triangles each: a third of that now, past a hundred metres, on a phone.

## Proof

- `npm run check -- --gpu --against origin/main`, on `dev` of 31 December: the 42 steps pass. 177 tests in Rust, 253 in JavaScript.
- 32,000 newcomers led to the gym on the server, each on another campus: all of them open its door themselves. One in 3,500 found somebody holding it open.
- Seen from the lab, in medium quality: 102 draws, 237,000 triangles, 236 MB of textures after the tour of the campus. The fullest view of the campus, 24 people in the cafeteria: 257 draws, 295,000 triangles.
- The eleven views compared with the version online: other passers-by, and other posters drawn at random, nothing else.
- Walked with the thumb on an emulated phone, 844x390: main hall, gallery all around, stairs, central aisle, board. In and out with the movements of the game, without a picture: 22 seconds walking and 13 running, from the north entrance.

![La fosse, from the gallery and from the benches](img/power-lab.webp)

**To be confirmed**: smoothness on a real phone, and whether a former student recognises it.
