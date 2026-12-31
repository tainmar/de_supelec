---
title: What a cut still spoils
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 01:53
files: client/style.css, client/link.js, client/main.js, client/people.js, client/quests.js, client/football/index.js, client/render/players.js, client/render/packed.js, crates/server/src/room.rs, crates/server/src/quests.rs, crates/football-server/src/room.rs, tools/check/scenarios.mjs, tools/check/wire.mjs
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

Found by the QA of `reconnection`; none of it prevented from playing on.

- **Each message that must arrive has a number.** The server says up to which one it has heard, and does not listen twice to the same: the page may say again all that is in doubt (`Link.keep` in `client/link.js`, `Room::on_message`). A first version guessed it from the commands that had arrived, and a network that held everything back proved it wrong: 8 words out of 10 heard twice.
- **Words written faster than one may speak wait for their turn** on the server, ten at most, instead of being dropped: five at once, then one a second. Whoever writes more is told which one will not leave.
- **What the others said during the cut** is told to whoever comes back, and the page shows each word once.
- **Each paper has a number, and so has its grade.** The grade of the paper before, told again after a cut, was shown for the new one, with its corrections.
- The banner has its own room above the menus, which move down by 20 pixels meanwhile (`screens`, and `rounds` for the buying menu). The bubbles in the world stay under it.
- Leaving a football match by its menu left that menu open, unseen: at the next cut the banner covered the clock.
- The end of a football match is told again to whoever comes back within a minute; the page shows it once (`last-whistle`).
- « Pas de réseau pour le moment. Réessaie dans un instant. » instead of « Failed to fetch ».
- Time goes at the same speed for whoever is cut off as for the others.
- Somebody whose body was downloading when the network went away gets it afterwards (`load-after-cut`).

## Proof

- `words`, a new scenario: a word during ten seconds held back by the network, three before the banner and five after it in a silence, four in each of two close cuts. Each of the 18 is heard once by the others and shown once to its author. The code before fails at the first one.
- `meanwhile`: the same subject twice within a minute, handed in during a cut, gets its own grade.
- Approved by the QA at its second look, which played cuts of 3 to 70 seconds, ends of matches, reloads and entering while cut. What it still saw is in `after-a-cut`.
- `crates/server/tests/come_back.rs`, `test/link.test.mjs` and `test/labels.test.mjs` for the rules.

**Not checked**: a real phone that loses its network.
