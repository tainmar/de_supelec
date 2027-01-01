---
title: The people of each place, their hours and their lines, as data
status: done
priority: P2
domain: harness
gpu: no
assignee: JustinPar
merged: 2027-01-01 23:13
files: places/, crates/server/src/town.rs, crates/server/src/people.rs, crates/server/src/guide.rs, crates/server/src/questions.rs, crates/server/src/ways.rs, crates/server/src/campus.rs, crates/server/tests/, crates/sim/build.rs, crates/sim/src/site.rs, tools/map/paths.mjs, test/reuse.json
---

Second step towards an engine that can run in any place, after [`place-files`](place-files.md).

## What the player will see

Nothing: the same people do the same things at the same hours. The friends change a taste, an hour or a line in `places/`, without a word of Rust, and another place can have its own people: nurses and visitors, or a family and its grandmother.

## Done when

- The code that moves the people names no place, no hour and no person of the school.
- Who they are, their day, where they like to be, where they gather, what they say and who shows a newcomer around come from `places/<place>/people.json` and the files it names.
- A place without that file has nobody, and works.
- A mistake in those files stops the server at once and says which word is wrong.
- Whole days and guided tours are the same as before, to the bit.
- A place made by hand, with nothing of the school, lives its day in a test.

## Where it stands

**The files.** `people.json` holds the numbers and the tables, `lines.json` what they say, `characters.json` those who are always at the same place, `questions.json` what the students ask. `places/school-lines.json` has the lines that any school can use, which Gif and Rennes share. `places/README.md` describes every key.

**The code.** `town.rs` reads and checks them once, and replaces `day.rs`. `people.rs` still moves everybody, and asks the town instead of knowing. The ways are in `ways.rs`, with what computed them halfway before. Cargo puts the files in the program (`crates/sim/build.rs`), so a server needs nothing next to it.

**Found with the house of the test**: when nobody had anywhere else to go, they went to the first place of the list, even one that nobody likes at that hour. It never happens at Gif, which is large. They now stay where they like to be.

**First review: refused**, though nothing had changed for the players. The files were only read when the first visitor came: with a mistake in one of them the server started, said that all was well, and nobody could enter any campus. And some mistakes went through: an empty story, which broke the day once it was drawn, a place of a character, and every name in the files of lines. Now `main.rs` reads them before anything else, also when the image of the website is built, and each of these is refused. Two things are not: more `seated` or more cooks than there are chairs, and a job that likes no place.

**Second review: approved.** Two days of Gif, with four different draws, are the same second by second, to the byte. It found messages that named the wrong file, and questions with an empty word, which are now refused as the empty lines are. Two differences, which nobody can see: at Rennes, a student no longer draws a chance to ask a question that nobody wrote there; and the server no longer moves the 44 people of Rennes, far from anything, while somebody visits Metz.

Left for the next steps: the three jobs (student, teacher, cook), their bodies and first names in `people.rs`; exams and quests; the places that `tools/map/paths.mjs` knows by name.

## Proof

- **The same days**: nine whole days of the campus and of Rennes, second by second, with the position, the posture and the words of everybody, then nine guided tours. 15,112 lines, the same bytes before and after.
- `crates/server/tests/town.rs`: a house of three rooms where four cousins have lunch then a nap, with a grandmother in the kitchen; and 41 mistakes, each told in plain words.
- The counter of `test/reuse.test.mjs`: 375 names and coordinates of the school left in the engine before, 210 after. None is left in the files that move the people.
