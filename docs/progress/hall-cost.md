---
title: The main hall is the last place where an iPhone cannot keep up
status: check-utilisateur
priority: P1
domain: performance
gpu: no
assignee: JustinPar
files: client/bench.js, client/render/surface.js, client/render/materials.js, client/render/world.js
---

## What the player will see

A sharp picture in the main hall, as everywhere else: today the phone draws it at 65 % of its size, and is still late now and then.

## Done when

- `/?bench=medium` on the iPhone 14 Pro Max: 60 images a second on average, 40 for the slowest 1 %, and a sharpness of 90 % or more in each group of three seconds.
- `/?bench=details` also stands in the main hall, so that it says what each effect costs there.
- The view `hall`, added to the fixed views, does not lose anything, nor does any other place.

## Where it stands

Measured on 2026-12-30, medium quality, https, picture of 1398 x 549. From 30 to 42 s of the walk, a picture stays 22 ms at 65 % of the size, 5 of which are spent by the page itself; everywhere else, 17 ms at the full size. So it is the graphics card, and more than the number of pixels: at 65 % there are less than half of them. On a computer that place is one of the lightest (120 draws, 110,000 triangles). To look at first: what is drawn several times over the same pixel (glass, boards, the sculpture), and what is far behind the walls of the hall. The phone is also warmer at the end of the walk: a walk that starts there would tell.

The old look, online until that day: 59.9 and 48.1 on the same phone, a picture of 1398 x 480.

**What was found.** Neither the number of objects, nor what is drawn over something else (1.35 times each pixel, there as elsewhere, whatever the order), nor a hidden pass. In the north of the hall, 90 % of the picture worked out a reflection: the floor, but also the slats of the ceiling (29 %) and the raw concrete of the sculpture (26 %), where nobody sees one. Elsewhere in the building, 28 to 53 %.

**What changes.** In low and medium quality, on a phone or a computer, pale ceilings and raw concrete (`MATTE` in `client/render/materials.js`) reflect nothing any more. At first no surface facing down did, and the wooden ceiling of the Janet theatre turned black: the QA saw it from the side, which none of the fixed views shows. Share of the picture that works out a reflection along the walk of `/?bench`, counted by the QA on the last version:

| Second of the walk | 16 | 20 | 28 | 33 | 37 | 38 | 39 |
|---|---|---|---|---|---|---|---|
| before | 57 % | 41 % | 34 % | 44 % | 92 % | 85 % | 79 % |
| after | 45 % | 28 % | 30 % | 32 % | 40 % | 37 % | 33 % |

The gain on a whole picture is modest: drawn by the processor, 10 % less time at second 38, 4 % at second 39. Only a phone can tell what it is worth there.

**QA**, on 130 views of 28 places, before and after: graphics 4, smoothness 4, stability 5, controls unchanged. The Janet theatre is as it was; pale ceilings are slightly darker near the walls, and the sculpture loses purple stains.

**Still to be known.** The iPhone has to measure it: until then this task is not done. In another measure of the same day, the slow passages were at 18, 21 and 33 seconds: a phone that gets hot is slower everywhere. `/?bench=details` now begins and ends in the main hall, which tells one from the other.

**Measured on 31 December 2026**, same phone, `dev` with the crowd and « la fosse »: 56.0 images a second on average and 35 for the slowest 1 %, a sharpness of 77 % on average and 60 % at the lowest. From 21 s to the end of the walk the picture stays at 60 to 72 % of its size, at 17 ms: smooth, but blurred. The criterion on the sharpness is not met, and it is no longer the hall alone.

**What it waits for.** All of the above is in `dev`, and online. The next measure on a phone says whether this is over, or which place to work on: `/?bench=medium`, asked in [check-5](check-5.md). Meanwhile nobody works on these files, and the tasks that need them can be taken.
