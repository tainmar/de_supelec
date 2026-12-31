---
title: A page opened before a new version loads itself again
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/main.js, client/version.js, client/render/fine.js, test/light.test.mjs, crates/server/src/files.rs, crates/server/src/web.rs, crates/server/tests/files.rs, test/version.test.mjs, tools/check/scenarios.mjs, tools/check/wire.mjs
---

## What the player will see

A tab left open during a deployment goes on by itself with the new version. Nobody has to know that the page must be reloaded.

## Done when

- The server says which version it runs, in `/health`: something that changes with what it serves, such as a fingerprint of `client/` and `shared/`, computed at start.
- A page whose version is not the one of the server loads itself again, once, when nobody is in the middle of something: back on the title screen, or on entering the campus or a game. The nickname, the character and the settings are kept already. It never does so twice in a row.
- A scenario of `npm run check` opens a page, restarts the server with another version, and finds the new page after the next « Entrer sur le campus ». It failed before.

## Where it stands

Written, being checked. The server reads the code and the maps at start and gives their fingerprint in `/health`. The page asks for it when it opens, then before it enters the campus or a game, and once more when it is thrown out: if the answer has changed, it loads itself again and says « Le jeu vient d’être mis à jour. C’est reparti ! ». A page less than twenty seconds old never does, so none can go round in circles. Without an answer within three seconds, one goes in as before.

The light had the same fault, seen by Justin on his phone the same day: its pictures were kept for an hour by the browser, so the new map was drawn with the light of the old one, dark and bright in the wrong places all over the campus. They are now asked for again each time (`cache: 'no-cache'`, a few hundred bytes when nothing has changed). Played with one browser and two versions at one address: broken without it, right with it.

It is in `/health` only, and not in the welcome: a page must know before it joins, not after.

The QA refused the first version on 31 December 2026: a tab that the browser had put away comes back with the page and the code of its own cache, asked `/health` and took the version of the new server for its own. The server now writes its version into the page it sends (`data-version`, `crates/server/src/files.rs`), and the page compares that. The map and « Partie privée » chosen for a match are found again after the reload, and the message is in the picture on a phone held sideways. The scenario `deployment` plays all of it, in 51 s without a graphics card instead of 417.

Found on 31 December 2026, while changing what travels in a football match: the page keeps the code it was opened with, and the state of a match of the new server is not one it can read (`Match::read` in `crates/football/src/codec.rs` refuses it), so football would stand still until the page is reloaded. In the same way, a page from before the mini-games does not know the message `newplay` and shows no invitation.
