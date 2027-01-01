---
title: Clothes and arrival, the last details
status: done
priority: P3
domain: graphics
gpu: no
assignee: tainmar
merged: 2027-01-01 11:49
files: client/render/looks.js, client/render/evening.js, client/render/players.js, test/looks.test.mjs
---

## What the player will see

No colour that looks like a stain, and the ground of the forecourt in its own colour from the first picture.

## Done when

- The denim jacket never turns orange or pink: on denim, only blues, greys and black.
- Curly hair keeps to natural colours, no burgundy; the end of the ribbon in a ponytail does not stay purple.
- Boots are not dyed with the trousers.
- The two cooks of the cafeteria do not look like twins.
- On a slow 4G the red concrete of the forecourt is not grey while its picture comes: a plain colour close to the right one first (`docs/ART.md`).
- Before and after pictures of each body in six outfits; `test/looks.test.mjs` says which colours a piece of clothing refuses.

## Where it stands

Everything is in `client/render/looks.js` and in the shader of `otherColours` (`client/render/evening.js`); the sheet `regions.webp` is not touched.

- **Denim**: `etudiant2` wears the denim jacket, and chooses among blues, greys and black.
- **Hair**: the browns have less red in them. Under the evening sun, the old ones turned burgundy on curls and ginger on straight hair.
- **Parts that the sheet does not say well** are written in `PLACES`, as rectangles of the picture: the boots of `eleve16`, `eleve17`, `eleve19` and `prof9` and the black shirt of `eleve16` keep their own colour, the bottom of the cardigan of `prof9` is no longer that of her trousers, and the ribbon at the waist of `eleve15`, the only one that stayed purple, follows her top.
- **White under a dark garment** (T-shirt, blouse, lining of a hood) stays white: it took the tint of the jacket.
- **The cooks** are three today, with one body: one as in the picture, one with a blue hat and brown hair, one with a green hat.
- **The forecourt** had been repaired meanwhile by `grey-ground-first`: every photo starts with its average colour (`MEANS` in `packed-list.js`), and the scenario `arrival` watches over it.

The rest of the list that stood here is in `people-last-details`.

![Six bodies in the clothes of the picture and in six outfits: before on the left, after on the right](img/people-leftovers.webp)

## Proof

- `test/looks.test.mjs`: the hues that denim and hair refuse, what is worn at each place that was wrong (boots, shirt, ribbon, cardigan), white that stays white and leather that does not, the three cooks all different.
- The 32 bodies were drawn in six outfits each, before and after, from the front or from behind, and the three cooks were looked at in the game.
- The first review of the QA, on `dd11a81`, found the pictures good (graphics 4, no cost in draws or triangles) and refused for want of tests on the boots, the ribbon and the white; they are there now, and the cardigan and the shirt it pointed at are repaired too. Second review, on `fc5d3e1`: approved, each repair undone makes a test fail.
- `npm run check`: 64 steps, all well, the numbers of a phone unchanged. Not seen on a real phone.
