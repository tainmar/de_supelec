---
title: Two friends can speak to the same student
status: ready
priority: P2
domain: gameplay
gpu: no
assignee: none
files: crates/server/src/people.rs, crates/server/src/questions.rs, crates/server/src/scenes.rs, client/answers.js, client/network.js
after: dialogues
---

## What the player will see

Two friends walk up to the same student and each speaks to them. Each has their own conversation, whole, on their own screen. Today the second takes the student away from the first: the question disappears with its answers. And while the student tells one of them something, the button of the other does nothing.

It serves the first goal of the game: one walks around the campus with others.

## Done when

- What one of them is asked stays until they answer, whatever the other does.
- Both speak at once, and both hear all of it. Nobody presses a button that does nothing.
- Face to face with a character too: they wait for the one who is still thinking when the other has finished or left.
- Once nobody is left, the student goes on with their day.

## Where it stands

Found with two players on a lawn, while `on-the-grass` was being judged.

The server kept one moment until which somebody stays, whoever they speak with: the last word, or the first who left, decided for everybody. It now keeps one for each player (`with` in `crates/server/src/people.rs`). The body still turns towards whoever spoke last.

Played by two emulated phones beside the same student, on the graphics card: a question to one and a story to the other at once, both whole; the answer given afterwards has its reply. Left to the judgement of the `qa` agent.
