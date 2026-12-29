# Audit: the game on a phone

29 December 2026, commit `187bc53`. **This file is a snapshot and does not change**: what is fixed is tracked elsewhere, by the numbers below (B1, G1, V1, P1).

The goal it measures against: pleasant, beautiful and fluid on a phone, 60 fps, never under 30 on a mid-range Android.

## How it was done

- **Played** in Chrome with an emulated phone (844x390 and 915x412, real touch events): lobby, campus, menus, chat, football until a goal, a match alone in warm-up, rotation, network cut, lost graphics context.
- **Counted** from outside the game, on every WebGL call: draw calls, triangles, texture and buffer memory.
- **Read**: the client, the shared rules, the servers, the tests.

Each line says where it comes from: **[played]**, **[counted]**, **[read]** in the code, or **[deduced]**, which needs a measurement.

**Not checked: a real phone.** None was available. No frame rate here is a proof of anything on a phone; the counts of draw calls, triangles and bytes are. Sound, vibration, heat and iOS Safari were not tested either.

## The ten things that matter most

1. Locking the phone or changing network throws the player out and loses their place (B1).
2. About 1,000 draw calls per view, twice what Arm and Epic advise as a maximum (P1).
3. About 350 to 400 MB of textures in low quality, enough for a phone to kill the page (P2).
4. More than 10 seconds between the tap and the campus on an emulated mid-range phone, with no progress shown (P3).
5. The campus looks empty: one or two people in sight at the entrance (G1).
6. The first minute has no goal, and shows no gesture (G2).
7. Only one of the three quests suits a phone (G3).
8. Only two quality levels, and a phone always starts on the poorer one (V1).
9. Nothing tests the page: no browser in CI, and 2,412 lines in `main.js` (H1, H2).
10. The weapon models belong to Valve, and the repository has no licence (L1, L2).

## Bugs

| # | What happens | Evidence |
|---|---|---|
| **B1** | **A cut connection sends the player back to the lobby.** Nothing reconnects, even when the server is back. After "Entrer" one is at the entrance again: cut at (-615, -2600), back at (140, -2300). In football the match is lost too; in a match, the score and the money. `client/main.js:496-520` | [played], [read] |
| **B2** | One dropped phone resets a 1v1 match to 0-0, with the progress of the quest. `crates/server/src/room.rs:377-390, 612-671` | [read] |
| **B3** | Silent network loss: the server stopped for 6 seconds and nothing on screen said so. One walks on among frozen people. `client/main.js:1319-1322` | [played] |
| **B4** | A chat message is lost: a tap outside the field closes the chat without sending, and the text is erased at the next opening. There is no send button. `client/main.js:993, 1217-1241` | [played], [read] |
| **B5** | Football in portrait shows a narrow slice of the pitch, and the "Tournez votre téléphone" screen does not appear. `client/style.css:311`, `client/main.js:2267-2275` | [played] |
| **B6** | The large plan is cut: the north of the school (library, amphi Janet, north entrance) is off the panel, while a third of the panel is empty. `client/radar.js:128-156` | [played] |
| **B7** | A lost WebGL context gives a black screen without a word. When the browser gives it back the picture returns, but with a burst of WebGL errors: what is drawn only once is never redrawn. `client/render/occlusion.js:43-46`, `client/render/world.js:838` | [played], [read] |
| **B8** | Coming back within 15 to 30 s of a cut, one's own body is still there and holds a place. `crates/server/src/connection.rs:73-81` | [read] |
| **B9** | The Android back button leaves the game instead of closing a menu. | [read] |
| **B10** | Memory leaks: visitors who left are hidden and never freed, bodies are not disposed at each campus/match change. `client/main.js:556-575, 1977-1983`, `client/people.js:73-75` | [read] |
| **B11** | Quest progress is only in the browser's storage. An iPhone that adds the game to its home screen, as the page advises, probably starts from zero. `client/quests.js:27-42` | [read], [deduced] |
| **B12** | Small: the campus menu shows aiming settings ("Tir automatique", "Aide à la visée"); "Profondeur" overflows its button in football; next to the south doors the place is called "Extérieur"; "tu" and "vous" are mixed; latency and fps are always on screen. | [played] |

## Gameplay

