---
title: An invitation that cannot be followed says so
status: done
priority: P3
domain: harness
gpu: no
assignee: JustinPar
merged: 2027-01-01 05:48
files: client/games/index.js, client/main.js, test/games.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

Somebody who follows an invitation always learns what happened: the game, or a sentence that says why not.

## Done when

- `/?game=football&code=ABCDE` whose `client/football/index.js` cannot be downloaded says « Impossible de jouer pour le moment. », and one walks on the campus. Today, nothing happens and nothing is said.
- The chat opened while a football match is loading is put away when the match begins. Today the hidden field stays open under the match, takes the keys, and is still open afterwards.
- A test for each, which failed before.

## Where it stands

Finished on 1 January 2027.

- `play()` in `client/games/index.js` says « Impossible de jouer pour le moment. » when the file of the game could not be downloaded, when the game could not be set up, and when it has failed since one came. It says nothing when the game is there, or already on.
- `enter()` in `client/main.js` puts the chat away when a game takes the screen. What was written is kept for the next time.
- On a computer, putting the chat away asks the browser for the mouse, which it gives a moment later: the match had begun meanwhile, and « Quitter le match » could no longer be clicked. `pointerlockchange` now gives the mouse back when a menu or a game has come in between. The same could happen, before this task, to whoever joined a game by its announcement with the chat open.
- The scenario `gates` pressed « Partir au campus de Rennes » as soon as it was written, and failed once in the heavy check of 1 January: less than a third of a second after « Parler », the button refuses the tap on purpose. It now waits half a second, as somebody who reads does.

## Proof

- `test/games.test.mjs`, « whoever follows an invitation to a game that is not there is told so »: fails before, passes now.
- The scenario `games` opens the chat, writes, then starts football and the Trophée Ricard: without the line of `client/main.js`, « the chat under football » fails; with it, the chat is closed, its field has lost the keys and what was written is still there.
- The new scenario `mouse`, on a computer: somebody is writing when a match begins; the mouse is free, a click on « Quitter le match » leaves it, what was written is still there, and the campus takes the mouse back. Without the line that gives it back, it fails.
- The QA refused the first version for that mouse, then approved it: controls 4, stability 4. It saw the mouse held when one walks and free when something has to be clicked, around the menus, the chat, both mini-games and a Counter-Strike match. The rest was approved at once: the sentence said once and readable at 844x390, at 667x375 and on a computer, words not sent kept, a message sent during the loading received by somebody else, a second player in the same match.
- `npm test` and the whole check with a graphics card pass.

Left aside: an unknown name in the address (`?game=petanque`) says nothing; without the file of its rules, football says « Le terrain de foot est fermé pour le moment. »; a newcomer whose invitation fails is not shown around; the chat opened and closed three times within a third of a second leaves the mouse free until it is opened again, as before.
