---
title: Choices in the bubbles, and people who know what one has done
status: done
priority: P2
domain: story
gpu: no
assignee: JustinPar
merged: 2027-01-01 04:45
after: campus-dialogues
files: crates/server/data/questions.json, crates/server/src/questions.rs, crates/server/src/people.rs, client/answers.js, client/people.js, client/main.js, client/quests.js
---

**The goal it serves:** a campus that is pleasant, with people to meet and not only lines to read.

## What the player will see

Somebody asks a question, and one answers with one of two or three words under the bubble. What one chose changes what they say next, and people speak of the football match one has just won or of the quest one has finished.

## Done when

- Six people at least ask a question with two or three answers. On a computer the keys 1 to 3 choose, on a phone a tap on the answer.
- The answers are at least 44 pixels high, cover neither the stick nor the buttons, and go away if one walks off.
- What was chosen is remembered for the visit: the same person does not ask it again.
- Four lines at least depend on what one has done: a match won, a quest finished, the old computer found.
- The server decides: it only accepts an answer to the question it has just asked, from somebody close enough.
- Tests for each of these, and a scenario played on a phone screen.

## Where it stands

Written on top of `first-minute-crowd`. The lines of the people stay where they are: the questions have a file of their own, `crates/server/data/questions.json`, 13 questions and 92 lines.

- A student asks about the place once in two conversations, about anything once in three. Never during the tour of a newcomer, never at Rennes: nothing about Rennes is made up.
- One has 14 seconds. Whoever walks off is let go, whoever says nothing hears a word about it, and somebody else who speaks to that student takes their place.
- On a phone the answers are where « Parler » was: they ignore the first 450 ms each time they show, so that a second tap on « Parler » chooses nothing.
- When somebody else speaks to the same student, the first one's answers go away: the server says so (`letgo`), since the next question may be the very same. The old computer, the pizza and the gate still come first: one can go to them without answering.
- A doctoral student does not ask what a pupil would (`pupils` in the file).
- The page tells what was achieved elsewhere (a match, a mini-game) when one comes back on the campus, until a student has spoken of it, then never again. It only earns a line: the server need not check it.

## Proof

- `crates/server/tests/questions.rs` (12 tests) and `test/answers.test.mjs` (8), and the scenario `questions` on an emulated phone: a question, its answers at four sizes of screen, one chosen with the stick held, one walked away from, one cut by somebody else, the old computer first, and a student who has heard of it.
- The QA refused it once: with two visitors in front of the same student, the first one's buttons stayed and did nothing, 7 times out of 26. After the repair, 0 out of 26, and with two emulated phones each could answer.

Not checked: a real iPhone, and the remarks on a football match, an exam or a Trophée Ricard really won.
