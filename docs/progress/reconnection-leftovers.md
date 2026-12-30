---
title: What a cut still spoils
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: client/style.css, client/link.js, client/main.js, client/football/index.js, crates/server/src/room.rs, tools/check/scenarios.mjs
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
