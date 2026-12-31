---
title: The name of the school is red in low quality too
status: in-progress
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
