---
title: The view after elimination in a private match
status: done
merged: 2026-12-31 04:20
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/main.js, client/chase.js, test/chase.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

The eliminated player can see the room during the end of the round without dark triangles across the screen.

## Done when

- Play a private match with delay, from both spawn routes. Check both players' pictures at elimination and in the next round.
- Keep the fallen body visible to the other player. Check the view near a wall too.

## Where it stands

For two seconds the camera stayed where the player's chest was, inside their own body that fell: the triangles were the inside of their clothes.

As in CS 1.6, it is now behind the body, turned towards who did it, and moves away. With a wall at the back of the player, it goes to one side or higher up, first where one still sees who did it (`DeathCamera` in `client/chase.js`). After two seconds one follows a teammate, as before.

Whoever did it goes on running. The first QA (31 December 2026) refused the camera for that: it turned with them, met the wall, and went back into the body in one frame, in about one death out of four beside a wall. It now turns only as far as the walls let it.

![Before and after, for the player who has just been put out](img/death-camera.webp)

Known, for later: in a narrow corridor, blank walls can fill most of the last second, with the body in a slit; and the turn is a little uneven when the camera brushes a railing.

## Proof

- Second QA: approved, 4 or more everywhere. Four scenes played on a computer and an emulated phone, then about 6,100 harder deaths simulated (a killer who is teleported, stands on the body, disappears, slow pictures): never less than 62 units from the body.

- `test/chase.test.mjs`: from 1,334 places of the campus, the camera is never less than 40 units from the body, and sees through a wall in less than one view out of a thousand.
- The same file makes the killer run across, over the body and away, on the three maps, from the places where the QA saw the fault: never less than 40 units from the body, never a jump of more than 30 units in a thirtieth of a second. It fails with the camera of before.
- The deaths the QA simulates with the movement of the game, played again with this camera: 5,632 on the two maps of the matches, 1,098 of them beside a wall. None under 40 units, no jump over 30 units.
- The scenario `rounds` puts the player out and measures the camera six times: 8 units from the body with the code of before, more than 40 now.
- `npm run playtest`, with the delay of the network and high quality: both screens looked at.
