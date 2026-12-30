---
title: The new dialogues, before they go online
status: done
priority: P1
domain: story
gpu: no
assignee: JustinPar
files: crates/server/data/lines.json, crates/server/src/people.rs, client/people.js, client/hud.js, client/main.js, shared/lists.js, client/lists.js, client/render/lists.js, test/lines.test.mjs, test/labels.test.mjs
merged: 2026-12-30 17:45
---

## What the player will see

The same stories, without a spelling mistake, and with a key that one can read.

## Done when

- Two names in the dialogues and the one of the director of the residences made the QA think of real people. Asked: they are nobody, a former student says so. They stay.
- The spelling is right: « Ça n’existe pas », « défibrillateur », « racler », a word missing in the line on the cocktail, final full stops, and ’ everywhere instead of '.
- On a computer, the bubble of somebody seated no longer covers « [E] Continuer » or « [E] Parler »: it hid 36 to 87 % of it in 11 conversations out of 25, at 1440x900.
- In the Janet lecture theatre, teachers speak as teachers.
- Read again by a former student: some lines are rude, that is for a person to decide.

## Where it stands

Found by the QA of #62, after it was merged.

- Twenty-two mistakes corrected, and `test/lines.test.mjs` watches over apostrophes, « ... », and the last full stop of every line.
- On a computer, a bubble goes above « [E] Parler » when it would cover it: in 15 conversations with people seated, at 1440x900, one was hidden before and none now.
- A teacher in the Janet lecture theatre speaks as a teacher; the students keep the lines of the place.
- « Choré » and no longer « chorée », which is an illness, everywhere in the game. A « ? » never starts a line of a bubble alone.

## Proof

- `test/lines.test.mjs`, `test/labels.test.mjs`, `a_teacher_speaks_as_one_even_in_janet`.
- Accepted by the QA: readability 5, fun 4, stability 5. It read the 292 lines and found no other mistake; of 34 bubbles seen in conversations at 1440x900, none covers the key (7 of 33 before).
- Left for a person: « À la copé, hier soir ? », a word the QA does not know, and the lines that are rude.
