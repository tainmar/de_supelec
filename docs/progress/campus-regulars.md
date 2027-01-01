---
title: People of the campus that a visitor of any year recognises
status: done
priority: P2
domain: story
gpu: no
assignee: JustinPar
files: crates/server/data/characters.json, crates/server/data/lines.json, crates/server/src/day.rs, crates/server/tests/campus.rs, crates/server/tests/day.rs, test/labels.test.mjs, test/poly.test.mjs, maps/campus.paths.json
merged: 2027-01-01 21:59
---

## What the player will see

Nobody on the campus tells the jokes of one group of friends any more. The people with a name are types that a student of 1985, of 2010 or of today has met, and so has somebody who never came to Gif: one laughs without having been there that year.

## Done when

- Four of the twelve regulars are gone, with their lines and every line that named them: their jokes were those of one group of friends, which a visitor cannot understand.
- No line retells the campaign of one year: the names of its two lists, the votes between them, the running joke on that number. The board of the lists in the corridor stays: it is the history of the school on a wall.
- The knight by the poly stands on his own, with the lines he had.
- A collaborator has chosen, among ten to twelve proposals, the new regulars and the lines of the places that lost theirs. Nothing of it is in the game before that.
- The chosen ones are in the game, each at a place that exists, with a body that exists, and played in a browser.

## Where it stands

**Online since 1 January 2027. A collaborator still has to read**, and it can be corrected afterwards: the four exchanges of the barmaid and the new lines of the knight (both in the game), and what is proposed and not in the game (replacement lines for the BDE and the corridor of the clubs, a scene of three at the bar, fifteen lines full of jargon rewritten).

Decided by a collaborator on 1 January 2027:

- **The names of the eight regulars who stay are kept as they are.**
- **Seven new regulars**, among twelve proposed, with the lines he read. They stand all day, like the others.

| Who | Where | Body |
|---|---|---|
| Le rouleur | the coopé, east end of the bar, customers' side | `eleve3` |
| Celui de la dernière | the coopé, west end of the bar, customers' side, a pint in his hand | `etudiant2` |
| La barmaid | the coopé, behind the bar, turned to the customers | `eleve6` |
| L’ancien | the coopé, in the room, some steps from the bar | `eleve10` |
| Le pote d’une autre école | before the poly, where the knight stood, beside the manager | `eleve11` |
| La dame de la cafèt’ | the cafeteria, behind the counter of the coffee | `cuisine` |
| Celle qui court | the forecourt, by the hedge on the right of the steps, where nobody passes | `etudiante`, in shorts and trainers |

- **The barmaid** says nothing about tidying up: she asks whether one's account is topped up, in two exchanges of her four.
- **The knight stays, hidden**: in the corner of the reserve behind the bar of the coopé, beside the racks and the crates of bottles. His role reads « Chevalier de la réserve ». His lines are those of somebody in armour who guards the reserve; the brand of beer and « celui qui a le plus commandé » are gone. One walks there round the west end of the bar and through the opening under the shelf of glasses. He stands behind two high piles of crates of bottles, in the corner: nothing of him is in the picture of whoever stands in front of the bar or comes in by the door, whichever way they look. The kegs themselves are in full view of the room: he is not among them. He is called John, nothing more.

What was done before that:

- **Gone** from `characters.json` and `lines.json`: the president and the treasurer of the BDE, the president of the BDL, the lady of Gif, with 80 sentences of 837: their 15 stories, the 3 conversations of the pair, and 8 stories of students that told the campaign of one year.
- **Fewer lines in two places.** The BDE has one story of its own left, the corridor of the clubs two. Nothing asks for more than one. New ones are proposed, not chosen.
- **The hour of the clubs.** Three of the four stood all day in the places of the clubs, and none of the new ones does: `every_hour_has_its_places` found 22.4 people there on average where it asks for 24. Its limit has not moved. At that hour the corridor of the clubs weighs 12 instead of 9 and the BDE 7 instead of 5 in `crates/server/src/day.rs`: 24.7.
- **The evening at the poly.** The regulars stand there all day, and the first students to leave their clubs for the coopé and the poly are sent until six are there: the regulars were counted among the six, and the students came once the evening was over. Regulars no longer count in what the campus sends to a place, nor in `every_hour_has_its_places`. Six days: 3.3 students at the coopé in the evening, regulars left out, as before them.
- **The ways** of `maps/campus.paths.json` are computed again: nobody stops against the new regulars, and the four empty spots are free.
- **Tests.** `each_regular_has_one_place_a_role_and_their_own_conversations` counts fifteen. `one_orders_across_the_counter_from_those_who_serve`: a customer stands on the floor in front of the counter, the counter is between them, who serves looks at them and answers; the two at the bar are on the customers' side. `the_knight_of_the_reserve_stands_on_his_own_and_speaks_when_asked`. In `test/poly.test.mjs`, a visitor walks to the knight and back, and no customer in front of the bar has a line to his chest. `nobody_tells_the_campaign_of_one_year`: no line names the two lists or counts their votes.
- **First review of the QA** (1 January 2027), refused for two faults, both repaired: the door of the coopé swung through « le rouleur », who now stands out of its reach (a test holds it for everybody who stands all day), and « celle qui court » wore a strappy top. Three sentences that stumbled are reworded. Left: from the west end of the bar, a sliver of the knight can be guessed behind the crates.
- **Second review of the QA** (1 January 2027), refused for two faults, both repaired: the knight was seen from the customers' side, because the picture is taken from behind the visitor (the test now looks from there), and the button « Parler » named him through the outside wall. Nobody is spoken to through a wall any more, on any campus (`hears` in `client/people.js`); over a counter, one still is. « Celle qui court » stood in the stream of those who leave the school: she has moved.
- **Left as it is**: `partner` and `pairs` in `crates/server/src/people.rs`, unused, which the scene of three at the bar could use; the gown and the bouquet in `client/objects/accessories.js`, which nobody wears.
- **Seen in a browser**, at 844x390: the seven new ones and the knight at their place, and the first answer of each, whole on the screen. Not checked: a real phone, and the sound.

## Proof

- Online at both addresses: the seven new regulars and the knight are there, the four who left are not.
- The third review of the QA approved it, after the two refusals told above.
- On `main`, with what was merged beside it: 478 tests in JavaScript, and the tests in Rust of the CI.
