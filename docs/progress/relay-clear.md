---
title: The « Trophée Ricard » says what to do, when, and what a handover brings
status: done
priority: P1
domain: gameplay
gpu: no
assignee: JustinPar
merged: 2027-01-02 07:52
files: client/games/relais/, crates/relay/, crates/relay-server/, test/relais.test.mjs, test/relais-room.test.mjs, tools/check/scenarios.mjs
---

A collaborator asked, after playing: « c'est pas ouf », one does not understand what « clique quand le cercle est au milieu » means, nor what makes a handover good. Then: the mini-game may use more of the phone while it is the only thing that runs, and the spectators should be more natural. After playing the first answer: the track of sips is kept, but no swipe for the handover, no glass going up and down at each sip, nobody filmed from the back, no metronome, and more speed and pressure.

## What the player will see

- **A track.** At the bottom of the screen, between the thumbs, the sips come from the right towards a ring. A sip is due when it is in the ring: one taps anywhere. The count before the first one is in the ring.
- **Each tap answers where it fell.** The sip stays where the finger came down, before the ring (« Un peu tôt ») or past it (« Trop tard »), gold when it is perfect. A small sip says what it costs: « +1 gorgée ».
- **The end of a glass is a long gulp.** It is a bar on the track, « APPUIE ET TIENS » over it (« GARDE ESPACE » with a keyboard): the finger comes down when its head is in the ring, stays (« TIENS… »), and leaves when its end, a block with a chevron, is in the ring (« LÂCHE ! »). The glass is slammed on the table and the neighbour starts.
- **What a handover brings, and why it was missed.** On the beat: « Relais ! Élan ×3 : ça accélère ». Missed: « Relais raté », with the reason (« Lâché trop tôt : le verre n’était pas vide », « Lâché trop tard », « Longue gorgée partie à côté du rond ») and the cost (« élan perdu »). Let go too early, what was left stays in the glass on the table.
- **« Glotte bloquée ! »** From élan ×5 a full glass is one single bar of nine beats: the whole glass in one gulp. Said in one line the first time it happens.
- **Faster.** A sip every 46 ticks at first, every 26 at élan ×6 (1.3 to 2.3 taps a second); three beats of count, one beat between two glasses.
- **The glass stays at the lips**, from the first gulp to the slam: lifted once, tipped a little more at each gulp, down once. Its rim is on the lips of that face, never in it, and what is left in it stays level.
- **Arms that make sense.** One bends over the table to take the glass, the other hand flat beside it, then stands up to drink with the elbow under the hand. Each finger closes until its own skin touches the glass.
- **Filmed from the end of the table**: both teams face to face and turned towards the camera, the table and its glasses between them. When both teams are at their last glass, the picture is cut in two: who drinks for us on the left, who drinks for them on the right, and both glasses over the seam, until the end. Before that, the glasses of both teams are counted in the bottom left corner, where no face comes.
- **A real brass band instead of a click.** A recording plays at the pace of the team, each beat on a gulp (`band.js`; `Sounds.next` says when the next one is due, and the tempo); the throats and the glasses are heard over it. Won, it ends on its last bars and people clapping; lost, it runs out of breath.
- **The lesson**, twelve seconds: « Tape quand une gorgée arrive dans le rond », with a finger that does it; « La barre : appuie, garde le doigt, lâche quand le bout est dans le rond »; then the neighbour drinks, faster.
- **A room of people.** Thirteen watch (eight in low quality) in small groups, each their own way; the ten students are all there before a face comes twice, and twins never stand side by side.

## Done when

- What is owed next is on the screen before it is due: the long gulp of each glass at least a beat and a half ahead, with what it asks. Checked at every sip by the scenario `relais`, on nine sizes of screen, with the track whole, between the thumbs and clear of the rest.
- A missed handover says why and what it costs; one on the beat says what it brings: scenario `room` and `test/relais.test.mjs`.
- The rules are the same in Rust and in the page (`Tap::Down`, `Tap::Up`): two pages over a slow network say of each tap what the server says.
- Nothing stays pressed: a finger that leaves the screen, a pointer taken by the system, a window that loses the keys, a page in the background all let go; a finger that never leaves is late, for the page and for the server alike.
- From the first gulp to the slam the rim of the glass stays at the lips, and each glass is lifted once and put down once, for the computers too: measured by the scenario `relais`.
- No face of the six who drink or of those who watch is under the glasses of both teams, on every size of phone lying: scenario `room`.
- A race lasts 40 to 60 s.

## Where it stands

2 January 2027, third round. The collaborator who asked played the second one: the gameplay and the sound are right and do not change any more; the glasses were half in the faces and the arms made no sense. The bodies, the glasses and the last glass are redone.

**How a hand holds** (`hold.js`, `people.js`, `face.js`). Everything is read on the skin of each body, once: where the lips are, how far the palm has to be for the skin to touch, how much each finger can close. Three things to know: bodies are scaled evenly (stretched one way, a hand changes with where it points); a turn whose length is not quite 1 makes what it turns larger, twice as much at each bone, and the hand grew by 5 %: `Body.setTurn` puts it back to 1; the scenario `drink` measures hands, lips, face, table and feet on the fifteen bodies.

**From one pose to the next.** A review found that arms jumped by 16 to 24 units in one tick at every win, that the empty glass went through the face on its way to the top of the head, and that the left hand jumped on the table. `Body.raise` takes a hand through the air in front of them, `ontoHead` takes the glass around the face, and the scenario `gestures` follows both hands of the six at every tick: no jolt over 5 units (41 before), 6 for who drinks two glasses in a row at the fastest pace. The same scenario checks that the last glass is empty on the head when the finger left a little early: one win out of three or so showed it full.

**No word over another.** What is written over the lane is placed by `place` (`screen.js`), what matters most first: it moves to the right, is said shorter, or waits.

**The picture in two** (`halves` in `client/stage.js`, `Stage.show`). Each half draws only who is in it, and nobody before the face it films: in a real race the elbow of who drinks across the table filled our half. The two are resolved once, together: 270,000 triangles and 7 passes in low and medium quality, as `drink` checks.

**Left for later.** The pressure (the other team felt, the élan lost that hurts); the numbers of a good player and of a beginner at each level.

**Rules and numbers that changed.** Paces 46, 42, 38, 34, 30, 26 ticks (70 to 40 before); windows of 3, 6 and 9 ticks (3, 6, 12): the perfect one is as wide as it was, the outer ones never touch at the fastest pace; the end of a glass is a finger kept down one beat and let go within 8 ticks of the beat; from élan ×5 a full glass is one gulp of 9 beats; count of 3 beats, 1 beat between glasses (2 before). A perfect race takes 40 s.

**Not checked.** A real phone: the long press under a thumb on an iPhone (no menu, no magnifier), the feel of the faster pace, the sound. The keyboard was played by the tests of the rules only, not by hand.

## Proof

- The scenarios `relais`, `drink`, `gestures` and `room`, and the tests of the rules in Rust and in JavaScript.
- The `qa` agent refused two versions; what it found was repaired, and it did not see the last one.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
