---
title: On arrival, the ground is grey for a few seconds, then red
status: ready
priority: P3
domain: graphics
gpu: no
assignee: none
files: client/render/materials.js, client/render/surface.js
---

## What the player will see

From the first picture of the campus, the concrete is red, the lawn green and the walls pale: the details come, the colours do not change.

## Done when

- Before its photo is there, each material has the average colour of that photo, with its tint. Kept in a list made by `tools/textures/`, no file more to download.
- Two pictures of the forecourt, on arrival and once all is loaded, differ by the details and not by the colours.
- A test fails when a photo changes and its colour in the list does not.

## Where it stands

Not started. Seen on 31 December 2026 on the site: three seconds after "Entrer sur le campus", the forecourt is grey; it is red at ten seconds.
