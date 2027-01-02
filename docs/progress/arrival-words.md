---
title: The first seconds say nothing of the match, and the first minute is checked again
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2027-01-02 07:51
files: client/main.js, client/controls.js, client/guide.js, client/people.js, tools/check/scenarios.mjs, test/crowd.test.mjs, test/check-progress.test.mjs
---

## What the player will see

On arrival, no « Mode spectateur libre · menu pour choisir une équipe » for an instant: that is a sentence of the match. And while « Va voir l’élève au ballon » is written, the button offers a word with that student, and with nobody who passes by.

## Done when

- Nothing of the match is written on the campus, and a check says so.
- As long as it is written to go to the one who came for them, the button proposes nobody else. Once there, everything is as before.
- `npm run check` plays the whole first minute, and two scenarios can no longer have the same name.

## Where it stands

Found on 1 January 2027 by reading again what was left from the tours of the campus.

- Two scenarios were called `arrival`. In JavaScript the second one replaces the first without a word: since the morning of 1 January, nobody had checked the first minute (in, up the steps, a word with somebody, a message, the menus). The second one is now `first-picture`.
- The first minute passes on the twelve new steps of the south entrance.

## Proof

- `npm run check -- --gpu --only scenarios:arrival` failed with the sentence of the match, written at each picture until the arrival, and passes.
- `two scenarios have the same name` fails on the file as it was.
- `whoever is sent to somebody is offered a word with nobody else`, in `test/crowd.test.mjs`.
- Together with the six other branches of the same night, on `main` as it was then: 527 tests of the browser side, and `npm run check -- --gpu`: 73 steps, all well, at most 302 draws, 279,000 triangles, 114.4 MB of buffers, 10.3 MB to download.
- Not checked: a real phone.
