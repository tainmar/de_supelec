---
title: The BDE campaign: the scenario
status: done
priority: P2
domain: story
gpu: no
assignee: jeremk
merged: 2026-12-30 20:34
files: docs/campaign.md
---

## What the player will see

A story in missions during the week of the campaign: a list to join, a rival one, alliances, promises to keep or not, and a vote at the end that depends on what one did.

## Done when

- A page of 3 pages at most: the week day by day, 8 to 10 missions, the choices and what they change, the mini-games each one uses, the characters.
- Every place exists on the map, and every use of a place is one a former student confirms.
- The lists of the story are invented. The real ones, on the walls, stay out of it.
- Each mission lasts 3 to 6 minutes and can be left and taken up again on a phone.
- The first mission is described well enough to be built, and has a task of its own.

## Where it stands

The aim is to give visitors a reason to return to the same people at Gif during the week.
Players will hear a promise they made on Monday quoted back to them on Thursday and see it affect the vote.

[T’avais dit jeudi](../campaign.md) is the proposed script for the person in charge to choose. The first playable mission has its own task, [bde-campaign-first-mission](bde-campaign-first-mission.md), and waits for [mini-game-interface](mini-game-interface.md).

The former student's recollections cover conversations at the cafeteria, TDs and performances in Janet. Use those settings only. The Thursday clash and Friday count are fictional. The proposed lists have no connection to the films in the corridor.

## Proof

- The script fits three A4 pages at 11 pt with 20 mm margins. The eight visits total 32 minutes on paper. All three places exist in `shared/places.js`.
- A table read over 512 combinations of list, promise, shift, notes, credit, pact, entrance, bow and job gave 116 wins out of 256 for each list, including the 4–3 and 3–4 examples.
- Independent review of the design gave 4/5 for fun, readability, touch design and consistency of the rules. Graphics and performance are unchanged. Clarified when the rival helps on Wednesday and how to retry a wrong answer. Actual play time, touch comfort and recovery on another device wait for implementation.