| # | What is missing | Evidence |
|---|---|---|
| **G1** | **An empty campus.** 46 people exist and 19 never leave their seat. A phone draws 9 at most; at the entrance, one or two were in sight. 105 lines in all, and 19 of the 28 places that have lines have only one: the same person repeats the same sentence. No choice, no time of day. `crates/server/src/people.rs:251`, `crates/server/data/lines.json`, `client/main.js:198` | [counted], [read] |
| **G2** | **No first minute.** One message for five seconds, "Promène-toi, parle aux gens". No gesture shown, no goal, nobody comes to you. The controls are folded in the lobby. `client/main.js:1350` | [played] |
| **G3** | **Three quests, one for phones.** Winning a match takes 16 rounds against another human (there are no bots); the exams are 8 times 10 engineering questions; only football suits a phone, and nothing shows the way to the gym. The reward is a banner. `shared/quests.js:24-28` | [played], [read] |
| **G4** | **Football lacks spectacle.** Good base: readable buttons, bots, short halves. Missing: "start now" (30 s of warm-up alone), celebration, replay, camera on the action, result screen, rematch, levels of opponent. Players are small and the many lines of the gym hide them and the ball. `client/football/index.js:78-80`, `crates/football/src/lib.rs:37` | [played], [read] |
| **G5** | **The match is dead alone**: endless warm-up in an empty school. Shooting and touch help are good; it lacks bots and a short format. `crates/server/src/room.rs:612-627` | [played] |
| **G6** | **Few sensations.** No vibration, no ambience on the campus. The stick has 8 directions and two speeds, which shows in third person. `shared/touch-assist.js:19-41` | [read] |
| **G7** | Decor without a use: tennis, basketball, darts, guitars, climbing wall, bar. Two visitors can only write to each other. | [read] |

## Graphics

The base is good: baked light, real places, coherent materials. The low quality seen on phones is already pleasant.

| # | What is wrong | Evidence |
|---|---|---|
| **V1** | **Two levels only.** Phones start on low (no reflections, no contact shadows, no bloom), whatever the phone. "Haute" turns everything on at once, 1.6 to 8 times the triangles, and stays chosen. `client/main.js:68, 155-168` | [counted], [read] |
| **V2** | Low quality looks flat: walls and floors without contact shadows, objects that seem to float. Baking what high quality computes would give it back almost for free. | [played], [deduced] |
| **V3** | The sky is reduced from 4096x1024 to 512x128 on phones, by a limit meant for photos. `client/render/materials.js:149-150` | [read] |
| **V4** | The sun and the photos arrive late: flat colours first, then a visible jump. `client/render/world.js:838-845` | [read] |
| **V5** | The camera presses against walls and door frames: a third of the screen black at the south entrance. | [played] |
| **V6** | Characters have 7 to 10 thousand triangles at any distance, so a phone can only show a few. | [read] |
| **V7** | Interface: white text on light decor is hard to read, icons without labels, a dark panel style that does not belong to the campus. | [played] |

## Performance

Low quality, phone, on the campus, occlusion on:

| Place | Draw calls | Triangles |
|---|---|---|
| North entrance | **1,098** | 796 k |
| Cafeteria | **1,069** | 781 k |
| Residences | 997 | 655 k |
| Forecourt | 922 | 327 k |
| South hall | 713 | 230 k |
| Library | 681 | **912 k** |
| Restaurant | 672 | 419 k |
| BDE | 630 | 766 k |
| Gym (walking) | 372 | 490 k |
| East corridor | 301 | 172 k |
| Amphi Janet | 83 | 160 k |
| Football match | 135 | 178 k |

Textures: 347 to 395 MB. Vertex data: 67 MB on arrival, 142 MB after a tour of the 14 places. In high quality: up to 2.05 million triangles, 45 framebuffer switches per frame instead of 7, 432 MB of textures, 238 MB of vertex data.

For comparison: Arm and Epic advise fewer than 500 draw calls on low-end phones, for native apps; an Android demo holds 30 fps with 210 k triangles [1][2][3].

| # | Problem | Evidence |
|---|---|---|
| **P1** | **Draw calls.** At the forecourt, 702 of 911 draw fewer than 100 triangles, with 381 materials and 723 geometries. The 299 window panes each have their own mesh and material, although nothing breaks on the campus. With the processor slowed six times, the forecourt falls to 36 fps, and lowering the resolution cannot help. `client/render/world.js:605-629, 218-271` | [counted] |
| **P2** | **Memory.** 90 drawn textures weigh about 206 MB and 11 bodies about 95 MB: the 512 px limit of phones only reaches photos. No compressed format. Vertices take 64 bytes, half would do. Never freed while walking. `client/main.js:57`, `client/render/textures.js:1260-1277`, `client/render/world.js:380-386` | [counted], [read] |
| **P3** | **Entry.** Processor slowed four times, 20 Mbit/s: 10.7 s after the tap, 3.8 s of them frozen in one block. 10.7 MB and 215 requests. The map is only fetched after the tap; the percentage never shows, because the server compresses the file. Gunshots are loaded for a walk. `client/main.js:194, 233-248, 460-476` | [counted], [read] |
| **P4** | **Post-processing in low quality.** Everything goes through a 4x antialiased half-float target, whose depth is resolved and read by nobody. On phone GPUs this is the expensive way [1]. First experiment to run on a real phone. `client/main.js:137-151` | [read], [deduced] |
| **P5** | **Hidden walls are fully shaded**: `discard` in every opaque surface, no front-to-back order, no culling between rooms. `client/render/surface.js:160` | [read], [deduced] |
| **P6** | Trees: 259 of about 2,770 triangles, no level of detail. Furniture: 1.55 million triangles in its simplest version. | [counted] |
| **P7** | Stutter: shaders and textures reach the GPU when first seen. Nothing is prepared behind the loading screen, except weapons. `client/main.js:275-292` | [read] |
| **P8** | Processor wasted every frame: 2,821 fixed objects recompute their matrices, hidden people keep animating, the HUD writes to the page, the large plan is redrawn. | [counted], [read] |
| **P9** | Adaptation only lowers the resolution, never raises it, ignores 45-60 fps and stops for good. No 60 fps cap on 120 Hz screens. `client/main.js:2290-2312` | [read] |
| **P10** | Network: 27 KB/s down for a visitor alone, about 100 MB an hour. During football the campus stream goes on. | [counted] |

