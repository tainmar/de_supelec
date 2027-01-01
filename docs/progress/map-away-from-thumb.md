---
title: On a phone, the map is no longer under the thumb that walks
status: done
priority: P1
domain: interface
gpu: no
assignee: JustinPar
merged: 2026-12-31 11:42
files: client/style.css, client/touch.js, client/radar.js, client/people.js, client/main.js, tools/check/scenarios.mjs, test/labels.test.mjs
---

## What the player will see

One walks forward for as long as one likes without opening the map. Asked by a collaborator on 31 December 2026: one nearly always goes forward, the stick climbs with the thumb until it is over the map, and the next touch opens it.

## Done when

- On the campus, on a phone held sideways, the small map and the stick are no longer one above the other.
- A thumb that lands anywhere on the left side and pushes walks; the map only opens for a tap on it.
- Nothing covers anything else at the six sizes of screen of the check, with an invitation, a bubble and the mission panel open.
- A scenario walks forward with a thumb that climbs and lands again, twenty times, and never opens the map. It failed before.

## Where it stands

- On the campus, on a phone or a tablet, the map is in the top right corner. In a match it stays on the left: the deaths are written on the right.
- Everywhere, the map opens when a short tap ends, no longer when a finger touches it. A finger that lands on it and slides walks, or looks around from the right half, as it would beside the map.
- A bubble goes beside the map, not behind it. An invitation to a match sits between the buttons and the map.
- The first QA (31 December 2026) refused it for two things `dev` does not have, both repaired. « Reconnexion… » covered an invitation: during a cut, the invitation now goes below it, with a notch too. And bubbles went behind the map after a match left in the BDE, or on a laptop when a finger follows the mouse: the place they leave free is measured again every second, whatever moves the map. The scenario `screens` plays both and failed before.

## Proof

- Approved by the QA on 31 December 2026, second reading: both faults of the first are gone, and the scenario `screens` fails on the page before the repair, for both.
- `npm run check -- --gpu` of 31 December 2026: 49 steps of 49, with the new scenario `thumb`. With the page of `dev`, it opens the plan at the 15th landing of the thumb.
- Looked at in the four sizes held sideways, with an invitation and a bubble in front of the map.

![Before, the thumb that climbs opens the plan; after, the map is on the other side](img/map-away-from-thumb.webp)

## Left aside

An invitation still covers a bubble that is behind it, for the 15 seconds that it stays.

`phone-quests` (#111) writes a place beside the flag button, as far as x = 344: the invitation, which starts at 214, would cover it. Whichever is merged second moves the invitation.

Two people who talk right under the map: the upper bubble is pushed onto it, as it was on the left. With the chat open on the smallest phone, « Envoyer » covers a third of the map.
