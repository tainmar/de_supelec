---
title: What a cut still spoils
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/style.css, client/link.js, client/main.js, client/football/index.js, crates/server/src/room.rs, crates/server/src/quests.rs, crates/football-server/src/room.rs, tools/check/scenarios.mjs
---

## What the player will see

Nothing covers a button while the network is away, what one has written is heard once, and a match that ended meanwhile says who won.

## Done when

- The banner « Reconnexion… » leaves « Reprendre » in sight in the pause menu, at 844x390, 568x320 and 375x667, as well as the hints of the exam and the titles of the buying menu; nor does it cover the name of whoever speaks in a bubble. `screens` looks at these menus too.
- A word written while the network holds everything back for ten seconds is heard once. Today it can be heard twice: beyond its credit the server drops commands without counting them as seen, so the page believes that the word was not either.
- Eight words written in one cut all arrive, or the page says which ones do not. Today the server passes five on.
- A football match that ends during the cut says who won when one is back, and counts for the quest.
- An exam handed in at the very moment of the cut (about 0.1 s) gets its grade, or can be handed in again.
- Leaving a match without a network does not show « Failed to fetch » in the lobby.
- Each of them has a test, or a scenario that cuts the network.

## Where it stands

Found by the QA of `reconnection`; none of it prevents from playing on.

- The banner has its own room above the menus, which move down by 20 pixels meanwhile (`screens`, and `rounds` for the buying menu).
- The server says that it has seen the commands it drops, so nothing said before them is said twice.
- Of the words written during one cut the page keeps five, as many as the server hears at once, and says which ones will not leave.
- The end of a football match and the grade of an exam are told again to whoever comes back within a minute; the page shows them once (`last-whistle`, `crates/server/tests/come_back.rs`).
- « Pas de réseau pour le moment. Réessaie dans un instant. » instead of « Failed to fetch ».
- Time goes at the same speed for whoever is cut off as for the others.

Not done: a bubble in the world can still pass behind the banner for a moment.
