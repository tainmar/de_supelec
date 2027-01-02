---
title: Counter-Supélec worth playing alone and in five minutes
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: tainmar
files: crates/server/src/bots.rs, crates/server/src/ground.rs, crates/server/src/room.rs, crates/server/src/hub.rs, crates/server/src/quests.rs, tools/map/ways.mjs, maps/ecole.ways.json, maps/residences.ways.json, client/lobby.js, client/others.js, client/render/players.js, client/index.html, client/style.css
---

## What the player will see

Opponents played by the computer until friends come, and a short match for the bus.

## Done when

- Bots fill the empty places: they walk the map on ways computed in advance, plant, defuse, and miss like humans. Three levels.
- A short match, 5 rounds won, chosen when creating the game. The 16 rounds stay the default, as in CS 1.6.
- The place of a bot goes to whoever joins.
- The quest and the leaderboards still count only matches against humans: a test says so.
- Weapons, their models, their sounds and their recoil are **not** part of this task: jeremk works on them.

## Where it stands

Issue #265, G5 in `docs/AUDIT.md`. Two pull requests: the players of the computer first, the short match next.

It was to come after the football tasks. The order changed on 2 January 2027: `football-gestures`, which is reserved, had not started since 30 December, and nothing here touches its files.

The players of the computer:

- `tools/map/ways.mjs` computes where a body can walk on the two maps of the match, and the server finds its way there. Each of them prefers other ways at each round, so they do not all come by the same door.
- They play through the same commands as a browser, one per tick: they can do nothing that a player cannot. They see what is before them and not behind a wall, a smoke grenade or a flash; they hear shots.
- A level changes how long they take to react, how wide they aim, how they hold the recoil and how often they aim at the head. Against somebody who stands still 12 metres away: six seconds or so, two, or a little more than one.
- Five a side, where there is room for six: a friend who comes takes the place of one of them.
- A round or a match counts for the quest and the leaderboards only against somebody, and a kill of the computer is worth nothing there.
- On a phone, a match now draws bodies with fewer triangles from afar, as the campus does, and none behind the back: nine of them cost 11 draws and 4000 triangles in the corridor of the library, and 15 and 78,000 before. The two police officers got their lighter bodies.
- Found on the way: « −$15200 » was shown at the start of each match, when the money of the warm-up goes.

The first review, by a collaborator who played it, found four faults, repaired with a test each:

- the match did not begin again when a whole team of friends left at once;
- at Résidences most rounds ended for lack of time: whoever had somebody in sight stood still, even 90 metres away. An attack now goes on, and the one who has the bomb stops for nobody in the last 35 seconds. With somebody who never moves in the other team, one of 74 rounds ended so afterwards in « tranquille »;
- kills of the computer counted in the leaderboards;
- a friend who arrived could take the place of the one who had the bomb, which fell there.

Nobody of the computer has the name of a player, and in « tranquille » the terrorists leave one after the other: five together against two who miss took the site nearly every time.

The short match is won with five rounds. It lasts five to ten minutes. The quest and the leaderboards count it as another one, for whoever played three rounds of it in the team: half, as the eight of sixteen.

Who wins between them, in four times 15 minutes, terrorists first:

| | tranquille | sérieux | sans pitié |
|---|---|---|---|
| École | 20 to 32 | 22 to 44 | 19 to 61 |
| Résidences | 36 to 7 | 37 to 18 | 22 to 37 |

At Résidences the two sites are far apart, and those who defend the other one come too late.

A Counter that somebody proposes to somebody else on the campus stays for the two of them: the computer only comes where it was asked for, in the menu.
