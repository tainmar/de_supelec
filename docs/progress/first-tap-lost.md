---
title: On a slow network, the first tap on "Entrer sur le campus" does nothing
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2027-01-01 08:05
files: client/early.js, client/index.html, client/main.js, tools/check/scenarios.mjs
---

## What the player will see

They open the link on the train, type their name, tap "Entrer sur le campus", and they enter, even if the game was not quite there yet.

## Done when

- With a network of 1 Mbit/s and 300 ms, a tap on the button as soon as it shows is not lost: the button says that it has been heard, and the player enters once the game is there.
- A name typed before the game is there is kept.
- A scenario plays both, and fails on today's version.

## Where it stands

Found by the QA on 1 January 2027, with a slow network: the page shows its button before its script is ready. A tap at that moment did nothing for 40 s, and the name already typed was replaced.

**What changes.** A small file of its own (`client/early.js`) hears the button until the game has come: it says « Un instant, le campus arrive… », and `client/main.js` lets the player in as soon as it is there, under the name they typed. When the network goes before the game has come, the page says so and the button loads it again, with the name; it stayed silent for good.

The QA refused a first version on 1 January 2027: a tap that came early on an invitation to a match led to the campus instead of the match, and the button loaded the page again while the network was still down, which shows the error page of the browser. Now the page that opens on the old computer stays there, the button asks the server before it loads the page again, and a browser that cannot draw the game says so instead of promising for ever.

The scenario `early` plays them all: the tap, the name, the network that goes and is still away, the invitation, the browser that cannot draw.

## Proof

- The QA played it on 1 January 2027, on an emulated phone and a computer, at 1 Mbit/s and 300 ms: refused once (stability 3), then accepted (readability 4, touch controls 4, stability 4). On the slow network one tap leads to the campus after 42 s, under the name typed, with one connection; invitations, `?cs`, a network that comes back in the middle and a server that does not answer all hold.
- The scenario `early` passes, and fails when the page that opens on the old computer no longer stays there.
- The whole check: 64 steps of 64. Budgets: 204 files at most, 10.0 MB.
- Not tried on a real phone. On an iPhone, the sound of somebody who tapped early may wait for their next tap.
