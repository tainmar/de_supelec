---
title: The name of the school is red in low quality too
status: blocked
priority: P3
domain: graphics
gpu: no
assignee: OrqueStoique21
files: client/render/textures.js, client/render/interior.js
---

## What the player will see

« SUPÉLEC » in its dark red over the south entrance, not in salmon.

## Done when

- The same red in the three qualities, compared on the view « parvis ».

## Where it stands

Serves: a campus true to the real school, from its very first view. The player will see « SUPÉLEC » over the south entrance in its dark red, as on the real canopy, instead of a bright salmon red.

Measured on `dev` at 408c219, view « parvis », drawn with the graphics chip of a Mac: the darkest quarter of the letters is (208, 56, 56) in low quality, (207, 61, 58) in medium and (189, 61, 56) in high, against `#660a1e` = (102, 10, 30) painted in `G.schoolName`. The concrete around is lit about 1.2 times; the red letters come out twice as bright, which is what a colour of sRGB read as linear gives (102 → 170, 10 → 55).

The same view on `main`, the version online, gives exactly the same numbers: nothing has changed lately. The red does not depend on the quality (the three are within a tenth of each other), so the first criterion is already met, as the pictures show. What makes it bright is the sun of the forecourt and the tone mapping (`ACESFilmicToneMapping` in `evening.js`, then `toEye` and a curve): the concrete of the sign, `#c2bfb6`, comes out at (242, 232, 212), and the matrices of ACES lift the green and the blue of a saturated red.

Darker paints for the letters, same view, medium quality, darkest quarter of the letters:

| Painted | On screen |
|---|---|
| `#660a1e` (today) | (207, 61, 58), a bright red |
| `#4a0412` | (162, 55, 49) |
| `#380010` | (129, 53, 46), brown rather than red |
| `#2c000c` | (113, 52, 45), brown |

Green and blue never go under 45 or so: no paint gives a deep red in that sun, and the darker ones look brown. Blocked until somebody who knows the building says what colour the letters really are, from a photo of the time or a memory: until then, changing the paint would be a material without a source (`docs/LOOP.md`).

