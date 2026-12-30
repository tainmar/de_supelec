---
title: A phone on a slow network is no longer cut off
status: done
priority: P1
domain: bugs
gpu: no
assignee: JustinPar
files: crates/server/src/connection.rs, crates/server/src/link.rs, crates/server/src/room.rs, crates/server/src/campus.rs, crates/server/tests/slow.rs, crates/football-server/, client/main.js, client/people.js
merged: 2026-12-30 12:45
---

## What the player will see

On a poor network, a picture that jumps a little, but a visit that goes on.

## Done when

- A phone that reads at a third of what the server sends stays connected for 5 minutes, and is never more than 2 seconds late: old positions are dropped rather than kept waiting.
- A phone busy loading the campus for 40 seconds is still there when it is done.
- What protects the server stays, and its tests pass unchanged.
- Tests with a slow reader, for the campus, a match and football.

## Where it stands

**What it serves.** Somebody on a train or at the back of a residence visits with everybody else. Before, positions piled up on the way to their phone: they saw the campus of 19 seconds ago, then "Déconnecté du serveur" after about 30 seconds.

**What the player sees.** At a third of what the server sends: about 9 positions a second instead of 32, less than a second late, and the visit goes on. After 40 seconds without reading anything, the phone is back in the present at once. On a good network nothing changes.

**How.** A numbered ping follows what is sent, and its answer says how far the browser has read (`crates/football-server/src/pace.rs`, for football and for the rooms). When more is on its way than what was read in the last moment, the next snapshot is skipped. A connection ends when a ping has had no answer for 60 seconds, instead of 15 to 30. The limits on memory are the same.

- What an answer takes on this network is measured when nothing else is on its way. When answers seem slower for two seconds, the server sends nothing until all is read, less than half a second, and measures again: a phone that goes from the wifi to a train gets everything again after 6 seconds. The QA had found that it kept getting 9 positions a second for the rest of the visit.
- A snapshot is complete, except for the people of the campus, the doors and the events: whoever skipped some gets these with the next one. Words (chat bubbles, who shot whom, end of a round) are kept for 5 seconds, noises for half a second, what is for one player only until it leaves.
- Football keeps one state per browser, the last one, apart from the goals and the list of players.
- In the browser, the people of the campus no longer vanish when news come late.

**Tests.** `crates/server/tests/slow.rs` plays a phone on a real socket, on the campus, in a match and in football: five minutes at a third of the rate, 40 seconds without reading, and never reading. At worst 0.8 to 1 second late. Before the change, the phone was cut off after 35, 35 and 149 seconds.

**Played** in two browsers, the phone behind a proxy that lets a third through: on the campus and in a match, less than 0.9 second late for a minute, then 40 seconds of silence, still there and in the present 3 seconds later. Football stayed connected through the same.

**Not checked.**

- A real phone on a real slow network.
- At a tenth of the rate, a match full of shots is about 4 seconds late.
- At 4 positions a second, nothing comes for up to 1.4 seconds now and then, every 32 seconds at most.
- Whoever loses the network now stands still for up to 75 seconds in front of the others, instead of 30: see `reconnection.md`.

## Proof

- On the review environment of the website, through the proxy of the host: a phone with a third of the rate it needs, 300 ms away, is at most 1 second late and still there after 36 seconds. With the network code of before, on the same day: 15 seconds late, then cut off after 23.
- QA, two passes. The first found that a phone whose network gets further away kept few positions for good; the second approved, for `dev` and for `main`. Pleasure 4, smoothness 4, stability 4.
- From 50 to 600 ms of delay during the visit, all the positions are back after 6 seconds. 24 players at 80 ms get 32 positions a second each, as before.
- What is less good than before: a delay that wanders between 60 and 800 ms gives 19 positions a second.
