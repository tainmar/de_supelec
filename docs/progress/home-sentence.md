---
title: The sentence under « Un lieu te manque ? » is on every screen
status: done
priority: P1
domain: interface
gpu: no
assignee: JustinPar
merged: 2026-12-31 15:15
files: client/style.css, tools/check/scenarios.mjs
---

## What the player will see

On the home page, « Maison de famille, domaine, école, village : on les reconstruit, et tu y invites les tiens. » on phones and small computers too. It was hidden on every screen less than 800 points high, so on nearly all of them.

Asked by a collaborator (31 December 2026), who looked for it on the site.

## Done when

- The sentence is whole and in sight on arrival, on phones held sideways or upright and on computers.
- "Entrer sur le campus" and the characters are no less in sight than before.
- The scenario `screens` fails when the sentence is hidden.

## Where it stands

On screens less than 800 points high, the box is tighter by a few points. On a wide one the sentence takes one line below the address, elsewhere it stays between the two others.

The first QA (31 December 2026) refused it: from 701 to about 750 points high, the sentence pushed the address off the screen. The tighter box now goes up to 800 points, as far as the sentence used to be hidden, and `screens` looks at the address on arrival too, on twelve sizes.

## Proof

- Compared with `dev` on 115 sizes and six states of the box, 690 pictures, touch and mouse, with the insets of an iPhone: the button and the characters are never less in sight. Without a message nor the accounts, the address loses on two sizes only, 320x568 and 360x612, where one had to scroll already.
- The sentence is whole on arrival on phones held sideways from 325 points high, on phones held upright from 612, and on computers from 615.
- `screens` passes, and fails with the style of before.
- Not checked: a real phone.
