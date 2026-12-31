---
title: The mural of the hall is never black
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 14:15
files: client/render/world.js, client/render/memory.js, tools/check/inject.js, tools/check/views.mjs
---

## What the player will see

The abstract mural beside the pizzeria, every time.

## Done when

- The cause is known, or the mural no longer depends on what is suspected below.
- A check fails when a picture drawn by the page (mural, menus, posters) is sent empty to the graphics card.

## Where it stands

Seen once, on 31 December 2026: in the picture `pizzeria` of a full `npm run check -- --gpu`, the mural is entirely black and all the rest is right. That code did not change with the delivery it was checked for. Played again 24 times, three browsers at once, on that version and 24 times on `dev`: drawn every time.

Suspected, not proven: `addMural` draws on a canvas, and `pictureSentOnce` empties that canvas as soon as three.js says that it has sent it. If the browser draws canvases on the graphics card and is late, it may send an empty one. Sending it at once with the renderer, or emptying it a few frames later, would be ways out.

The mural and the logos of the school are now drawn on canvases that the browser keeps in ordinary memory (`paper` in `client/render/memory.js`), and sent at once. The cause stays unproven: the black mural was never seen again, before nor after.

A picture sent empty is now an error of the page, in the scenarios and in the eleven views, which did not read these errors at all until now. With the mural left empty on purpose, the views fail.

Left, in `pictures-on-paper`: the other pictures that the page draws and sends once.

## Proof

- Approved by the QA on 31 December 2026. The mural and the five logos compared with `dev` from two places: the same but for the last bits of a colour. The same graphics memory to the byte.
- With the mural emptied on purpose, the eleven views and the scenario `arrival` fail, and name it.
- `npm run check -- --gpu --against origin/dev`: 48 steps, all is well.
- Not checked: a real phone, and the black mural itself, never seen again.
