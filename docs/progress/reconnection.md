---
title: A lost connection no longer throws the player out
status: done
merged: 2026-12-30 16:19
priority: P1
domain: bugs
gpu: no
assignee: JustinPar
files: client/link.js, client/main.js, client/quests.js, client/people.js, client/style.css, client/football/match.js, client/football/index.js, crates/server/src/connection.rs, crates/server/src/hub.rs, crates/server/src/room.rs, crates/football-server/src/lib.rs, crates/football-server/src/room.rs, tools/check/index.mjs, tools/check/scenarios.mjs, tools/check/wire.mjs
---

## What the player will see

Lock the phone, take the lift, change network: « Reconnexion… » for a moment, then the same place, the same match, the same score.

## Done when

- After a cut of up to 60 seconds, the player is back where they were on the campus, in their team in a match, on the pitch in football.
- When nothing has arrived for 3 seconds, the screen says so.
- One never meets one's own body left behind (B8 in `docs/AUDIT.md`).
- Two on a match, one drops for 10 seconds: the score stays (B2).
- Nobody can take the place of somebody else: the server gives each visit a key of its own, that is not shown anywhere.
- Meanwhile everything stands still, in silence. What is still held when the network is back counts at once; nothing is shot nor bought late.
- What one has written or chosen without a network arrives when it is back: an exam, a word, a team.
- When the place is lost, the lobby says so, and the banner goes away with it.
- The banner hides neither the clock, nor the score, nor what one is writing.
- `npm run check` cuts the network in all these cases, in scenarios that failed before.

## Where it stands

Written, played and accepted.

- The welcome brings a key of 128 random bits. A connection that ends without a goodbye leaves the player in their place for 60 seconds; another connection with the key takes over. The old one has no say any more, even if it still works.
- Whoever is cut off presses nothing: they fall if they were in the air, stop, and are shown as absent. In football the computer plays for them. As in CS 1.6, their body stays in the round and can be shot.
- After 3 seconds without news the screen says « Reconnexion… » and the player no longer walks on alone among frozen people; after 6, another connection is tried, then again after 1, 2 and 4 seconds, for a minute and a half.
- What must arrive (`Link.keep`: an exam, a word, a team, a call for help when stuck, talking to somebody) is kept until the server has seen a command sent after it. The next connection says it again, and no command leaves before the server has told which one it saw last. A word written while the network holds everything back for some ten seconds, or at the very instant of a cut, can be heard twice, and of more than five words written in one cut the server only passes five on (see `reconnection-leftovers`). Without a network, a message says « Ce sera envoyé dès le retour du réseau ». A purchase is refused at once.
- A paper that is handed in locks its answers but not « Abandonner » nor Escape: the grade counts even if one has left the amphi.
- A round is told from the others by the end of its purchases, not by its freeze time: whoever comes back in a later one finds neither the bodies nor the marks of before.
- « Quitter le campus » without a network shows the lobby of the page that is there, instead of loading another.
- The banner is under the clock and the score, and under the box where one writes; the chat and the notices make room for it.
- Coming in anew takes away the body that the last visit of this page left behind.
- The student who shows a newcomer around goes on meanwhile: whoever comes back is told what they wait for now.
- A lost place counts among the 100 connections of its address: breaking connections on purpose does not fill the campus.

Played by the robot through a network that is cut (`tools/check/wire.mjs`). In real time: `reconnection` (campus) and `stoppage` (football), with the network cut then silent: nobody moves, no step is heard, the thumb still counts afterwards; and `dropped` (two in a match, 10 seconds). With a server whose minutes can go by faster: `overdue` (longer than the place is kept, then in again, cut again, and out by the menu without a network), `meanwhile` (two exams and a word written without a network) and `rounds` (a team chosen, a shot and a purchase without a network, then the next round). `screens` checks the place of the banner on seven sizes of screen. Without a browser: `test/link.test.mjs`, `crates/server/tests/come_back.rs`, and on real sockets `crates/server/tests/slow.rs`.

Not done: a page that the phone closed and that is opened again starts from the entrance. Its key is still in the tab, so it could come back too.

## Proof

`npm run check -- --gpu`: 34 steps out of 34; once on top of the football of `football-street`, 34 out of 35, as `football` went over its 90 seconds under load. It passes alone, in 62 s. The QA refused it a first time, on nine points, and played them all again: eight are gone, half of the ninth is in `reconnection-leftovers`. Its grades: fun 4, readability 4, touch controls 4, graphics 4, fluidity 4, stability 4. One is back in the same place, match, team and side 0.1 to 2.5 s after the network. No banner by mistake at 10 KB/s, with stalls of 2.8 s, or with a processor 14 times slower.

Not checked: a real phone, a real change of network, the sound by ear.
