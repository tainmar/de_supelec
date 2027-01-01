---
title: The « Trophée Ricard » says what to do, when, and what a handover brings
status: ready
priority: P1
domain: gameplay
gpu: no
assignee: none
files: client/games/relais/, crates/relay/, crates/relay-server/, test/relais.test.mjs, test/relais-room.test.mjs, tools/check/scenarios.mjs
---

A collaborator asked, after playing: « c'est pas ouf », one does not understand what « clique quand le cercle est au milieu » means, nor what makes a handover good. Then: the mini-game may use more of the phone while it is the only thing that runs, and the spectators should be more natural, and not always the same faces.

## What the player will see

- **A track instead of a circle.** At the bottom of the screen, between the thumbs, the sips come from the right towards a ring. A sip is due when it is in the ring: one taps anywhere. Three beats are seen ahead, and the count before the first one is in the ring.
- **Each tap answers where it fell.** The sip stays where the finger came down, before the ring (« Un peu tôt ») or past it (« Trop tard »), gold when it is perfect. A small sip says what it costs: « +1 gorgée », and the end of the glass moves a beat away.
- **One gesture to hand over, seen coming.** The tap that ends a glass is an amber block with a chevron, with « GLISSE ↓ » over it (« FLÈCHE ↓ » with a keyboard), on the track several beats before it is due. A swipe slams the glass on the table, and the neighbour starts: the same gesture for the six glasses, where there were four arrows that only showed for the last beat. Any swipe will do.
- **What a handover brings, and why it was missed.** On the beat: « Relais ! Élan ×3 : ça accélère », the number jumps beside the glasses, the track glows, the sips come closer together and the room gets louder. Missed: « Relais raté », with the reason (« Glisse le doigt pour claquer le verre », « Verre claqué trop tôt », « trop tard ») and the cost (« élan perdu »). The end of a race says it again to whoever missed several the same way.
- **A race one sees is close.** Both teams are one over the other at the top, glass under glass, each with its élan.
- **The lesson**, twelve seconds: « Tape quand une gorgée arrive dans le rond », with a finger that does it; « Verre fini : glisse le doigt vers le bas pour le claquer »; then the neighbour drinks, faster.
- **A room of people.** Thirteen watch (eight in low quality) in small groups: three friends and one who walks in late, one who films, two who chat, one leaning on the bar with a glass, the supporters of the other team at the end of the table. Each claps their own way and in their own time, looks at whoever drinks, cheers a handover on the beat, groans or laughs at a missed one; the faster the team, the louder they are. The ten students are all there before a face comes twice, and twins never stand side by side.
- **A richer table**: the six drinkers in full detail, rounder glasses with a foot and streaks, a wet ring where a full glass stood and drops around a slammed one, a shadow under each, tally marks, a stack of cups, a cloth and a marker on the paper.

## Done when

- What is owed next is on the screen before it is due: the slam of each glass at least a beat and a half ahead, with what it asks. Checked at every sip by the scenario `relais`, on nine sizes of screen, with the track whole, between the thumbs and clear of the rest.
- A missed handover says why and what it costs; one on the beat says what it brings. Checked by the scenario `room` on a real race, and by `test/relais.test.mjs`.
- The rules are the same in Rust and in the page: one swipe, whatever the glass (`Tap::Slam`); `ways` is gone from the rules sent to the page.
- The lesson teaches the tap, the swipe and the élan in under twelve seconds.
- While one plays, the campus rests: no inhabitant is simulated or kept as a body (3 to 4 were kept before), and they come back when one leaves. Pixel ratio, quality level and full-screen passes are left as they were: the cost for each pixel is what a phone feels, and none was there to measure.
- What the race asks, in medium quality: 96 draw calls and 166,000 triangles, for 76 and 98,000 before (320 and 300,000 allowed); 7 passes and 48 shader programs, as before; low quality 82 and 149,000. Download of `/?game=relais` up to the first sip: 9.0 MB in 204 files, for 10.8 MB in 212 before (the inhabitants are no longer fetched); over a whole race 9.8 MB in 212 files.
- Spectators: 13 in medium and 8 in low for a row of 8 before; no two with the same height, direction, delay or clap; nobody in the table or in somebody else; no face a third time, none twice before the ten are there, twins at least 70 inches apart. Nothing by chance: `test/relais-room.test.mjs`.

## Where it stands

1 January 2027: written and played, not merged. To be looked at by a person and judged by the QA.

**Rules and numbers that changed.** The handover is one gesture, a swipe in any direction, instead of one of four directions by glass. Nothing else: paces 70 to 40 ticks, windows of 50, 100 and 200 ms, sips, the two beats between two glasses, the three levels and the length of a race (41 s at best) are as they were, and the tests of `crates/relay` that measure them are untouched. What is new is only shown: `ahead` in `client/games/relais/rules.js` lists what the team owes, from the same numbers.

**Chosen, among three ideas.** A larger circle with the next ones queued around it; the glass itself as a gauge to stop at a line; a track. The track won: it is what every rhythm game has taught, it separates when (the ring) from what (a disc or a block), and it leaves the faces free.

**Played.** On an emulated phone at 844x390 with touches, the lesson and whole races: all on the beat, with a sip too early, a tap where a swipe was due, and a slam too late; pictures looked at around each. Sizes 568x320 to 1024x768 by the scenario. Two phones against each other (`duel`), and two pages over a slow network (`test/relais.test.mjs`).

**Not checked.** A real phone: the feel of the swipe under a thumb, whether ±50 ms is fair with the delay of a real screen, the sound, and the fluidity with 68,000 triangles more. The keyboard was played by the tests of the rules only, not by hand.

**Least sure.** Whether one looks at the track so much that the drinkers are forgotten; and the faces: there are ten students for nineteen people, so nine faces still come twice, far apart and with other clothes. More faces need more bodies, which is another task.
