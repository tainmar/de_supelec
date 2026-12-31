---
title: The first bullet goes where the crosshair is
status: in-progress
priority: P1
domain: bugs
gpu: no
assignee: Straussette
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

In CS 1.6 the bullet leaves with the recoil of the shots before it, then the gun kicks. Here the gun kicked first, so each bullet had the recoil of its own shot. The size of the kicks was right and does not change, nor does the spread.

All the guns had it, not only the USP: 2 degrees for the pistols and the sniper rifles, 4 for the M3, 1 for the AK-47, 0.7 for the M4A1, 0.25 for the submachine guns. One line in each of the two copies of the rules repairs them all.
