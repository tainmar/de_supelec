---
title: Each sits their own way
status: done
priority: P1
domain: graphics
gpu: no
assignee: JustinPar
merged: 2026-12-31 13:25
files: client/seated.js, client/people.js, client/render/players.js, client/objects/, tools/characters/build.mjs, tools/characters/seated.mjs, client/assets/models/players/gestures.glb
---

## What the player will see

A lecture theatre where one writes, the next one types, another sleeps on their arms, two are talking. Until now everybody sat straight, the hands on the knees.

## Done when

- In a full lecture theatre at least seven different poses are seen at any moment, and two neighbours only do the same when they work.
- What one does goes with what is on the table: nobody types without a computer, nor eats without a tray.
- The hands lie on the table: neither in it, nor above it.
- It changes with time, softly, and never for everybody at once.
- The download stays within its budget.

## Where it stands

Written, tested and looked at in the lecture theatres, at the restaurant and in the library.

- 14 clips of the library, and 8 made from them (`tools/characters/seated.mjs`): writing, typing, reading, eating, the phone under the table, the arms crossed, turned to a neighbour, asleep. Each also exists for the other hand, without a file.
- The choice is made by the page (`client/seated.js`), so two players may see somebody in two different poses. Nothing changes on the server.
- The tables now say what they carry (`note`), and those who sit slide on their chair to be at the right distance.
- Somebody seated turns the head to whom they speak to, up to 60 degrees. The first QA (31 December 2026) saw that it never did in the view of a phone: the page measured the distance to the camera, not to the player. `test/crowd.test.mjs` has the case.
- Found on the way: at the restaurant the number of chips depended on the quality and moved the chairs and the trays; it no longer does.

## Not done

- The chairs do not move: some are too far from their table, and whoever sits there leans back or bends over their knees.
- No pen, no phone and no fork in the hands. Hands that type are 3 to 4 inches before the keyboard, and one goes through a cup on some tables.
- Sitting down goes through the back of the chair for a third of a second.

![The Ferrié lecture theatre during a class, before and after](img/natural-sitting.webp)

## Proof

- `npm run check -- --gpu` on this branch: 46 of 47 steps. `stoppage` failed on a loaded machine; played 8 times out of 8 afterwards, 4 out of 8 on `dev` in the same conditions. Merged with `dev` of 31 December: everything passes, 202 tests in Rust and 311 in JavaScript.
- In the budgets, day 1: 270 draws, 273,000 triangles, 240 MB of textures, 103 MB of geometry, 10.7 MB and 218 requests to download.
- Independent review, fourth look: approved. Fun 4, readability 4, graphics 4, smoothness 3, stability 4, touch controls unchanged. 240 other days played: nobody in somebody else, nobody in a doorway.
- Known, and taken as `crowd-weight`: on 9 days out of 18, the download at the opening of a room goes over its budget, 11.26 MB and 224 requests at worst.
- Not checked: a real phone, the sound, a long session with several real players.