## Harness and structure

| # | What is missing | Evidence |
|---|---|---|
| **H1** | No browser in CI. Untested: `main.js`, fingers, reconnection, portrait, chat, entering football. `npm run playtest` plays one round on a computer, and Playwright is not among the dependencies. | [read] |
| **H2** | `client/main.js` holds everything (2,412 lines). A new mini-game touches about ten shared places: two agents adding two games conflict in all of them. The good model exists, `client/football/index.js:15-17`. | [read] |
| **H3** | No test mode: no seed, no controlled clock, no teleport, no state in JSON. | [read] |
| **H4** | Without a graphics card, the campus draws 2 images per second at 844x390 on 4 cores. Scenarios in CI must advance step by step, not in real time. | [counted] |
| **H5** | Fragile tests: fixed port 3177, rooms without a seed. | [read] |
| **H6** | GitHub Actions are pinned to tags, not to commits. The rest is sound: hosted machines, `pull_request`, read-only token, no secret. | [read] |

All tests passed: 76 in Rust, 77 on the browser side, in under 20 s each once compiled.

## Assets and licences

| # | Asset | State |
|---|---|---|
| **L1** | `models/weapons.bin.gz` (weapons, hands, animations) | **Belongs to Valve, no right to redistribute.** Free replacements (Quaternius, CC0) are already in `client/assets/models/guns/`. |
| **L2** | The repository itself | No licence file: by default nobody may reuse the code. |
| **L3** | `client/assets/listes/` (27 logos) | Belong to the student lists, no written permission recorded. |
| **L4** | `maps/de_supelec.bsp`, still in the Git history | 2007 map by the Enjoy list, provided by the owner of the repository; permission not recorded, and it may contain Valve textures (not checked). |
| **L5** | Supélec logo | Belongs to CentraleSupélec, used as decoration. |
| **L6** | Everything else | Clear: MIT, CC0, CC-BY 3.0, credited in the README. |

Images hold no metadata (no place, no author).

## To keep

- Light baked in the map, one sun shadow drawn once, one single pass over the world in low quality.
- The server decides; prediction checked against the server by a test. Football written once, in Rust, and run in the page.
- Touch: floating stick, aiming from a button, short taps never lost, safe areas, wake lock, iOS audio.
- People on precomputed ways, almost free for the server.
- One link and you are in. No build step, few dependencies.
- True places and the humour of the school.

## Sources

1. Arm GPU best practices, 3.4: https://documentation-service.arm.com/static/67a62b17091bfc3e0a947695
2. Epic, mobile optimisation: https://dev.epicgames.com/documentation/unreal-engine/optimization-and-development-best-practices-for-mobile-projects-in-unreal-engine
3. Android, geometry: https://developer.android.com/games/optimize/geometry
4. Frame budget and heat (11 ms at 60 fps, 22 ms at 30): https://unity.com/blog/games/optimize-your-mobile-game-performance-tips-on-profiling-memory-and-code-architecture-from
5. Texture formats for the web: https://www.donmccurdy.com/2024/02/11/web-texture-formats/
6. iOS kills heavy pages without warning: https://bugs.webkit.org/show_bug.cgi?id=300782
7. WebGPU in three.js, still experimental: https://threejs.org/manual/pages/webgpurenderer and https://github.com/mrdoob/three.js/issues/30560
8. Browser tests of three.js itself (seed, frozen time, tolerance, software rendering): https://github.com/mrdoob/three.js/tree/dev/test/e2e
9. References must come from the machine that compares them: https://playwright.dev/docs/test-snapshots
10. Bots that explore from saved positions: https://arxiv.org/abs/2209.00570
11. Crowds in three.js are limited by the processor: https://discourse.threejs.org/t/optimization-of-large-amounts-100-1000-of-skinned-meshes-cpu-bottlenecks/58196
12. Vibration is missing on iOS Safari: https://caniuse.com/vibration
13. Teaching by playing: https://gamedeveloper.com/design/gdc-2012-10-tutorial-tips-from-i-plants-vs-zombies-i-creator-george-fan
14. Separate builder and evaluator agents: https://www.anthropic.com/engineering/harness-design-long-running-apps
15. GitHub Actions on a public repository: https://docs.github.com/en/actions/reference/security/secure-use
16. Attacks on coding agents through public issues: https://labs.cloudsecurityalliance.org/research/csa-research-note-ai-coding-agent-ci-prompt-injection-202608/
