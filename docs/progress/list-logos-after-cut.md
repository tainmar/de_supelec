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
