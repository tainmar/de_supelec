---
title: The first bullet goes where the crosshair is
status: done
priority: P1
domain: bugs
gpu: no
assignee: Straussette
merged: 2026-12-31 10:25
files: shared/sim.js, crates/sim/src/sim.rs, test/game.test.mjs
---

## What the player will see

A player who aims at a head with the USP, and stands still, hits it. Until now the bullet passed 2 degrees above: a head missed by 13 units at 370 units, most of the length of a room.

Part of the goal: the match plays like CS 1.6. Told by a player.

## Done when

- With every gun at rest, the first bullet leaves along the crosshair, but for its spread.
- The recoil left by the shots before still moves the next bullets, with the view, as before.
- The browser and the server agree.

## Where it stands

In CS 1.6 the bullet leaves with the recoil of the shots before it, then the gun kicks. Here the gun kicked first, so each bullet had the recoil of its own shot. The size of the kicks is not changed here, nor is the spread.

All the guns had it, not only the USP: 2 degrees for the pistols, the sniper rifles and the XM1014, 4 for the M3, 0.7 to 1 for the rifles, 0.25 for the submachine guns. The same small change in each of the two copies of the rules repairs them all.

Left to look at: the automatic fire of the phone aims better too. In a simulation, a USP held on a chest at 800 units went from 15 % to 100 % of hits, and a scoped AWP from 0 to 100 %. A match between a phone and a mouse will say whether it is too strong.

## Proof

- `test/game.test.mjs` fires every gun at rest, pellets included. It failed before (2.00 degrees for the first gun) and passes. `parity.rs` finds the browser and the server equal.
- Two browsers, 40 ms of added delay, USP aimed at the centre of a head at about 370 units: 6 shots and 6 misses before, killed by the first shot after. As the other player receives it from the server, the bullet was 2.0 degrees above the view, and is now at 0.1.
- `npm run check`: 46 of 47 steps, budgets included. `words` failed, as it does on `dev`.
- Independent review: approved, 4 for the fun, 4 for the touch controls, 5 for the readability and the stability. It also played the automatic fire of a phone, the bursts, the shotguns and the scoped AWP.
- Not checked: a real phone, the feel, and CS 1.6 side by side. What is said of it comes from knowledge of its code.
