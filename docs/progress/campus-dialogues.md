---
title: Groups that talk, and people who do not repeat themselves
status: done
priority: P1
domain: story
gpu: no
assignee: JustinPar
files: crates/server/data/lines.json, crates/server/src/people.rs, crates/server/src/day.rs, crates/server/src/campus.rs, crates/server/tests/campus.rs, crates/server/tests/day.rs, client/people.js, client/touch.js, client/main.js, test/labels.test.mjs
merged: 2026-12-31 22:48
---

## What the player will see

Conversations between students that one can follow while walking by, answers that depend on the place and the hour, and people who remember that one has already spoken to them.

## Done when

- At least 300 lines in all, 105 at first, and 6 or more for each place: 19 of the 28 places had a single one.
- 20 conversations of 3 to 6 lines between two people, which stop when one interrupts them and start again after.
- Somebody one has already spoken to remembers it for the visit. No line comes back before five others.
- Twelve people have a name, a character and three states of their story. The names are those that a collaborator had already accepted; this task invents none, and no line speaks of a real person.
- The humour of the campus, read again by the `narration` agent. What a former student has to confirm is a task of its own: `dialogue-facts`.
- On a phone, a bubble never covers the buttons and stays long enough to be read.

Choices in the bubbles, and answers that depend on what one has already done, are now a task of their own: `talk-choices`.

## Where it stands

- 793 lines instead of 409. Each place has six lines at least, the « coopé » and the « poly » too, eighteen are told at one hour of the day only, and there are 33 conversations of four to six lines, each for one of 24 places.
- People speak rather of the place they are in or of the hour. A line heard in the room does not come back for a quarter of an hour, or at least before five others.
- They greet somebody who comes back, then tell them something new. The twelve regulars tell each visitor their story in its order.
- Two students who are interrupted go on once left alone, where they had stopped.
- A visitor hears one conversation at a time, from the nearest group: two at once could not be followed.
- Whoever joins somebody finds them there: the one who waits sees them come, and both stay for a conversation. Over twelve days, beside the largest group, one hears people talk 58 % of the time on the forecourt (53 before), 45 in the « coopé » (39), 27 in the fosse (23), 24 in the corridor of the clubs (21), 11 in the Hall bleu (9) and 6 in the main hall (4). The halls stay quiet, as people are nearly always alone there: see `friends-walk-together`.
- On a phone, one bubble in the cafeteria was under the run button. Each now goes to the nearest place that no button, no other bubble and no banner takes (`Labels.place` in `client/people.js`), and what was said first is read above the answer.
- With other words, the days of the tests were other days, and there were only two people at the south entrance in some of them, or the electronics lab stayed empty. The last ones there now wait for others to come: never fewer than six in sight at the south entrance on 56 days. `crates/server/tests/day.rs` lives sixteen days instead of eight.

- In Rennes, which came meanwhile, students remember and talk in the same way, with the lines written for that campus only: nothing they say is about a place of Gif.

## Proof

- `crates/server/tests/campus.rs`, `day.rs` and `gates.rs`: the lines of each place, what somebody remembers, an interruption, sixteen days without an empty place, and nothing of Gif in Rennes. `test/labels.test.mjs`: bubbles beside the buttons, the banners and each other.
- The quality control, which did not write it, played it on a phone screen and approved it, with reservations on the places where people stand alone: they are the task `friends-walk-together`.

## Not done

- Seventeen facts that the lines mention are plausible, and confirmed by nobody yet: see `dialogue-facts`.
