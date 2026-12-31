---
title: A slice of pizza at the stand of the cafeteria
status: done
priority: P2
domain: gameplay
gpu: no
assignee: Straussette
merged: 2026-12-31 08:29
files: client/render/pizza.js, client/render/pizza-top.js, client/render/players.js, client/main.js, client/audio.js, shared/campus.js, crates/sim/src/campus.rs, crates/server/src/campus.rs, crates/server/src/room.rs, test/pizza.test.mjs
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

## Proof

- `test/pizza.test.mjs` fails with the height of before; the slice was seen at the lips of ten bodies, from the side and in front.
- Played by two on the test page: one eats, the other sees it; in first person too.
- `npm run check` with the three changes of the day together on `dev`: 42 of 45 steps. `newcomer` passed when run again, `words` also fails on `dev` without them, and a test of the football, which had to load the pictures of the map, was repaired.
- Independent review: approved, 4 or 5 everywhere.
- Not checked: a real phone, the sound.
