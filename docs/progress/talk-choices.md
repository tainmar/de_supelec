---
title: Choices in the bubbles, and people who know what one has done
status: ready
priority: P2
domain: story
gpu: no
assignee: none
after: campus-dialogues
files: crates/server/data/lines.json, crates/server/src/people.rs, client/people.js, client/hud.js, client/touch.js
---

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

Not started. The lines, the conversations and the memory of the people are done in `campus-dialogues`; the quests of `phone-quests` can use the same bubbles.
