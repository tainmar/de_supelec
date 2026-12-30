---
title: Bullets leave their mark, bottles and cups break
status: done
merged: 2026-12-31 00:04
priority: P2
domain: gameplay
gpu: no
assignee: Straussette
files: client/render/marks.js, client/render/fragile.js, client/render/effects.js, client/render/world.js, client/objects/shape.js, client/objects/small.js, client/objects/index.js, client/main.js, test/fragile.test.mjs
---

## What the player will see

In a match, a bullet leaves a hole that suits what it hit: a crater and cracks in plaster and concrete, splinters in wood, a dent in metal, a star in the glass that does not break. Bottles and cups on the tables burst, their pieces fall and stay on the floor until the next round. Asked for by a player: shooting changed nothing but a small dot.

Part of the goal: things that answer to what one does, in the match of the old computer.

## Done when

- Marks differ between plaster, wood, metal, glass and soft materials, and take the light of the wall.
- A bottle or a cup breaks for everybody when a bullet goes through it, once, and stands again at the next round.
- A grenade and the bomb break those they reach.
- The furniture keeps the same shape, so that the computed light stays true.
- Each kind of mark is drawn in three draws at most, whatever the number of shots.

## Where it stands

The bottles are only a picture: the server does not know them, they stop no bullet, and each page works out which ones break from the shots it is told of. Somebody who joins in the middle of a round sees them whole.

Tables and other furniture stop bullets with a box larger than they are. A mark there would hang in the air: there are only chips. The marks do not wrap around the edge of a wall: near one, they are smaller and moved until they hold on it.

The page that shoots does not know whether a pane gives way: what lies behind it is marked when the server tells of the shot. The choice of a mark and the way the pieces fall are drawn from the place, so that all screens show the same.

The marks multiply the colour behind them (grey 0.5 changes nothing), so that no light has to be computed for them.

## Proof

- Seven tests in `test/fragile.test.mjs`: breaking only what is hit, blasts beside a table, a cup inside its box, a shot through a pane, marks at an edge.
- Two browsers in the same match, pistol, shot through a pane and HE grenade: the same marks, pieces and broken things on both screens, all gone at the next round. Played too on a page online.
- `npm run check` together with two other changes: 37 of 39 steps; `newcomer` passed when run again, `overdue` also fails without this change.
- On `dev` alone, without the two others: 226 tests in JavaScript, and the scenarios `match` and `rounds`.
- Independent review: 4 everywhere. Not checked: a real phone, the sound, the bomb in a real round.
