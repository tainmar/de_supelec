---
title: Reserved nicknames, compared as they are shown
status: done
priority: P2
domain: bugs
gpu: no
assignee: Straussette
merged: 2026-12-31 08:29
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

## Proof

- 14 of 14 tests of the accounts on Postgres; the new ones failed before. Tests in Rust: 191 passed.
- `npm run check` with the three changes of the day together on `dev`: 42 of 45 steps. `newcomer` passed when run again, `words` also fails on `dev` without them, and the third was repaired in the change of the pizza.
- Independent review: approved, 4 for stability, played with rows stored by the earlier version. Ordinary French nicknames still get in.
- Not checked: rare alphabets, one by one.

Added on 31 December 2026, after two more reviews, each with a test that failed before:

- An accent or a mark written as a letter of its own (« Zoe » and U+0307, the points of Hebrew and of Arabic) no longer makes another nickname. Rare alphabets still have marks of their own.
- What is compared is the nickname as it is kept, cut at 20.
- A nickname that two accounts share stays reserved when one of the two leaves it, in the same change of the database.
- A change goes to its end when whoever asked has closed the page: the database and the game say the same.
- An account erased from another device while it changes its nickname reserves nothing: it is told that it is signed out.

Left to choose, before the accounts open: `i`, `l` and `1` count as the same letter, so that « PauI » is not taken for « Paul ». It also makes one nickname of ordinary ones: Noélie and Noëlle, Elia and Ella, Ilan and Lian. The second to come cannot reserve theirs.
