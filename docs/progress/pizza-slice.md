---
title: A slice of pizza at the stand of the cafeteria
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: Straussette
files: client/render/pizza.js, client/render/players.js, client/main.js, client/audio.js, shared/campus.js, crates/sim/src/campus.rs, crates/server/src/campus.rs, crates/server/src/room.rs, test/pizza.test.mjs
---

## What the player will see

In front of the pizzas of the Pizzéria, **E** or the button on a phone: « Prendre une part de pizza ». One eats it in six bites, free to walk, and the others see it.

Part of the goal: things to do together on the campus. Asked for by a player.

## Done when

- The server decides: within reach of the counter, one slice at a time.
- The slice goes to the mouth and gets shorter, seen from the others, from behind and in first person.
- It works with a touch on a phone.

## Where it stands

Slices do not run out. Somebody who arrives while a player is eating sees the next slice, not the current one.
