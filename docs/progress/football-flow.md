---
title: Football: play at once, and again
status: done
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/football/, crates/football-server/, client/football/, client/render/lists.js
merged: 2026-12-31 07:10
---

## What the player will see

« Commencer tout de suite » when alone, three levels of opponent, a screen with the result, and a rematch in one tap.

## Done when

- Alone, kick-off comes within 5 seconds of the choice; the 30 seconds of warm-up stay for those who wait for others.
- Three levels one can feel: a beginner beats the first at their second match, and the third wins most of the time.
- The end shows the score, the scorers and the best action, then offers a rematch or the way back.
- `npm run football` was run, the file committed, and the tests cover the levels.

## Where it stands

First half of the new football (G4 in `docs/AUDIT.md`); the other is `football-show`. The goalkeeper, the tackles and the falls are not touched: they are in `football-gestures`. At « Facile » the goalkeeper of the computer runs at 88 % of their speed, like the others.

- **At once.** The bar of the warm-up has the level and **Commencer** (Enter on a keyboard). The server starts when everybody there is ready (`start_if_ready` in `crates/football-server/src/room.rs`); somebody whose connection broke does not hold up the others. Whoever does nothing gets the 30 seconds, as before.
- **Three levels** (`crates/football/src/level.rs`): how long the computer takes to look again, how fast it runs, how often it tackles and shoots, how many go to the ball. The second is the computer of before, to the letter. Only the opponents of people who are alone have a level. It is chosen before a match, never during one, by whoever is alone; it leaves with them, and a match that starts with several people is at the second level. Whoever never chose begins with the first. The server remembers the level each one likes: they have it back as soon as their friend has gone home, even if the next match starts at once.
- **The end** (`client/football/flow.js`): the score, the scorers of each team, the best action, the level of the next match, **Revanche** and **Revenir au campus**. It stays 20 seconds instead of 12: there is more to read. The server tells the story of the match (`story.rs`), the page finds the words. Whoever comes in meanwhile reads it too, and says when they are ready like the others.

| 200 matches at each level, simulated: won, drawn, lost, and goals per match | a beginner | somebody at ease |
|---|---|---|
| Facile | 175, 17, 8; 3.4 to 0.7 | 200, 0, 0; 7.4 to 0.3 |
| Moyen | 89, 43, 68; 2.2 to 2.0 | 193, 6, 1; 5.8 to 0.8 |
| Difficile | 0, 0, 200; 0.2 to 9.9 | 30, 20, 150; 2.6 to 4.6 |

The test `a_level_is_felt` plays 30 of each: the beginner looks every 0.45 s, runs to the ball and shoots; the other every 0.35 s, sprints, passes, tackles and dribbles. A real beginner has to confirm it.

The first QA (31 December 2026) refused it: whoever came during the end had an empty screen while the others waited for them; the level chosen by somebody who had left stayed for the one who remained; and « L’ordinateur joue pour toi » showed at the kick-off after a rematch. The three are repaired, with `whoever_comes_during_the_end_can_read_it_and_be_ready`, `nobody_plays_at_the_level_that_somebody_else_chose` and the scenarios `football` and `last-whistle`, which fail without the repairs.

The second QA approved it, with two small faults left, repaired since: the match that started as soon as the friend had left was not at one's own level (`once_the_friend_has_left_one_has_ones_own_level_back`), and a level tapped during « Reconnexion… » was lost. The third asked for a test of the second one: the scenario `last-whistle` taps « Difficile » then « Revanche » during a cut, and fails when nothing is sent again. That scenario also showed that a cut left the logos of the lists missing in the corridor of the clubs for the rest of the visit: they are asked for again (`test/lists.test.mjs`).

A match for two was played to the end, a computer and a phone: both ready, the end on each screen, one goes home, the other plays again at once.

![The warm-up and the end, on a phone](img/football-flow.webp)

## Proof

- Fourth QA, 31 December 2026, approved: fun 4, readability 4, controls on a phone 4, graphics 4, stability 4; the pitch costs what it did, 70 draws and 143,000 triangles. Played by up to three people at once, at four sizes of phones, with cuts of the network.
- Back in play about three seconds after the last « Revanche ».
- To be confirmed on a real phone and by a real beginner: the three levels, and the feel under the thumb.
