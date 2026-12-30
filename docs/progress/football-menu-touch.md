---
title: Open the football menu with the other thumb
status: in-progress
priority: P1
domain: bugs
gpu: no
assignee: jeremk
files: client/football/controls.js, test/football-controls.test.mjs
---

## What the player will see

The football menu opens even if the other thumb is still holding a shot or pushing the stick. The player can resume, or leave the pitch and walk again.

## Done when

- Keep a thumb on a control and use the other to open the menu. Check resume and leave, on two sizes of phone.
- A cancelled touch or sliding off the button does nothing. Keep single taps, mouse and keyboard working.
- Keep the check of a whole match and the walk afterwards. Run it unmodified.

## Where it stands

This fixes a control that can leave a visitor stuck on the pitch on a phone.
They should be able to leave with the other thumb at the final whistle.

The full check on `a8ae72c` passed 38 of 39 steps. After a 4–1 win the robot still held the shot with finger 4. Tapping the menu left the pause panel hidden and the next tap failed on `#footLeave`. Releasing the shot first worked. This also reproduces on `3859016`, before the furniture change. The graphics task was still marked in progress after PR #78 merged at that commit.

On both phone sizes the second thumb sent pointerdown and pointerup but no click. Activate the original menu button on release inside it. The first pointer, mouse and keyboard keep their native click. The unchanged football check now finishes the same 4–1 match and walks back on the campus.

Next, run the full check, play with the keyboard and mouse and get independent QA on the two phone sizes. Check whether the mission banner at the final whistle can cover the menu.
