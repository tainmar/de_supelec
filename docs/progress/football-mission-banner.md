---
title: Read and tap the pause menu after winning a football match
status: done
priority: P2
domain: interface
gpu: no
assignee: JustinPar
files: client/style.css, tools/check/scenarios.mjs
merged: 2026-12-31 05:40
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

The goal it serves: a game that is pleasant on a phone. With a menu open, the award is one line above it, and the menu leaves it the room, as it already did for « Reconnexion… ». It lasts as long as before. The same goes for « Matière validée » over the correction of an exam. The buttons of every menu are 44 points high on a phone.

The scenario `screens` announces the mission, opens the menu of football and measures both at seven sizes of the screen. Before the change it found the award on the menu and buttons of 42 at each of them.

## Proof

- The scenario `screens` failed before at each of seven sizes and passes now.
- The QA (31 December 2026) approved it: controls 5, readability 5, stability 5, nothing else changes. The award covers nothing in the menu of football at seven sizes, nor in the pause menu of the campus at four. The three buttons measure 44 points, the help scrolls to its last line at 844×390 and 915×412.

![The menu of football during the award, before and after](img/football-mission-banner.webp)
