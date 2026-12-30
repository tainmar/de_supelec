---
title: A distant tree seen between the cafeteria display boards
status: ready
priority: P3
domain: performance
gpu: no
assignee: none
files: client/render/occlusion.js, client/render/trees.js, tools/check/furniture.mjs
---

## What the player will see

A narrow strip of a tree outside the cafeteria is there on the first frame of the second turn in the default view.

## Done when

- Check the view at 844×390 and 915×412. Look through the gap just beyond the blue board on the right.
- Keep both turns in the four sprints within the existing budgets. Keep the mirror and long return tests.

## Where it stands

On `6ffe07a` independent QA saw 48 pixels of tree after three frames at 844×390 and 43 at 915×412. A tree 3,159 units away was last tested 102 units from where the camera came back. Its bounding box ran from (−3429, 11, 69) to (−2831, 609, 667) in rendering coordinates.

Both experiments below eliminated the difference but failed the existing 300,000 triangle limit at the cafeteria. Neither was committed.

- Changing the travel threshold from 120 to 96 for every object reached 364,737 triangles.
- Changing it only for trees reached 302,335. Try using how large a tree is on screen to tell nearby rows from those at the far end of the campus. Check the effect on a phone before spending more time on such a small detail.
