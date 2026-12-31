---
title: On a slow network too, one sees the slice of pizza being eaten
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 14:15
files: crates/server/src/room.rs, crates/server/tests/campus.rs, crates/server/tests/common/mod.rs
---

## What the player will see

They take a slice of pizza while their network is slow: they see it and eat it. So do the others.

## Done when

- Whoever was late for less than five seconds when a slice was taken still learns it. A test fails without the change.

## Where it stands

The server told the slice for half a second, as the noise of a shot, although it lasts for ten seconds. A phone that was late by more never saw it, and the one who ate it could not take another either: nothing on the screen said why. It is now told for five seconds, as what people say.

Left aside, for `pizza-slice`: with the camera of every day, behind the player, one's own back hides the slice.

`a_slice_of_pizza_is_seen_by_whoever_was_late_when_it_was_taken` makes two players late for two seconds: neither learnt of the slice before the change.

## Proof

- Approved by the QA on 31 December 2026, with two browsers on slowed networks. Whoever was late for one to five seconds now sees the slice, theirs or that of somebody else; on `dev`, never. Late for seven seconds, they do not see it, as before.
- Nobody learns of a slice twice.
- 196 tests of the server and 297 of the page pass. With the change taken out, the new one fails.
- What is left: a late page counts the ten seconds from when it learns of the slice, and can show it five seconds longer than the others.
