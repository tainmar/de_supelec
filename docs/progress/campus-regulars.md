---
title: People of the campus that a visitor of any year recognises
status: in-progress
priority: P2
domain: story
gpu: no
assignee: JustinPar
files: crates/server/data/characters.json, crates/server/data/lines.json, crates/server/tests/campus.rs, crates/server/tests/day.rs, test/labels.test.mjs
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

- **Gone** from `characters.json` and `lines.json`: the president and the treasurer of the BDE, the president of the BDL, the lady of Gif. Eight regulars stay. 80 sentences of 837 left, 757 stay: the 15 stories of the four, the 3 conversations of the pair, and 8 stories of students (1 of any place, 2 of the BDE, 2 of the corridor of the clubs, 2 between two students anywhere, 1 between two at the bar), and the last sentence of one story of the knight, which named his lady.
- **Fewer lines in two places.** The BDE has one story of its own left, the corridor of the clubs two; six other places already had two. Nothing in the code or the tests asks for more than one, and the lines of the hour and of any place are still told there. New ones wait for the choice.
- **Tests.** `each_regular_has_one_place_a_role_and_their_own_conversations` counts eight. The story told from its first page to each player is that of another regular. The test of the pair became `the_champion_by_the_poly_stands_on_his_own_and_speaks_when_asked`. `the_lists_of_2010_are_eight_votes_apart_whoever_tells_it` became `nobody_tells_the_campaign_of_one_year`: no line names the two lists or counts their votes.
- **The hour of the clubs.** `every_hour_has_its_places` in `crates/server/tests/day.rs` asked for 24 people on average in the places of the clubs, and counted the three regulars who stood there all day: 26.3 before, 22.4 now. It asks for 21, which is the same crowd of those who come. To put back to 24 when new regulars stand there.
- **Left as it is**: `partner` and `pairs` in `crates/server/src/people.rs`, unused now, as another pull request is open on that file and a proposal may need a pair again; the gown and the bouquet in `client/objects/accessories.js`, which nobody wears now; `maps/campus.paths.json`, which still keeps walkers away from the four empty spots (compute it again once the new regulars have a place).
- **Not done**: the proposals are not chosen, so nothing new is written in the game. Not played in a browser: four people fewer, no new picture.
