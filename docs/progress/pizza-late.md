---
title: On a slow network too, one sees the slice of pizza being eaten
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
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
