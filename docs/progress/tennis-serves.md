---
title: Serves on the tennis court, against the star of the campus
status: done
priority: P2
domain: gameplay
gpu: no
assignee: Straussette
files: client/games/tennis/, client/games/index.js, client/others.js, client/render/weapons.js, places/gif/place.js
merged: 2027-01-02 10:00
---

Asked by Straussette on 31 December 2026: a small game on the tennis court, serves only and not a whole game of tennis, with an effect, a gauge and a direction, and in front somebody in cut trousers, as on the clay of 2005, who gets many balls back.

**The part of the goal this serves:** things to do on the campus, in a place that had no use (G7 in `docs/AUDIT.md`).

## What the player will see

On the tennis court, a left-hander in a green sleeveless top waits. « Défier la star du tennis »: ten points to serve aces, one gesture for the gauge and the direction.

## Done when

- One serves with a direction, an effect among three and a gauge, all in one gesture, at 844x390 and 915x412, and with keys and mouse.
- The star gets back what is served in the middle or always at the same place; somebody who looks where they stand makes one to three aces out of ten.
- The game explains itself while one plays it, lasts about a minute and starts again with one touch.
- `npm run check` passes, with a scenario that plays a whole game, and the budgets hold.
- The QA gives at least 4 everywhere.

## Where it stands

The rules are in `client/games/tennis/rules.js`, without a picture: real speeds, gravity, drag and spin, in metres. Difficulty is `STAR` (their reach first) and `zone` of each effect. The star has no name: nobody of the school is meant.

Not done on purpose: no server, so no ranking and no quest; those who walk by see the star, not the serves of others.

31 December 2026, first judgement of the QA: refused, for a star that was drawn away from where the rules had them when one served at once, and for 352,000 triangles in the view where one serves. Both repaired and held by the scenario `tennis`: the star changes place while the camera looks elsewhere, and what the walls hide is asked from somebody standing under the camera, 120,000 triangles.

Second judgement: 4 out of 5 on the six grades. It still asked for a test of the pause pressed with a second finger, and for the whole check on the last commit: both done.

The review of the pull request found that « Lifté » never paid: 1.5 aces out of ten for somebody who looks at the star, against nearly 5 with « Slicé », and fewer than « À plat » even as a second ball. It now jumps further to the right (`aside`, 4.2 m/s for 2.8), and a test holds the three effects. Nine aces stay nearly out of reach, on purpose until Paul says otherwise.

Straussette, the same evening: the star must look much more like the champion of those years. Now: tanned, dark hair falling to the neck under the band and its knot, the arms of a left-hander, a top without sleeves, loose trousers cut under the knee; the habits before the first ball (shorts, nose, ears), the forehand that ends over the head, the fist, two bottles in line. Still no name and no brand.

Straussette, after a trial: too easy, one must aim while one serves; the face is not good enough, the nose first; the star must scratch before each ball, and have the real habits. Now the target starts in the middle for each ball and only moves while the gauge goes up; it can go over the lines, which is a fault; the star reaches a little further. An average hand makes 1 to 2 aces instead of 4. The face is shaped in the shader (nose, brow, cheekbones, jaw). The habits follow what the press describes: shorts, one shoulder, the other, an ear, the nose, the other ear, the nose; the camera goes behind the star for the first one, at the end of each point; the left knee goes up with the fist.

Straussette again: the face is still not good enough. It is now painted in `client/games/tennis/face.js`, 48 points to the centimetre where the body had about eight, over the shape given by the shader: dark eyes deep under the brow, eyebrows hair by hair, mouth, beard. The hair is made of 150 locks that fall to the shoulders, over the band behind and under it in front; the band is a folded cloth with its knot. The introduction shows the star closer. Drawn by hand, from no photo.

Straussette, a third time: the face is still not good enough. The head of a body of the campus cannot carry that one, so the star has its own: `client/games/tennis/head.js`, round shapes that melt into each other, cut into triangles, closer together on the face. The left eyebrow and one corner of the mouth go up; real locks of hair, a rolled band tied behind. A caricature, a little, and from memory: no photo was used. It is made a few milliseconds at a time while one walks near the court, and kept. `face.js` is gone.

The second QA (on 2f11220) refused: the target could be set during a toss that one cancels, fixed with a test; the fist meant for the far ear stood in front of the face, the cuffs and the collar of the old clothes showed, the slide to the right was short: all changed.

The third QA (on 5732ec2): 4 everywhere but 3 for fluidity. The head was made with two long steps, 230 ms on a slowed down phone; it is now cut into 350 short steps, 5.5 ms for the longest here and 15 allowed by a test. It weighed 74,636 triangles even from the other end of the court: there is a light one from afar, and where one serves the picture goes from 189,738 to 127,656 triangles; the scenario holds 150,000. The neckline and the nape are repaired.

Its second look (on f621e7f): approved, 4 everywhere. Then repaired: the buttons of the pause did nothing while the other thumb was still on SERVIR. Known and small: the nape of the star over the shirt when they bow, seen from behind; the hand that goes to the far ear stops at the cheek.

Straussette saw the new head and its trial page, and asked for the merge on 1 January 2027.

It was merged into `dev` (#159) after the last delivery of that branch, so it never reached the website. Brought to `main` on top of the split of `client/main.js`: the rim of the players, which comes with the weapons, is now asked for by `client/others.js`, and where the court is has gone to `places/gif/place.js`.

## Proof

- `npm run check`, whole, on 6ed3031: 54 steps, all is well. Then `dev` was merged once more, and the code, the views, the budgets and the scenarios `tennis`, `serves`, `games` and `newcomer` were run again.
- `tennis` plays a whole game with two thumbs, on six sizes of screen: 67 draws and 116,481 triangles where one serves. `serves` plays with the mouse and the keys: it failed before the repair of the locked pointer in `client/main.js`.
- After the change of « Lifté » and of the look of the star: the code and the scenarios `tennis`, `serves` and `games` again; 68 draws and 117,841 triangles.
- On 1 January 2027, with `dev` merged and the new head: `npm run check`, whole, 65 steps of 66, one file too many on arrival (207 for 206). The rim of the players, which only a match has, now comes with the weapons; views, budgets, `days`, `when-needed`, `match`, `watching`, `rounds` and `tennis` again: all well, 206 files, 189,738 triangles where one serves.
- Then the whole check on 304bc05: 66 steps of 66, 127,656 triangles where one serves.
- For `main`, on 6eaa5dc: `npm run check`, whole, 67 steps of 67; 69 draws and 134,467 triangles where one serves. The QA played it by touch and by mouse, saw the rim on both screens of a match into its second round, and approved it: 4 on the six grades. Known and small: with the network cut, « Reconnexion… » covers the star for a moment, though the game needs no server; passers-by walk along the edge of the court.
- On 2 January 2027, with what came to `main` in the night, the budgets went over, by 0.5 MB of geometry and one program. What one holds after walking by the court is now lighter, and looks the same: the head from afar shares the corners of its triangles and has the face in their colours, without its picture, and the strings of the rackets need no program of their own. The glasses of the Trophée Ricard share theirs as well. After the tour of the campus: 114.9 MB for 115, 54 programs for 54, where `main` alone has 114.5 and 54. There is no room left: the next thing one adds must make some.
- Not checked: a real phone, the sound, the feel of the gauge under a thumb.
