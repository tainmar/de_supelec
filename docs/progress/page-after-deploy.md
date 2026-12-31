---
title: A page opened before a new version loads itself again
status: ready
priority: P2
domain: bugs
gpu: no
assignee: none
files: client/main.js, client/link.js, crates/server/src/web.rs, crates/server/src/hub.rs, tools/check/scenarios.mjs
---

## What the player will see

A tab left open during a deployment goes on by itself with the new version. Nobody has to know that the page must be reloaded.

## Done when

- The server says which version it runs, in its welcome and in `/health`: something that changes with what it serves, such as a fingerprint of `client/` and `shared/`, computed at start.
- A page whose version is not the one of the server loads itself again, once, when nobody is in the middle of something: back on the title screen, or on entering the campus or a game. The nickname, the character and the settings are kept already. It never does so twice in a row.
- A scenario of `npm run check` opens a page, restarts the server with another version, and finds the new page after the next « Entrer sur le campus ». It failed before.

## Where it stands

Not started. Found on 31 December 2026, while changing what travels in a football match: the page keeps the code it was opened with, and the state of a match of the new server is not one it can read (`Match::read` in `crates/football/src/codec.rs` refuses it), so football would stand still until the page is reloaded. In the same way, a page from before the mini-games does not know the message `newplay` and shows no invitation.
