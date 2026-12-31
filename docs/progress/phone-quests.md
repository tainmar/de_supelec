---
title: Quests one can do on a phone, in five minutes
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: jeremk
files: shared/quests.js, client/quests.js, crates/server/src/quests.rs, crates/server/data/quests.json, crates/server/tests/quests.rs, test/quests.test.mjs
---

## What the player will see

Short things to do around the campus, with the way to them and a real reward, instead of three long ones of which one suits a phone.

## Done when

- Six quests of 2 to 5 minutes that need neither another player nor a keyboard, in at least five different places.
- The quest one follows shows on the small plan, and points the way.
- Finishing one gives something that others can see.
- The server decides what was achieved, with a test for each quest.

## Where it stands

Give somebody with a few minutes on a phone a reason to walk to a different part of Gif.
Pick a short errand, follow the marker and answer the people there with a tap.

Reserved at `aeeb798`. The QA check on the same code passed 44/44 steps. Only the socket task report changed afterwards. See G3 in `docs/AUDIT.md`.

Start with the stops, their dialogue and what the server accepts. Check the open pull requests again before connecting the room, the small plan and the shared controls. Those files are in use by #50, #92, #101, #109 and #110.
