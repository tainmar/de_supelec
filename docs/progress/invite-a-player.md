---
title: Who is on the campus, and proposing a game to them
status: done
priority: P2
domain: gameplay
gpu: no
assignee: Straussette
merged: 2027-01-02 13:22
files: client/present.js, client/lobby.js, client/controls.js, client/network.js, client/index.html, client/style.css, crates/server/src/offers.rs, crates/server/src/hub.rs, crates/play-server/src/, tools/check/scenarios.mjs
---

## What the player will see

A button with the number of the others who are there. It opens the list of who is on the campus, with their face and what they are doing, and next to each « Proposer un jeu » : un Counter, un match de foot, un Trophée Ricard. The other one reads « Paul te propose un Trophée Ricard » and accepts or not. Both then arrive in the same game, without a code nor a walk.

It serves the first goal of the game: the campus is a place where one does things together. Until now one could see who was there on Tab only, and nothing came of it.

Asked for by a collaborator (2 January 2027).

## Done when

- On a phone as with a keyboard, the list opens in one gesture and says how many are there without opening it.
- An offer reaches one person only, lasts 30 seconds, and its author always learns what became of it.
- Whoever plays, sits an exam or is absent is not disturbed, and nobody is asked twice in a minute by somebody they did not say yes to.
- Both arrive in the same room, on opposite sides in the mini-games.
- No more files nor weight on arrival.

## Where it stands

- **The offers** are in the room of the campus (`crates/server/src/offers.rs`): `offer`, `answer` and `doing` from the page; `offer`, `unoffer`, `offered` and `match` to it. Once two people agree, the hub opens the match, or asks the server of the mini-game for a room (`Hub::reserve_with`, `Rooms::reserve`). That room waits a minute for them, as a phone has the files of the game to fetch.
- **Found by the QA, and repaired:** a person who left at the very moment when one asked them left all the buttons dead; a game one started while the other answered split them; a passer-by took the place opposite; two who asked each other at once read that the other was taken; on a small screen the games unfolded out of sight; an exam was disturbed; an exam left for a match counted for ever; two games could open at once; two sockets could open all the rooms of a mini-game.
- **The room that is kept** is announced, and open to whoever passes by, once both are there or after a minute. Two people who agreed are not asked again for 10 seconds.
- **A mini-game is in the list of what one may propose** when it has an `offer` (`client/games/README.md`). The serves of the tennis court have none: one plays them alone.
- On the campus, Tab opens the list and closes it, as it has buttons now; in a match it still shows the scores while it is held.
- Left aside: those who are in a match of the old computer have left the campus, and are not in the list. Asking somebody who is on another campus is not possible either.

## Proof

- `crates/server/tests/offers.rs`, a room kept in `two_players.rs`, and the scenario `propose` of `npm run check`.
- Played by its author with two real browsers, a computer and an emulated phone: a Trophée Ricard proposed with the mouse and accepted with the thumb, then a Counter the other way round.
- During a conversation with a character, the offer shows beside « Partir » and may be accepted (scenario `talk-then-play`, with `dialogues`).
- Not checked: a real phone, the sound.
