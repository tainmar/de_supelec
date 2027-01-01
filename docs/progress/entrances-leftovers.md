---
title: What is left of the two entrances, two views of the check
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: tools/check/, client/others.js
---

## What the player will see

Nothing new: what they see at both ends of the main road and on the walls of the school in low quality stays as it is.

## Done when

- From both barriers of the main road, in low and medium quality, a view of the check looks for sky down to the ground. Another one looks in low quality at a wall of the school that a slope cuts, from (-2150, -2000, 102), heading 20.
- The other visitors have their feet on the steps too, as the people of the campus: `footing` in `client/people.js`.

## Where it stands

Found by the review of `north-entrance` and `south-entrance`. The crossing, the line of sky at the ends of the main road and the feet of the people on the stairs are done with [`south-stairs`](south-stairs.md).

- **Two tests see half of what they are about.** « At both ends of the main road » reads the leaves in the map, and the one on painted windows reads what the texture draws: if the page stopped using them, both would still pass. Hence the two views above.
- **The other visitors** stand on stairs where the box of their body does, up to two steps too high. They are drawn in `client/others.js`.
