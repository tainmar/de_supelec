# How the campus is drawn

The campus walk is made to look good on a phone: what costs a lot is computed ahead, on a computer, and the phone only reads the result. A match keeps the plain look and light of its map.

`/?vitrine=0` shows the campus the way a match is drawn, to compare. Low quality has the light and the edges, in plain colours, but neither the materials nor the reflections.

## What makes the difference

In order of effect:

1. **Light computed ahead.** Blender follows real rays on exactly what the browser draws, late on a fine afternoon. Soft shadows in the corners, sun through the panes, red ground that colours the canopy above it. The forecourt and the south hall have one sample every 4 inches, the rest 16. That is too coarse for leaves: under the open sky, the shadows come from a depth picture taken once from the sun (`client/render/sun.js`).
2. **Light in the air.** The same computation gives the light in the rooms and outdoors, every 48 inches, and the side it comes from. Furniture, doors and people take it: someone under the canopy is dark on the side of the building and lit by the ground.
3. **Edges.** Copings, sills, window frames set back in the wall, skirting, cornices, casings, nosings on the steps, kerbs, round posts. Real buildings have no bare corner. They are found by rule in the compiled map, in two versions: from close by, and from afar in a few flat faces. The windows of the rooms one goes into have two faces: their own from indoors, and from outdoors the dark band of the front, which is only drawn for whoever is before it.
4. **Materials from photo scans**, at the right scale: cracked red concrete, precast concrete streaked by the rain, veined stone in long strips, painted plaster, mineral tiles.
5. **Reflections.** Smooth floors and panes reflect their room, from 152 small panoramas kept in one picture. There are fewer of them than rooms: they are taken where people walk, whatever the size of the room. Metal reflects how bright the room is and little of its colour, or steel would turn red.
6. **A low sun, and an eye that adapts**: the camera opens in the hall and closes outside.

And what pays for it:

- **What is behind walls is not drawn.** A table computed ahead says what can be seen from each place. It divides the draw calls by four.
- **Pictures stay compressed on the graphics card** of phones, where they take four to six times less memory.

## How it is made

| What | Where | To compute again |
| --- | --- | --- |
| For each campus, which places have the finest light, and where the light in the air is known | `client/render/area.js` | |
| The scene as the browser draws it, for Blender | `tools/scene/export.mjs`, `scene.py` | |
| Light on the walls and in the air | `tools/scene/bake.mjs`, `bake.py`, `keep.py`, `finish.py`, `joins.mjs`, `cover.mjs` → `client/assets/light/` | `npm run light` |
| Panoramas for the reflections, and where they are taken | `tools/scene/shines.mjs`, `probes.mjs` → `client/assets/light/shine.webp`, `client/render/fine-print.js` | `npm run light`; alone, and after `tools/map/paths.mjs`: `node tools/scene/probes.mjs` |
| Which wall lies where in the picture | `client/render/fine-layout.js` | |
| Drawing with it | `client/render/fine.js`, `surface.js`, `probes.js`, `evening.js` | |
| Edges, windows, weeds | `client/render/trim.js`; what is left of the walls around the windows: `fronts.js` | |
| What is seen from where | `tools/map/sight.mjs`, `client/render/sight.js`, `walls.js` → `client/assets/sight.bin.gz` | `npm run sight` |
| Materials, as `docs/ART.md` says they were | `client/render/materials.js`, `interior.js`, `tools/textures/build.mjs` | |
| Furniture moved by those who use it | `tools/map/settle.mjs`: by little, always the same way | `npm run map` |
| Compressed pictures | `tools/textures/pack.mjs`, `client/render/packed.js` → `.ktx2` | `npm run pictures` |
| The colour of each material until its photo has come | `tools/textures/means.mjs` → `client/render/packed-list.js` | `npm run pictures`; alone, and after a material of `client/render/campus.js`: `node tools/textures/means.mjs` |
| The trees at the edge of the woods | `tools/textures/treeline.mjs` → `client/assets/tex/treeline_color.webp` | the file itself |

## After a change

| You changed | Run |
| --- | --- |
| A wall, a floor or a door | `npm run map`, `npm run sight`, `npm run light` |
| A lamp, a tree, a trim, the colour of a material | `npm run light` |
| Furniture | `node tools/map/compile.mjs --light=kept`, a few seconds, then `npm run light` |
| A photo of `client/assets/tex/`, or clothes | `npm run pictures` |

They work on Gif. For Rennes, say so before them: `MAP=rennes npm run light`, `MAP=rennes npm run sight`. Their results are in `client/assets/light/rennes/` and `client/assets/sight-rennes.bin.gz`, and a phone only fetches those of the campus it is on. A trim or a material that both have is to be computed again for both.

`npm run light` needs [Blender](https://www.blender.org) 5 (`BLENDER=/path/to/blender` if it is not in the PATH). With a good graphics card it takes about fifteen minutes for the whole of Gif; without one, even a trial (`SAMPLES=64`) takes more than ten on 30 cores. If yours has none, leave it out and say in the pull request that the light is to be computed again: someone who has a card will do it.

**Only what has changed is computed again**, on the computer that computed it the last time: nothing to say, `tools/scene/keep.py` compares the scene with the one it kept, in `~/.cache/de_supelec/light/`. It computes the light within ten metres of each change, and three samples in a hundred everywhere else, to find the places where a change reaches further. Another sun, another version of Blender or a change in `tools/scene/scene.py` makes it compute everything; so does `node tools/scene/bake.mjs --whole`, if you doubt.

Compile the map without `--fast` before: Blender finds the faces that see the sky from the light of `npm run map`, and a light computed on a fast map is refused by the next one.

Something new outdoors can wait for no card: as a `func_wall`, after the others in the file, it leaves the faces of the world as they were, so the light computed for them still holds. Then `npm run map`, `npm run sight` and `node tools/map/paths.mjs` are enough. The entrance of Rennes was added so. What it gets is the light of the map, its shade falls by the sun, and the ground around is not darkened by it until the next `npm run light`.

Nothing breaks until then, but it shows. When walls have moved, the tests fail, and the game draws the campus like a match (`npm run light`) or draws what is hidden too, which is slow on phones (`npm run sight`). When only furniture or lamps have changed, nothing tells: its old shadow stays on the floor.

## Limits

`npm run check` measures eleven views and a tour of the campus, the way a phone draws them in medium quality, and fails above the limits of `tools/check/budgets.json`. Something new has to fit in what is left, or to make room for itself. Real fluidity is only known from real phones: `/?bench=medium`.

## What comes next

1. Measure on real phones: `/?bench=medium`, with and without `vitrine=0`.
2. The pictures drawn by the code (signs, posters, painted materials) are the heaviest ones left, now that the photos and the clothes are compressed on phones.
3. Ask former students what the plans do not say: joints of the fronts, pattern of the forecourt, colour of the frames, ceiling and lamps of the hall, render and socle of the halls of residence.

Not planned: another engine, WebGPU, light or reflections computed live on phones. The limit is not the engine but what it is given to draw.
