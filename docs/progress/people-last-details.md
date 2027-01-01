---
title: People, what is left of the small details
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: tainmar
files: client/people.js, client/render/players.js, client/render/looks.js, crates/server/src/people.rs
after: people-leftovers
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

Found by the QA of `people-looks` and of the tasks after it:

- 24 people placed by hand in the corridor of the clubs make 302,000 triangles, over the limit of 300,000. Seven people together is the most that was seen there: to be looked at before the campus gets more people.
- At 3 Mbit/s or less, a crowd already in sight on arrival comes as copies of one body in other colours, until one looks away. Take the stand-ins among several bodies.
- The campus has five teachers, and there are ten bodies for them: five are never seen.
- From the 25th person in sight on, the lightest body is used at any distance, and its eyes are hollow from eight metres.
- When `moves.glb` or `gestures.glb` fails to load once, nobody appears: it is not asked for again.
- Indoors, bodies are too bright until the file of the light is there.
- In the lecture theatres « Passer un examen » takes the place of « Parler » beside somebody seated: one can hardly speak to them.
- On a very slow network (1.6 Mbit/s) the first body comes 29 s after the start (31 December 2026, one run; 37 s on `dev` before `campus-routines`).
- Four of the twelve regulars have a passer-by with the same body and the same top: Dan l'éclair and passer-by 13 are within ten metres of each other for a minute or two on most days, in the Hall bleu. « Yo ! La laine » and passer-by 45 meet one day in two.
- « Réponds-lui » can answer a passer-by who is nearer than the guide.
- Clothes: the very light jeans of `prof1` are a little flat; the blue blouse of `eleve5` takes the colour of her jacket; dark shirts of `prof8` have small white seams on the shoulders; the hair of `eleve19` is a little ginger from behind, with black lines.
- On the way out of the Ferrié theatre, two walkers can stay merged for some seconds.

The QA of `friends-walk-together` adds:

- People turn sharply 222 times a day, against 199 before that task. That they walked through somebody who stands still is `people-go-round`.

The QA of `talk-choices` and of `first-minute-crowd` adds:

- The second line of a student goes to whoever speaks to them next, within ten seconds.
- « Parler » pressed too early, just after another button, is refused on purpose, but nothing says so.
- Whoever goes elsewhere once the door is open is still told to run for a while.
- Two students in sight can have the same name.
- At 568x320, two subjects of the exam are under the bar.
