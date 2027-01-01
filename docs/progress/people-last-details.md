---
title: People, what is left of the small details
status: done
priority: P3
domain: graphics
gpu: no
assignee: tainmar
files: client/people.js, client/render/players.js, client/render/looks.js, crates/server/src/people.rs
after: people-leftovers
merged: 2027-01-01 14:20
---

## What the player will see

People who arrive, pass and answer without anything that looks wrong.

## Done when

- At 3 Mbit/s or less, the crowd in sight on arrival is made of several bodies, not one in many colours.
- When `moves.glb` or `gestures.glb` fails to load once, it is asked for again, and people appear.
- Two students in sight never have the same name.
- One can speak to somebody seated in the lecture theatres.
- Each other line of the list below is repaired, or has its reason to stay.

## Where it stands

1 January 2027, on the list left by the QA of earlier tasks.

Repaired:

- **Copies of one body.** At 3 Mbit/s the game was already right: one person in the body of another, among fourteen. At 1.6 Mbit/s, seven to nine people were copies of the player, for more than thirty seconds. While their own body is on the way, no more than two people in sight now take the same one; the others come a little later.
- **Files lost on the way.** `moves.glb`, `gestures.glb` and the places of the clothes are asked for again: after one second, two, four, then every fifteen.
- **A body that does not come** is asked for again ten seconds later, and leaves its turn to the others. It was asked for again at once, and held them up.
- **Names.** Each student has a first name and their year (« Julie, 2A »), and no two of a campus share one. They are first names usual at that age, nobody's in particular: to be changed in `HER` and `HIS` of `people.rs` if former students prefer others.
- **The lecture theatres.** One looks at the board, so whoever sits beside is at one's side, where nobody was spoken to. Now they are, when the button would otherwise say « Passer un examen ».
- **The exam at 568x320.** The eight subjects are above the way out.

Already right when looked at:

- All ten bodies of teachers are seen: there are thirteen teachers.
- « Réponds-lui » speaks to the guide, and nobody stays merged at the door of Ferrié: done in `people-go-round`.

Left as it is, and why:

- 24 people placed by hand in the corridor of the clubs make 302,000 triangles. Seven is the most that goes there: to be measured again before the campus gets more people.
- The lightest body from the 25th person in sight on: a phone draws 24, and up to six more for a moment.
- Bodies too bright indoors until the file of the light is there: some seconds, on arrival. Hiding people until then would be worse.
- The first body about 8 s after the campus at 1.6 Mbit/s: that is the weight of one body and its clothes.
- Four regulars have a passer-by with the same body and the same top: they are within ten metres of each other for a minute or two a day, and a name tells them apart.
- The second line of a student goes to whoever speaks next: conversations are public, and a test says so.
- « Parler » pressed too early is refused, so that two quick taps do not answer: on purpose.
- Small seams and tints of `prof1`, `eleve5`, `prof8` and `eleve19`: in the pictures of the clothes, to be painted again with the tool that compresses them.
- Sharp turns, and being told to run once the door is open: they belong to the walk and to the guide, not to the bodies.

## Proof

- ![At 1.6 Mbit/s, twenty seconds after the arrival: before, seven copies of the player; after, six bodies](img/people-last-details.webp)
- ![Mélanie answers from her seat, while one looks at the board of Ferrié](img/people-last-details-amphi.webp)
- `no_two_students_of_a_campus_have_the_same_name`, at Gif and at Rennes.
- `test/clothes.test.mjs`: a crowd whose own bodies are on the way, and the three files lost once. `test/crowd.test.mjs`: the neighbour at one's side. They fail without the change.
- The scenario `exam`: the neighbour, then the exam again, and the subjects at 568x320.
