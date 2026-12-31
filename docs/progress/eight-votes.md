---
title: Eight votes apart, not seven, in what the students say of the campaign of 2010
status: done
priority: P2
domain: story
gpu: no
assignee: JustinPar
files: crates/server/data/lines.json, crates/server/tests/campus.rs
merged: 2026-12-31 22:48
---

## What the player will see

The two students on the left on the stairs, when one comes in, say that the lists of 2010 were eight votes apart.

## Done when

- In `crates/server/data/lines.json`, the lines of the « Couloir des assos » and of the « BDE » that say seven votes say eight: « Sept voix d’écart », « Il a fallu sept voix », « même à sept voix près ».
- The joke still adds up: with eight votes, four people who change their minds make a tie, not a swap. For example « Cinq personnes qui changent d’avis et tu inverses les deux logos. »
- A test says no line speaks of seven votes any more.

## Where it stands

Told by a collaborator on 31 December 2026: « Ça affiche 7 voix d’écart quand on rentre, les deux élèves sur la gauche sur les escaliers, c’est 8 voix d’écart et non 7. »

Done in the same pull request as `campus-dialogues` (#117), which has many more lines in the same file. The margin is a running joke of the two lists: seven minutes, seven o'clock, seven glasses, seven sockets, to count up to seven. All of it goes by eight now, or it would no longer be one. `crates/server/tests/campus.rs` reads how many votes each line tells.

## Proof

`the_lists_of_2010_are_eight_votes_apart_whoever_tells_it`, in `crates/server/tests/campus.rs`: no line tells another number.
