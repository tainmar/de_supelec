---
title: Several newcomers at the same door
status: done
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
merged: 2027-01-01 03:21
files: crates/server/src/guide.rs, crates/server/src/ways.rs, client/main.js, client/guide.js, client/press.js, tools/check/scenarios.mjs
---

## What the player will see

When several people arrive together, each guide has their own place, and the button under the thumb does what it said when the thumb went down.

## Done when

- Somebody else opens the door as one is about to press « Ouvrir la porte »: the press does not open the chat of a neighbour (« Écrire à ... » takes the place of the label at that moment).
- Guides who wait at the same door stand beside one another, not inside.
- The door that a newcomer is waiting for does not open by itself.
- The guide who has pushed the door that shuts again on whoever lags: the page asks to open it, not to run.
- « Parler » does not hide « Jouer au foot » while the guide leaves.
- Six newcomers who move all the time: no tick of the server spends more than 5 ms on looking for a way (7 to 10 at worst today, 0.15 on average).
- Tests on the server, and a scenario with two newcomers.

## Where it stands

Found by the QA of `first-minute`, which none of this prevents from being played to the end.

- `client/press.js`: a press means what the button said 350 ms before, when the thumb left. If it has said something else since, the press does nothing when it would open the chat, shut a door, start a match or an exam or leave for the other campus, however short the first label was, and however often one taps. The rest is granted at once: whoever runs to a door presses before they have read, and a menu is closed at a touch.
- « Suis la lumière au sol » and « Touche le coureur pour courir » no longer take turns several times a second as one runs round the corners: one stays until the other has been of use for a while.
- « Passer » works while the other thumb holds the stick: phones make no click then.
- Each guide has a rank, hence a side of the way and a place in front of a door. They reach for a door at the last moment, and do not push the one that another newcomer is about to open.
- One way is looked for at a time, by turns, and it costs three times less: the nearest place of each way is found with squares only.
- Left: whoever goes elsewhere once the door is open is still told to run for a while.
- Left: when six come out at the same instant, two who share a side walk through one another for a moment.

## Proof

- Three newcomers arrive together on three phones, in real time: each has their own student, and all three play football 76 to 77 seconds after the page opens. Alone, it takes 75.
- Another visitor opens the door just before the thumb lands on it: in eight tries out of eight, up to 343 ms after the button has changed, the chat stays shut. Before, it opened five times out of five.
- 321 short walks in a dense crowd, 501 labels: 400 ms after a label has appeared, no press is refused. A door or a word to a student is never refused.
- The slowest tick of the server with six newcomers who move all the time: 3.6 ms, for a limit of 5. It was 7 to 10.
- The words of the first minute change twice after the first « courir », against 8 to 14 times before.
- Whole check: 59 steps of 59 with the graphics card, and 202 files for a limit of 206. Judged by another agent, refused once for the chat, then accepted: fun 4, readability 4, touch controls 4, stability 4.
