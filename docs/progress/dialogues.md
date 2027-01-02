---
title: Talking is something one chooses, and some conversations are worth it
status: done
priority: P1
domain: story
gpu: no
assignee: JustinPar
merged: 2027-01-02 13:30
files: client/talk.js, client/people.js, client/quests.js, client/controls.js, client/touch.js, client/style.css, crates/server/src/scenes.rs, crates/server/src/people.rs, crates/server/src/town.rs, places/gif/scenes.json, places/gif/lines.json, places/gif/characters.json, places/README.md, tools/check/scenarios.mjs
after: campus-regulars
---

**Asked by a collaborator, a former student:** bubbles popped up above people while one was only walking by; what they said was a row of anecdotes without a link; a joke was sometimes cut in the middle.

## What the player will see

A campus where nobody writes on the screen before one goes to them. An ordinary student says one thing, whole, in one press. With a character the picture comes close, they wait, and what one answers changes what comes next, with them or with somebody else.

![The forecourt with nobody speaking, two friends who answer together, an answer to give face to face, and the stories begun in Missions](img/dialogues.webp)

## Done when

- Walking through the campus shows no line that one did not ask for. Only the guide of a newcomer speaks first.
- One press gives all that somebody has to say. Nothing cuts it but walking away or speaking to somebody else.
- One conversation at a time: to begin another one ends the first.
- Each of the fifteen characters has a conversation of their own, in which answers matter. One leaves at any time and finds the same question on coming back.
- Small stories go from one character to another. Those that one has begun are in **Missions** with what is left to do, and are kept from one visit to the next.
- To write a conversation, or a place with its own characters, no line of code is needed: a file of the place, its guide in `places/README.md`, and a server that says what is wrong in it.
- It works on the smallest phone in landscape, and one runs and jumps as before once it is over.

## Where it stands

Everything above is written. The texts were read and accepted by the collaborator who had asked for it.

- **Ordinary people** (`client/people.js`): the bubble grows line after line, as fast as one reads. **Suite** only hurries it. They are not offered again for 45 seconds, except the guide of a newcomer. Two friends answer in the same bubble, each with a dash. What used to begin by itself is gone, with the lines that only served there.
- **Face to face** (`client/talk.js`, `crates/server/src/scenes.rs`): the camera looks for a side from where neither a wall nor furniture hides the face. While one thinks, they wait; one sees oneself answer.
- **Six stories** in `places/gif/scenes.json`: the chips of John, the key with the red tape, thirty cents, in two lecture theatres at once, two teachers who wait for each other, the lighter.
- **Memory**: the browser keeps what one has done (`desupelec.memory`), and tells the server at each arrival. It changes words only. To find it on another device, it needs the accounts and the database: another task.
- Two pairs of characters had the same face: each has their own now.

Ideas that were left out: lips that move in close-up, a die that one sees roll.

A first version lost the legs of the player: the keys pressed during the 0.4 s in which the picture comes back were ignored for as long as they were held, and on a phone a thumb that had stayed on the stick was forgotten. The scenario `face` leaves with a thumb on the stick, then with the keyboard, and runs and jumps each time. Phones make no click while another finger is down: `clickAlways` in `client/touch.js` now makes it for every button that comes up over the walk, whichever finger leaves first. That click says where the finger is: without it, two taps at the old computer with a thumb on the stick started a match.

Whoever reads on with a thumb where **Parler** was does not start the same conversation again: that person is not offered for a second. And a mini-game that ends its download during a conversation closes it (scenario `talk-then-play`).

Left as it is: whoever leaves in the middle of a text that asks nothing does not hear the rest of it. Missions says what is left to do.

## Proof

- `crates/server/tests/scenes.rs`: every story can be finished whatever one answers, and every word is heard by somebody. `test/talk.test.mjs`, and the scenarios `face` and `talk-then-play` on an emulated phone.
- The `qa` agent played it three times, and accepted it the third (4 at least everywhere). The collaborator who had asked for it read all the texts and played it.
- Whole check with #268, #202 and #262: 304 tests in Rust, 565 in JavaScript, 79 steps. One failed, and was repaired before the merge: the menu opened at its bottom.
- Not checked: the sound, and several phones in the same conversation.
