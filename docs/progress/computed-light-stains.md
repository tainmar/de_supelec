---
title: No soot on the pale walls, no burnt stairwell, no bright dots
status: in-progress
priority: P2
domain: graphics
gpu: yes
assignee: JustinPar
files: tools/scene/, client/render/fine-layout.js, maps/campus.light
---

## What the player will see

Pale walls that stay clean, a stairwell to the weight room where the steps can be told apart, and a gym beam without bright dots.

## Done when

- At `1400 1400 237`, no dark smear on the pale walls that no object explains.
- The stairwell to the weight room shows its steps and its walls: no large area at full white.
- No isolated bright dot on the beams of the gym.
- No shadow of a door under the signs of the four lecture theatres (two dark upright lines, clearest at Blondel: `950 -1210 237`): the false casings that cast it are gone since.
- The same ten views as before, compared side by side, have lost nothing.

## Where it stands

Seen by the QA of the new version. All three come from the light computed by Blender: samples taken inside or behind the geometry, and an opening too bright for the exposure. To be fixed where the light is computed, not by hand in its pictures. One computation takes 20 minutes on the machine with the graphics card: gather the changes to the map that wait for one.
