---
title: Reserved nicknames, compared as they are shown
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: Straussette
files: crates/server/src/accounts.rs, crates/server/tests/accounts.rs
---

## What the player will see

Once accounts are open, nobody enters under a nickname that reads like one somebody reserved.

Part of the goal: meeting on the campus the people one thinks one is meeting.

## Done when

- The nickname that is checked is the very one the others see, cut and cleaned.
- Letters that look the same count as the same, whatever their accents or their alphabet.
- The nicknames reserved by an earlier version stay reserved, and nobody loses their account.

## Where it stands

Accounts are not open on the website yet. The letters come from the tables of Unicode, completed by hand for the other alphabets: rare ones may be missing, and are added to `ALIKE` in `accounts.rs`.
