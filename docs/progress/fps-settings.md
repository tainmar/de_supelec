---
title: The settings of shooting are in the menu of the match
status: done
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: client/index.html, client/style.css, tools/check/scenarios.mjs
merged: 2026-12-30 17:50
---

## What the player will see

On a phone, the menu of the campus no longer speaks of shooting. In the match, « Tir automatique » and « Aide à la visée » are together under « Réglages du tir ».

## Done when

- The menu of the campus shows neither of the two settings. The one of the match shows both, under their heading.
- With a mouse, the heading does not show.
- What players had chosen is kept. The AUTO button and the box always say the same.
- The scenario `surprise` plays it. It failed before.

## Where it stands

It was a part of B12 in `docs/AUDIT.md`: both settings do nothing outside the match. In portrait, the button that leaves the match is too low for its two lines, as before.

## Proof

- The scenario `surprise`, which failed before.
- Accepted by the QA: readability 5, controls on a phone 4, graphics 4, stability 5. Played on emulated phones at four sizes and with a mouse, not on a real one.

![The menus before and after](img/fps-settings.webp)
