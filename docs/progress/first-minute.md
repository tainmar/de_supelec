---
title: A first minute that shows the gestures and gives a reason to stay
status: done
merged: 2026-12-30 15:30
priority: P1
domain: gameplay
gpu: no
assignee: JustinPar
files: client/guide.js, client/main.js, client/people.js, client/render/players.js, client/index.html, client/style.css, crates/server/src/guide.rs, crates/server/src/ways.rs, crates/server/src/people.rs, crates/server/data/lines.json, shared/doors.js, crates/sim/src/doors.rs
---

## What the player will see

A student with a football under their arm comes to meet whoever has never been here: « Toi ! T’as cinq minutes ? Il nous manque quelqu’un au foot. » They lead the way to the gym through the cafeteria and the big hall. Each gesture is shown when it is of use: walk, answer, look around, open the door for somebody who carries a ball, run. A minute later, one is on the court.

## Done when

- Somebody who has never seen the game walks, looks around, talks and opens a door in less than 60 seconds, without reading a page.
- The first errand ends in front of something to play.
- It can be left at once, never comes back, and does not hold up those who arrive with an invitation.
- Played by the QA on an emulated phone, at 844x390 and 915x412, thumbs only.

## Where it stands

- The server leads the walk (`crates/server/src/guide.rs`): the student stops in front of the newcomer, waits for whoever lags, calls them, and gives up after a while. Six at a time at most.
- Somebody who walks or sprints past without a word is followed, by the ways of the campus and then over the floor if nothing is in between (`crates/server/src/ways.rs`). Where nobody can go, the student stays at the end of the last way, calls, and gives up after 40 seconds. `crates/server/tests/guide.rs` looks at each of their steps, for newcomers who go anywhere: no wall, feet on the floor, no running on the spot.
- The page shows the gestures (`client/guide.js`): one at a time, gone once made, and none to somebody who makes them without being told. « Passer », beside each of them, or X at any moment, ends it all. The browser remembers it (`desupelec.guide`).
- The others do not open the door that the newcomer is about to open. One that a player left open shuts again before the newcomer gets near it, or only the first one would ever learn. Either of the two doors side by side will do. It does not shut as long as any player is within 700 units of it, and only the one who opened it is thanked.
- In the gym, once on the court, the button plays football, even right in front of the student or of another player.
- Everybody sees the ball, and whoever speaks to a guide who is not theirs gets an answer.
- A fault of the doors came out of it, repaired on both sides: right in the middle of a double door, the look passed between the two leaves, and « Ouvrir la porte » went away.
- `tools/check/browser.mjs`: lifting one finger lifted the other. The scenarios that use two thumbs do so now.

Left for later: `first-minute-crowd`, and the guide always goes to the gym, whatever the hour or the people there.

## Proof

- Refused twice by the QA, then accepted: fun 4, readability 4, mobile controls 4, graphics 4, smoothness 4 (as before), stability 4.
- With thumbs only, at 844x390 and 915x412: one newcomer is on the court 40 to 56 seconds after entering; two, three or four at once, after 53 to 63.
- 21 walks past the student without a word, 10 that fool around, 30 to odd places: no wall crossed, no jump, never more than 0.1 s of running on the spot.
- `npm run check -- --gpu`: 29 steps of 29. The fixed views are the same, to the byte, as before.
- To confirm: a real phone, and somebody who has never seen the game.
