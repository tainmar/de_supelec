---
title: The BDE list logos after a network cut
status: blocked
priority: P2
domain: bugs
gpu: no
assignee: jeremk
files: client/render/lists.js, test/lists.test.mjs
---

## What the player will see

The panels in the clubs' corridor keep their history when a phone loses its connection.
On the way back from a match, the missing logos appear without reloading the campus.

## Done when

- Interrupt one image, let another finish late and show that both appear. A logo that has loaded is never requested again.
- Keep loading lazy, bound retries and identify a persistently missing or damaged file in a warning.
- Test successful, interrupted and broken images and check the end of a match during an outage.

## Where it stands

#91 first exposed the missing logo during the network cut at the end of a match. The first two independent reviews of #97 passed the logo tests and the final whistle. Both withheld approval on [slow arrival](slow-arrival-crowd.md). The first check passed 40/41 steps with two people on the forecourt. The next passed 41/42 with three on the base at `2e29c9b`. Neither phone had requested logos there. The second review also found a [button over the captions](list-action-overlap.md).

An isolated experiment using `fastServer` at normal speed and seed 2010 for the second phone in slow arrival met four or five people on ten visits, with the guide in 807 to 812 frames. The 4G conditions and assertions were unchanged.

#104 changed the loader on dev to distinguish a broken transfer from a damaged image. At `12922e2` the first error still decides whether the whole panel gets another try. Images that arrive after that error can miss the repaint. The dev check passed 43/44 steps, 179 Rust and 273 JavaScript tests and the eight budgets. Slow arrival saw two people and the guide was visible for 824 frames.

The rebased repair at `4994e67` keeps the new loader. The panel repaints once when its requests settle. This can take as long as the slowest request. Only interrupted transfers go back in the queue, after five then ten seconds, and only a nearby player triggers a retry. HTTP errors and unreadable images give a warning naming the list.

On an emulated 844 × 390 phone, Dix’It lost the connection, Insomnia arrived 210 ms late and Enjoy returned a damaged file with HTTP 200. [Before](img/list-logos-before.webp), even the good images were missing on first arrival. [After](img/list-logos-after.webp), Insomnia took one request and appeared with the other valid images. [Six seconds later](img/list-logos-recovered.webp), Dix’It had recovered in two requests. Enjoy was requested once and named in one warning. No logos were requested on the forecourt. The same test passed with mouse and keyboard on the release server. The regression test failed on dev and passed on this branch.

Independent QA on `4fb6587` passed 43/44 steps in 595 s, including 179 Rust and 274 JavaScript tests, the eight phone budgets and the final whistle during a cut. Both phones (844 × 390 and 915 × 412) requested 27 distinct logos near the panels. The extra checks at 844 × 390 found one warning each for Tyrex (404) and Enjoy (unreadable). Voodoo stopped after three attempts. Nothing retried away from the corridor. Readability, graphics and loading stability 4/5. Fun, touch controls and fluidity unchanged.

Third refusal. The guide was alone for 817 frames in slow arrival, which needs four people. The check for a change of appearance passed. Keep #97 blocked in draft until [slow arrival](slow-arrival-crowd.md) is repaired. Its scenario file is shared with #92, #101 and #109. Check for that repair before another full run. Resume #91 separately since #104 fixed the network error it saw at the final whistle.
