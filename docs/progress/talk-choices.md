---
title: Choices in the bubbles, and people who know what one has done
status: in-progress
priority: P2
domain: story
gpu: no
assignee: JustinPar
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

Written on top of `first-minute-crowd`. The lines of the people stay where they are: the questions have a file of their own.
