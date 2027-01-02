---
title: The boards, the posters and the extinguishers hang on walls, at Gif, Metz and Rennes
status: done
priority: P2
domain: bugs
gpu: yes
assignee: JustinPar
merged: 2027-01-02 07:52
files: maps/src/rennes.map, maps/src/metz.map, maps/src/poly.map, test/props.test.mjs
---

## What the player will see

On the three campuses, no board, poster, flyer, extinguisher or shelf of trophies floats in the air, goes into a corner, or covers a door, its frame, a window or another board.

## Done when

- `the boards, the flyers and the extinguishers hang on a wall, and never over a door, in a corner or in the air`, in `test/props.test.mjs`, looks at every corner of each of them and all over the boards, on the three maps, and passes.
- None of them is lost: each goes to the nearest free place of the same wall, or of the same room.
- The light of the campus and of Rennes is computed again: a board leaves its shade on the wall, and a dark rectangle would stay where it was.

## Where it stands

The light was computed once, for these and for the [rugby pitch](rugby-pitch.md).

- **Rennes**: three boards and the trophies hung in front of a passage, of the stairs or of the window over the gym, one board went over an open door, and a row of posters over the edge of its wall.
- **Metz**: twelve boards, extinguishers and posters covered the frame of a door, overlapped, or went into a wall. Some boards are shorter now, to fit between two doors. The trophies were inside the counter of the cafeteria: they are on the blue wall, above the table football.
- **The poly**: four groups of flyers and a foam went into the corner of their wall.
- **Left as they are**: two rows of posters of the BDE, hidden behind its lists. They are in `salles.map`, which the map of the match shares. The test names them.

![Metz: left, before; right, after](img/boards-on-walls.webp)

## Proof

- `test/props.test.mjs` found 21 of them badly hung, and passes. The `qa` agent hung 21 of its own on purpose: the test caught them all.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
