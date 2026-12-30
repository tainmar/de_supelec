---
title: The settings of shooting are in the menu of the match
status: in-progress
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: client/index.html, client/style.css, tools/check/scenarios.mjs
---

## What the player will see

On a phone, the menu of the campus no longer speaks of shooting. In the match, « Tir automatique » and « Aide à la visée » are together under « Réglages du tir ».

## Done when

- The menu of the campus shows neither of the two settings. The one of the match shows both, under their heading.
- With a mouse, the heading does not show.
- What players had chosen is kept. The AUTO button and the box always say the same.
- The scenario `surprise` plays it. It failed before.

## Where it stands

Written and played on an emulated phone. To be judged by the QA. It was a part of B12 in `docs/AUDIT.md`: both settings do nothing outside the match.

![The menus before and after](img/fps-settings.webp)
