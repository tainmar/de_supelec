---
title: Football: play at once, and again
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: crates/football/, crates/football-server/, client/football/
---

## What the player will see

« Commencer tout de suite » when alone, three levels of opponent, a screen with the result, and a rematch in one tap.

## Done when

- Alone, kick-off comes within 5 seconds of the choice; the 30 seconds of warm-up stay for those who wait for others.
- Three levels one can feel: a beginner beats the first at their second match, and the third wins most of the time.
- The end shows the score, the scorers and the best action, then offers a rematch or the way back.
- `npm run football` was run, the file committed, and the tests cover the levels.

## Where it stands

Not started. First half of the new football (G4 in `docs/AUDIT.md`); the other is `football-show`.
