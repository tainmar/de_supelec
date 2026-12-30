---
title: Football: a match as good to look at as the rest of the campus
status: done
merged: 2026-12-30 22:30
priority: P1
domain: graphics
gpu: no
assignee: Robirobz
files: client/football/, client/index.html, client/style.css, client/render/world.js, client/main.js, tools/check/scenarios.mjs
---

## What the player will see

Two real teams in numbered strips on a varnished floor that shows the lamps and the players, with only the lines of football standing out. Shots, slides and goals that leave something in the picture. A score and buttons that go with it.

## Done when

- Each player has a strip: shirt with a number, shorts, socks, shoes, and the goalkeepers another one. The two teams differ by more than the shirt.
- The lines of the four other sports fade during a match, and come back for those who only watch or walk there.
- Each limb casts its shadow, and the floor reflects the players, without drawing them twice.
- A shot, a super shot, a post, a slide, a ball in the net and a goal can each be told from a still picture.
- Each button one plays with has a drawing and its word. All of them, the menu included, are 44 points at least.
- A match stays within the budgets of a phone.

## Where it stands

- Nothing is downloaded: strips, ball, floor and effects are painted by shaders (`client/football/kit.js`, `floor.js`, `effects.js`). The green of the floor, its material and the lines of the gym on the campus are those of before.
- The camera of a match is behind the west wall, where nobody can be: the table of what is seen from where had no answer there, and the whole campus was drawn. The world is now asked what is seen from the middle of the pitch.
- Left to somebody else: the grain of the reflections in high quality and the replay of the goals (`football-show`).

To be confirmed on a real phone: smoothness, heat, sound. Known leftovers: seen from very close, a few pixels of the old clothes on two bodies; a player against the near wall is cut by the plane of the camera, as before; shaders are compiled again at each match.

## Proof

- `npm run check`: 36 steps, all green. Again after the varied people of dev came in: 34 of 38 at once; `stoppage` and `meanwhile` passed when run again, `newcomer` and `overdue` also fail now and then on dev without this change. During a match: 71 draws and 141,000 triangles, against 98 and 483,000 before. The scenario `football` now measures it against the budgets.
- Two players, keyboard and thumbs, 40 ms of delay: goals, super shots, the same score on both screens.
- QA: refused once (clothes of the campus under the strips, reflections like slabs, dashes drawn twice, menu of 42 points), then accepted: 4 everywhere, 5 for the counts of the graphics card.

![Before and after](img/football-graphics.webp)
