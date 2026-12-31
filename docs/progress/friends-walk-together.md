---
title: Friends who walk together
status: done
priority: P2
domain: gameplay
gpu: no
assignee: JustinPar
files: crates/server/src/people.rs, crates/server/tests/campus.rs, crates/server/tests/day.rs
merged: 2027-01-01 00:02
---

## What the player will see

Two or three students who leave a place together, side by side, and stay together where they arrive. Today everybody walks alone, and those who stand in the main hall are nearly always alone there: one hears a conversation in it 6 % of the time, over twelve days.

## Done when

- When somebody who stands with others leaves, one of them often goes along, at the same pace, beside them where the way is wide and behind them at a door.
- They stop at the same spot, or sit at the same table, and talk there.
- In the main hall one hears people talk a fifth of the time at least, measured beside the largest group over a day.
- No place is emptier at its hour than now: `crates/server/tests/day.rs` stays as it is.

## Where it stands

When somebody leaves, each of the two nearest they stand or sit with goes along five times out of six, at Gif and in Rennes. One walks beside them, a second one behind; before a door or in a corridor they go one after the other. Whoever is in front slows down when a friend is left behind. They stop at the same spot, or on chairs from which one speaks to the other, stay as long as one another, and talk on the way: only what can be said anywhere, as the place changes meanwhile.

How often one hears people talk beside the largest group, over twelve days:

| | before | now |
|---|---|---|
| Grand hall | 6 % | 21 % |
| Hall bleu | 11 % | 22 % |
| Couloir des assos | 24 % | 45 % |
| La fosse | 27 % | 41 % |
| La coopé | 45 % | 65 % |
| Parvis | 58 % | 67 % |

- Twelve of the last ones wait at the south entrance instead of ten, as two or three may leave it together: over 64 days, never fewer than five in sight, against four before.
- A crowd that leaves a lecture theatre is slower at the first door: people walk at a crawl 0.2 % of the time instead of 0.1 %. They stand in one another 0.7 % of the time instead of 0.55, and 0.8 instead of 0.75 on the worst day.
- People walk through somebody who stands still more often than before: 127 s of a day of 22 minutes, all of them together, against 89. Each time is shorter: 1.4 s at most, against 2.9. It is in `people-leftovers`.

## Proof

- `crates/server/tests/day.rs`: `friends_walk_together_and_stay_together_where_they_arrive` and `friends_talk_while_they_walk`. All those that set off together stop together, and nobody is in a wall. Nothing that was in this file has changed.
- `interrupted_they_go_on_with_what_they_were_saying_once_left_alone` failed about once in a hundred runs before, and five times now: friends who talk as they pass by the table have their turn first. It waits for them. No failure in a thousand runs.
- `npm run check`: 56 steps of 57 pass, and the last one, that test, passes since.
- Independent review (31 December 2026): approved. Fun 4, readability 4, graphics 4, stability 4. It wrote down where everybody is eight times a second, for eight days before and eight after. In 24 pairs out of 24, the friend of whoever one speaks to stops, waits, and they set off again together. No jam at the end of a class, as many people on the forecourt.

Not checked: a group of three followed to its end, friends who sit down seen in pictures, a real phone.
