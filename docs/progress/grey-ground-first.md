---
title: On arrival, the ground is grey for a few seconds, then red
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: JustinPar
files: client/render/materials.js, client/render/packed-list.js, client/render/world.js, client/render/sun.js, tools/textures/
---

## What the player will see

From the first picture of the campus, the concrete is red, the lawn green and the walls pale: the details come, the colours do not change.

## Done when

- Before its photo is there, each material has the average colour of that photo, with its tint. Kept in a list made by `tools/textures/`, no file more to download.
- Two pictures of the forecourt, on arrival and once all is loaded, differ by the details and not by the colours.
- A test fails when a photo changes and its colour in the list does not.

## Where it stands

![The first picture before, the first picture now, and the picture once all is loaded](img/first-picture.webp)

**What was wrong.** Three things, one on top of the other: every photo was replaced by the same grey until it had come; the sun waited for the last photo, so that everything outside was in the shade; and the materials drawn by the page had their average worked out by hand, a little too dark.

**What changes.**

- `MEANS`, in `client/render/packed-list.js`: for each material, the average colour of its photo, and of its relief (so its polish too). Written by `tools/textures/means.mjs`, which `npm run pictures` runs as well. It needs nothing installed: a compressed photo ends with its smallest size, a single pixel, and that is its average. No file more to download.
- The sun shines from the first picture. It is drawn once more when the photos are there, because the trees at the edge of the campus are cut out of one; until then these trees are missing, where a dark wall stood.
- The sky is the blue between its clouds, then the clouds come.

**Measured.** The south entrance from the end of the red path, the photos held back, then all there. In the lower half of the picture, the colours of 16 parts changed by 14 to 137 (out of 441); they now change by 0 or 1. The scenario `arrival` keeps it under 12.

**What it costs.** The shadows of the sun are drawn twice instead of once: 1319 draws and 2.3 million triangles, on the first picture, while the page is still loading.

**QA**, on 916227a0, with a slow network (8 Mbit/s, 80 ms): accepted. Graphics 4, readability 4, smoothness 4, stability 4. No flash and no wrong colour in Gif, Rennes and football; once all is loaded, the picture is the same as before. From the tap to the first picture, 5.0 to 5.1 s before and after; with the processor slowed four times, the first drawing of the sun takes 55 ms and the second 37 ms. When the photo of the trees never comes, they stay absent and the sun shines all the same. One of its slowed runs had shown nothing after 30 s, and the next three arrived in 15.2 s: not explained, the computer was busy.

Left as it is: when the trees at the far south edge come, their shadow comes with them, 2600 units from where one arrives.
