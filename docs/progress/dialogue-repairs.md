---
title: The new dialogues, before they go online
status: ready
priority: P1
domain: story
gpu: no
assignee: none
files: crates/server/data/lines.json, crates/server/src/people.rs, client/main.js, client/style.css
---

## What the player will see

The same stories, without a spelling mistake, without somebody one could recognise, and with a key that one can read.

## Done when

- No name in the dialogues, nor the one of the director of the residences, makes one think of a real person (`docs/ART.md`). Two lines and one title do today.
- The spelling is right: « Ça n’existe pas », « défibrillateur », « racler », a word missing in the line on the cocktail, final full stops, and ’ everywhere instead of '.
- On a computer, the bubble of somebody seated no longer covers « [E] Continuer » or « [E] Parler »: it hid 36 to 87 % of it in 11 conversations out of 25, at 1440x900.
- In the Janet lecture theatre, teachers speak as teachers.
- Read again by the `narration` agent, then by a former student: some lines are rude, that is for a person to decide.

## Where it stands

Found by the QA of #62, after it was merged. Its author may prefer to do it: ask before taking it.
