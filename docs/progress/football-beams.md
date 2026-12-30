---
title: Football: a beam of the roof hangs in the middle of the pitch
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: client/football/stage.js, client/render/world.js
after: football-gestures
---

## What the player will see

Nothing between the camera and the pitch. Today, when the play goes to the far side, a wooden beam cut to a point hangs over the players, sometimes over the ball.

## Done when

- With the ball on 40 places spread over the whole pitch, at 844x390 and 667x375, no beam and no part of the gallery is drawn over the pitch. A scenario of `npm run check` looks at it.
- The camera keeps its distance and its height, and the gym its roof for those who walk in it.
- The budgets of a phone hold.

## Where it stands

Seen on 2026-12-30 on the website, in the first match played after the delivery. Older than that: the camera of before had it from more places. Measured with the ball at 9 to 11.5 metres on the far side: the beam shows in 4 pictures out of 12, against 12 out of 12 with the camera of before `football-street`.

The camera is above the ceiling and `look()` in `client/football/stage.js` lays its near plane along a leaning plane (`WEST`) which takes away the wall, the gallery and most of the roof. The beams cross that plane, so their lower part stays. Two ways: not to draw the beams while the camera of the match is used, or to lean the plane more. After `football-gestures`, which changes the same file.
