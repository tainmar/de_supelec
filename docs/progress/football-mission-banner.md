---
title: Read and tap the pause menu after winning a football match
status: ready
priority: P2
domain: interface
gpu: no
assignee: none
files: client/style.css, client/quests.js, tools/check/scenarios.mjs
---

## What the player will see

After the first win on the pitch, the mission award and the pause menu are both legible and the buttons are large enough for a thumb.

## Done when

- Win a first match. Open the menu before the mission award disappears on a phone. Check that the labels of the buttons are readable, in particular « Quitter le match ».
- Keep the award visible long enough to read. Try resuming the game and walking away from the pitch.
- Give all three pause actions at least 44 points of height as in `docs/ART.md`. Check the scrollable help on both phone sizes.

## Where it stands

On `3859016` after a 4–1 win at 844×390 the award covered the label of the leave button. It lets taps through, but players cannot read what they are tapping. The banner lasts seven seconds, longer than the time it takes to open the menu.

On `c782526` independent QA measured 42 pixels of height for resume, copy and leave at both 844×390 and 915×412.
