---
title: Quests one can do on a phone, in five minutes
status: blocked
priority: P2
domain: gameplay
gpu: no
assignee: jeremk
files: shared/quests.js, client/quests.js, client/errands.css, client/index.html, client/hud.js, client/link.js, client/main.js, client/radar.js, crates/server/src/room.rs, crates/server/src/quests.rs, crates/server/src/quests/, crates/server/data/quests.json, crates/server/tests/quests.rs, test/quests.test.mjs, test/link.test.mjs, tools/check/errands.mjs, README.md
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

The server checks the stop, the reply, the room, floor and distance to a walkable point. All 17 Rust tests in `quests` passed, including leaving and coming back, a made-up position and how the other player sees a badge.

[Missions on main](img/phone-quests-before.webp) and [the six errands](img/phone-quests-after.webp) at 844 × 390. Tap one and close the menu. The [flag and the yellow arrow](img/phone-quests-flag.webp) give the destination and bearing. The marker points straight at the destination, even across a wall. At the stop the flag says « Parler ». Open it to [reply](img/phone-quests-dialogue.webp). Someone else can see the [badge](img/phone-quests-badge.webp) on their [list of visitors](img/phone-quests-roster.webp) for the rest of the visit.

On the local integration branch all twelve routes were walked with the stick from the forecourt, using the campus paths to turn the camera, opening doors by touch. Play took 123–166 seconds of game time with eight seconds of reading per stop and a wrong reply. These are guided timings. A first visit may take longer. On its first pass the robot turned too early and hit the door frame of the BDA. It got through by walking to within six units of the turn. No map changes.

Checked the menu, the two answers and a second visitor on emulated 844 × 390 and 915 × 412 phones. At 568 × 320 the answers fit side by side and the close button stays on screen after winning a badge. One route also passed with keyboard and mouse on a release server, moving the visitor to each stop for that check. No real phone measurement.

The three files listed when taking the task were free. Connecting the menu, the roster and the compass also needed small edits in `room.rs`, `main.js` and `radar.js`. Compared each open branch touching them with dev and with the integration using `git merge-tree`. No new conflicts with #50, #92, #101, #109, #110 or #112. The existing conflicts on #101 are unchanged.

First independent review at `2f96251` passed 44 checks but refused the change on stability. Entering a match through the PC could hide its objectives, reconnecting could lose a reply, and going back to the list too soon could leave a badge off it. All three new regression tests failed before the repairs. The 34 focused tests on quests, the link, the plan and the backlog then passed.

Second review at `45df9a0` verified the three repairs on both phones. 186 Rust and 278 JS tests passed. The full check passed 43/44 steps in 610 s. [Slow arrival](slow-arrival-crowd.md) saw the guide for 878 frames and met three people where it expects four. QA also found that touching the word « Parler » missed the button and the notice during a cut covered « Fermer ».

The [flag and « Parler »](img/phone-quests-talk.webp) now form one button 44 pixels high. The [queued reply notice](img/phone-quests-cut.webp) fits below the menu and clears when the link returns. The new `node tools/check/errands.mjs --gpu` reproduced the misses before the repairs and passed at 844 × 390, 915 × 412 and 568 × 320 afterwards. Floor arrows now appear above or below the destination. Walking downhill from the forecourt to residence B no longer looks like a change of floor. The flag test covers both the slope and the library above the TD rooms.

Third independent review of `6cb28d9` with dev at `eb81616` met all four mission criteria. The only refusal was [slow arrival](slow-arrival-crowd.md). Keep #111 in draft until that scenario is repaired. Then check the combination with current dev, get independent approval and wait for CI before merging.

## Proof

The full check passed 43/44 steps in 611 s with 186 Rust and 279 JS tests. On simulated 4G the guide appeared in 884 frames. No one disappeared, changed body or lost their colours. Only two people appeared on the forecourt where the scenario requires at least four. No threshold changed.

Fun, readability, touch, graphics and mission stability each scored 4/5. Fluidity unchanged. All eight phone budgets passed with 247 draws, 280,309 triangles, 8,451,443 bytes and 193 requests. On both phones the word « Parler » opened the conversation. SS2 resumed at the library after a cut. Switching tabs, returning to the list before the badge arrived, seeing the badge from a second visitor and opening all three classic objectives at the PC passed. The network notice cleared the close button by 5.4 and 22.1 pixels respectively.

The Poly changed the campus paths afterwards. A local combination with `f89c295` merged without conflicts and passed all 17 Rust quest tests and 34 focused JS tests, including the routes to each stop. The full phone check above predates the new paths.
