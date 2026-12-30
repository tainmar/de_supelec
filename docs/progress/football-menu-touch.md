---
title: Open the football menu with the other thumb
status: done
merged: 2026-12-30 23:00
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

The [before](img/football-menu-before.webp) and [after](img/football-menu-after.webp) pictures show the same two touches. See [football-mission-banner](football-mission-banner.md) for the labels and height of the pause buttons.

## Proof

- Independent QA approved `c782526`. Fun, mobile controls and stability scored 4/5. Readability, graphics and fluidity are unchanged.
- `npm run check -- --gpu` passed 39/39 steps, 156 Rust tests and 218 JS tests. All eight phone budgets passed. Football used 72 draws and 140,770 triangles and finished 4–1 after 310 seconds and 45 moves. An earlier run passed football and failed on the download of eleve8 during a network cut, tracked in [load-after-cut](load-after-cut.md).
- At 844×390 and 915×412 QA tried two and three fingers, a cancelled touch, dragging off a button, rotation, scrolling, fast resumes and native clicks. No double click or stuck input. The player walked 165.5 units in the second after leaving.
- Two players in the same game with about 90 ms of delay opened, resumed and left with keyboard and mouse on one screen and touch on the other. No physical phone or sound check.
