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

The server checks the stop, the reply, the room, floor and distance to a walkable point. The 16 Rust tests in `quests` and 22 JS tests on the quests, plan and docs passed. An extra integration test covers leaving and coming back, a made-up position and how the other player sees a badge.

[Missions on main](img/phone-quests-before.webp) and [the six errands](img/phone-quests-after.webp) at 844 × 390. Tap one and close the menu. The [flag and the yellow arrow](img/phone-quests-flag.webp) give the destination and bearing. The marker points straight at the destination, even across a wall. At the stop the flag says « Parler ». Open it to [reply](img/phone-quests-dialogue.webp). Someone else can see the [badge](img/phone-quests-badge.webp) on their [list of visitors](img/phone-quests-roster.webp) for the rest of the visit.

On the local integration branch all twelve routes were walked with the stick from the forecourt, using the campus paths to turn the camera, opening doors by touch. Play took 123–166 seconds of game time with eight seconds of reading per stop and a wrong reply. These are guided timings. A first visit may take longer. On its first pass the robot turned too early and hit the door frame of the BDA. It got through by walking to within six units of the turn. No map changes.

Checked the menu, the two answers and a second visitor on emulated 844 × 390 and 915 × 412 phones. At 568 × 320 the answers fit side by side and the close button stays on screen after winning a badge. One route also passed with keyboard and mouse on a release server, moving the visitor to each stop for that check. No real phone measurement.

Integration is still local on `verification/111-aeeb798` while other pull requests use `room.rs`, `main.js` and `radar.js` (#50, #92, #101, #109 and #110). Check those files before publishing the connections. This draft alone does not enable the missions in the live game.
