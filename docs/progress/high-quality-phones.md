---
title: High quality that a good phone can hold
status: ready
priority: P3
domain: performance
gpu: no
assignee: none
files: client/quality.js, client/render/, client/bench.js
---

## What the player will see

« Haute » on a recent phone without the picture crawling: 15 images a second today, against 55 to 59 in medium.

## Done when

- On a phone, high quality keeps what one sees there and leaves out the rest: detailed furniture from close by only, no clouds that move, no second pass over the floors.
- At least 40 images a second in high quality on the phone that has 55 in medium, measured with `/?bench=high`.
- The quality chosen by itself stays medium.

## Where it stands

Not started. `/?bench=details` tells what each part costs. Pictures and measures before anything else.
