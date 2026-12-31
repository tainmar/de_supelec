---
title: The invitation to football hides what the guide says
status: done
priority: P2
domain: interface
gpu: no
assignee: JustinPar
merged: 2026-12-31 13:55
files: client/main.js, client/people.js, test/labels.test.mjs, tools/check/scenarios.mjs
---

**The goal it serves:** someone who opens the link for the first time understands within ten seconds.

## What the player will see

A newcomer reads the first sentence of the guide. The invitation to a match comes after it, or beside it, never over it.

## Done when

- On 844x390 and 915x412, the banner of an invitation never lies over the bubble of the guide, nor over the hint about the thumbs.
- Whoever has already met the guide sees the invitation as today.
- A scenario of the check with a newcomer and an invitation finds the two apart. It failed before.

## Where it stands

Seen on 31 December 2026 on the picture of a visit to the website: a match was waiting for players, and its banner covered the bubble of the guide during the first seconds.

Bubbles already went below the banner of a lost connection. They now do the same with an invitation, for everybody and not only for a newcomer: one reads both. One observer measures the two banners again whenever they appear, change size, or are moved by the chat or by a rotation of the phone.

The place given to the invitation by `map-away-from-thumb`, between the buttons and the map, had already removed the worst of it on a phone: what is left there shows with the eyes a little lowered, and at all times on a computer.

The scenario `invitation` has a match started by somebody else while the guide speaks, on three sizes of phones. It fails without the change on two of them.

## Proof

- Approved by the QA on 31 December 2026: a newcomer with their guide and a real invitation, on phones, tablets and a computer, with the chat open, a cut of the network, a refusal and an acceptance. The bubble always goes below the banner; on the real clock they overlap for one picture at most.
- `invitation`, `newcomer`, `screens` and `thumb` pass. `invitation` fails with the page before the change.
- What is left: with three bubbles, a cut, an invitation and the chat open at once on 844x390, the lowest bubble leaves the screen by 22 points.
