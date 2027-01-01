---
title: The lamps, the leaves and the shadows on the ground are never empty either
status: done
priority: P3
domain: bugs
gpu: no
assignee: JustinPar
merged: 2027-01-01 23:04
files: client/render/lamps.js, client/render/trees.js, client/render/materials.js, client/render/world.js, client/render/cafeteria.js, client/render/marks.js, client/render/players.js, client/render/pizza.js, client/render/effects.js, client/football/kit.js, client/objects/accessories.js, tools/check/inject.js
---

## What the player will see

A lamp that always shines, leaves that are always there, whatever else the computer has open.

## Done when

- The small pictures that the page draws once and keeps are drawn on `paper` (`client/render/memory.js`), or it is said here why one cannot be.
- With the memory of the graphics card nearly full, nine steps of `npm run check -- --gpu` report no empty picture, twice.
- The arrival takes no longer than before on a slowed processor.

## Where it stands

Read by the QA of `pictures-on-paper` on 31 December 2026, never seen in the game. The browser empties an ordinary canvas when the graphics card runs short. The posters, the boards and the lists are on `paper` since then, and the check complains about any other picture that is emptied once sent. These are not emptied, so nothing says it: the lamps, the leaves of the trees, the shadows under the furniture, the pizza oven, the marks of the bullets.

- All of them are on `paper` now, with the pizza that one holds, the glass of beer, the names of the football shirts and the flash of a shot.
- The check complained about a canvas emptied once sent, and about nothing else. It now complains about any canvas that is sent without being on `paper`: thirty of them in two scenarios before, none now.
- Not changed: the smoke of a grenade (`client/render/utility.js`). Nothing prevents it from being on `paper`, but it is never drawn today: a bug of the grenades, #233, which takes care of both. And the small plan and the list of the mini-games, which are drawn on the page itself and not sent to the card.

## Proof

- With 21.6 GB of the 24 of the graphics card taken by something else, nine steps of `npm run check -- --gpu` (the views, `relais`, `match`, `football`, `surprise`, `objects`, `mirror`, `stairs`, `screens`): no empty picture, no canvas that is not on `paper`, twice.
- The arrival on a processor made four times slower, twice each by turns: 26.26 s, 26.15 before. Something else used the processor meanwhile: only the comparison counts.
- The eleven views against `main`: only the people who walk have moved.
- The QA (1 January 2027) read the textures back from the card, before and after, in low and medium quality: same sizes and settings, and only the smoothed edges differ. 36 close views cannot be told apart. An ordinary canvas put back in `lamps.js` makes the check fail. The first marks of bullets take half the time they took.
- `rounds`, `relais` and `football` pass with the graphics card, and the tests in JavaScript.
