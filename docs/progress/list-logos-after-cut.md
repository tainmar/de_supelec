---
title: The BDE list logos after a network cut
status: in-progress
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

Reserved from `e881ea2`. Independent QA of #91 on this base saw the result once in `last-whistle`, then the page reported a list logo decoding error. The first rejection repaints the panel too soon. The panel is no longer in the queue, so the missing image has no second chance.

At `9ea841e` the panel waits for the batch, paints what arrived and gives only the failed images one more try ten seconds later. A slow request in the first batch can delay the retry. After a second failure the name stays in place and the warning identifies the list.

On an 844 × 390 phone, the first Dix’It image was truncated and Insomnia arrived 210 ms late. Neither was painted [before](img/list-logos-before.webp). Both appeared [after](img/list-logos-after.webp). The regression test also failed on the old loader and passed with the repair. With keyboard and mouse a reset of the connection to Dix’It gave the same recovery.

Independent QA at 915 × 412 saw no logo requests on the forecourt and 27 different logos requested near the panels. Insomnia took one request, Dix’It two. A damaged Enjoy image returned twice with HTTP 200 led to one warning naming Enjoy. Coming back to the corridor made no further requests. Readability, graphics and loading stability 4/5, other areas unchanged.

The full check passed 40/41 steps, including the final whistle, 166 Rust tests, 237 JavaScript tests and all eight phone budgets. Independent QA withheld approval because [slow arrival](slow-arrival-crowd.md) met two people with the guide in 715 frames. The unmodified base met three. Keep #97 in draft.

A separate experiment with the new population used `fastServer` at normal speed and seed 2010 only for the second phone in `slow-arrival`. Ten visits met four or five people, with the guide in 807 to 812 frames. The 4G conditions and assertions were unchanged. This did not change the official check. Its scenario file is also in #92, #98, #99 and #100.

After the lab, the new routes and the lighting changes, dev at `2e29c9b` passed 42/42 steps with four people on the forecourt. Independent QA of #97 combined with this base passed 41/42 steps, 168 Rust tests, 264 JavaScript tests and the eight budgets. Slow arrival saw the guide for 879 frames and three people in all. No logo was requested there. The same 915 × 412 test of late, interrupted and corrupt images passed again. Readability, graphics and loading stability 4/5, other areas unchanged. A [button over the captions](list-action-overlap.md) needs separate attention.

Next, keep #97 in draft after this second refusal. Wait for a change to the slow arrival itself before another QA. The file is shared with #92, #101, #103 and #104. Check the combined result on current dev when it is repaired. Then resume #91.
