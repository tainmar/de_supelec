---
title: Quests one can do on a phone, in five minutes
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: jeremk
files: shared/quests.js, client/quests.js, client/errands.css, client/index.html, client/hud.js, crates/server/src/quests.rs, crates/server/src/quests/, crates/server/data/quests.json, crates/server/tests/quests.rs, test/quests.test.mjs
---

## What the player will see

Short things to do around the campus, with the way to them and a real reward, instead of three long ones of which one suits a phone.

## Done when

- Six quests of 2 to 5 minutes that need neither another player nor a keyboard, in at least five different places.
- The quest one follows shows on the small plan, and points the way.
- Finishing one gives something that others can see.
- The server decides what was achieved, with a test for each quest.

## Where it stands

Give somebody with a few minutes on a phone a reason to walk to a different part of Gif.
Pick a short errand, follow the marker and answer the people there with a tap.

Reserved at `aeeb798`. The QA check on the same code passed 44/44 steps. Only the socket task report changed afterwards. See G3 in `docs/AUDIT.md`.

The six errands have two routes each. A first choice determines whom to visit, a clue helps with a question and the last person gives a badge. The twelve routes use 17 places. From the forecourt the lengths in the campus paths amount to 86–126 seconds at 190 units/s, before opening doors, reading or turning. Measure play time separately.

The server checks the stop, the reply, the room, floor and distance to a walkable point. The 16 Rust tests in `quests` and 22 JS tests on the quests, plan and docs passed. Try both routes, change the answer, and check the title from a second phone.

Integration is still local while other pull requests use `room.rs`, `main.js` and `radar.js` (#50, #92, #101, #109 and #110). Check those files before publishing the connections. This draft alone does not enable the missions in the live game.
