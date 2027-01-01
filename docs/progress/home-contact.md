---
title: On the home page, an address for whoever misses a place
status: done
priority: P2
domain: interface
gpu: no
assignee: JustinPar
merged: 2026-12-31 13:55
files: client/index.html, client/style.css, tools/check/scenarios.mjs
---

## What the player will see

Below the box of the home page: « Un lieu te manque ? On t’y ramène. », and the address to write to, contact@bije.dev. On a tall enough screen, a line says what for: « Maison de famille, domaine, école, village : on les reconstruit, et tu y invites les tiens. »

Asked for by a collaborator (31 December 2026), who made the address for that and chose to show it.

## Done when

- The line is in sight on arrival wherever there is room below the box: a phone held sideways, one held upright in its browser, a computer. Elsewhere the page scrolls to it.
- "Entrer sur le campus" and the characters are never less in sight than without the line, with the accounts on too.
- A finger opens the mail with the address filled in.
- A collaborator has seen it and agrees with the words.

## Where it stands

Written and looked at on seven sizes of screens. The scenario `screens` now also looks at the links of the home page: it found the address half out of a small phone held upright, since repaired.

A collaborator has seen the page and agrees with the words (31 December 2026).

The first QA refused it: on low screens the box shrank to make room for the line, and with the accounts on the characters disappeared under the button. Now the page itself scrolls, and the box takes no less than before. Compared with `dev` on 26 sizes, with and without accounts: the characters as high as before, the button as much in sight or more. The scenario `screens` looks at eight sizes with and without accounts, and failed with the refused layout.

The second QA found that on a recent Chrome a finger that strokes the box no longer scrolled anything: the box kept the stroke for itself. It has no scroll of its own any more, and `screens` strokes it with a finger, which failed before.

To know before the accounts open: with their lines in the box, the address is below the screen on arrival on most phones held sideways.

## Proof

- Approved by the QA on 31 December 2026, third reading: `dev` and this page compared on 40 sizes, with and without accounts, a message, "Commandes" and the form open. None of the 280 states is worse than before.
- With real touches on Chrome 159, one stroke on the box reaches the address on every size that scrolls. The field and the button of the account form stay whole above a keyboard.
- `screens` passes. It fails when the box scrolls by itself again, and when the address is pushed out of the screen.
- Not checked: a real phone, its keyboard and its mail application.
